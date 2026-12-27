'use strict';

const db = require('../lib/db');
const { applyCors, parseQuery, sanitizeText, sendJson } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (!applyCors(req, res)) {
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
  }

  const query = parseQuery(req);
  const type = String(query.type || 'all').trim().toLowerCase();
  const city = sanitizeText(query.city || '', 80);
  const pincode = sanitizeText(query.pincode || '', 12);
  const area = sanitizeText(query.area || '', 80);
  const specialty = sanitizeText(query.specialty || '', 80);

  try {
    const locationOpts = { activeOnly: true, city, pincode, area };

    if (type === 'medical_store' || type === 'store' || type === 'stores') {
      const medical_stores = await db.listMedicalStores(locationOpts);
      return sendJson(res, 200, { type: 'medical_store', medical_stores, partners: medical_stores });
    }

    if (type === 'pathology_lab' || type === 'lab' || type === 'labs') {
      const pathology_labs = await db.listPathologyLabs(locationOpts);
      return sendJson(res, 200, { type: 'pathology_lab', pathology_labs, partners: pathology_labs });
    }

    if (type === 'doctor' || type === 'doctors') {
      const doctors = await db.listDoctors({ activeOnly: true, city, specialty });
      return sendJson(res, 200, { type: 'doctor', doctors, partners: doctors });
    }

    const [medical_stores, pathology_labs, doctors] = await Promise.all([
      db.listMedicalStores(locationOpts),
      db.listPathologyLabs(locationOpts),
      db.listDoctors({ activeOnly: true, city, specialty })
    ]);

    return sendJson(res, 200, {
      type: 'all',
      medical_stores,
      pathology_labs,
      doctors
    });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Failed to load partner listings.'
    });
  }
};
