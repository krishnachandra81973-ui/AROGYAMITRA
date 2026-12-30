'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const cryptoUtil = require('../lib/crypto');
const govtDataset = require('../lib/govt-dataset');
const learning = require('../lib/learning');
const medicineMatcher = require('../lib/medicine-matcher');
const { recordAudit } = require('../lib/audit');
const {
  applyCors,
  parseQuery,
  readJsonBody,
  sanitizeText,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 128 * 1024;
const scanConfirmLocks = new Map();

async function withScanLock(scanId, fn) {
  const prev = scanConfirmLocks.get(scanId) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => current);
  scanConfirmLocks.set(scanId, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (scanConfirmLocks.get(scanId) === tail) {
      scanConfirmLocks.delete(scanId);
    }
  }
}

function attachReadability(scan) {
  const readCount = Number(scan.read_count || 0);
  const totalCount = Number(scan.total_count || 0);
  const readabilityPct = Number(scan.readability_pct || 0);
  return {
    ...scan,
    readability: {
      readCount,
      totalCount,
      readabilityPct,
      readabilityLabel: `${readCount} of ${totalCount} = ${readabilityPct}%`
    }
  };
}

function inferRetentionFromPharmacist(medicines = [], current = 'standard') {
  let cls = current || 'standard';
  for (const m of Array.isArray(medicines) ? medicines : []) {
    const sc = String((m && m.schedule_class) || '').trim().toUpperCase();
    if (sc === 'X') return 'schedule_x';
    if (sc === 'H1') cls = 'schedule_h1';
  }
  return cls;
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
  if (req.method === 'POST' || req.method === 'PATCH') {
    try {
      body = await readJsonBody(req, MAX_BODY_BYTES);
    } catch (err) {
      return sendJson(res, Number(err && err.statusCode) || 400, {
        error: (err && err.message) || 'Invalid JSON body.'
      });
    }
  }

  const action = String(query.action || (body && body.action) || 'queue').trim().toLowerCase();

  try {
    if (action === 'login') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }

      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      // 1. Per-shop pharmacist account login (email + password verified with scrypt)
      if (email || password) {
        if (!email || !password) {
          return sendJson(res, 400, { error: 'Both email and password are required.' });
        }
        const account = await db.findStoreAccountByEmail(email);
        if (!account || account.active === false) {
          return sendJson(res, 401, { error: 'Invalid pharmacist email or password.' });
        }
        if (!cryptoUtil.verifyPassword(password, account.password_hash)) {
          await recordAudit(req, {
            actorEmail: email,
            actorRole: 'partner_store',
            action: 'pharmacist_login_failed',
            entityType: 'store_account',
            entityId: account.id
          });
          return sendJson(res, 401, { error: 'Invalid pharmacist email or password.' });
        }
        await db.updateStoreAccount(account.id, { last_login_at: new Date().toISOString() });
        const session = auth.issueStoreSession(res, req, {
          store_id: account.store_id,
          account_id: account.id,
          email: account.email,
          pharmacist_name: account.pharmacist_name,
          reg_no: account.reg_no
        });
        await recordAudit(req, {
          actorEmail: account.email,
          actorRole: 'partner_store',
          actorId: account.id,
          action: 'pharmacist_login',
          entityType: 'store_account',
          entityId: account.id,
          metadata: { storeId: account.store_id }
        });
        return sendJson(res, 200, {
          ok: true,
          authenticated: true,
          role: 'partner_store',
          loginMethod: 'account',
          token: session.token,
          storeId: account.store_id,
          email: account.email,
          pharmacistName: account.pharmacist_name,
          regNo: account.reg_no
        });
      }

      // 2. Legacy shared PARTNER_STORE_ACCESS_KEY login (backward compatibility)
      const configured = String(process.env.PARTNER_STORE_ACCESS_KEY || '').trim();
      if (!configured) {
        return sendJson(res, 503, {
          error: 'Partner store key login is not configured. Sign in with pharmacist email and password.'
        });
      }
      const accessKey = String(body.accessKey || '').trim();
      if (!auth.verifyAccessKey(accessKey, configured)) {
        return sendJson(res, 401, { error: 'Invalid Partner Medical Store access key.' });
      }

      const storeId = sanitizeText(body.storeId || '', 120) || null;
      if (storeId) {
        const store = await db.getMedicalStoreById(storeId);
        if (!store) {
          return sendJson(res, 404, { error: 'Selected medical store was not found.' });
        }
      }

      const session = auth.issueStoreSession(res, req, storeId);
      await recordAudit(req, {
        actorEmail: 'partner-store-key',
        actorRole: 'partner_store',
        actorId: storeId,
        action: 'store_key_login',
        entityType: 'medical_store',
        entityId: storeId || ''
      });
      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
        role: 'partner_store',
        loginMethod: 'access_key',
        token: session.token,
        storeId
      });
    }

    if (action === 'session') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const session = auth.getStoreSession(req);
      return sendJson(res, 200, {
        authenticated: Boolean(session),
        role: session ? session.role : null,
        storeId: session ? session.storeId : null,
        email: session ? session.email : null,
        pharmacistName: session ? session.pharmacistName : null,
        regNo: session ? session.regNo : null
      });
    }

    if (action === 'logout') {
      auth.clearSessionCookie(res, req, auth.STORE_COOKIE);
      return sendJson(res, 200, { ok: true, authenticated: false });
    }

    if (action === 'inventory') {
      const storeSession = auth.requireStoreSession(req);
      const requestedStoreId = sanitizeText(query.storeId || body.storeId || '', 120);

      let targetStoreId;
      if (storeSession.role !== 'admin' && storeSession.storeId) {
        if (requestedStoreId && requestedStoreId !== storeSession.storeId) {
          return sendJson(res, 403, {
            error: 'Forbidden: cannot view or edit inventory for another medical store.'
          });
        }
        targetStoreId = storeSession.storeId;
      } else {
        targetStoreId = requestedStoreId || storeSession.storeId || '';
      }

      if (!targetStoreId) {
        return sendJson(res, 400, { error: 'storeId is required to access store inventory.' });
      }

      if (req.method === 'GET') {
        const items = await db.listStoreInventory(targetStoreId, {
          search: query.search ? sanitizeText(query.search, 120) : undefined,
          inStockOnly: query.inStockOnly === 'true' || query.inStockOnly === '1'
        });
        return sendJson(res, 200, { ok: true, storeId: targetStoreId, inventory: items });
      }

      if (req.method === 'POST' || req.method === 'PATCH') {
        const rawList = Array.isArray(body.items) ? body.items : [body];
        if (rawList.length === 0 || rawList.length > 100) {
          return sendJson(res, 400, { error: 'Provide between 1 and 100 inventory items.' });
        }
        const saved = [];
        for (const item of rawList) {
          if (!item || typeof item !== 'object') continue;
          const drugCode = sanitizeText(item.drug_code || item.drugCode || '', 80);
          if (!drugCode) {
            return sendJson(res, 400, { error: 'Each inventory item requires drug_code.' });
          }

          const payload = { drug_code: drugCode };
          if (item.medicine_name !== undefined || item.medicineName !== undefined) {
            payload.medicine_name = sanitizeText(item.medicine_name || item.medicineName || '', 180);
          }
          if (item.brand_name !== undefined || item.brandName !== undefined) {
            payload.brand_name = sanitizeText(item.brand_name || item.brandName || '', 120);
          }
          if (item.salt_normalized !== undefined || item.salt !== undefined) {
            payload.salt_normalized = medicineMatcher.normalizeSalt(item.salt_normalized || item.salt || '');
          }
          if (item.strength_normalized !== undefined || item.strength !== undefined) {
            payload.strength_normalized = medicineMatcher.normalizeStrength(item.strength_normalized || item.strength || '');
          }
          if (item.form_normalized !== undefined || item.form !== undefined) {
            payload.form_normalized = medicineMatcher.normalizeForm(item.form_normalized || item.form || '');
          }
          if (item.release_type !== undefined || item.releaseType !== undefined) {
            payload.release_type = String(item.release_type || item.releaseType || 'ir').trim().toLowerCase();
          }
          if (item.pack_size !== undefined || item.packSize !== undefined) {
            payload.pack_size = sanitizeText(item.pack_size || item.packSize || '', 80);
          }
          if (item.mrp !== undefined) {
            const mrp = Number(item.mrp);
            if (!Number.isFinite(mrp) || mrp < 0) {
              return sendJson(res, 400, { error: 'mrp must be a valid non-negative number.' });
            }
            payload.mrp = mrp;
          }
          if (item.store_price !== undefined || item.storePrice !== undefined) {
            const price = Number(item.store_price !== undefined ? item.store_price : item.storePrice);
            if (!Number.isFinite(price) || price < 0) {
              return sendJson(res, 400, { error: 'store_price must be a valid non-negative number.' });
            }
            payload.store_price = price;
          }
          if (item.stock_qty !== undefined || item.stockQty !== undefined) {
            const qty = Number(item.stock_qty !== undefined ? item.stock_qty : item.stockQty);
            if (!Number.isInteger(qty) || qty < 0) {
              return sendJson(res, 400, { error: 'stock_qty must be a non-negative integer.' });
            }
            payload.stock_qty = qty;
          }
          if (item.in_stock !== undefined || item.inStock !== undefined) {
            payload.in_stock = Boolean(item.in_stock !== undefined ? item.in_stock : item.inStock);
          }
          if (item.schedule_class !== undefined || item.scheduleClass !== undefined) {
            const sc = String(item.schedule_class || item.scheduleClass || 'OTC').trim().toUpperCase();
            if (!['OTC', 'H', 'H1', 'X'].includes(sc)) {
              return sendJson(res, 400, { error: 'schedule_class must be OTC, H, H1, or X.' });
            }
            payload.schedule_class = sc;
          }

          saved.push(await db.upsertStoreInventory(targetStoreId, payload));
        }

        await recordAudit(req, {
          actorEmail: storeSession.email || 'partner-store',
          actorRole: storeSession.role,
          actorId: storeSession.accountId || targetStoreId,
          action: 'store_inventory_updated',
          entityType: 'store_inventory',
          entityId: targetStoreId,
          metadata: { updatedCount: saved.length, drugCodes: saved.map((i) => i.drug_code) }
        });

        return sendJson(res, 200, { ok: true, storeId: targetStoreId, updated: saved });
      }

      res.setHeader('Allow', 'GET, POST, PATCH');
      return sendJson(res, 405, { error: 'Method not allowed.' });
    }

    if (action === 'queue') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const storeSession = auth.requireStoreSession(req);
      const requestedStoreId = sanitizeText(query.storeId || '', 120);

      let filterStoreId;
      if (storeSession.role !== 'admin' && storeSession.storeId) {
        if (requestedStoreId && requestedStoreId !== storeSession.storeId) {
          return sendJson(res, 403, {
            error: 'Forbidden: cannot access prescription queue for another medical store.'
          });
        }
        filterStoreId = storeSession.storeId;
      } else {
        filterStoreId = requestedStoreId || undefined;
      }

      const [routed, awaitingApproval, approved, legacyConfirmed, stores, allConfirmations] =
        await Promise.all([
          db.listPrescriptionScans({
            status: 'routed_to_store',
            assignedStoreId: filterStoreId
          }),
          db.listPrescriptionScans({
            status: 'awaiting_admin_approval',
            assignedStoreId: filterStoreId
          }),
          db.listPrescriptionScans({
            status: 'approved',
            assignedStoreId: filterStoreId
          }),
          db.listPrescriptionScans({
            status: 'store_confirmed',
            assignedStoreId: filterStoreId
          }),
          db.listMedicalStores({ activeOnly: true }),
          db.listStoreConfirmations()
        ]);

      const confirmed = [...approved, ...legacyConfirmed];
      const allowedScanIds = new Set([
        ...routed.map((s) => s.id),
        ...awaitingApproval.map((s) => s.id),
        ...confirmed.map((s) => s.id)
      ]);
      const confirmations = filterStoreId
        ? allConfirmations.filter(
            (c) => c.store_id === filterStoreId || allowedScanIds.has(c.scan_id)
          )
        : allConfirmations;

      return sendJson(res, 200, {
        queue: routed.map(attachReadability),
        awaitingApproval: awaitingApproval.map(attachReadability),
        confirmedHistory: confirmed.map(attachReadability),
        stores,
        confirmations
      });
    }

    if (action === 'confirm') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const storeSession = auth.requireStoreSession(req);
      const scanId = sanitizeText(body.scanId || '', 120);
      if (!scanId) {
        return sendJson(res, 400, { error: 'scanId is required.' });
      }

      const requestRetake =
        body.requestRetake === true ||
        String(body.decision || '').trim().toLowerCase() === 'blurry_retake';

      if (
        !requestRetake &&
        (!Array.isArray(body.confirmedMedicines) || body.confirmedMedicines.length === 0)
      ) {
        return sendJson(res, 400, {
          error: 'confirmedMedicines array with at least one medicine is required.'
        });
      }

      const requestedBodyStoreId = sanitizeText(body.storeId || '', 120);
      if (
        storeSession.role !== 'admin' &&
        storeSession.storeId &&
        requestedBodyStoreId &&
        requestedBodyStoreId !== storeSession.storeId
      ) {
        return sendJson(res, 403, {
          error: 'Forbidden: storeId does not match your authenticated medical store session.'
        });
      }

      const outcome = await withScanLock(scanId, async () => {
        const scan = await db.getPrescriptionScanById(scanId);
        if (!scan) {
          return { status: 404, payload: { error: 'Prescription scan not found.' } };
        }

        if (
          scan.status === 'awaiting_admin_approval' ||
          scan.status === 'approved' ||
          scan.status === 'store_confirmed'
        ) {
          return {
            status: 409,
            payload: { error: 'This prescription scan has already been verified by a pharmacist.' }
          };
        }

        if (storeSession.role !== 'admin') {
          if (scan.status !== 'routed_to_store') {
            return {
              status: 403,
              payload: {
                error: 'Forbidden: prescription must be routed to a medical store by Admin before pharmacist review.'
              }
            };
          }
          if (storeSession.storeId && scan.assigned_store_id !== storeSession.storeId) {
            return {
              status: 403,
              payload: {
                error: 'Forbidden: this prescription is routed to a different medical store.'
              }
            };
          }
          if (
            requestedBodyStoreId &&
            scan.assigned_store_id &&
            requestedBodyStoreId !== scan.assigned_store_id
          ) {
            return {
              status: 403,
              payload: {
                error: 'Forbidden: this prescription is assigned to a different medical store.'
              }
            };
          }
        }

        const effectiveStoreId =
          storeSession.role !== 'admin' && storeSession.storeId
            ? storeSession.storeId
            : requestedBodyStoreId || storeSession.storeId || scan.assigned_store_id || null;

        let storeRecord = null;
        if (effectiveStoreId) {
          storeRecord = await db.getMedicalStoreById(effectiveStoreId);
          if (!storeRecord) {
            return { status: 404, payload: { error: 'Partner medical store not found.' } };
          }
        }

        const nowIso = new Date().toISOString();

        // Pharmacist retake request — flags for Admin, DOES NOT notify patient directly!
        if (requestRetake) {
          const retakeReason = sanitizeText(
            body.notes || body.reason || 'Image too blurry to verify safely.',
            400
          );
          const updatedScan = await db.updatePrescriptionScan(scan.id, {
            status: 'blurry_retake',
            is_blurry: true,
            pharmacist_submitted_at: nowIso,
            admin_notes: `PHARMACIST_REQUESTED_RETAKE: ${retakeReason}`
          });
          await recordAudit(req, {
            actorEmail: storeSession.email || 'partner-store',
            actorRole: storeSession.role,
            actorId: storeSession.accountId || effectiveStoreId,
            action: 'pharmacist_requested_retake',
            entityType: 'prescription_scan',
            entityId: scan.id,
            metadata: { storeId: effectiveStoreId, reason: retakeReason }
          });
          return {
            status: 200,
            payload: {
              ok: true,
              status: 'blurry_retake',
              message: 'Retake request flagged for Admin review. Patient has not been notified yet.',
              scan: attachReadability(updatedScan)
            }
          };
        }

        const normalizedConfirmed = body.confirmedMedicines
          .filter((m) => m && typeof m === 'object')
          .map((m) => {
            const catalogEntry = m.catalogId
              ? govtDataset.getMedicineById(m.catalogId)
              : govtDataset.matchMedicine(
                  `${m.name || m.brandName || m.brand_name || ''} ${m.salt || m.chemicalSalt || m.chemical_salt || ''}`.trim()
                ).matched;

            const name = sanitizeText(
              m.name || m.brandName || m.brand_name || (catalogEntry && catalogEntry.brand_name) || '',
              120
            );
            const chemicalSalt = sanitizeText(
              m.salt ||
                m.chemicalSalt ||
                m.chemical_salt ||
                (catalogEntry && catalogEntry.chemical_salt) ||
                '',
              180
            );
            const strength = sanitizeText(
              m.strength || (catalogEntry && catalogEntry.strength) || '',
              60
            );
            const form = medicineMatcher.normalizeForm(
              m.form || (catalogEntry && catalogEntry.form) || ''
            );
            const releaseType =
              String(m.release_type || m.releaseType || '').trim().toLowerCase() ||
              medicineMatcher.extractReleaseType(`${name} ${chemicalSalt} ${strength}`);
            const dosage = sanitizeText(m.dosage || m.dosageFrequency || m.notes || '', 180);
            const duration = sanitizeText(m.duration || '', 80);

            const rawLineStatus = String(m.status || 'confirmed').trim().toLowerCase();
            const lineStatus = ['confirmed', 'unreadable', 'out_of_stock'].includes(rawLineStatus)
              ? rawLineStatus
              : m.outOfStock === true || m.in_stock === false
                ? 'out_of_stock'
                : 'confirmed';

            const scheduleClass = (() => {
              const explicit = String(m.schedule_class || m.scheduleClass || '').trim().toUpperCase();
              if (['OTC', 'H', 'H1', 'X'].includes(explicit)) return explicit;
              if (catalogEntry && catalogEntry.rx_required === false) return 'OTC';
              if (catalogEntry && catalogEntry.rx_required === true) return 'H';
              return 'H';
            })();

            const substituteApproved = Boolean(m.substituteApproved || m.substitute_approved);

            return {
              catalogId: (catalogEntry && catalogEntry.id) || m.catalogId || null,
              catalogCode: (catalogEntry && catalogEntry.catalog_code) || null,
              matched_drug_code:
                sanitizeText(m.matched_drug_code || m.drug_code || '', 60) ||
                (catalogEntry && (catalogEntry.pmbjp_code || catalogEntry.catalog_code)) ||
                null,
              name,
              brandName: name,
              salt: chemicalSalt,
              chemicalSalt,
              strength,
              form,
              release_type: releaseType,
              dosage,
              duration,
              status: lineStatus,
              in_stock: lineStatus !== 'out_of_stock',
              schedule_class: scheduleClass,
              janAushadhiRate: catalogEntry ? Number(catalogEntry.jan_aushadhi_rate) : null,
              brandedMrp: catalogEntry ? Number(catalogEntry.branded_mrp) : null,
              substituteApproved,
              approvedSubstitute:
                substituteApproved && m.approvedSubstitute && typeof m.approvedSubstitute === 'object'
                  ? {
                      drug_code: sanitizeText(m.approvedSubstitute.drug_code || '', 60),
                      medicine_name: sanitizeText(m.approvedSubstitute.medicine_name || '', 160),
                      brand_name: sanitizeText(m.approvedSubstitute.brand_name || '', 120),
                      store_price: Number(m.approvedSubstitute.store_price || 0)
                    }
                  : null,
              doctorConsultNote: sanitizeText(
                m.doctorConsultNote ||
                  (substituteApproved ? medicineMatcher.DOCTOR_CONSULT_NOTE : ''),
                280
              ),
              notes: sanitizeText(m.notes || '', 240)
            };
          })
          .filter((m) => m.name || m.chemicalSalt || m.status === 'unreadable');

        if (normalizedConfirmed.length === 0) {
          return {
            status: 400,
            payload: { error: 'At least one valid medicine row or unreadable marker is required.' }
          };
        }

        const confirmedBy = sanitizeText(
          body.confirmedBy ||
            storeSession.pharmacistName ||
            (storeRecord && storeRecord.name) ||
            'Partner Medical Store Pharmacist',
          120
        );
        const notes = sanitizeText(body.notes || '', 400);

        const aiRows =
          Array.isArray(scan.ai_raw_medicines) && scan.ai_raw_medicines.length > 0
            ? scan.ai_raw_medicines
            : Array.isArray(scan.extracted_medicines)
              ? scan.extracted_medicines
              : [];
        const diff = learning.diffPredictions(aiRows, normalizedConfirmed);
        const retentionClass = inferRetentionFromPharmacist(normalizedConfirmed, scan.retention_class);
        const retentionUntil =
          retentionClass === 'schedule_x'
            ? scan.retention_until || new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000).toISOString()
            : scan.retention_until || null;

        const confirmation = await db.createStoreConfirmation({
          scan_id: scan.id,
          store_id: effectiveStoreId,
          confirmed_by: confirmedBy,
          confirmed_medicines: normalizedConfirmed,
          notes,
          confidence_pct: 100
        });

        // CRITICAL STEP 6 GATE: Status becomes 'awaiting_admin_approval'.
        // DOES NOT notify patient and DOES NOT set 'approved'!
        const updatedScan = await db.updatePrescriptionScan(scan.id, {
          status: 'awaiting_admin_approval',
          assigned_store_id: effectiveStoreId || scan.assigned_store_id,
          pharmacist_medicines: normalizedConfirmed,
          pharmacist_submitted_at: nowIso,
          retention_class: retentionClass,
          retention_until: retentionUntil
        });

        const rawTokens = [
          ...aiRows.map((em) => `${em.rawText || ''} ${em.name || em.brandName || ''} ${em.salt || em.genericSalt || ''}`),
          ...normalizedConfirmed.map((cm) => `${cm.brandName} ${cm.chemicalSalt}`)
        ]
          .join(' ')
          .trim();

        // De-identified learning-loop row (ZERO patient PII!)
        const feedback = await db.createScannerFeedback({
          scan_id: scan.id,
          image_hash: scan.image_hash || '',
          raw_tokens: rawTokens,
          predicted_medicines: learning.stripPiiDeep(aiRows),
          confirmed_medicines: learning.stripPiiDeep(normalizedConfirmed),
          salt_mappings: normalizedConfirmed.map((cm) => ({
            brandName: cm.brandName,
            chemicalSalt: cm.chemicalSalt,
            catalogId: cm.catalogId,
            drugCode: cm.matched_drug_code
          })),
          accuracy_pct: diff.accuracyPct,
          field_metrics: diff.fieldMetrics,
          is_exact_match: diff.exactMatch,
          model_version: scan.ocr_mode || 'unknown',
          pharmacist_id: String(storeSession.accountId || storeSession.email || effectiveStoreId || 'pharmacist'),
          deidentified: true
        });

        await recordAudit(req, {
          actorEmail: storeSession.email || 'partner-store',
          actorRole: storeSession.role,
          actorId: storeSession.accountId || effectiveStoreId,
          action: 'pharmacist_submitted_review',
          entityType: 'prescription_scan',
          entityId: scan.id,
          metadata: {
            storeId: effectiveStoreId,
            status: 'awaiting_admin_approval',
            realAccuracyPct: diff.accuracyPct,
            exactMatch: diff.exactMatch,
            medicineCount: normalizedConfirmed.length
          }
        });

        return {
          status: 200,
          payload: {
            ok: true,
            status: 'awaiting_admin_approval',
            message:
              'Pharmacist verification submitted to Admin for final approval. Nothing has been sent to the patient yet.',
            confirmation,
            scan: attachReadability(updatedScan),
            feedback,
            diff
          }
        };
      });

      return sendJson(res, outcome.status, outcome.payload);
    }

    return sendJson(res, 400, { error: `Unknown store action: ${action}` });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Partner store request failed.'
    });
  }
};
