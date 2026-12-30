'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const scanner = require('../lib/scanner');
const { recordAudit } = require('../lib/audit');
const { applyCors, parseQuery, readJsonBody, sendJson } = require('../lib/http');

const MAX_BODY_BYTES = 6 * 1024 * 1024;
const REQUIRED_CONSENTS = [
  'prescription_processing',
  'third_party_ai_processing',
  'location_routing'
];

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

  const query = parseQuery(req);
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

  const action = String(query.action || body.action || '').trim().toLowerCase();

  try {
    // CRITICAL SAFETY GATE: Authenticated patient session is strictly required (401 if anon).
    const session = auth.requirePatientSession(req);

    // Quality/blur check only (zero AI invocation, zero medicine names returned)
    if (action === 'check-quality') {
      const normalized = scanner.normalizeBase64Image(body.imageBase64, body.mimeType);
      if (normalized.error) {
        return sendJson(res, normalized.status, { error: normalized.error });
      }
      const quality = scanner.assessImageQuality({
        buffer: normalized.buffer,
        mimeType: normalized.mimeType,
        blurScore: body.blurScore
      });
      await recordAudit(req, {
        actorEmail: session.user.email,
        actorRole: 'patient',
        actorId: session.user.id,
        action: 'prescription_quality_check',
        entityType: 'prescription_scan',
        metadata: {
          isBlurry: quality.isBlurry,
          qualityScore: quality.qualityScore,
          issues: quality.issues
        }
      });
      return sendJson(res, 200, {
        ok: true,
        action: 'check-quality',
        isBlurry: quality.isBlurry,
        status: quality.isBlurry ? 'blurry_retake' : 'ready_to_submit',
        quality,
        retakeMessage: quality.retakeMessage,
        retakeMessageHi: quality.retakeMessageHi
      });
    }

    // CRITICAL SAFETY GATE: Active DPDP consents are strictly required before AI analysis (403 if missing).
    const hasConsents = await db.hasActiveRequiredConsents(session.user.email, REQUIRED_CONSENTS);
    if (!hasConsents) {
      const existing = await db.listUserConsents(session.user.email);
      const activeSet = new Set(
        existing
          .filter((c) => c.granted && !c.withdrawn_at)
          .map((c) => c.purpose)
      );
      const missingRequired = REQUIRED_CONSENTS.filter((p) => !activeSet.has(p));
      return sendJson(res, 403, {
        error:
          'Active DPDP consent is required before scanning a prescription (prescription processing, third-party AI disclosure, and location routing).',
        code: 'CONSENT_REQUIRED',
        missingRequired
      });
    }

    const result = await scanner.scanPrescription({
      imageBase64: body.imageBase64,
      mimeType: body.mimeType,
      rawTextHint: body.rawTextHint,
      conditionHint: body.conditionHint,
      sampleId: body.sampleId,
      blurScore: body.blurScore,
      lang: body.lang === 'hi' ? 'hi' : 'en'
    });

    const isBlurry = Boolean(result.quality && result.quality.isBlurry);

    await recordAudit(req, {
      actorEmail: session.user.email,
      actorRole: 'patient',
      actorId: session.user.id,
      action: 'prescription_scan_preview',
      entityType: 'prescription_scan',
      metadata: {
        isBlurry,
        aiTier: result.aiTier,
        aiProvider: result.aiProvider,
        ocrSource: result.ocrSource,
        hasContent: Boolean(result.isPrescription)
      }
    });

    // STRICT SAFETY GATE: Return ONLY non-clinical upload preview status & quality feedback.
    // ZERO raw AI medicine names, salts, strengths, dosages, or condition predictions are returned to the patient.
    return sendJson(res, 200, {
      ok: true,
      status: isBlurry ? 'blurry_retake' : 'pending_admin_review',
      isBlurry,
      quality: result.quality,
      imageHash: result.imageHash,
      aiTier: result.aiTier,
      aiProvider: result.aiProvider,
      aiModel: result.aiModel,
      hasContent: Boolean(result.isPrescription),
      requiresPharmacistVerification: true,
      requiresAdminApproval: true,
      retakeMessage: isBlurry && result.quality ? result.quality.retakeMessage : '',
      retakeMessageHi: isBlurry && result.quality ? result.quality.retakeMessageHi : '',
      message: isBlurry
        ? (result.quality && result.quality.retakeMessage) ||
          'This photo looks blurry. Please retake a clearer photo.'
        : 'Photo accepted for verification. Submit it via /api/prescriptions for Admin routing, licensed pharmacist verification, and final Admin approval. Medicine details are withheld until approved.'
    });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Prescription scan failed.'
    });
  }
};
