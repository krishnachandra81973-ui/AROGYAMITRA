'use strict';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DECODED_BYTES = 4 * 1024 * 1024;
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const MAX_MEDICINES = 20;
const REQUEST_TIMEOUT_MS = 11000;
const MODELS = ['gemini-2.5-flash', 'gemini-1.5-flash'];
const VALID_CONFIDENCE = new Set(['high', 'medium', 'low']);

let CATALOG = [];
try {
  CATALOG = require('../medicines_data.json');
} catch (_) {
  CATALOG = [];
}

function setSecurityHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  if (typeof res.json === 'function') {
    return res.json(payload);
  }
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req, maxBytes) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    const approxSize = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    if (approxSize > maxBytes) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    return req.body;
  }

  if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body;
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    return raw ? JSON.parse(raw) : {};
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? JSON.parse(text) : {};
}

function sanitizeText(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen || 300);
}

function checkMagicBytes(buf, mimeType) {
  if (!buf || buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function normalizeBase64Image(rawImage, declaredMime) {
  if (typeof rawImage !== 'string' || !rawImage.trim()) {
    return { error: 'imageBase64 is required.', status: 400 };
  }

  let base64Str = rawImage.trim();
  let mimeType = typeof declaredMime === 'string' ? declaredMime.trim().toLowerCase() : '';

  const dataUriMatch = /^data:([a-z0-9/+.-]+);base64,(.+)$/is.exec(base64Str);
  if (dataUriMatch) {
    const uriMime = dataUriMatch[1].toLowerCase();
    base64Str = dataUriMatch[2];
    if (!mimeType) mimeType = uriMime;
    else if (mimeType !== uriMime) {
      return { error: 'Declared mimeType does not match image data URI header.', status: 400 };
    }
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { error: 'Unsupported mimeType. Only image/jpeg, image/png, and image/webp are allowed.', status: 400 };
  }

  const compact = base64Str.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    return { error: 'Invalid base64 image encoding.', status: 400 };
  }

  const estimatedBytes = Math.floor((compact.length * 3) / 4) - (compact.endsWith('==') ? 2 : compact.endsWith('=') ? 1 : 0);
  if (estimatedBytes > MAX_DECODED_BYTES) {
    return { error: 'Decoded image exceeds the 4 MB size limit.', status: 413 };
  }

  const decoded = Buffer.from(compact, 'base64');
  if (!decoded.length || decoded.length > MAX_DECODED_BYTES) {
    return { error: 'Invalid or oversized image payload (max 4 MB).', status: decoded.length > MAX_DECODED_BYTES ? 413 : 400 };
  }

  if (!checkMagicBytes(decoded, mimeType)) {
    return { error: 'Image file signature does not match the declared mimeType.', status: 400 };
  }

  return { base64: compact, mimeType };
}

function findCatalogMatch(brandName, genericSalt) {
  const b = String(brandName || '').toLowerCase().trim();
  const g = String(genericSalt || '').toLowerCase().trim();
  if (!b && !g) return null;

  for (const m of CATALOG) {
    const mBrand = String(m.brand_name || '').toLowerCase();
    const mBrandRoot = mBrand.split(' ')[0];
    const mSalt = String(m.chemical_salt || '').toLowerCase();
    const mAliases = Array.isArray(m.aliases) ? m.aliases.map((x) => String(x).toLowerCase()) : [];

    const exactBrand = b && (b === mBrand || mAliases.includes(b) || (mBrandRoot.length >= 4 && b.startsWith(mBrandRoot + ' ')));
    const saltMatch = g && g.length >= 6 && mSalt.includes(g.split('+')[0].trim());

    if (exactBrand || (saltMatch && b && mBrand.includes(b.split(' ')[0]))) {
      return {
        id: m.id,
        catalog_code: m.catalog_code || 'AM-' + (1000 + m.id),
        brand_name: m.brand_name,
        generic_salt_name: m.generic_salt_name,
        generic_salt_name_hi: m.generic_salt_name_hi || m.generic_salt_name,
        branded_mrp: m.branded_mrp,
        jan_aushadhi_rate: m.jan_aushadhi_rate,
        savings_pct: m.savings_pct || Math.round((1 - m.jan_aushadhi_rate / m.branded_mrp) * 100),
        pack_size_en: m.pack_size_en || '',
        pack_size_hi: m.pack_size_hi || '',
        rx_required: Boolean(m.rx_required)
      };
    }
  }
  return null;
}

function buildVisionPrompt(lang) {
  const langLabel = lang === 'en' ? 'English' : 'Hindi (Devanagari where natural, keeping drug/salt names accurate in Latin script)';
  return [
    'You are an optical prescription transcription assistant for ArogyaMitra AI.',
    'Read ONLY text visibly written in the uploaded image. NEVER guess, autocomplete, or fabricate unreadable drugs, strengths, dosages, doctors, or patient details.',
    'If text is illegible or ambiguous, write "" or describe the uncertainty plainly and set confidence to "low".',
    'If the image does NOT look like a medical prescription, set isPrescription to false and leave medicines empty.',
    `Write notes and explanations in ${langLabel}.`,
    'Return ONLY valid JSON matching this exact schema:',
    '{',
    '  "isPrescription": boolean,',
    '  "doctorName": string,',
    '  "prescriptionDate": string,',
    '  "overallUncertainty": string,',
    '  "safetyReminder": string,',
    '  "medicines": [',
    '    {',
    '      "brandName": string,',
    '      "genericSalt": string,',
    '      "strength": string,',
    '      "form": string,',
    '      "dosageFrequency": string,',
    '      "confidence": "high" | "medium" | "low",',
    '      "uncertaintyNote": string',
    '    }',
    '  ]',
    '}'
  ].join('\n');
}

function extractJsonObject(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  const cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch (__) {
        return null;
      }
    }
    return null;
  }
}

