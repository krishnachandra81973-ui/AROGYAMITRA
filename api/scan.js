'use strict';

const scanner = require('../lib/scanner');
const { applyCors, readJsonBody, sendJson } = require('../lib/http');

const MAX_BODY_BYTES = 6 * 1024 * 1024;

module.exports = async function handler(req, res) {
  if (!applyCors(req, res)) {
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  let body;
  try {
    body = await readJsonBody(req, MAX_BODY_BYTES);
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 400, {
      error: (err && err.message) || 'Invalid JSON request body.'
    });
  }

  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, { error: 'Invalid JSON request body.' });
  }

  try {
    const result = await scanner.scanPrescription({
      imageBase64: body.imageBase64,
      mimeType: body.mimeType,
      rawTextHint: body.rawTextHint,
      conditionHint: body.conditionHint,
      sampleId: body.sampleId,
      lang: body.lang === 'hi' ? 'hi' : 'en'
    });
    return sendJson(res, 200, result);
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Prescription scan failed.'
    });
  }
};
