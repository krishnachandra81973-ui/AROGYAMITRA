'use strict';

const crypto = require('node:crypto');
const auth = require('../lib/auth');
const db = require('../lib/db');
const cryptoUtil = require('../lib/crypto');
const { recordAudit } = require('../lib/audit');
const {
  applyCors,
  parseQuery,
  readJsonBody,
  sanitizeText,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 32 * 1024;
const CONSENT_VERSION = '2026-12-v1';

const CONSENT_PURPOSES = [
  {
    id: 'prescription_processing',
    required: true,
    label_en: 'Prescription OCR & Pharmacist Verification',
    label_hi: 'पर्चा स्कैन और फार्मासिस्ट सत्यापन',
    desc_en:
      'Allow ArogyaMitra to securely process your uploaded prescription photo, extract candidate medicines/salts, and share it with an assigned licensed pharmacist and admin reviewer.',
    desc_hi:
      'ArogyaMitra को आपके अपलोड किए गए पर्चे को सुरक्षित रूप से प्रोसेस करने, संभावित दवाइयाँ/साल्ट निकालने और सत्यापन हेतु निर्दिष्ट फार्मासिस्ट एवं एडमिन के साथ साझा करने की अनुमति।'
  },
  {
    id: 'third_party_ai_processing',
    required: true,
    label_en: 'AI Extraction Processing Disclosure',
    label_hi: 'AI एक्सट्रैक्शन प्रोसेसिंग प्रकटीकरण',
    desc_en:
      'Acknowledge that prescription images are analyzed by the configured Vision LLM provider (currently Gemini API free tier while in pilot; switchable to zero-training paid/enterprise tier before live patient rollout) strictly to draft candidate rows for human pharmacist review.',
    desc_hi:
      'स्वीकार करें कि पर्चे की छवि वर्तमान में कॉन्फ़िगर किए गए Vision LLM (पायलट में Gemini API free tier; लाइव रोगी उपयोग से पहले zero-training paid tier में बदला जा सकता है) द्वारा केवल फार्मासिस्ट समीक्षा के लिए ड्राफ्ट निकालने हेतु विश्लेषित होती है।'
  },
  {
    id: 'location_routing',
    required: true,
    label_en: 'Location Sharing for Nearby Medical Shop',
    label_hi: 'नज़दीकी मेडिकल स्टोर हेतु लोकेशन साझा करना',
    desc_en:
      'Allow sharing your pincode or approximate GPS coordinates to locate and assign a nearby connected medical shop with stock.',
    desc_hi:
      'स्टॉक सहित नज़दीकी जुड़े मेडिकल स्टोर को खोजने और सौंपने के लिए पिनकोड या अनुमानित लोकेशन साझा करने की अनुमति।'
  },
  {
    id: 'order_fulfillment',
    required: false,
    label_en: 'Order & Notification Updates',
    label_hi: 'ऑर्डर और नोटिफिकेशन अपडेट',
    desc_en:
      'Allow status updates, verified medicine alerts, and Cash-on-Delivery order coordination.',
    desc_hi:
      'स्टेटस अपडेट, सत्यापित दवाई अलर्ट और कैश-ऑन-डिलीवरी ऑर्डर समन्वय की अनुमति।'
  }
];

const DISCLOSURE_HASH = crypto
  .createHash('sha256')
  .update(`${CONSENT_VERSION}:${JSON.stringify(CONSENT_PURPOSES.map((p) => p.id))}`, 'utf8')
  .digest('hex')
  .slice(0, 24);

function getAiDisclosure() {
  const hasGemini = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
  const isPaidTier = String(process.env.AI_PAID_TIER || '').trim() === '1';
  const provider = String(process.env.AI_PROVIDER || (hasGemini ? 'gemini' : 'dataset-matcher'))
    .trim()
    .toLowerCase();

  return {
    provider,
    model: String(process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
    tier: isPaidTier ? 'paid-no-training' : hasGemini ? 'free-tier-pilot' : 'offline-matcher',
    warning:
      hasGemini && !isPaidTier
        ? 'Gemini API free tier is active for pilot testing. Content sent to the free tier may be used by Google to improve products — use synthetic/redacted prescriptions until upgrading to a paid/ZDR tier.'
        : null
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

  const action = String(query.action || (body && body.action) || 'status').trim().toLowerCase();

  try {
    if (action === 'status') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      return sendJson(res, 200, {
        dpdpCompliantFramework: true,
        consentVersion: CONSENT_VERSION,
        disclosureHash: DISCLOSURE_HASH,
        encryption: {
          transport: 'TLS 1.2/1.3 (HTTPS)',
          atRest: 'Supabase AES-256 + optional application AES-256-GCM',
          appLevelKeyConfigured: cryptoUtil.isEncryptionConfigured()
        },
        retentionPolicy: {
          standard: 'Erased promptly upon DPDP withdrawal/erasure request',
          schedule_h1: 'Separate supply register retained per Drugs & Cosmetics Rule 65 (PII minimized)',
          schedule_x: 'Prescription copy retained 2 years per Drugs & Cosmetics Rule 65 (account PII anonymized on erasure)'
        },
        aiProcessing: getAiDisclosure(),
        purposes: CONSENT_PURPOSES
      });
    }

    if (action === 'audit') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      auth.requireAdminSession(req);
      const limit = Math.min(Math.max(Number(query.limit) || 100, 1), 500);
      const logs = await db.listAuditLogs({
        action: query.filterAction ? sanitizeText(query.filterAction, 80) : undefined,
        entityType: query.entityType ? sanitizeText(query.entityType, 60) : undefined,
        actorEmail: query.actorEmail ? sanitizeText(query.actorEmail, 180) : undefined,
        limit
      });
      return sendJson(res, 200, { auditLogs: logs, count: logs.length });
    }

    // All remaining privacy actions require authenticated patient session
    const session = auth.requirePatientSession(req);
    const userEmail = session.user.email;

    if (action === 'consents') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const consents = await db.listUserConsents(userEmail);
      const requiredIds = CONSENT_PURPOSES.filter((p) => p.required).map((p) => p.id);
      const activePurposes = new Set(
        consents
          .filter((c) => c.granted && !c.withdrawn_at && c.consent_version === CONSENT_VERSION)
          .map((c) => c.purpose)
      );
      const missingRequired = requiredIds.filter((id) => !activePurposes.has(id));
      return sendJson(res, 200, {
        consentVersion: CONSENT_VERSION,
        disclosureHash: DISCLOSURE_HASH,
        purposes: CONSENT_PURPOSES,
        activePurposes: [...activePurposes],
        allRequiredGranted: missingRequired.length === 0,
        missingRequired,
        consents
      });
    }

    if (action === 'consent') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const validIds = new Set(CONSENT_PURPOSES.map((p) => p.id));
      const requested = Array.isArray(body.purposes)
        ? body.purposes.map((p) => sanitizeText(String(p || ''), 60)).filter((p) => validIds.has(p))
        : [];
      if (!requested.length) {
        return sendJson(res, 400, {
          error: 'At least one valid consent purpose must be explicitly selected.'
        });
      }

      const unique = [...new Set(requested)];
      const ipHash = cryptoUtil.hashIdentifier(
        (req.headers && req.headers['x-forwarded-for']) || (req.socket && req.socket.remoteAddress) || '127.0.0.1',
        'consent-ip'
      );

      const saved = [];
      for (const purpose of unique) {
        const row = await db.createConsent({
          user_id: session.user.id,
          user_email: userEmail,
          purpose,
          consent_version: CONSENT_VERSION,
          disclosure_text_hash: DISCLOSURE_HASH,
          granted: true,
          metadata: {
            ip_hash: ipHash,
            ai_tier: getAiDisclosure().tier
          }
        });
        saved.push(row);
      }

      await recordAudit(req, {
        actorEmail: userEmail,
        actorRole: 'patient',
        actorId: session.user.id,
        action: 'consent_granted',
        entityType: 'consent',
        entityId: saved[0] ? saved[0].id : '',
        metadata: { purposes: unique, version: CONSENT_VERSION }
      });

      const requiredIds = CONSENT_PURPOSES.filter((p) => p.required).map((p) => p.id);
      const allActive = await db.listUserConsents(userEmail);
      const activeSet = new Set(
        allActive
          .filter((c) => c.granted && !c.withdrawn_at && c.consent_version === CONSENT_VERSION)
          .map((c) => c.purpose)
      );
      const missingRequired = requiredIds.filter((id) => !activeSet.has(id));

      return sendJson(res, 201, {
        ok: true,
        consentVersion: CONSENT_VERSION,
        granted: unique,
        activePurposes: [...activeSet],
        allRequiredGranted: missingRequired.length === 0,
        missingRequired,
        consents: saved
      });
    }

    if (action === 'withdraw') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const purpose = body.purpose ? sanitizeText(String(body.purpose), 60) : null;
      const withdrawn = await db.withdrawConsent(userEmail, purpose);
      await recordAudit(req, {
        actorEmail: userEmail,
        actorRole: 'patient',
        actorId: session.user.id,
        action: 'consent_withdrawn',
        entityType: 'consent',
        metadata: { purpose: purpose || 'all', count: withdrawn.length }
      });
      return sendJson(res, 200, {
        ok: true,
        withdrawnCount: withdrawn.length
      });
    }

    if (action === 'export') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const [user, consents, scans, orders, consultations, notifications] = await Promise.all([
        db.findUserByEmail(userEmail),
        db.listUserConsents(userEmail),
        db.listPrescriptionScans({ userEmail }),
        db.listOrders({ userEmail }),
        db.listConsultations({ userEmail }),
        db.listNotificationsByUser(userEmail)
      ]);
      await recordAudit(req, {
        actorEmail: userEmail,
        actorRole: 'patient',
        actorId: session.user.id,
        action: 'data_export',
        entityType: 'user',
        entityId: session.user.id
      });
      return sendJson(
        res,
        200,
        {
          exportedAt: new Date().toISOString(),
          dpdpVersion: CONSENT_VERSION,
          profile: user,
          consents,
          prescriptions: scans.map((s) => {
            const approved = s.status === 'approved' || s.status === 'store_confirmed';
            if (!approved) {
              return {
                ...s,
                // Strict safety gate: zero raw AI or unapproved pharmacist clinical drafts in patient export
                detected_condition: '',
                extracted_medicines: [],
                ai_raw_medicines: [],
                pharmacist_medicines: [],
                condition_predictions: [],
                admin_notes: '',
                read_count: 0,
                total_count: 0,
                readability_pct: 0,
                overall_confidence_pct: null,
                redacted: true
              };
            }
            const verified =
              Array.isArray(s.pharmacist_medicines) && s.pharmacist_medicines.length > 0
                ? s.pharmacist_medicines
                : Array.isArray(s.extracted_medicines)
                  ? s.extracted_medicines
                  : [];
            return {
              ...s,
              extracted_medicines: verified,
              pharmacist_medicines: verified,
              // Always withhold raw unverified AI draft from patient exports
              ai_raw_medicines: [],
              redacted: false
            };
          }),
          orders,
          consultations,
          notifications
        },
        { 'Content-Disposition': 'attachment; filename="arogyamitra-my-data.json"' }
      );
    }

    if (action === 'erase') {
      if (req.method !== 'DELETE' && req.method !== 'POST') {
        res.setHeader('Allow', 'DELETE, POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use DELETE or POST.' });
      }
      const confirm = sanitizeText(String(body.confirmText || query.confirmText || ''), 40).toUpperCase();
      if (confirm !== 'DELETE MY DATA') {
        return sendJson(res, 400, {
          error: 'Please send confirmText: "DELETE MY DATA" to confirm permanent data erasure.'
        });
      }

      const emailHash = cryptoUtil.hashIdentifier(userEmail, 'erasure');
      const result = await db.eraseUserData(userEmail, { reason: sanitizeText(body.reason || 'dpdp_user_request', 200) });

      await recordAudit(req, {
        actorEmail: `erased:${emailHash.slice(0, 12)}`,
        actorRole: 'patient',
        action: 'data_erasure',
        entityType: 'privacy_request',
        entityId: result.requestId || '',
        metadata: {
          deletedScans: result.deletedScans,
          retainedStatutoryScans: result.retainedStatutoryScans,
          deletedNotifications: result.deletedNotifications,
          anonymizedOrders: result.anonymizedOrders
        }
      });

      auth.clearSessionCookie(res, req, auth.SESSION_COOKIE);
      return sendJson(res, 200, {
        ok: true,
        authenticated: false,
        ...result
      });
    }

    return sendJson(res, 400, { error: `Unknown privacy action: ${action}` });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Privacy request failed.'
    });
  }
};
