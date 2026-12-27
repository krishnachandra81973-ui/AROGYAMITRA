'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const govtDataset = require('../lib/govt-dataset');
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
      const configured = String(process.env.PARTNER_STORE_ACCESS_KEY || '').trim();
      if (!configured) {
        return sendJson(res, 503, {
          error: 'Partner medical store portal is not configured (PARTNER_STORE_ACCESS_KEY unset).'
        });
      }
      const accessKey = String(body.accessKey || '').trim();
      if (!auth.verifyAccessKey(accessKey, configured)) {
        return sendJson(res, 401, { error: 'Invalid Partner Medical Store access key.' });
      }

      let storeId = sanitizeText(body.storeId || '', 120) || null;
      if (storeId) {
        const store = await db.getMedicalStoreById(storeId);
        if (!store) {
          return sendJson(res, 404, { error: 'Selected medical store was not found.' });
        }
      }

      const session = auth.issueStoreSession(res, req, storeId);
      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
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
        storeId: session ? session.storeId : null
      });
    }

    if (action === 'logout') {
      auth.clearSessionCookie(res, req, auth.STORE_COOKIE);
      return sendJson(res, 200, { ok: true, authenticated: false });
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

      const [routed, confirmed, stores, allConfirmations] = await Promise.all([
        db.listPrescriptionScans({
          status: 'routed_to_store',
          assignedStoreId: filterStoreId
        }),
        db.listPrescriptionScans({
          status: 'store_confirmed',
          assignedStoreId: filterStoreId
        }),
        db.listMedicalStores({ activeOnly: true }),
        db.listStoreConfirmations()
      ]);

      const allowedScanIds = new Set([
        ...routed.map((s) => s.id),
        ...confirmed.map((s) => s.id)
      ]);
      const confirmations = filterStoreId
        ? allConfirmations.filter(
            (c) => c.store_id === filterStoreId || allowedScanIds.has(c.scan_id)
          )
        : allConfirmations;

      return sendJson(res, 200, {
        queue: routed,
        confirmedHistory: confirmed,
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

      if (!Array.isArray(body.confirmedMedicines) || body.confirmedMedicines.length === 0) {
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

        if (scan.status === 'store_confirmed') {
          return {
            status: 409,
            payload: { error: 'This prescription scan has already been confirmed.' }
          };
        }

        if (storeSession.role !== 'admin') {
          if (scan.status !== 'routed_to_store') {
            return {
              status: 403,
              payload: {
                error: 'Forbidden: prescription must be routed to a medical store by Admin before confirmation.'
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

        const normalizedConfirmed = body.confirmedMedicines
          .filter((m) => m && typeof m === 'object')
          .map((m) => {
            const catalogEntry = m.catalogId
              ? govtDataset.getMedicineById(m.catalogId)
              : govtDataset.matchMedicine(
                  `${m.brandName || m.brand_name || ''} ${m.chemicalSalt || m.chemical_salt || m.salt || ''}`.trim()
                ).matched;

            const brandName = sanitizeText(
              m.brandName || m.brand_name || (catalogEntry && catalogEntry.brand_name) || '',
              120
            );
            const chemicalSalt = sanitizeText(
              m.chemicalSalt ||
                m.chemical_salt ||
                m.salt ||
                (catalogEntry && catalogEntry.chemical_salt) ||
                '',
              180
            );
            const strength = sanitizeText(
              m.strength || (catalogEntry && catalogEntry.strength) || '',
              60
            );

            return {
              catalogId: (catalogEntry && catalogEntry.id) || m.catalogId || null,
              catalogCode: (catalogEntry && catalogEntry.catalog_code) || null,
              brandName,
              chemicalSalt,
              strength,
              janAushadhiRate: catalogEntry ? Number(catalogEntry.jan_aushadhi_rate) : null,
              brandedMrp: catalogEntry ? Number(catalogEntry.branded_mrp) : null,
              notes: sanitizeText(m.notes || '', 240)
            };
          })
          .filter((m) => m.brandName || m.chemicalSalt);

        if (normalizedConfirmed.length === 0) {
          return {
            status: 400,
            payload: { error: 'At least one valid medicine name or chemical salt is required.' }
          };
        }

        const confirmedBy = sanitizeText(
          body.confirmedBy || (storeRecord && storeRecord.name) || 'Partner Medical Store Pharmacist',
          120
        );
        const notes = sanitizeText(body.notes || '', 400);
        const nowIso = new Date().toISOString();

        const confirmation = await db.createStoreConfirmation({
          scan_id: scan.id,
          store_id: effectiveStoreId,
          confirmed_by: confirmedBy,
          confirmed_medicines: normalizedConfirmed,
          notes,
          confidence_pct: 100
        });

        const updatedScan = await db.updatePrescriptionScan(scan.id, {
          status: 'store_confirmed',
          assigned_store_id: effectiveStoreId || scan.assigned_store_id,
          overall_confidence_pct: 100,
          confirmed_at: nowIso
        });

        const rawTokens = [
          ...(Array.isArray(scan.extracted_medicines)
            ? scan.extracted_medicines.map(
                (em) => `${em.rawText || ''} ${em.brandName || ''} ${em.genericSalt || ''}`
              )
            : []),
          ...normalizedConfirmed.map((cm) => `${cm.brandName} ${cm.chemicalSalt}`)
        ]
          .join(' ')
          .trim();

        const feedback = await db.createScannerFeedback({
          scan_id: scan.id,
          image_hash: scan.image_hash || '',
          raw_tokens: rawTokens,
          predicted_medicines: Array.isArray(scan.extracted_medicines)
            ? scan.extracted_medicines
            : [],
          confirmed_medicines: normalizedConfirmed,
          salt_mappings: normalizedConfirmed.map((cm) => ({
            brandName: cm.brandName,
            chemicalSalt: cm.chemicalSalt,
            catalogId: cm.catalogId
          }))
        });

        const summaryMeds = normalizedConfirmed
          .map((cm) => (cm.chemicalSalt ? `${cm.brandName} (${cm.chemicalSalt})` : cm.brandName))
          .join(', ');
        const storeLabel = (storeRecord && storeRecord.name) || confirmedBy;

        const notification = await db.createNotification({
          user_id: scan.user_id,
          user_email: scan.user_email,
          type: 'prescription_confirmed',
          title: 'Prescription Verified 100% by Partner Medical Store',
          message: `${storeLabel} confirmed 100% match for your prescription: ${summaryMeds}. You can now place a Cash-on-Delivery home medicine order.`,
          metadata: {
            scanId: scan.id,
            storeId: effectiveStoreId,
            storeName: storeLabel,
            confidencePct: 100,
            confirmedMedicines: normalizedConfirmed
          }
        });

        return {
          status: 200,
          payload: {
            ok: true,
            confirmation,
            scan: updatedScan,
            feedback,
            notification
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
