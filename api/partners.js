'use strict';

const db = require('../lib/db');
const { applyCors, parseQuery, sanitizeText, sendJson } = require('../lib/http');

const PINCODE_RX = /\b([1-9]\d{5})\b/;

function parseFiniteCoord(val, min, max) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Number(num.toFixed(6));
}

function safeDecodeHeader(val) {
  const raw = String(val || '').trim();
  if (!raw) return '';
  try {
    return sanitizeText(decodeURIComponent(raw), 100);
  } catch (_) {
    return sanitizeText(raw, 100);
  }
}

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 4500) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller ? controller.signal : undefined
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch (_) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function reverseGeocodeCoords(lat, lng) {
  // 1. OpenStreetMap Nominatim (server-side with compliant User-Agent)
  const nom = await fetchJsonWithTimeout(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1`,
    {
      Accept: 'application/json',
      'User-Agent': 'ArogyaMitra-PWA/2.0 (https://arogyamitraai.vercel.app)'
    },
    4500
  );
  if (nom && nom.address) {
    const addr = nom.address;
    const area = sanitizeText(addr.suburb || addr.neighbourhood || addr.road || addr.quarter || '', 80);
    const city = sanitizeText(
      addr.city || addr.town || addr.village || addr.state_district || addr.county || '',
      80
    );
    const state = sanitizeText(addr.state || '', 60);
    const pinMatch = String(addr.postcode || '').replace(/\D/g, '');
    const pincode = pinMatch.length >= 6 ? pinMatch.slice(0, 6) : '';
    const formatted = [area, city || state, pincode].filter(Boolean).join(', ').slice(0, 160);
    if (formatted) {
      return { ok: true, lat, lng, area, city, state, pincode, formatted, source: 'nominatim' };
    }
  }

  // 2. Fallback: BigDataCloud client reverse geocoder
  const bdc = await fetchJsonWithTimeout(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`,
    { Accept: 'application/json' },
    4500
  );
  if (bdc && typeof bdc === 'object') {
    const area = sanitizeText(bdc.locality || '', 80);
    const city = sanitizeText(bdc.city || bdc.locality || '', 80);
    const state = sanitizeText(bdc.principalSubdivision || '', 60);
    const rawPin = String(bdc.postcode || '');
    const m = rawPin.match(PINCODE_RX);
    const pincode = m ? m[1] : rawPin.replace(/\D/g, '').slice(0, 6);
    const formatted = [area !== city ? area : '', city || state, pincode].filter(Boolean).join(', ').slice(0, 160);
    if (formatted) {
      return { ok: true, lat, lng, area, city, state, pincode, formatted, source: 'bigdatacloud' };
    }
  }

  return {
    ok: false,
    lat,
    lng,
    area: '',
    city: '',
    state: '',
    pincode: '',
    formatted: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    source: 'coords-only'
  };
}

function readVercelGeoHeaders(req) {
  const h = (req && req.headers) || {};
  const city = safeDecodeHeader(h['x-vercel-ip-city']);
  const state = safeDecodeHeader(h['x-vercel-ip-country-region']);
  const rawPin = safeDecodeHeader(h['x-vercel-ip-postal-code']).replace(/\D/g, '');
  const pincode = rawPin.length === 6 ? rawPin : '';
  const lat = parseFiniteCoord(h['x-vercel-ip-latitude'], -90, 90);
  const lng = parseFiniteCoord(h['x-vercel-ip-longitude'], -180, 180);
  return { city, state, pincode, lat, lng };
}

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
  const action = String(query.action || '').trim().toLowerCase();

  if (action === 'reverse-geocode') {
    const lat = parseFiniteCoord(query.lat, -90, 90);
    const lng = parseFiniteCoord(query.lng !== undefined ? query.lng : query.lon, -180, 180);
    if (lat === null || lng === null) {
      return sendJson(res, 400, { ok: false, error: 'Valid lat and lng coordinates are required.' });
    }
    const geo = await reverseGeocodeCoords(lat, lng);
    return sendJson(res, 200, geo);
  }

  if (action === 'locate') {
    const ipGeo = readVercelGeoHeaders(req);
    if (!ipGeo.city && (ipGeo.lat === null || ipGeo.lng === null)) {
      return sendJson(res, 200, {
        ok: false,
        approx: true,
        reason: 'unavailable',
        message: 'Network location headers unavailable on this host.'
      });
    }
    let enriched = {
      area: '',
      city: ipGeo.city,
      state: ipGeo.state,
      pincode: ipGeo.pincode,
      formatted: [ipGeo.city, ipGeo.state, ipGeo.pincode].filter(Boolean).join(', ').slice(0, 160),
      source: 'vercel-geo'
    };
    if ((!enriched.pincode || !enriched.city) && ipGeo.lat !== null && ipGeo.lng !== null) {
      const rev = await reverseGeocodeCoords(ipGeo.lat, ipGeo.lng);
      if (rev.ok) {
        enriched = {
          area: rev.area || enriched.area,
          city: rev.city || enriched.city,
          state: rev.state || enriched.state,
          pincode: rev.pincode || enriched.pincode,
          formatted: rev.formatted || enriched.formatted,
          source: `vercel-geo+${rev.source}`
        };
      }
    }
    return sendJson(res, 200, {
      ok: true,
      approx: true,
      lat: ipGeo.lat,
      lng: ipGeo.lng,
      area: enriched.area,
      city: enriched.city,
      state: enriched.state,
      pincode: enriched.pincode,
      formatted: enriched.formatted || (ipGeo.lat !== null && ipGeo.lng !== null ? `${ipGeo.lat.toFixed(4)}, ${ipGeo.lng.toFixed(4)}` : ''),
      source: enriched.source
    });
  }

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