function sanitizePrescription(parsed, lang) {
  if (!parsed || typeof parsed !== 'object') return null;

  const defaultSafety =
    lang === 'en'
      ? 'Ask your doctor/pharmacist before switching, starting, or stopping any medicine. AI transcription may contain errors.'
      : 'दवा बदलने, शुरू करने या बंद करने से पहले अपने डॉक्टर/फार्मासिस्ट से सलाह लें। AI पठन में त्रुटि संभव है।';

  const rawMeds = Array.isArray(parsed.medicines) ? parsed.medicines.slice(0, MAX_MEDICINES) : [];
  const medicines = rawMeds
    .filter((m) => m && typeof m === 'object')
    .map((m) => {
      const brandName = sanitizeText(m.brandName || m.name || '', 120);
      const genericSalt = sanitizeText(m.genericSalt || m.salt || '', 180);
      const strength = sanitizeText(m.strength || '', 60);
      const form = sanitizeText(m.form || '', 50);
      const dosageFrequency = sanitizeText(m.dosageFrequency || m.dosage || '', 180);
      const rawConf = sanitizeText(String(m.confidence || ''), 16).toLowerCase();
      const confidence = VALID_CONFIDENCE.has(rawConf) ? rawConf : 'low';
      const uncertaintyNote = sanitizeText(m.uncertaintyNote || '', 240);
      const catalogMatch = findCatalogMatch(brandName, genericSalt);

      return {
        brandName,
        genericSalt,
        strength,
        form,
        dosageFrequency,
        confidence,
        uncertaintyNote,
        catalogMatch
      };
    })
    .filter((m) => m.brandName || m.genericSalt);

  const modelReminder = sanitizeText(parsed.safetyReminder || '', 240);
  const safetyReminder = modelReminder
    ? `${modelReminder} ${defaultSafety}`.slice(0, 360)
    : defaultSafety;

  return {
    isPrescription: Boolean(parsed.isPrescription),
    doctorName: sanitizeText(parsed.doctorName || '', 120),
    prescriptionDate: sanitizeText(parsed.prescriptionDate || '', 60),
    overallUncertainty: sanitizeText(parsed.overallUncertainty || '', 300),
    safetyReminder,
    medicines
  };
}

async function callGeminiVision(model, apiKey, prompt, base64, mimeType) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1200,
          responseMimeType: 'application/json'
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) return null;

    const data = await response.json();
    const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    if (!Array.isArray(parts)) return null;

    const text = parts
      .map((p) => (p && typeof p.text === 'string' ? p.text : ''))
      .join('\n')
      .trim();

    return text || null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  let body;
  try {
    body = await readJsonBody(req, MAX_BODY_BYTES);
  } catch (err) {
    if (err && err.statusCode === 413) {
      return sendJson(res, 413, { error: 'Request payload is too large (max ~4 MB image).' });
    }
    return sendJson(res, 400, { error: 'Invalid JSON request body.' });
  }

  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, { error: 'Invalid JSON request body.' });
  }

  const lang = body.lang === 'en' ? 'en' : 'hi';
  const normalized = normalizeBase64Image(body.imageBase64, body.mimeType);
  if (normalized.error) {
    return sendJson(res, normalized.status, { error: normalized.error });
  }

  const apiKey = typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';

  if (!apiKey) {
    return sendJson(res, 200, {
      mode: 'demo',
      configured: false,
      message:
        lang === 'en'
          ? 'Live AI prescription scanning is not configured on this server (GEMINI_API_KEY missing). No prescription text was fabricated. Explore the labeled demo samples or consult a registered pharmacist.'
          : 'इस सर्वर पर लाइव AI पर्ची स्कैन कॉन्फ़िगर नहीं है (GEMINI_API_KEY अनुपलब्ध)। सुरक्षा हेतु कोई नकली पर्ची परिणाम नहीं बनाया गया है। कृपया लेबलयुक्त डेमो सैंपल देखें या पंजीकृत फार्मासिस्ट से सलाह लें।'
    });
  }

  const prompt = buildVisionPrompt(lang);
  let rawText = null;
  let usedModel = null;

  for (const model of MODELS) {
    rawText = await callGeminiVision(model, apiKey, prompt, normalized.base64, normalized.mimeType);
    if (rawText) {
      usedModel = model;
      break;
    }
  }

  const parsed = extractJsonObject(rawText);
  const prescription = sanitizePrescription(parsed, lang);

  if (!prescription) {
    return sendJson(res, 200, {
      mode: 'demo',
      configured: false,
      reason: 'scan_unavailable',
      message:
        lang === 'en'
          ? 'Live AI scanning could not read this image right now. No fake result was generated. Please try a clearer photo or consult a registered pharmacist.'
          : 'अभी लाइव AI स्कैन इस तस्वीर को नहीं पढ़ सका। कोई नकली परिणाम नहीं बनाया गया है। कृपया स्पष्ट तस्वीर के साथ पुनः प्रयास करें या फार्मासिस्ट से मिलें।'
    });
  }

  return sendJson(res, 200, {
    mode: 'live',
    configured: true,
    model: usedModel,
    prescription
  });
};
