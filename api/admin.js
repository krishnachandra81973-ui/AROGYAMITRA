'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const cryptoUtil = require('../lib/crypto');
const geo = require('../lib/geo');
const govtDataset = require('../lib/govt-dataset');
const learning = require('../lib/learning');
const medicineMatcher = require('../lib/medicine-matcher');
const { recordAudit } = require('../lib/audit');
const {
  applyCors,
  parseQuery,
  readJsonBody,
  sanitizeText,
  sendBytes,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 128 * 1024;
const VALID_ORDER_STATUSES = new Set(['placed', 'confirmed', 'in_progress', 'completed', 'cancelled']);
const VALID_CONSULT_STATUSES = new Set(['booked', 'completed', 'cancelled']);

function normalizePartnerType(raw) {
  const t = String(raw || '').trim().toLowerCase();
  if (t === 'medical_store' || t === 'store' || t === 'stores') return 'medical_store';
  if (t === 'pathology_lab' || t === 'lab' || t === 'labs') return 'pathology_lab';
  if (t === 'doctor' || t === 'doctors') return 'doctor';
  if (t === 'all' || !t) return 'all';
  return null;
}

function resolveOriginalPrice(med) {
  if (!med || typeof med !== 'object') return null;
  if (typeof med.brandedMrp === 'number' && med.brandedMrp > 0) return med.brandedMrp;
  if (typeof med.mrp === 'number' && med.mrp > 0) return med.mrp;
  if (med.catalogMatch && Number(med.catalogMatch.branded_mrp) > 0) {
    return Number(med.catalogMatch.branded_mrp);
  }
  const cat = med.catalogId
    ? govtDataset.getMedicineById(med.catalogId)
    : govtDataset.matchMedicine(
        `${med.name || med.brandName || ''} ${med.salt || med.chemicalSalt || ''}`.trim()
      ).matched;
  return cat && Number(cat.branded_mrp) > 0 ? Number(cat.branded_mrp) : null;
}

function enrichScanForAdmin(scan, stores) {
  const readCount = Number(scan.read_count || 0);
  const totalCount = Number(scan.total_count || 0);
  const readabilityPct = Number(scan.readability_pct || 0);
  const nearby = geo.findNearbyStores(stores, {
    lat: scan.patient_lat,
    lng: scan.patient_lng,
    pincode: scan.patient_pincode,
    city: scan.patient_location_text
  });
  return {
    ...scan,
    ai_raw_medicines:
      Array.isArray(scan.ai_raw_medicines) && scan.ai_raw_medicines.length > 0
        ? scan.ai_raw_medicines
        : Array.isArray(scan.extracted_medicines)
          ? scan.extracted_medicines
          : [],
    pharmacist_medicines: Array.isArray(scan.pharmacist_medicines)
      ? scan.pharmacist_medicines
      : [],
    readability: {
      readCount,
      totalCount,
      readabilityPct,
      readabilityLabel: `${readCount} of ${totalCount} = ${readabilityPct}%`
    },
    nearbyStores: nearby.rankedAll.slice(0, 6).map((s) => ({
      id: s.id,
      name: s.name,
      city: s.city,
      area: s.area,
      pincode: s.pincode,
      distanceKm: s.distanceKm,
      isNearby: s.isNearby,
      locationMatch: s.locationMatch
    })),
    hasNearbyShop: nearby.hasNearbyShop
  };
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
  let body = {};
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'DELETE') {
    try {
      body = await readJsonBody(req, MAX_BODY_BYTES);
    } catch (err) {
      return sendJson(res, Number(err && err.statusCode) || 400, {
        error: (err && err.message) || 'Invalid JSON body.'
      });
    }
  }

  const action = String(query.action || (body && body.action) || 'session').trim().toLowerCase();

  try {
    if (action === 'login') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const configured = String(process.env.ADMIN_ACCESS_KEY || '').trim();
      if (!configured) {
        return sendJson(res, 503, {
          error: 'Admin portal is not configured (ADMIN_ACCESS_KEY unset).'
        });
      }
      const accessKey = String(body.accessKey || '').trim();
      if (!auth.verifyAccessKey(accessKey, configured)) {
        return sendJson(res, 401, { error: 'Invalid Admin access key.' });
      }
      const session = auth.issueAdminSession(res, req);
      await recordAudit(req, {
        actorEmail: 'admin',
        actorRole: 'admin',
        action: 'admin_login',
        entityType: 'admin_session'
      });
      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
        token: session.token
      });
    }

    if (action === 'session') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const session = auth.getAdminSession(req);
      return sendJson(res, 200, {
        authenticated: Boolean(session),
        role: session ? 'admin' : null
      });
    }

    if (action === 'logout') {
      auth.clearSessionCookie(res, req, auth.ADMIN_COOKIE);
      return sendJson(res, 200, { ok: true, authenticated: false });
    }

    // All remaining admin actions require valid Admin session or x-admin-key
    auth.requireAdminSession(req);

    if (action === 'users') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const users = await db.listUsers();
      return sendJson(res, 200, { users });
    }

    if (action === 'prescriptions') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const [prescriptions, stores] = await Promise.all([
        db.listPrescriptionScans(),
        db.listMedicalStores({ activeOnly: true })
      ]);
      return sendJson(res, 200, {
        prescriptions: prescriptions.map((s) => enrichScanForAdmin(s, stores)),
        stores
      });
    }

    if (action === 'route-prescription') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const scanId = sanitizeText(body.scanId || '', 120);
      const storeId = sanitizeText(body.storeId || '', 120);
      if (!scanId || !storeId) {
        return sendJson(res, 400, { error: 'scanId and storeId are required.' });
      }

      const scan = await db.getPrescriptionScanById(scanId);
      if (!scan) {
        return sendJson(res, 404, { error: 'Prescription scan not found.' });
      }

      const store = await db.getMedicalStoreById(storeId);
      if (!store) {
        return sendJson(res, 404, { error: 'Target partner medical store not found.' });
      }
      if (store.active === false) {
        return sendJson(res, 400, { error: 'Target partner medical store is inactive.' });
      }

      const distKm = geo.haversineKm(scan.patient_lat, scan.patient_lng, store.lat, store.lng);
      const patch = {
        status: 'routed_to_store',
        assigned_store_id: storeId,
        routed_at: new Date().toISOString()
      };
      if (distKm !== null) patch.distance_km = distKm;
      if (body.adminNotes !== undefined) {
        patch.admin_notes = sanitizeText(body.adminNotes, 400);
      }

      const updated = await db.updatePrescriptionScan(scanId, patch);
      await recordAudit(req, {
        actorEmail: 'admin',
        actorRole: 'admin',
        action: 'admin_routed_prescription',
        entityType: 'prescription_scan',
        entityId: scanId,
        metadata: { storeId, storeName: store.name, distanceKm: distKm }
      });

      return sendJson(res, 200, {
        ok: true,
        scan: updated,
        store,
        distanceKm: distKm
      });
    }

    if (action === 'request-retake') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const scanId = sanitizeText(body.scanId || '', 120);
      if (!scanId) {
        return sendJson(res, 400, { error: 'scanId is required.' });
      }
      const scan = await db.getPrescriptionScanById(scanId);
      if (!scan) {
        return sendJson(res, 404, { error: 'Prescription scan not found.' });
      }
      const reason = sanitizeText(
        body.reason || body.adminNotes || 'Prescription image is too blurry or cropped to verify safely. Please upload a clearer, well-lit photo.',
        400
      );
      const updated = await db.updatePrescriptionScan(scanId, {
        status: 'blurry_retake',
        is_blurry: true,
        admin_notes: reason
      });
      const notification = await db.createNotification({
        user_id: scan.user_id,
        user_email: scan.user_email,
        type: 'retake_requested',
        title: 'Please Re-upload a Clearer Prescription Photo',
        message: reason,
        metadata: { scanId, reason }
      });
      await recordAudit(req, {
        actorEmail: 'admin',
        actorRole: 'admin',
        action: 'admin_requested_retake',
        entityType: 'prescription_scan',
        entityId: scanId,
        metadata: { reason }
      });
      return sendJson(res, 200, { ok: true, status: 'blurry_retake', scan: updated, notification });
    }

    if (action === 'reject-prescription') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const scanId = sanitizeText(body.scanId || '', 120);
      const reason = sanitizeText(body.reason || body.rejectionReason || '', 400);
      if (!scanId || !reason) {
        return sendJson(res, 400, { error: 'scanId and rejection reason are required.' });
      }
      const scan = await db.getPrescriptionScanById(scanId);
      if (!scan) {
        return sendJson(res, 404, { error: 'Prescription scan not found.' });
      }
      const nowIso = new Date().toISOString();
      const updated = await db.updatePrescriptionScan(scanId, {
        status: 'rejected',
        rejection_reason: reason,
        rejected_at: nowIso,
        admin_notes: body.adminNotes !== undefined ? sanitizeText(body.adminNotes, 400) : reason
      });
      const notification = await db.createNotification({
        user_id: scan.user_id,
        user_email: scan.user_email,
        type: 'prescription_rejected',
        title: 'Prescription Review Rejected',
        message: `Your prescription could not be approved: ${reason}`,
        metadata: { scanId, reason }
      });
      await recordAudit(req, {
        actorEmail: 'admin',
        actorRole: 'admin',
        action: 'admin_rejected_prescription',
        entityType: 'prescription_scan',
        entityId: scanId,
        metadata: { reason }
      });
      return sendJson(res, 200, { ok: true, status: 'rejected', scan: updated, notification });
    }

    // STEP 7 FINAL GATE: Only Admin approval releases verified medicines + strict alternatives + notification to patient!
    if (action === 'approve-prescription') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const scanId = sanitizeText(body.scanId || '', 120);
      if (!scanId) {
        return sendJson(res, 400, { error: 'scanId is required.' });
      }
      const scan = await db.getPrescriptionScanById(scanId);
      if (!scan) {
        return sendJson(res, 404, { error: 'Prescription scan not found.' });
      }
      if (scan.status === 'approved') {
        return sendJson(res, 409, { error: 'This prescription has already received final Admin approval.' });
      }
      if (scan.status !== 'awaiting_admin_approval' && scan.status !== 'store_confirmed') {
        return sendJson(res, 400, {
          error: `Cannot approve prescription in status "${scan.status}". Pharmacist must submit verification first.`
        });
      }

      const verifiedMedicines =
        Array.isArray(scan.pharmacist_medicines) && scan.pharmacist_medicines.length > 0
          ? scan.pharmacist_medicines
          : Array.isArray(scan.extracted_medicines)
            ? scan.extracted_medicines
            : [];

      const storeInventory = scan.assigned_store_id
        ? await db.listStoreInventory(scan.assigned_store_id)
        : [];
      const storeRecord = scan.assigned_store_id
        ? await db.getMedicalStoreById(scan.assigned_store_id)
        : null;

      const alternativesByMedicine = [];
      const flatAlternatives = [];
      for (const med of verifiedMedicines) {
        if (String((med && med.status) || '').toLowerCase() === 'unreadable') {
          alternativesByMedicine.push({
            medicineName: med.name || med.brandName || '',
            status: 'unreadable',
            alternatives: [],
            hasCheaperInStockAlternative: false,
            outOfStockAlternativesCount: 0,
            reason: 'marked_unreadable'
          });
          continue;
        }
        const origPrice = resolveOriginalPrice(med);
        const strictAlt = medicineMatcher.findStrictAlternatives(
          {
            name: med.name || med.brandName || '',
            brand_name: med.brandName || med.name || '',
            salt_raw: med.salt || med.chemicalSalt || med.genericSalt || '',
            strength_raw: med.strength || '',
            form_raw: med.form || '',
            release_type: med.release_type || med.releaseType || undefined,
            price: origPrice
          },
          storeInventory
        );
        alternativesByMedicine.push({
          medicineName: med.name || med.brandName || '',
          salt: med.salt || med.chemicalSalt || '',
          strength: med.strength || '',
          form: med.form || '',
          release_type: strictAlt.target ? strictAlt.target.release_type : 'ir',
          originalPrice: origPrice,
          alternatives: strictAlt.alternatives,
          outOfStockAlternativesCount: strictAlt.outOfStockAlternativesCount,
          higherPricedExcludedCount: strictAlt.higherPricedExcludedCount,
          hasCheaperInStockAlternative: strictAlt.hasCheaperInStockAlternative,
          reason: strictAlt.reason,
          requiresPharmacistApproval: true,
          doctorConsultNote: medicineMatcher.DOCTOR_CONSULT_NOTE,
          doctorConsultNoteHi: medicineMatcher.DOCTOR_CONSULT_NOTE_HI
        });
        for (const alt of strictAlt.alternatives) {
          flatAlternatives.push({ forMedicine: med.name || med.brandName || '', ...alt });
        }
      }

      const nowIso = new Date().toISOString();
      const approvedBy = sanitizeText(body.approvedBy || 'Admin Reviewer', 120);
      const adminNotes =
        body.adminNotes !== undefined ? sanitizeText(body.adminNotes, 400) : scan.admin_notes || '';

      const updatedScan = await db.updatePrescriptionScan(scanId, {
        status: 'approved',
        approved_at: nowIso,
        approved_by: approvedBy,
        admin_notes: adminNotes,
        overall_confidence_pct: 100
      });

      const summaryMeds = verifiedMedicines
        .map((cm) =>
          cm.status === 'unreadable'
            ? `${cm.name || 'Item'} (UNREADABLE)`
            : cm.chemicalSalt || cm.salt
              ? `${cm.name || cm.brandName} (${cm.chemicalSalt || cm.salt})`
              : cm.name || cm.brandName
        )
        .join(', ');
      const altCount = flatAlternatives.length;
      const storeLabel = (storeRecord && storeRecord.name) || 'Partner Medical Store';

      const notification = await db.createNotification({
        user_id: scan.user_id,
        user_email: scan.user_email,
        type: 'prescription_approved',
        title: 'Prescription Verified & Approved by Admin',
        message: `${storeLabel} verified your prescription and Admin approved it: ${summaryMeds}.${
          altCount > 0
            ? ` ${altCount} cheaper in-stock same-salt, same-strength, same-form alternative(s) are available.`
            : ''
        } ${medicineMatcher.DOCTOR_CONSULT_NOTE}`,
        metadata: {
          scanId: scan.id,
          storeId: scan.assigned_store_id,
          storeName: storeLabel,
          approvedBy,
          verifiedMedicines,
          alternatives: flatAlternatives,
          requiresPharmacistApproval: true,
          doctorConsultNote: medicineMatcher.DOCTOR_CONSULT_NOTE,
          doctorConsultNoteHi: medicineMatcher.DOCTOR_CONSULT_NOTE_HI
        }
      });

      await recordAudit(req, {
        actorEmail: 'admin',
        actorRole: 'admin',
        action: 'admin_approved_prescription',
        entityType: 'prescription_scan',
        entityId: scanId,
        metadata: {
          approvedBy,
          storeId: scan.assigned_store_id,
          verifiedCount: verifiedMedicines.length,
          cheaperAlternativesCount: altCount
        }
      });

      return sendJson(res, 200, {
        ok: true,
        status: 'approved',
        scan: updatedScan,
        verifiedMedicines,
        alternativesByMedicine,
        alternatives: flatAlternatives,
        requiresPharmacistApproval: true,
        doctorConsultNote: medicineMatcher.DOCTOR_CONSULT_NOTE,
        doctorConsultNoteHi: medicineMatcher.DOCTOR_CONSULT_NOTE_HI,
        notification
      });
    }

    if (action === 'accuracy-stats') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const [feedbackRows, scans] = await Promise.all([
        db.listScannerFeedback(),
        db.listPrescriptionScans()
      ]);
      const summary = learning.computeAccuracySummary(feedbackRows);

      const scanReadabilityVals = scans
        .filter((s) => Number(s.total_count || 0) > 0)
        .map((s) => Number(s.readability_pct || 0));
      const avgScanReadabilityPct = scanReadabilityVals.length
        ? Number(
            (
              scanReadabilityVals.reduce((a, b) => a + b, 0) / scanReadabilityVals.length
            ).toFixed(1)
          )
        : null;

      const statusCounts = {};
      for (const s of scans) {
        statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
      }

      return sendJson(res, 200, {
        ok: true,
        ...summary,
        // Keep scan-level readability explicitly separate from real pharmacist accuracy & AI confidence
        avgReadabilityPct:
          summary.avgReadabilityPct !== null ? summary.avgReadabilityPct : avgScanReadabilityPct,
        avgScanReadabilityPct,
        totalScans: scans.length,
        statusCounts
      });
    }

    if (action === 'export-dataset') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const format = String(query.format || 'jsonl').trim().toLowerCase() === 'csv' ? 'csv' : 'jsonl';
      const feedbackRows = await db.listScannerFeedback();
      const exported = learning.exportDeidentifiedDataset(feedbackRows, format);

      await recordAudit(req, {
        actorEmail: 'admin',
        actorRole: 'admin',
        action: 'admin_exported_dataset',
        entityType: 'scanner_feedback',
        metadata: { format: exported.format, count: exported.count, deidentified: true }
      });

      return sendBytes(res, 200, Buffer.from(exported.body, 'utf8'), exported.contentType, {
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${exported.filename}"`
      });
    }

    if (action === 'store-accounts') {
      if (req.method === 'GET') {
        const accounts = await db.listStoreAccounts({
          storeId: query.storeId ? sanitizeText(query.storeId, 120) : undefined
        });
        return sendJson(res, 200, { ok: true, accounts });
      }

      if (req.method === 'POST') {
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const storeId = sanitizeText(body.storeId || body.store_id || '', 120);
        const pharmacistName = sanitizeText(body.pharmacistName || body.pharmacist_name || '', 140);
        const regNo = sanitizeText(body.regNo || body.reg_no || '', 80);

        if (!email || !email.includes('@')) {
          return sendJson(res, 400, { error: 'Valid pharmacist email is required.' });
        }
        if (!storeId) {
          return sendJson(res, 400, { error: 'storeId is required.' });
        }
        const store = await db.getMedicalStoreById(storeId);
        if (!store) {
          return sendJson(res, 404, { error: 'Assigned medical store not found.' });
        }
        const passwordHash = cryptoUtil.hashPassword(password);
        const account = await db.createStoreAccount({
          store_id: storeId,
          email,
          pharmacist_name: pharmacistName || `${store.name} Pharmacist`,
          reg_no: regNo,
          password_hash: passwordHash,
          active: body.active !== false
        });
        await recordAudit(req, {
          actorEmail: 'admin',
          actorRole: 'admin',
          action: 'admin_created_store_account',
          entityType: 'store_account',
          entityId: account.id,
          metadata: { storeId, pharmacistEmail: email }
        });
        return sendJson(res, 201, { ok: true, account });
      }

      if (req.method === 'PATCH') {
        const id = sanitizeText(body.id || query.id || '', 120);
        if (!id) {
          return sendJson(res, 400, { error: 'Account id is required.' });
        }
        const patch = {};
        if (body.active !== undefined) patch.active = Boolean(body.active);
        if (body.pharmacistName !== undefined || body.pharmacist_name !== undefined) {
          patch.pharmacist_name = sanitizeText(body.pharmacistName || body.pharmacist_name || '', 140);
        }
        if (body.regNo !== undefined || body.reg_no !== undefined) {
          patch.reg_no = sanitizeText(body.regNo || body.reg_no || '', 80);
        }
        if (body.password !== undefined && String(body.password).length > 0) {
          patch.password_hash = cryptoUtil.hashPassword(String(body.password));
        }
        if (Object.keys(patch).length === 0) {
          return sendJson(res, 400, { error: 'No valid fields provided for update.' });
        }
        const updated = await db.updateStoreAccount(id, patch);
        if (!updated) {
          return sendJson(res, 404, { error: 'Pharmacist account not found.' });
        }
        await recordAudit(req, {
          actorEmail: 'admin',
          actorRole: 'admin',
          action: 'admin_updated_store_account',
          entityType: 'store_account',
          entityId: id,
          metadata: { fields: Object.keys(patch).filter((k) => k !== 'password_hash') }
        });
        return sendJson(res, 200, { ok: true, account: updated });
      }

      res.setHeader('Allow', 'GET, POST, PATCH');
      return sendJson(res, 405, { error: 'Method not allowed.' });
    }

    if (action === 'partners') {
      const pType = normalizePartnerType(query.type || body.type || 'all');
      if (!pType) {
        return sendJson(res, 400, {
          error: 'Invalid partner type. Use medical_store, pathology_lab, doctor, or all.'
        });
      }

      if (req.method === 'GET') {
        if (pType === 'medical_store') {
          return sendJson(res, 200, {
            medical_stores: await db.listMedicalStores({ activeOnly: false })
          });
        }
        if (pType === 'pathology_lab') {
          return sendJson(res, 200, {
            pathology_labs: await db.listPathologyLabs({ activeOnly: false })
          });
        }
        if (pType === 'doctor') {
          return sendJson(res, 200, {
            doctors: await db.listDoctors({ activeOnly: false })
          });
        }
        const [medical_stores, pathology_labs, doctors] = await Promise.all([
          db.listMedicalStores({ activeOnly: false }),
          db.listPathologyLabs({ activeOnly: false }),
          db.listDoctors({ activeOnly: false })
        ]);
        return sendJson(res, 200, { medical_stores, pathology_labs, doctors });
      }

      if (pType === 'all') {
        return sendJson(res, 400, {
          error: 'Specific partner type (medical_store, pathology_lab, or doctor) is required for mutations.'
        });
      }

      if (req.method === 'POST') {
        const name = sanitizeText(body.name || '', 160);
        const city = sanitizeText(body.city || '', 80);
        if (!name || !city) {
          return sendJson(res, 400, { error: 'Partner name and city are required.' });
        }

        let created;
        if (pType === 'medical_store') {
          created = await db.createMedicalStore({
            name,
            city,
            area: sanitizeText(body.area || '', 120),
            pincode: sanitizeText(body.pincode || '', 12),
            phone: sanitizeText(body.phone || '', 30),
            license_no: sanitizeText(body.license_no || body.licenseNo || '', 80),
            is_jan_aushadhi: body.is_jan_aushadhi !== false,
            timings: sanitizeText(body.timings || '08:00 AM - 10:00 PM', 80),
            lat: body.lat !== undefined ? Number(body.lat) : undefined,
            lng: body.lng !== undefined ? Number(body.lng) : undefined,
            service_radius_km: body.service_radius_km !== undefined ? Number(body.service_radius_km) : 25,
            active: body.active !== false
          });
        } else if (pType === 'pathology_lab') {
          created = await db.createPathologyLab({
            name,
            city,
            area: sanitizeText(body.area || '', 120),
            pincode: sanitizeText(body.pincode || '', 12),
            phone: sanitizeText(body.phone || '', 30),
            accreditation: sanitizeText(body.accreditation || 'NABL Accredited', 120),
            home_collection: body.home_collection !== false,
            packages: Array.isArray(body.packages) ? body.packages : [],
            active: body.active !== false
          });
        } else {
          const specialty = sanitizeText(body.specialty || '', 120);
          if (!specialty) {
            return sendJson(res, 400, { error: 'Doctor specialty is required.' });
          }
          const rawFee =
            body.consultation_fee !== undefined ? body.consultation_fee : body.consultationFee;
          let consultationFee = 299;
          if (rawFee !== undefined && rawFee !== null && rawFee !== '') {
            const parsedFee = typeof rawFee === 'boolean' ? NaN : Number(rawFee);
            if (!Number.isFinite(parsedFee) || parsedFee < 0) {
              return sendJson(res, 400, {
                error: 'consultation_fee must be a valid non-negative number.'
              });
            }
            consultationFee = parsedFee;
          }
          created = await db.createDoctor({
            name,
            specialty,
            qualification: sanitizeText(body.qualification || 'MBBS, MD', 120),
            city,
            registration_no: sanitizeText(body.registration_no || body.registrationNo || '', 80),
            consultation_fee: consultationFee,
            available_slots: Array.isArray(body.available_slots)
              ? body.available_slots
              : ['10:00 AM', '04:00 PM', '07:00 PM'],
            active: body.active !== false
          });
        }

        return sendJson(res, 201, { ok: true, type: pType, partner: created });
      }

      if (req.method === 'PATCH') {
        const id = sanitizeText(body.id || query.id || '', 120);
        if (!id) {
          return sendJson(res, 400, { error: 'Partner id is required for update.' });
        }
        const patch = {};
        const allowedKeys =
          pType === 'medical_store'
            ? ['name', 'city', 'area', 'pincode', 'phone', 'license_no', 'is_jan_aushadhi', 'timings', 'lat', 'lng', 'service_radius_km', 'active']
            : pType === 'pathology_lab'
              ? ['name', 'city', 'area', 'pincode', 'phone', 'accreditation', 'home_collection', 'packages', 'active']
              : ['name', 'specialty', 'qualification', 'city', 'registration_no', 'consultation_fee', 'available_slots', 'active'];

        for (const key of allowedKeys) {
          if (body[key] !== undefined) {
            patch[key] =
              typeof body[key] === 'string' ? sanitizeText(body[key], 200) : body[key];
          }
        }
        if (pType === 'doctor' && body.consultationFee !== undefined && patch.consultation_fee === undefined) {
          patch.consultation_fee = body.consultationFee;
        }
        if (pType === 'doctor' && patch.consultation_fee !== undefined) {
          const parsedFee =
            typeof patch.consultation_fee === 'boolean' || patch.consultation_fee === ''
              ? NaN
              : Number(patch.consultation_fee);
          if (!Number.isFinite(parsedFee) || parsedFee < 0) {
            return sendJson(res, 400, {
              error: 'consultation_fee must be a valid non-negative number.'
            });
          }
          patch.consultation_fee = parsedFee;
        }
        if (Object.keys(patch).length === 0) {
          return sendJson(res, 400, { error: 'No valid update fields provided.' });
        }

        const updated =
          pType === 'medical_store'
            ? await db.updateMedicalStore(id, patch)
            : pType === 'pathology_lab'
              ? await db.updatePathologyLab(id, patch)
              : await db.updateDoctor(id, patch);

        if (!updated) {
          return sendJson(res, 404, { error: 'Partner record not found.' });
        }
        return sendJson(res, 200, { ok: true, type: pType, partner: updated });
      }

      if (req.method === 'DELETE') {
        const id = sanitizeText(query.id || body.id || '', 120);
        if (!id) {
          return sendJson(res, 400, { error: 'Partner id is required for deletion.' });
        }
        const deleted =
          pType === 'medical_store'
            ? await db.deleteMedicalStore(id)
            : pType === 'pathology_lab'
              ? await db.deletePathologyLab(id)
              : await db.deleteDoctor(id);

        if (!deleted) {
          return sendJson(res, 404, { error: 'Partner record not found.' });
        }
        return sendJson(res, 200, { ok: true, type: pType, deleted });
      }
    }

    if (action === 'orders') {
      if (req.method === 'GET') {
        const [orders, consultations] = await Promise.all([
          db.listOrders(),
          db.listConsultations()
        ]);
        return sendJson(res, 200, { orders, consultations });
      }

      if (req.method === 'PATCH') {
        const id = sanitizeText(body.id || '', 120);
        const status = sanitizeText(body.status || '', 40).toLowerCase();
        const targetType = String(body.targetType || 'order').trim().toLowerCase();

        if (!id || !status) {
          return sendJson(res, 400, { error: 'id and status are required.' });
        }

        if (targetType === 'consultation') {
          if (!VALID_CONSULT_STATUSES.has(status)) {
            return sendJson(res, 400, { error: 'Invalid consultation status.' });
          }
          const updated = await db.updateConsultationStatus(id, status);
          if (!updated) {
            return sendJson(res, 404, { error: 'Consultation not found.' });
          }
          return sendJson(res, 200, { ok: true, updated });
        }

        if (!VALID_ORDER_STATUSES.has(status)) {
          return sendJson(res, 400, { error: 'Invalid order status.' });
        }
        const updated = await db.updateOrderStatus(
          id,
          status,
          body.notes !== undefined ? sanitizeText(body.notes, 400) : undefined
        );
        if (!updated) {
          return sendJson(res, 404, { error: 'Order not found.' });
        }
        return sendJson(res, 200, { ok: true, updated });
      }
    }

    return sendJson(res, 400, { error: `Unknown admin action: ${action}` });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Admin request failed.'
    });
  }
};
