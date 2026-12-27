'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const {
  applyCors,
  parseQuery,
  readJsonBody,
  sanitizeText,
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
      return sendJson(res, 200, { prescriptions, stores });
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

      const updated = await db.updatePrescriptionScan(scanId, {
        status: 'routed_to_store',
        assigned_store_id: storeId,
        routed_at: new Date().toISOString()
      });

      return sendJson(res, 200, {
        ok: true,
        scan: updated,
        store
      });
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
            ? ['name', 'city', 'area', 'pincode', 'phone', 'license_no', 'is_jan_aushadhi', 'timings', 'active']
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
