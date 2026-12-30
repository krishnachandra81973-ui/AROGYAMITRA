'use strict';

const crypto = require('node:crypto');
const auth = require('../lib/auth');
const db = require('../lib/db');
const cryptoUtil = require('../lib/crypto');
const geo = require('../lib/geo');
const govtDataset = require('../lib/govt-dataset');
const medicineMatcher = require('../lib/medicine-matcher');
const scanner = require('../lib/scanner');
const { recordAudit } = require('../lib/audit');
const {
  applyCors,
  parseQuery,
  readJsonBody,
  sanitizeText,
  sendBytes,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 6 * 1024 * 1024;
const REQUIRED_CONSENTS = [
  'prescription_processing',
  'third_party_ai_processing',
  'location_routing'
];

function isApprovedForPatient(status) {
  return status === 'approved' || status === 'store_confirmed';
}

function getStatusMessage(status) {
  switch (status) {
    case 'blurry_retake':
      return 'Photo was too blurry or low-resolution to read safely. Please upload a clearer photo.';
    case 'no_nearby_shop':
      return 'No connected medical shop is currently available near your location.';
    case 'pending_admin_review':
    case 'pending_admin_routing':
      return 'Submitted safely. Waiting for Admin review and routing to a nearby licensed medical shop.';
    case 'routed_to_store':
      return 'Assigned to a nearby licensed pharmacist for image verification.';
    case 'awaiting_admin_approval':
      return 'Pharmacist verification is complete. Waiting for final Admin approval before results are shared.';
    case 'approved':
    case 'store_confirmed':
      return 'Verified by a licensed pharmacist and approved by Admin. Review your medicines and doctor-consult notes below.';
    case 'rejected':
      return 'Prescription could not be approved. Please check the rejection reason and upload a valid prescription.';
    default:
      return 'Prescription is under verification.';
  }
}

function resolveOriginalPrice(med) {
  if (!med || typeof med !== 'object') return null;
  if (typeof med.brandedMrp === 'number' && med.brandedMrp > 0) return med.brandedMrp;
  if (typeof med.originalPrice === 'number' && med.originalPrice > 0) return med.originalPrice;
  if (typeof med.mrp === 'number' && med.mrp > 0) return med.mrp;
  if (med.catalogMatch && Number(med.catalogMatch.branded_mrp) > 0) {
    return Number(med.catalogMatch.branded_mrp);
  }
  const cat = med.catalogId
    ? govtDataset.getMedicineById(med.catalogId)
    : govtDataset.matchMedicine(
        `${med.name || med.brandName || ''} ${med.salt || med.chemicalSalt || ''}`.trim()
      ).matched;
  if (cat && Number(cat.branded_mrp) > 0) {
    return Number(cat.branded_mrp);
  }
  return null;
}

function buildAlternativesForMedicines(verifiedMeds, storeInventory = []) {
  const perMedicine = [];
  const flatAlternatives = [];

  for (const med of Array.isArray(verifiedMeds) ? verifiedMeds : []) {
    const status = String((med && med.status) || '').trim().toLowerCase();
    if (status === 'unreadable') {
      perMedicine.push({
        medicineName: med.name || med.brandName || '',
        status: 'unreadable',
        alternatives: [],
        outOfStockAlternativesCount: 0,
        hasCheaperInStockAlternative: false,
        reason: 'marked_unreadable'
      });
      continue;
    }

    const target = {
      name: med.name || med.brandName || '',
      brand_name: med.brandName || med.name || '',
      salt_raw: med.salt || med.chemicalSalt || med.genericSalt || '',
      strength_raw: med.strength || '',
      form_raw: med.form || '',
      release_type: med.release_type || med.releaseType || undefined,
      price: resolveOriginalPrice(med)
    };

    const match = medicineMatcher.findStrictAlternatives(target, storeInventory);
    perMedicine.push({
      medicineName: target.name,
      salt: target.salt_raw,
      strength: target.strength_raw,
      form: target.form_raw,
      release_type: match.target ? match.target.release_type : 'ir',
      originalPrice: target.price,
      alternatives: match.alternatives,
      outOfStockAlternativesCount: match.outOfStockAlternativesCount,
      higherPricedExcludedCount: match.higherPricedExcludedCount,
      hasCheaperInStockAlternative: match.hasCheaperInStockAlternative,
      reason: match.reason,
      requiresPharmacistApproval: true,
      doctorConsultNote: medicineMatcher.DOCTOR_CONSULT_NOTE,
      doctorConsultNoteHi: medicineMatcher.DOCTOR_CONSULT_NOTE_HI
    });

    for (const alt of match.alternatives) {
      flatAlternatives.push({
        forMedicine: target.name,
        ...alt
      });
    }
  }

  return {
    perMedicine,
    flatAlternatives
  };
}

function redactScanForPatient(scan, { storeInventory = null } = {}) {
  if (!scan) return null;
  const approved = isApprovedForPatient(scan.status);

  const readCount = Number(scan.read_count || 0);
  const totalCount = Number(scan.total_count || 0);
  const readabilityPct = Number(scan.readability_pct || 0);

  const base = {
    id: scan.id,
    user_id: scan.user_id,
    user_email: scan.user_email,
    image_url: scan.image_url,
    status: scan.status,
    statusMessage: getStatusMessage(scan.status),
    is_blurry: Boolean(scan.is_blurry),
    image_quality_score: scan.image_quality_score,
    image_encrypted: Boolean(scan.image_encrypted),
    patient_pincode: scan.patient_pincode || '',
    patient_location_text: scan.patient_location_text || '',
    distance_km: scan.distance_km !== undefined ? scan.distance_km : null,
    assigned_store_id: scan.assigned_store_id || null,
    routed_at: scan.routed_at || null,
    pharmacist_submitted_at: scan.pharmacist_submitted_at || null,
    approved_at: scan.approved_at || null,
    confirmed_at: scan.confirmed_at || null,
    rejected_at: scan.rejected_at || null,
    rejection_reason: scan.rejection_reason || '',
    retention_class: scan.retention_class || 'standard',
    created_at: scan.created_at
  };

  if (!approved) {
    // STRICT SAFETY GATE: Zero AI/pharmacist medicine details leaked until final Admin approval!
    return {
      ...base,
      redacted: true,
      detected_condition: '',
      extracted_medicines: [],
      ai_raw_medicines: [],
      pharmacist_medicines: [],
      verifiedMedicines: [],
      condition_predictions: [],
      alternatives: [],
      alternativesByMedicine: [],
      readability: null,
      overall_confidence_pct: null,
      doctorConsultNote: ''
    };
  }

  const verifiedMedicines =
    Array.isArray(scan.pharmacist_medicines) && scan.pharmacist_medicines.length > 0
      ? scan.pharmacist_medicines
      : Array.isArray(scan.extracted_medicines)
        ? scan.extracted_medicines
        : [];

  const altBundle =
    Array.isArray(storeInventory)
      ? buildAlternativesForMedicines(verifiedMedicines, storeInventory)
      : { perMedicine: [], flatAlternatives: [] };

  return {
    ...base,
    redacted: false,
    detected_condition: scan.detected_condition || '',
    extracted_medicines: verifiedMedicines,
    // Always withhold raw unverified AI draft from patient view
    ai_raw_medicines: [],
    pharmacist_medicines: verifiedMedicines,
    verifiedMedicines,
    condition_predictions: Array.isArray(scan.condition_predictions)
      ? scan.condition_predictions
      : [],
    alternatives: altBundle.flatAlternatives,
    alternativesByMedicine: altBundle.perMedicine,
    readability:
      totalCount > 0
        ? {
            readCount,
            totalCount,
            readabilityPct,
            readabilityLabel: `${readCount} of ${totalCount} = ${readabilityPct}%`
          }
        : null,
    overall_confidence_pct: Number(scan.overall_confidence_pct || 100),
    requiresPharmacistApproval: true,
    doctorConsultNote: medicineMatcher.DOCTOR_CONSULT_NOTE,
    doctorConsultNoteHi: medicineMatcher.DOCTOR_CONSULT_NOTE_HI
  };
}

function determineRetentionClass(medicines = []) {
  let cls = 'standard';
  for (const m of Array.isArray(medicines) ? medicines : []) {
    const s = String((m && m.schedule_class) || '').trim().toUpperCase();
    if (s === 'X') return 'schedule_x';
    if (s === 'H1') cls = 'schedule_h1';
  }
  return cls;
}

function parseOptionalCoord(val, min, max) {
  if (val === undefined || val === null || val === '' || typeof val === 'boolean') {
    return null;
  }
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return NaN;
  return n;
}

module.exports = async function handler(req, res) {
  if (!applyCors(req, res)) {
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const query = parseQuery(req);
  const action = String(query.action || '').trim().toLowerCase();

  try {
    if (req.method === 'GET' && action === 'image') {
      const scanId = sanitizeText(query.id || '', 120);
      if (!scanId) {
        return sendJson(res, 400, { error: 'Prescription scan id is required.' });
      }

      const adminSession = auth.getAdminSession(req);
      const patientSession = auth.getPatientSession(req);
      const storeSession = auth.getStoreSession(req);

      if (!adminSession && !patientSession && !storeSession) {
        return sendJson(res, 401, { error: 'Authentication required to view prescription image.' });
      }

      const scan = await db.getPrescriptionScanById(scanId);
      if (!scan) {
        return sendJson(res, 404, { error: 'Prescription scan not found.' });
      }

      let authorized = false;
      let actor = auth.getActorSummary(req);
      if (adminSession) {
        authorized = true;
      } else if (storeSession && storeSession.role === 'partner_store') {
        const allowedStatuses = new Set([
          'routed_to_store',
          'awaiting_admin_approval',
          'store_confirmed',
          'approved'
        ]);
        const isAssignedStatus = allowedStatuses.has(scan.status);
        const storeMatches = storeSession.storeId
          ? scan.assigned_store_id === storeSession.storeId
          : isAssignedStatus;
        if (isAssignedStatus && storeMatches) {
          authorized = true;
        }
      }
      if (!authorized && patientSession && scan.user_email === patientSession.user.email) {
        authorized = true;
        actor = {
          role: 'patient',
          email: patientSession.user.email,
          id: patientSession.user.id
        };
      }

      if (!authorized) {
        await recordAudit(req, {
          actorEmail: actor.email,
          actorRole: actor.role,
          actorId: actor.id,
          action: 'prescription_image_view_denied',
          entityType: 'prescription_scan',
          entityId: scan.id,
          metadata: { status: scan.status }
        });
        return sendJson(res, 403, {
          error: 'Forbidden: you do not have access to this prescription image.'
        });
      }

      const file = await db.downloadPrescriptionImage(scan.image_path);
      await recordAudit(req, {
        actorEmail: actor.email,
        actorRole: actor.role,
        actorId: actor.id,
        action: 'prescription_image_viewed',
        entityType: 'prescription_scan',
        entityId: scan.id,
        metadata: { status: scan.status, encryptedAtRest: Boolean(scan.image_encrypted) }
      });

      return sendBytes(res, 200, file.buffer, file.contentType || 'image/jpeg', {
        'Cache-Control': 'private, no-store'
      });
    }

    if (req.method === 'GET') {
      const adminSession = auth.getAdminSession(req);
      if (adminSession) {
        const scans = await db.listPrescriptionScans();
        return sendJson(res, 200, {
          scans: scans.map((s) => ({
            ...s,
            readability:
              Number(s.total_count || 0) > 0
                ? {
                    readCount: Number(s.read_count || 0),
                    totalCount: Number(s.total_count || 0),
                    readabilityPct: Number(s.readability_pct || 0),
                    readabilityLabel: `${Number(s.read_count || 0)} of ${Number(s.total_count || 0)} = ${Number(s.readability_pct || 0)}%`
                  }
                : null
          }))
        });
      }

      const session = auth.requirePatientSession(req);
      const scans = await db.listPrescriptionScans({ userEmail: session.user.email });

      // Cache store inventory per assigned_store_id only for approved scans
      const invCache = new Map();
      const result = [];
      for (const scan of scans) {
        let storeInventory = null;
        if (isApprovedForPatient(scan.status) && scan.assigned_store_id) {
          if (!invCache.has(scan.assigned_store_id)) {
            invCache.set(
              scan.assigned_store_id,
              await db.listStoreInventory(scan.assigned_store_id)
            );
          }
          storeInventory = invCache.get(scan.assigned_store_id);
        }
        result.push(redactScanForPatient(scan, { storeInventory }));
      }
      return sendJson(res, 200, { scans: result });
    }

    if (req.method === 'POST' && (!action || action === 'submit')) {
      const session = auth.requirePatientSession(req);
      let body;
      try {
        body = await readJsonBody(req, MAX_BODY_BYTES);
      } catch (err) {
        return sendJson(res, Number(err && err.statusCode) || 400, {
          error: (err && err.message) || 'Invalid JSON body.'
        });
      }

      // 1. Mandatory active DPDP consents
      const hasConsents = await db.hasActiveRequiredConsents(session.user.email, REQUIRED_CONSENTS);
      if (!hasConsents) {
        const existing = await db.listUserConsents(session.user.email);
        const activeSet = new Set(
          existing.filter((c) => c.granted && !c.withdrawn_at).map((c) => c.purpose)
        );
        const missingRequired = REQUIRED_CONSENTS.filter((p) => !activeSet.has(p));
        return sendJson(res, 403, {
          error:
            'Active DPDP consent is required before submitting a prescription (prescription processing, third-party AI disclosure, and location routing).',
          code: 'CONSENT_REQUIRED',
          missingRequired
        });
      }

      // 2. Location validation (require pincode OR lat/lng)
      const patientLat = parseOptionalCoord(body.lat !== undefined ? body.lat : body.patientLat, -90, 90);
      const patientLng = parseOptionalCoord(body.lng !== undefined ? body.lng : body.patientLng, -180, 180);
      if (Number.isNaN(patientLat) || Number.isNaN(patientLng)) {
        return sendJson(res, 400, { error: 'Invalid GPS coordinates provided.' });
      }
      const rawPin = body.pincode !== undefined ? body.pincode : body.patientPincode;
      const patientPincode = geo.normalizePincode(rawPin);
      const patientCity = sanitizeText(body.city || '', 80);
      const patientLocationText = sanitizeText(
        body.locationText || body.patientLocationText || patientCity || patientPincode || '',
        200
      );
      const hasCoords = geo.isValidLatLng(patientLat, patientLng);
      if (!hasCoords && !patientPincode) {
        return sendJson(res, 400, {
          error: 'Patient location is required: provide a valid 6-digit pincode or GPS coordinates (lat, lng).',
          code: 'LOCATION_REQUIRED'
        });
      }

      // 3. Validate image payload & optional confidence bound
      const normalized = scanner.normalizeBase64Image(body.imageBase64, body.mimeType);
      if (normalized.error) {
        return sendJson(res, normalized.status, { error: normalized.error });
      }

      if (
        body.overallConfidencePct !== undefined &&
        body.overallConfidencePct !== null &&
        body.overallConfidencePct !== ''
      ) {
        const parsedPct =
          typeof body.overallConfidencePct === 'boolean'
            ? NaN
            : Number(body.overallConfidencePct);
        if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
          return sendJson(res, 400, {
            error: 'overallConfidencePct must be a finite number between 0 and 100.'
          });
        }
      }

      const activeConsents = await db.listUserConsents(session.user.email);
      const rxConsent = activeConsents.find(
        (c) => c.granted && !c.withdrawn_at && c.purpose === 'prescription_processing'
      );
      const consentId = rxConsent ? rxConsent.id : null;

      // 4. Server-side + client-supplied blur/quality check
      const quality = scanner.assessImageQuality({
        buffer: normalized.buffer,
        mimeType: normalized.mimeType,
        blurScore: body.blurScore
      });

      const scanId = crypto.randomUUID();
      const shouldEncrypt = cryptoUtil.isEncryptionConfigured();

      if (quality.isBlurry) {
        const uploaded = await db.uploadPrescriptionImage(
          scanId,
          normalized.buffer,
          normalized.mimeType,
          { encrypt: shouldEncrypt }
        );
        const blurryScan = await db.createPrescriptionScan({
          id: scanId,
          user_id: session.user.id,
          user_email: session.user.email,
          user_name: session.user.full_name,
          user_phone: session.user.phone,
          image_path: uploaded.path,
          image_url: uploaded.url,
          image_hash: normalized.imageHash,
          image_encrypted: Boolean(uploaded.encrypted),
          image_quality_score: quality.qualityScore,
          is_blurry: true,
          patient_lat: hasCoords ? patientLat : null,
          patient_lng: hasCoords ? patientLng : null,
          patient_pincode: patientPincode,
          patient_location_text: patientLocationText,
          consent_id: consentId,
          ocr_mode: 'quality-check-rejected',
          status: 'blurry_retake'
        });

        await recordAudit(req, {
          actorEmail: session.user.email,
          actorRole: 'patient',
          actorId: session.user.id,
          action: 'prescription_blurry_retake',
          entityType: 'prescription_scan',
          entityId: scanId,
          metadata: { qualityScore: quality.qualityScore, issues: quality.issues }
        });

        return sendJson(res, 201, {
          ok: true,
          status: 'blurry_retake',
          isBlurry: true,
          quality,
          retakeMessage: quality.retakeMessage,
          retakeMessageHi: quality.retakeMessageHi,
          scan: redactScanForPatient(blurryScan)
        });
      }

      // 5. Nearby connected medical store check via Haversine / pincode fallback
      const allStores = await db.listMedicalStores({ activeOnly: true });
      const nearbyResult = geo.findNearbyStores(allStores, {
        lat: hasCoords ? patientLat : undefined,
        lng: hasCoords ? patientLng : undefined,
        pincode: patientPincode,
        city: patientCity,
        maxRadiusKm: Number(body.maxRadiusKm) > 0 ? Number(body.maxRadiusKm) : undefined
      });

      const uploaded = await db.uploadPrescriptionImage(
        scanId,
        normalized.buffer,
        normalized.mimeType,
        { encrypt: shouldEncrypt }
      );

      if (!nearbyResult.hasNearbyShop) {
        const noShopScan = await db.createPrescriptionScan({
          id: scanId,
          user_id: session.user.id,
          user_email: session.user.email,
          user_name: session.user.full_name,
          user_phone: session.user.phone,
          image_path: uploaded.path,
          image_url: uploaded.url,
          image_hash: normalized.imageHash,
          image_encrypted: Boolean(uploaded.encrypted),
          image_quality_score: quality.qualityScore,
          is_blurry: false,
          patient_lat: hasCoords ? patientLat : null,
          patient_lng: hasCoords ? patientLng : null,
          patient_pincode: patientPincode,
          patient_location_text: patientLocationText,
          distance_km: nearbyResult.nearestDistanceKm,
          consent_id: consentId,
          ocr_mode: 'routing-unavailable',
          status: 'no_nearby_shop'
        });

        await db.createNotification({
          user_id: session.user.id,
          user_email: session.user.email,
          type: 'no_nearby_shop',
          title: 'No Nearby Connected Medical Shop Found',
          message:
            'Sorry — there is no connected partner medical store serving your current location yet. Please try another pincode or check back as our network expands.',
          metadata: {
            scanId,
            pincode: patientPincode,
            nearestDistanceKm: nearbyResult.nearestDistanceKm
          }
        });

        await recordAudit(req, {
          actorEmail: session.user.email,
          actorRole: 'patient',
          actorId: session.user.id,
          action: 'prescription_no_nearby_shop',
          entityType: 'prescription_scan',
          entityId: scanId,
          metadata: {
            pincode: patientPincode,
            searchMode: nearbyResult.searchMode,
            nearestDistanceKm: nearbyResult.nearestDistanceKm
          }
        });

        return sendJson(res, 201, {
          ok: true,
          status: 'no_nearby_shop',
          hasNearbyShop: false,
          nearestDistanceKm: nearbyResult.nearestDistanceKm,
          message:
            'No connected medical shop is currently available near your location. We saved your request and notified your account honestly.',
          scan: redactScanForPatient(noShopScan)
        });
      }

      // 6. Run authoritative server-side AI extraction (raw draft stored strictly for Admin/Pharmacist review!)
      const autoScan = await scanner.scanPrescription({
        imageBase64: body.imageBase64,
        mimeType: normalized.mimeType,
        rawTextHint: body.rawTextHint,
        conditionHint: body.conditionHint,
        sampleId: body.sampleId,
        blurScore: body.blurScore,
        lang: body.lang === 'hi' ? 'hi' : 'en'
      });

      const aiMeds = Array.isArray(autoScan.medicines) ? autoScan.medicines : [];
      const readability = autoScan.readability || scanner.buildReadabilitySummary(aiMeds);
      const retentionClass = determineRetentionClass(aiMeds);
      const retentionUntil =
        retentionClass === 'schedule_x'
          ? new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000).toISOString()
          : null;

      const scan = await db.createPrescriptionScan({
        id: scanId,
        user_id: session.user.id,
        user_email: session.user.email,
        user_name: session.user.full_name,
        user_phone: session.user.phone,
        image_path: uploaded.path,
        image_url: uploaded.url,
        image_hash: normalized.imageHash,
        image_encrypted: Boolean(uploaded.encrypted),
        image_quality_score: quality.qualityScore,
        is_blurry: false,
        patient_lat: hasCoords ? patientLat : null,
        patient_lng: hasCoords ? patientLng : null,
        patient_pincode: patientPincode,
        patient_location_text: patientLocationText,
        distance_km: nearbyResult.nearestDistanceKm,
        consent_id: consentId,
        ocr_mode: autoScan.ocrSource || 'govt-dataset-matcher',
        detected_condition: autoScan.detectedCondition || sanitizeText(body.detectedCondition || '', 180),
        ai_raw_medicines: aiMeds,
        extracted_medicines: aiMeds,
        pharmacist_medicines: [],
        condition_predictions: autoScan.conditionPredictions || [],
        read_count: readability.readCount,
        total_count: readability.totalCount,
        readability_pct: readability.readabilityPct,
        overall_confidence_pct: Number.isFinite(autoScan.overallConfidencePct)
          ? autoScan.overallConfidencePct
          : 0,
        retention_class: retentionClass,
        retention_until: retentionUntil,
        status: 'pending_admin_review'
      });

      await recordAudit(req, {
        actorEmail: session.user.email,
        actorRole: 'patient',
        actorId: session.user.id,
        action: 'prescription_submitted',
        entityType: 'prescription_scan',
        entityId: scanId,
        metadata: {
          status: 'pending_admin_review',
          aiTier: autoScan.aiTier,
          retentionClass,
          nearbyStoreCount: nearbyResult.nearby.length,
          nearestDistanceKm: nearbyResult.nearestDistanceKm,
          encryptedAtRest: Boolean(uploaded.encrypted)
        }
      });

      // STRICT SAFETY GATE: Patient receives ZERO medicine details until status === 'approved'
      return sendJson(res, 201, {
        ok: true,
        status: 'pending_admin_review',
        hasNearbyShop: true,
        nearbyStoreCount: nearbyResult.nearby.length,
        nearestDistanceKm: nearbyResult.nearestDistanceKm,
        quality,
        message:
          'Prescription uploaded safely and queued for Admin review and licensed pharmacist verification. Medicine details remain hidden until final Admin approval.',
        scan: redactScanForPatient(scan)
      });
    }

    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Prescription operation failed.'
    });
  }
};
