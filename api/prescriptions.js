'use strict';

const crypto = require('node:crypto');
const auth = require('../lib/auth');
const db = require('../lib/db');
const scanner = require('../lib/scanner');
const {
  applyCors,
  parseQuery,
  readJsonBody,
  sanitizeText,
  sendBytes,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 6 * 1024 * 1024;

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
      if (adminSession) {
        authorized = true;
      } else if (storeSession) {
        const isRoutedOrConfirmed =
          scan.status === 'routed_to_store' || scan.status === 'store_confirmed';
        const storeMatches =
          !storeSession.storeId || scan.assigned_store_id === storeSession.storeId;
        if (isRoutedOrConfirmed && storeMatches) {
          authorized = true;
        }
      }
      if (!authorized && patientSession && scan.user_email === patientSession.user.email) {
        authorized = true;
      }

      if (!authorized) {
        return sendJson(res, 403, { error: 'Forbidden: you do not have access to this prescription image.' });
      }

      const file = await db.downloadPrescriptionImage(scan.image_path);
      return sendBytes(res, 200, file.buffer, file.contentType || 'image/jpeg', {
        'Cache-Control': 'private, no-store'
      });
    }

    if (req.method === 'GET') {
      const adminSession = auth.getAdminSession(req);
      if (adminSession) {
        const scans = await db.listPrescriptionScans();
        return sendJson(res, 200, { scans });
      }
      const session = auth.requirePatientSession(req);
      const scans = await db.listPrescriptionScans({ userEmail: session.user.email });
      return sendJson(res, 200, { scans });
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

      const normalized = scanner.normalizeBase64Image(body.imageBase64, body.mimeType);
      if (normalized.error) {
        return sendJson(res, normalized.status, { error: normalized.error });
      }

      let overallConfidencePct = null;
      if (body.overallConfidencePct !== undefined && body.overallConfidencePct !== null && body.overallConfidencePct !== '') {
        const parsedPct =
          typeof body.overallConfidencePct === 'boolean'
            ? NaN
            : Number(body.overallConfidencePct);
        if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
          return sendJson(res, 400, {
            error: 'overallConfidencePct must be a finite number between 0 and 100.'
          });
        }
        overallConfidencePct = Math.round(parsedPct);
      }

      const scanId = crypto.randomUUID();
      const uploaded = await db.uploadPrescriptionImage(
        scanId,
        normalized.buffer,
        normalized.mimeType
      );

      let extractedMedicines = Array.isArray(body.extractedMedicines)
        ? body.extractedMedicines
        : null;
      let conditionPredictions = Array.isArray(body.conditionPredictions)
        ? body.conditionPredictions
        : null;
      let detectedCondition = sanitizeText(body.detectedCondition || '', 180);
      let ocrMode = sanitizeText(body.ocrMode || '', 60);

      if (!extractedMedicines || !extractedMedicines.length) {
        const autoScan = await scanner.scanPrescription({
          imageBase64: body.imageBase64,
          mimeType: normalized.mimeType,
          rawTextHint: body.rawTextHint,
          conditionHint: body.conditionHint,
          sampleId: body.sampleId,
          lang: body.lang === 'hi' ? 'hi' : 'en'
        });
        extractedMedicines = autoScan.medicines || [];
        conditionPredictions = autoScan.conditionPredictions || [];
        if (!detectedCondition) detectedCondition = autoScan.detectedCondition || '';
        if (overallConfidencePct === null || Number.isNaN(overallConfidencePct)) {
          overallConfidencePct = autoScan.overallConfidencePct || 0;
        }
        if (!ocrMode) ocrMode = autoScan.ocrSource || 'govt-dataset-matcher';
      }

      const scan = await db.createPrescriptionScan({
        id: scanId,
        user_id: session.user.id,
        user_email: session.user.email,
        user_name: session.user.full_name,
        user_phone: session.user.phone,
        image_path: uploaded.path,
        image_url: uploaded.url,
        image_hash: normalized.imageHash,
        ocr_mode: ocrMode || 'govt-dataset-matcher',
        detected_condition: detectedCondition,
        extracted_medicines: extractedMedicines || [],
        condition_predictions: conditionPredictions || [],
        overall_confidence_pct: Number.isFinite(overallConfidencePct) ? overallConfidencePct : 0,
        status: 'pending_admin_routing'
      });

      return sendJson(res, 201, {
        ok: true,
        scan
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
