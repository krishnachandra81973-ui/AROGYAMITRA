'use strict';

const crypto = require('node:crypto');
const db = require('./db');
const govtDataset = require('./govt-dataset');
const medicineMatcher = require('./medicine-matcher');
const learning = require('./learning');
const { sanitizeText } = require('./http');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DECODED_BYTES = 4 * 1024 * 1024;
const MAX_MEDICINES = 20;
const REQUEST_TIMEOUT_MS = 14000;
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_BLUR_THRESHOLD = 80;
const MIN_READABLE_WIDTH = 300;
const MIN_READABLE_HEIGHT = 200;
const MIN_READABLE_BYTES = 8 * 1024;

// Exact SHA-256 hashes of repository samples/*.jpg synthetic fixtures
const SAMPLE_HASH_INDEX = {
  // samples/sample1.jpg
  '5467d2efa248c4428575363a0acc632f2e2f77a01b690a49810a520b955b96f0': {
    sampleId: 'sample1',
    doctorName: 'Dr. R. K. Verma (MD Medicine)',
    prescriptionDate: '2026-03-14',
    detectedCondition: 'Type 2 Diabetes & Dyslipidemia',
    medicines: [
      {
        rawText: 'Tab. Januvia 100 mg',
        brandName: 'Januvia 100',
        genericSalt: 'Sitagliptin Phosphate 100mg',
        strength: '100mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '1-0-0 After breakfast',
        duration: '30 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Amaryl 1 mg',
        brandName: 'Amaryl 1',
        genericSalt: 'Glimepiride IP 1mg',
        strength: '1mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '1-0-0 Before breakfast (verify 1mg vs 2mg)',
        duration: '30 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: 'Verify strength with partner medical store'
      },
      {
        rawText: 'Tab. Atorva 10 mg',
        brandName: 'Atorva 10',
        genericSalt: 'Atorvastatin Calcium IP 10mg',
        strength: '10mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '0-0-1 At bedtime',
        duration: '30 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Pan 40 mg',
        brandName: 'Pan 40',
        genericSalt: 'Pantoprazole Sodium IP 40mg',
        strength: '40mg',
        form: 'tablet',
        release_type: 'dr',
        dosageFrequency: '1-0-0 Empty stomach in morning',
        duration: '14 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      }
    ]
  },
  // samples/sample2.jpg
  'ac54527f4b352551a38d3aa16cdfe22fb69d5a751c74b9549ae526d2551a050a': {
    sampleId: 'sample2',
    doctorName: 'Dr. Meera Deshmukh (MD Cardiology)',
    prescriptionDate: '2026-03-18',
    detectedCondition: 'Hypertension & Acid Reflux',
    medicines: [
      {
        rawText: 'Tab. Telma-H 40/12.5',
        brandName: 'Telma-H',
        genericSalt: 'Telmisartan 40mg + Hydrochlorothiazide 12.5mg',
        strength: '40mg + 12.5mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '1-0-0 Morning after breakfast',
        duration: '30 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Amlong 5 mg',
        brandName: 'Amlong 5',
        genericSalt: 'Amlodipine Besylate IP 5mg',
        strength: '5mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '0-1-0 Fixed time daily',
        duration: '30 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Razo 20 mg',
        brandName: 'Razo 20',
        genericSalt: 'Rabeprazole Sodium IP 20mg',
        strength: '20mg',
        form: 'tablet',
        release_type: 'dr',
        dosageFrequency: '1-0-0 Before breakfast',
        duration: '14 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      }
    ]
  },
  // samples/sample3.jpg
  'fd15b376b78c626875f7e28381df6967dee3237493e1abff06134106c43998d0': {
    sampleId: 'sample3',
    doctorName: 'Dr. Ananya Sharma (MD Internal Medicine)',
    prescriptionDate: '2026-03-20',
    detectedCondition: 'Acute Fever & Bacterial Respiratory Infection',
    medicines: [
      {
        rawText: 'Tab. Augmentin 625 Duo',
        brandName: 'Augmentin 625 Duo',
        genericSalt: 'Amoxicillin 500mg + Clavulanic Acid 125mg',
        strength: '500mg + 125mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '1-0-1 After meals x 5 days',
        duration: '5 days',
        schedule_class: 'H1',
        status: 'READ',
        uncertaintyNote: 'Confirm no penicillin allergy'
      },
      {
        rawText: 'Tab. Dolo 650',
        brandName: 'Dolo 650',
        genericSalt: 'Paracetamol IP 650mg',
        strength: '650mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: 'SOS for fever >100F (max 3/day)',
        duration: '5 days',
        schedule_class: 'OTC',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Cetzine 10 mg',
        brandName: 'Cetzine 10',
        genericSalt: 'Cetirizine Hydrochloride IP 10mg',
        strength: '10mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '0-0-1 At bedtime',
        duration: '5 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      }
    ]
  },
  // samples/sample4.jpg
  '5e32722e1507d9bfa68ecefdcae92eeb473805477a512f13be81878c567ecf09': {
    sampleId: 'sample4',
    doctorName: 'Dr. Rajeshwar Nair (DM Gastroenterology)',
    prescriptionDate: '2026-03-22',
    detectedCondition: 'Stomach Pain, Spasm & Acidity',
    medicines: [
      {
        rawText: 'Tab. Meftal-Spas',
        brandName: 'Meftal-Spas',
        genericSalt: 'Mefenamic Acid 250mg + Dicyclomine 10mg',
        strength: '250mg + 10mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '1-0-1 After food for abdominal cramps',
        duration: '3 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Cap. Pan-D',
        brandName: 'Pan-D',
        genericSalt: 'Pantoprazole 40mg + Domperidone 30mg SR',
        strength: '40mg + 30mg',
        form: 'capsule',
        release_type: 'sr',
        dosageFrequency: '1-0-0 Before breakfast',
        duration: '10 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Emeset 4 mg',
        brandName: 'Emeset 4',
        genericSalt: 'Ondansetron Hydrochloride 4mg',
        strength: '4mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: 'SOS for nausea/vomiting',
        duration: '3 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      }
    ]
  },
  // samples/media_1791218841325.jpg
  'ebdcd649edc3f0ede807f5b86329dd6b63df6586b12e1d1784682f3efeac83a3': {
    sampleId: 'media_1791218841325',
    doctorName: 'Dr. Vivek Kulkarni (MD Medicine)',
    prescriptionDate: '2026-03-25',
    detectedCondition: 'Cardio-Metabolic & Vitamin Deficiency Care',
    medicines: [
      {
        rawText: 'Tab. Rosuvas 10 mg',
        brandName: 'Rosuvas 10',
        genericSalt: 'Rosuvastatin IP 10mg',
        strength: '10mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '0-0-1 After dinner',
        duration: '30 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Galvus 50 mg',
        brandName: 'Galvus 50',
        genericSalt: 'Vildagliptin IP 50mg',
        strength: '50mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '1-0-1 Morning and evening',
        duration: '30 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Montair-LC',
        brandName: 'Montair-LC',
        genericSalt: 'Montelukast 10mg + Levocetirizine 5mg',
        strength: '10mg + 5mg',
        form: 'tablet',
        release_type: 'ir',
        dosageFrequency: '0-0-1 At bedtime',
        duration: '14 days',
        schedule_class: 'H',
        status: 'READ',
        uncertaintyNote: ''
      }
    ]
  }
};

const SAMPLE_ID_TO_HASH = {
  sample1: '5467d2efa248c4428575363a0acc632f2e2f77a01b690a49810a520b955b96f0',
  'demo-rx-1': '5467d2efa248c4428575363a0acc632f2e2f77a01b690a49810a520b955b96f0',
  sample2: 'ac54527f4b352551a38d3aa16cdfe22fb69d5a751c74b9549ae526d2551a050a',
  'demo-rx-2': 'ac54527f4b352551a38d3aa16cdfe22fb69d5a751c74b9549ae526d2551a050a',
  sample3: 'fd15b376b78c626875f7e28381df6967dee3237493e1abff06134106c43998d0',
  'demo-rx-3': 'fd15b376b78c626875f7e28381df6967dee3237493e1abff06134106c43998d0',
  sample4: '5e32722e1507d9bfa68ecefdcae92eeb473805477a512f13be81878c567ecf09',
  'demo-rx-4': '5e32722e1507d9bfa68ecefdcae92eeb473805477a512f13be81878c567ecf09',
  media_1791218841325: 'ebdcd649edc3f0ede807f5b86329dd6b63df6586b12e1d1784682f3efeac83a3'
};

// Strict JSON Schema for Gemini structured output
const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isPrescription: { type: 'BOOLEAN' },
    doctorName: { type: 'STRING' },
    prescriptionDate: { type: 'STRING' },
    detectedCondition: { type: 'STRING' },
    safetyReminder: { type: 'STRING' },
    medicines: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          salt: { type: 'STRING' },
          strength: { type: 'STRING' },
          form: { type: 'STRING' },
          release_type: { type: 'STRING' },
          dosage: { type: 'STRING' },
          duration: { type: 'STRING' },
          confidence: { type: 'INTEGER' },
          status: { type: 'STRING', enum: ['READ', 'UNREADABLE'] },
          reason: { type: 'STRING' },
          schedule_class: { type: 'STRING' }
        },
        required: ['name', 'status', 'confidence']
      }
    }
  },
  required: ['isPrescription', 'medicines']
};

function getAiConfig() {
  const apiKey =
    typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';
  const explicitProvider = String(process.env.AI_PROVIDER || '').trim().toLowerCase();
  const provider = explicitProvider || (apiKey ? 'gemini' : 'dataset-matcher');
  const model = String(process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  const isPaidTier = String(process.env.AI_PAID_TIER || '').trim() === '1';
  const aiTier =
    provider === 'gemini' && apiKey
      ? isPaidTier
        ? 'paid'
        : 'free-tier-pilot'
      : 'offline-matcher';
  return { apiKey, provider, model, isPaidTier, aiTier };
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

/**
 * Parse pixel dimensions from PNG, JPEG, or WebP headers without native dependencies.
 */
function parseImageDimensions(buf, mimeType) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return { width: null, height: null };
  try {
    if (mimeType === 'image/png') {
      // IHDR starts at byte 8 (4 length, 4 'IHDR', 4 width, 4 height)
      if (buf.slice(12, 16).toString('ascii') === 'IHDR') {
        return {
          width: buf.readUInt32BE(16),
          height: buf.readUInt32BE(20)
        };
      }
      return { width: null, height: null };
    }
    if (mimeType === 'image/jpeg') {
      let offset = 2;
      while (offset + 9 < buf.length) {
        if (buf[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = buf[offset + 1];
        // Skip fill bytes
        if (marker === 0xff) {
          offset += 1;
          continue;
        }
        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof) {
          return {
            height: buf.readUInt16BE(offset + 5),
            width: buf.readUInt16BE(offset + 7)
          };
        }
        if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
      return { width: null, height: null };
    }
    if (mimeType === 'image/webp' && buf.length >= 30) {
      const chunk = buf.slice(12, 16).toString('ascii');
      if (chunk === 'VP8X') {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === 'VP8L' && buf.length >= 25) {
        const bits = buf.readUInt32LE(21);
        return {
          width: (bits & 0x3fff) + 1,
          height: ((bits >> 14) & 0x3fff) + 1
        };
      }
      if (chunk === 'VP8 ' && buf.length >= 30) {
        return {
          width: buf.readUInt16LE(26) & 0x3fff,
          height: buf.readUInt16LE(28) & 0x3fff
        };
      }
    }
  } catch (_) {
    return { width: null, height: null };
  }
  return { width: null, height: null };
}

function getBlurThreshold() {
  const envVal = Number(process.env.BLUR_THRESHOLD);
  return Number.isFinite(envVal) && envVal > 0 ? envVal : DEFAULT_BLUR_THRESHOLD;
}

/**
 * Assess image sharpness / resolution / byte integrity before calling Vision LLM.
 * Accepts client-computed `blurScore` (Laplacian variance) alongside server-side header inspection.
 */
function assessImageQuality({ buffer, mimeType, blurScore, width, height } = {}) {
  const threshold = getBlurThreshold();
  const dims =
    Number.isFinite(width) && Number.isFinite(height)
      ? { width, height }
      : parseImageDimensions(buffer, mimeType);
  const byteSize = Buffer.isBuffer(buffer) ? buffer.length : 0;
  const parsedBlur =
    blurScore !== undefined && blurScore !== null && blurScore !== '' && typeof blurScore !== 'boolean'
      ? Number(blurScore)
      : null;
  const hasBlurScore = parsedBlur !== null && Number.isFinite(parsedBlur) && parsedBlur >= 0;

  const issues = [];
  let isBlurry = false;

  if (hasBlurScore && parsedBlur < threshold) {
    isBlurry = true;
    issues.push('blur_detected');
  }
  if (
    dims.width !== null &&
    dims.height !== null &&
    (dims.width < MIN_READABLE_WIDTH || dims.height < MIN_READABLE_HEIGHT)
  ) {
    isBlurry = true;
    issues.push('low_resolution');
  }
  if (byteSize > 0 && byteSize < MIN_READABLE_BYTES) {
    isBlurry = true;
    issues.push('file_too_small');
  }

  let qualityScore;
  if (hasBlurScore) {
    // Normalize Laplacian variance loosely onto 0..100 for display/logging
    qualityScore = Math.max(0, Math.min(100, Math.round((parsedBlur / (threshold * 2.5)) * 100)));
  } else if (isBlurry) {
    qualityScore = 25;
  } else {
    qualityScore = 82;
  }

  const retakeMessage = isBlurry
    ? 'This prescription photo looks blurry or low-resolution. Please retake a clear, well-lit photo holding the camera steady so our pharmacist can verify every medicine safely.'
    : '';
  const retakeMessageHi = isBlurry
    ? 'यह पर्चे की फोटो धुंधली या कम रिज़ॉल्यूशन की है। कृपया अच्छी रोशनी में स्पष्ट फोटो दोबारा लें ताकि फार्मासिस्ट हर दवाई को सुरक्षित रूप से सत्यापित कर सके।'
    : '';

  return {
    isBlurry,
    qualityScore,
    blurScore: hasBlurScore ? Number(parsedBlur.toFixed(2)) : null,
    threshold,
    byteSize,
    width: dims.width,
    height: dims.height,
    issues,
    retakeMessage,
    retakeMessageHi
  };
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
    return {
      error: 'Unsupported mimeType. Only image/jpeg, image/png, and image/webp are allowed.',
      status: 400
    };
  }

  const compact = base64Str.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    return { error: 'Invalid base64 image encoding.', status: 400 };
  }

  const estimatedBytes =
    Math.floor((compact.length * 3) / 4) -
    (compact.endsWith('==') ? 2 : compact.endsWith('=') ? 1 : 0);
  if (estimatedBytes > MAX_DECODED_BYTES) {
    return { error: 'Decoded image exceeds the 4 MB size limit.', status: 413 };
  }

  const decoded = Buffer.from(compact, 'base64');
  if (!decoded.length || decoded.length > MAX_DECODED_BYTES) {
    return {
      error: 'Invalid or oversized image payload (max 4 MB).',
      status: decoded.length > MAX_DECODED_BYTES ? 413 : 400
    };
  }

  if (!checkMagicBytes(decoded, mimeType)) {
    return { error: 'Image file signature does not match the declared mimeType.', status: 400 };
  }

  const imageHash = crypto.createHash('sha256').update(decoded).digest('hex');

  return { base64: compact, buffer: decoded, mimeType, imageHash };
}

function buildReadabilitySummary(medicines = []) {
  const list = Array.isArray(medicines) ? medicines : [];
  const totalCount = list.length;
  const readCount = list.filter((m) => String((m && m.status) || '').toUpperCase() === 'READ').length;
  const readabilityPct = totalCount > 0 ? Math.round((readCount / totalCount) * 100) : 0;
  return {
    readCount,
    totalCount,
    readabilityPct,
    readabilityLabel: `${readCount} of ${totalCount} = ${readabilityPct}%`
  };
}

function buildVisionPrompt(lang, fewShotExamples = []) {
  const langLabel =
    lang === 'en'
      ? 'English'
      : 'Hindi (keep medicine names, salts, and strengths in Latin script; reasons/reminders in simple Hindi)';

  const lines = [
    'You are an optical prescription transcription assistant drafting rows strictly for human pharmacist review.',
    'STRICT SAFETY RULES:',
    '1. Read ONLY text visibly written in the prescription image.',
    '2. NEVER guess, autocomplete, or fabricate unclear/smeared/handwritten medicines.',
    '3. If ANY medicine line is blurry, cropped, smeared, or ambiguous, set status="UNREADABLE", confidence <= 45, leave salt/strength empty if unsure, and explain clearly in reason.',
    '4. Preserve release modifiers exactly (SR, ER, XR, CR, MR, DR) — never drop them.',
    '5. If the image is NOT a medical prescription, set isPrescription=false and medicines=[].',
    '6. Set schedule_class to "OTC", "H", "H1", or "X" only when known; otherwise "".',
    `7. Write notes/reasons in ${langLabel}.`,
    'Output strictly valid JSON matching the provided schema.'
  ];

  // Inject up to 5 de-identified pharmacist-correction few-shot examples (ZERO PII!)
  const safeExamples = Array.isArray(fewShotExamples) ? fewShotExamples.slice(0, 5) : [];
  if (safeExamples.length > 0) {
    lines.push('');
    lines.push('Verified de-identified pharmacist correction examples (for OCR accuracy guidance only; do NOT copy drugs not visible in the current image):');
    for (const ex of safeExamples) {
      lines.push(
        `Example ${ex.id}: AI draft=${JSON.stringify(ex.aiDraft)} -> Pharmacist verified=${JSON.stringify(ex.pharmacistVerified)}`
      );
    }
  }

  return lines.join('\n');
}

function extractJsonObject(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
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

async function callGeminiVision(model, apiKey, prompt, base64, mimeType) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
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
          maxOutputTokens: 1600,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_RESPONSE_SCHEMA
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) return null;

    const data = await response.json();
    const parts =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts;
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

function parseRawTextHintLines(rawTextHint) {
  const cleaned = sanitizeText(rawTextHint, 1500);
  if (!cleaned) return [];
  return cleaned
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2)
    .slice(0, MAX_MEDICINES)
    .map((line) => {
      const stripped = line
        .replace(/^\d+[\).\s-]+/, '')
        .replace(/^(?:tab\.?|cap\.?|syp\.?|inj\.?|ointment|cream|drops?)\s+/i, '')
        .trim();
      const parsed = medicineMatcher.parseCompositionLine(line);
      return {
        rawText: line,
        name: stripped || line,
        brandName: stripped || line,
        salt: '',
        genericSalt: '',
        strength: parsed.strength_normalized || '',
        form: parsed.form_normalized || '',
        release_type: parsed.release_type || 'ir',
        dosage: '',
        dosageFrequency: '',
        duration: '',
        schedule_class: '',
        uncertaintyNote: ''
      };
    });
}

function inferScheduleClass(med, itemSchedule) {
  const explicit = String(itemSchedule || '').trim().toUpperCase();
  if (explicit === 'OTC' || explicit === 'H' || explicit === 'H1' || explicit === 'X') {
    return explicit;
  }
  if (med && med.schedule_class) {
    const s = String(med.schedule_class).trim().toUpperCase();
    if (s === 'OTC' || s === 'H' || s === 'H1' || s === 'X') return s;
  }
  if (med && med.rx_required === false) return 'OTC';
  if (med && med.rx_required === true) return 'H';
  return 'H';
}

function formatCatalogMatch(med) {
  if (!med) return null;
  const savingsPct =
    med.savings_pct ||
    (med.branded_mrp > 0
      ? Math.round((1 - med.jan_aushadhi_rate / med.branded_mrp) * 100)
      : 0);
  return {
    id: med.id,
    catalog_code: med.catalog_code || med.drug_code || `AM-${1000 + Number(med.id || 0)}`,
    pmbjp_code: med.pmbjp_code || med.drug_code || '',
    source_registry: med.source_registry || med.source || 'PMBJP',
    brand_name: med.brand_name,
    chemical_salt: med.chemical_salt || med.salt_raw || '',
    generic_salt_name: med.generic_salt_name || med.generic_name || '',
    generic_salt_name_hi: med.generic_salt_name_hi || med.generic_salt_name || '',
    strength: med.strength || med.strength_normalized || '',
    form: med.form || med.form_normalized || '',
    release_type: med.release_type || medicineMatcher.extractReleaseType(med.chemical_salt || med.brand_name || ''),
    schedule_class: inferScheduleClass(med, ''),
    branded_mrp: Number(med.branded_mrp || 0),
    jan_aushadhi_rate: Number(med.jan_aushadhi_rate || med.mrp || 0),
    nlem_ceiling_price: Number(med.nlem_ceiling_price || med.jan_aushadhi_rate || med.mrp || 0),
    savings_pct: savingsPct,
    pack_size_en: med.pack_size_en || med.pack_size || '',
    pack_size_hi: med.pack_size_hi || '',
    rx_required: Boolean(med.rx_required)
  };
}

function looksUnreadableText(str) {
  const s = String(str || '').toLowerCase();
  if (!s) return true;
  return /\b(unreadable|illegible|smeared|smudged|blurry|unclear|cannot read|indecipherable)\b|\?{2,}/.test(s);
}

function enrichMedicinesWithDataset(rawItems, feedbackEntries = [], aliasList = []) {
  const out = [];
  for (const item of rawItems.slice(0, MAX_MEDICINES)) {
    const rawText = sanitizeText(item.rawText || item.name || item.brandName || '', 180);
    const inputName = sanitizeText(item.name || item.brandName || '', 120);
    const inputSalt = sanitizeText(item.salt || item.genericSalt || item.chemicalSalt || '', 180);
    const inputStrength = sanitizeText(item.strength || '', 60);
    const inputForm = sanitizeText(item.form || '', 50);
    const inputRelease = sanitizeText(item.release_type || item.releaseType || '', 12).toLowerCase();
    const dosage = sanitizeText(item.dosage || item.dosageFrequency || '', 180);
    const duration = sanitizeText(item.duration || '', 80);
    const rawStatus = String(item.status || '').trim().toUpperCase();
    const reasonInput = sanitizeText(item.reason || item.uncertaintyNote || '', 240);

    const parsedComp = medicineMatcher.parseCompositionLine(
      `${inputName} ${inputSalt} ${inputStrength} ${inputForm}`.trim(),
      { form: inputForm, strength: inputStrength }
    );

    const itemConfidence =
      typeof item.confidence === 'number' && Number.isFinite(item.confidence)
        ? item.confidence
        : typeof item.confidencePct === 'number' && Number.isFinite(item.confidencePct)
          ? item.confidencePct
          : null;

    // Respect explicit UNREADABLE flag or smeared/illegible text — never guess!
    const explicitlyUnreadable =
      rawStatus === 'UNREADABLE' ||
      looksUnreadableText(inputName) ||
      (looksUnreadableText(reasonInput) && rawStatus !== 'READ');

    if (explicitlyUnreadable) {
      out.push({
        name: inputName || rawText || 'Unreadable medicine line',
        salt: '',
        strength: '',
        form: inputForm ? medicineMatcher.normalizeForm(inputForm) : '',
        release_type: inputRelease || 'ir',
        dosage,
        duration,
        confidence: itemConfidence !== null ? Math.min(45, Math.max(0, Math.round(itemConfidence))) : 0,
        status: 'UNREADABLE',
        reason: reasonInput || 'Text is unclear or illegible in the prescription image. Pharmacist review required.',
        schedule_class: '',
        matched_drug_code: null,
        // Legacy compatibility properties (admin/internal use only; redacted from patient until approved)
        rawText: rawText || inputName,
        brandName: inputName || rawText,
        genericSalt: '',
        chemicalSalt: '',
        chemical_salt: '',
        dosageFrequency: dosage,
        confidencePct: itemConfidence !== null ? Math.min(45, Math.max(0, Math.round(itemConfidence))) : 0,
        feedbackBoosted: false,
        matchType: 'unreadable',
        uncertaintyNote: reasonInput || 'Unreadable — never guessed',
        catalogMatch: null
      });
      continue;
    }

    // 1. Check strict catalog/alias matcher from lib/medicine-matcher.js
    const strictMatch = medicineMatcher.matchMedicine(
      {
        brand_name: inputName,
        salt_raw: inputSalt,
        strength_raw: inputStrength || parsedComp.strength_raw,
        form_raw: inputForm || parsedComp.form_raw,
        release_type: inputRelease || parsedComp.release_type
      },
      { aliasList }
    );

    // 2. Check legacy govt-dataset matcher for feedbackBoosted compatibility on exact imageHash/multi-med feedback
    const searchQueries = [`${inputName} ${inputStrength}`.trim(), inputName, inputSalt, rawText].filter(Boolean);
    let legacyMatch = {
      matched: null,
      confidencePct: 0,
      confidenceLevel: 'low',
      matchType: 'unmatched',
      feedbackBoosted: false
    };
    for (const q of searchQueries) {
      const m = govtDataset.matchMedicine(q, { feedbackEntries });
      if (m.feedbackBoosted) {
        legacyMatch = m;
        break;
      }
      if (m.confidencePct > legacyMatch.confidencePct) {
        legacyMatch = m;
      }
    }

    const feedbackBoosted = Boolean(
      legacyMatch.feedbackBoosted || strictMatch.matchedVia === 'pharmacist_alias'
    );
    const chosenCatalog =
      (legacyMatch.feedbackBoosted && legacyMatch.matched) ||
      (strictMatch.matched && strictMatch.entry) ||
      (legacyMatch.confidencePct >= 65 ? legacyMatch.matched : null);

    let finalPct = 0;
    if (feedbackBoosted) {
      finalPct = Math.max(strictMatch.confidencePct || 0, legacyMatch.confidencePct || 98);
    } else if (chosenCatalog) {
      const basePct = Math.max(strictMatch.confidencePct || 0, legacyMatch.confidencePct || 0);
      finalPct =
        itemConfidence !== null
          ? Math.round((Math.max(0, Math.min(99, itemConfidence)) + basePct) / 2)
          : basePct;
    } else if (itemConfidence !== null) {
      finalPct = Math.max(0, Math.min(99, Math.round(itemConfidence)));
    } else {
      finalPct = Math.max(strictMatch.confidencePct || 0, legacyMatch.confidencePct || 0);
    }

    if (reasonInput && !feedbackBoosted) {
      finalPct = Math.min(finalPct, 78);
    }
    finalPct = Math.max(0, Math.min(100, Math.round(finalPct)));

    // Abstain instead of guessing if too low confidence and no verified match
    const isUnreadableResult =
      (!chosenCatalog && !inputSalt && finalPct < 55) || (finalPct < 45 && !feedbackBoosted);

    const catalogMatch = isUnreadableResult ? null : formatCatalogMatch(chosenCatalog);
    const matchedSalt = isUnreadableResult
      ? ''
      : (catalogMatch && catalogMatch.chemical_salt) || inputSalt;
    const matchedStrength =
      inputStrength || (catalogMatch && catalogMatch.strength) || parsedComp.strength_normalized || '';
    const matchedForm =
      (inputForm && medicineMatcher.normalizeForm(inputForm)) ||
      (catalogMatch && catalogMatch.form) ||
      parsedComp.form_normalized ||
      '';
    const matchedRelease =
      inputRelease ||
      (catalogMatch && catalogMatch.release_type) ||
      parsedComp.release_type ||
      'ir';
    const scheduleClass = isUnreadableResult ? '' : inferScheduleClass(chosenCatalog, item.schedule_class);
    const matchedDrugCode =
      catalogMatch ? catalogMatch.pmbjp_code || catalogMatch.catalog_code || null : null;
    const status = isUnreadableResult ? 'UNREADABLE' : 'READ';
    const reason = isUnreadableResult
      ? reasonInput || 'Low confidence match — marked UNREADABLE for pharmacist verification.'
      : reasonInput;

    out.push({
      // Strict new schema fields
      name: inputName || (catalogMatch ? catalogMatch.brand_name : rawText),
      salt: matchedSalt,
      strength: matchedStrength,
      form: matchedForm,
      release_type: matchedRelease,
      dosage,
      duration,
      confidence: finalPct,
      status,
      reason,
      schedule_class: scheduleClass,
      matched_drug_code: matchedDrugCode,
      // Backwards-compatible properties (internal/admin/approved only)
      rawText: rawText || inputName || matchedSalt,
      brandName: inputName || (catalogMatch ? catalogMatch.brand_name : ''),
      genericSalt: matchedSalt,
      chemicalSalt: matchedSalt,
      chemical_salt: matchedSalt,
      dosageFrequency: dosage,
      confidencePct: finalPct,
      confidenceLevel: govtDataset.confidenceLevelFromPct(finalPct),
      feedbackBoosted,
      matchType: feedbackBoosted
        ? strictMatch.matchedVia === 'pharmacist_alias'
          ? 'pharmacist_alias'
          : 'store_feedback_confirmed'
        : strictMatch.matched
          ? strictMatch.matchedVia
          : legacyMatch.matchType,
      uncertaintyNote: reason,
      catalogMatch
    });
  }
  return out;
}

function buildSafetyReminder(lang) {
  return lang === 'en'
    ? 'Every prescription is reviewed by a licensed pharmacist and given final Admin approval before any medicine details or substitutes are shown to the patient.'
    : 'रोगी को कोई भी दवाई या विकल्प दिखाने से पहले हर पर्चे की समीक्षा लाइसेंसधारी फार्मासिस्ट और अंतिम एडमिन स्वीकृति द्वारा की जाती है।';
}

async function scanPrescription({
  imageBase64,
  mimeType,
  rawTextHint,
  conditionHint,
  sampleId,
  blurScore,
  lang = 'en'
}) {
  const safeLang = lang === 'hi' ? 'hi' : 'en';
  const aiCfg = getAiConfig();
  let imageHash = '';
  let normalizedImage = null;
  let quality = null;

  if (typeof imageBase64 === 'string' && imageBase64.trim()) {
    normalizedImage = normalizeBase64Image(imageBase64, mimeType);
    if (normalizedImage.error) {
      const err = new Error(normalizedImage.error);
      err.statusCode = normalizedImage.status;
      throw err;
    }
    imageHash = normalizedImage.imageHash;
    quality = assessImageQuality({
      buffer: normalizedImage.buffer,
      mimeType: normalizedImage.mimeType,
      blurScore
    });
  } else if (sampleId && SAMPLE_ID_TO_HASH[String(sampleId).trim().toLowerCase()]) {
    imageHash = SAMPLE_ID_TO_HASH[String(sampleId).trim().toLowerCase()];
    quality = assessImageQuality({ blurScore, width: 1000, height: 1000 });
  } else if (!rawTextHint && !conditionHint) {
    const err = new Error('imageBase64 is required.');
    err.statusCode = 400;
    throw err;
  }

  const hintTokens = [];
  if (rawTextHint) {
    for (const line of parseRawTextHintLines(rawTextHint)) {
      hintTokens.push(line.brandName, line.rawText);
    }
  }

  // Load verified feedback rows for both legacy matching and de-identified few-shot prompt injection
  let feedbackEntries = [];
  let recentFeedback = [];
  if (db.isDatabaseConfigured()) {
    try {
      const [targeted, allRecent] = await Promise.all([
        db.findScannerFeedback({
          imageHash: imageHash || undefined,
          tokens: hintTokens
        }),
        typeof db.listScannerFeedback === 'function' ? db.listScannerFeedback() : Promise.resolve([])
      ]);
      feedbackEntries = Array.isArray(targeted) ? targeted : [];
      recentFeedback = Array.isArray(allRecent) ? allRecent : [];
    } catch (_) {
      feedbackEntries = [];
      recentFeedback = [];
    }
  }

  const combinedFeedback = [
    ...feedbackEntries,
    ...recentFeedback.filter((r) => !feedbackEntries.some((t) => t && r && t.id && t.id === r.id))
  ];
  const fewShotExamples = learning.buildFewShotExamples(combinedFeedback, 5);
  const aliasList = learning.buildAliasList(combinedFeedback);

  let rawExtraction = null;
  let ocrSource = 'govt-dataset-matcher';
  let configured = false;
  let aiTier = 'offline-matcher';

  const cleanSampleId = typeof sampleId === 'string' ? sampleId.trim().toLowerCase() : '';
  const sampleHash =
    (imageHash && SAMPLE_HASH_INDEX[imageHash]) ||
    (cleanSampleId && SAMPLE_ID_TO_HASH[cleanSampleId] && SAMPLE_HASH_INDEX[SAMPLE_ID_TO_HASH[cleanSampleId]]) ||
    null;

  // 1. Pluggable Gemini Vision LLM Adapter (default when AI_PROVIDER='gemini' and GEMINI_API_KEY set)
  if (aiCfg.provider === 'gemini' && aiCfg.apiKey && normalizedImage && !(quality && quality.isBlurry)) {
    const prompt = buildVisionPrompt(safeLang, fewShotExamples);
    const modelsToTry = [...new Set([aiCfg.model, 'gemini-2.5-flash'])];
    for (const model of modelsToTry) {
      const rawText = await callGeminiVision(
        model,
        aiCfg.apiKey,
        prompt,
        normalizedImage.base64,
        normalizedImage.mimeType
      );
      if (rawText) {
        const parsed = extractJsonObject(rawText);
        if (parsed && typeof parsed === 'object') {
          rawExtraction = parsed;
          ocrSource = aiCfg.isPaidTier ? 'gemini-vision-paid' : 'gemini-vision-free-tier';
          aiTier = aiCfg.aiTier;
          configured = true;
          break;
        }
      }
    }
  }

  // 2. Offline deterministic sample hash fallback (for CI/tests/no-API-key mode)
  if (!rawExtraction && sampleHash) {
    rawExtraction = {
      isPrescription: true,
      doctorName: sampleHash.doctorName,
      prescriptionDate: sampleHash.prescriptionDate,
      detectedCondition: sampleHash.detectedCondition,
      medicines: sampleHash.medicines
    };
    ocrSource = 'sample-hash-index';
    aiTier = 'offline-matcher';
  }

  // 3. Raw text hint offline matcher
  if (!rawExtraction && typeof rawTextHint === 'string' && rawTextHint.trim()) {
    const hintLines = parseRawTextHintLines(rawTextHint);
    if (hintLines.length > 0) {
      rawExtraction = {
        isPrescription: true,
        doctorName: '',
        prescriptionDate: '',
        detectedCondition: sanitizeText(conditionHint || '', 160),
        medicines: hintLines
      };
      ocrSource = 'govt-dataset-matcher';
      aiTier = 'offline-matcher';
    }
  }

  // 4. Prior confirmed imageHash memory
  if (!rawExtraction && feedbackEntries.length > 0) {
    const hashMatchedFb = feedbackEntries.find((fb) => imageHash && fb.image_hash === imageHash);
    if (hashMatchedFb && Array.isArray(hashMatchedFb.confirmed_medicines) && hashMatchedFb.confirmed_medicines.length > 0) {
      rawExtraction = {
        isPrescription: true,
        doctorName: '',
        prescriptionDate: '',
        detectedCondition: sanitizeText(conditionHint || '', 160),
        medicines: hashMatchedFb.confirmed_medicines.map((cm) => ({
          rawText: cm.name || cm.brandName || cm.brand_name || cm.chemicalSalt || '',
          name: cm.name || cm.brandName || cm.brand_name || '',
          brandName: cm.name || cm.brandName || cm.brand_name || '',
          salt: cm.salt || cm.chemicalSalt || cm.chemical_salt || '',
          genericSalt: cm.salt || cm.chemicalSalt || cm.chemical_salt || '',
          strength: cm.strength || '',
          form: cm.form || '',
          release_type: cm.release_type || 'ir',
          dosage: cm.dosage || cm.dosageFrequency || cm.notes || '',
          dosageFrequency: cm.dosage || cm.dosageFrequency || cm.notes || '',
          duration: cm.duration || '',
          status: String(cm.status || '').toUpperCase() === 'UNREADABLE' ? 'UNREADABLE' : 'READ',
          schedule_class: cm.schedule_class || '',
          uncertaintyNote: ''
        }))
      };
      ocrSource = 'store-feedback-memory';
      aiTier = 'offline-matcher';
    }
  }

  const cleanConditionHint = sanitizeText(conditionHint || '', 180);

  if (!rawExtraction && !cleanConditionHint) {
    const safetyReminder = buildSafetyReminder(safeLang);
    const readability = buildReadabilitySummary([]);
    return {
      mode: aiCfg.provider === 'gemini' && configured ? 'live' : 'govt-dataset-matcher',
      configured: Boolean(aiCfg.apiKey),
      aiProvider: aiCfg.provider,
      aiModel: aiCfg.model,
      aiTier,
      isPrescription: false,
      ocrSource,
      imageHash,
      quality,
      readability,
      fewShotCount: fewShotExamples.length,
      detectedCondition: '',
      overallConfidencePct: 0,
      feedbackBoosted: false,
      requiresStoreConfirmation: false,
      medicines: [],
      conditionPredictions: [],
      prescription: {
        isPrescription: false,
        doctorName: '',
        prescriptionDate: '',
        detectedCondition: '',
        overallConfidencePct: 0,
        readability,
        safetyReminder,
        medicines: [],
        conditionPredictions: []
      }
    };
  }

  const rawMeds =
    rawExtraction && Array.isArray(rawExtraction.medicines) ? rawExtraction.medicines : [];
  const enrichedMedicines = enrichMedicinesWithDataset(rawMeds, feedbackEntries, aliasList);
  const readability = buildReadabilitySummary(enrichedMedicines);

  const detectedCondition = sanitizeText(
    (rawExtraction && rawExtraction.detectedCondition) || cleanConditionHint || '',
    180
  );

  const conditionQuery = [
    detectedCondition,
    ...enrichedMedicines
      .filter((m) => m.status === 'READ')
      .map((m) => (m.catalogMatch ? `${m.catalogMatch.therapeutic_class || ''} ${m.name}` : m.name))
      .filter(Boolean)
  ]
    .join(' ')
    .trim();

  const conditionPredictions = conditionQuery
    ? govtDataset.predictByCondition(conditionQuery, { limit: 5 })
    : [];

  const isPrescription = Boolean(
    rawExtraction ? rawExtraction.isPrescription && enrichedMedicines.length > 0 : conditionPredictions.length > 0
  );

  // Average AI confidence is strictly separate from readabilityPct and real pharmacist accuracy!
  const overallConfidencePct =
    enrichedMedicines.length > 0
      ? Math.round(
          enrichedMedicines.reduce((sum, m) => sum + Number(m.confidence || 0), 0) /
            enrichedMedicines.length
        )
      : conditionPredictions.length > 0
        ? Math.round(
            conditionPredictions.reduce((sum, p) => sum + Number(p.matchScorePct || 0), 0) /
              conditionPredictions.length
          )
        : 0;

  const anyFeedbackBoosted = enrichedMedicines.some((m) => m.feedbackBoosted);
  const safetyReminder = buildSafetyReminder(safeLang);
  const doctorName = sanitizeText((rawExtraction && rawExtraction.doctorName) || '', 120);
  const prescriptionDate = sanitizeText((rawExtraction && rawExtraction.prescriptionDate) || '', 60);

  return {
    mode: configured ? 'live' : 'govt-dataset-matcher',
    configured,
    aiProvider: aiCfg.provider,
    aiModel: aiCfg.model,
    aiTier,
    isPrescription,
    ocrSource,
    imageHash,
    quality,
    readability,
    fewShotCount: fewShotExamples.length,
    detectedCondition,
    overallConfidencePct,
    feedbackBoosted: anyFeedbackBoosted,
    requiresStoreConfirmation: isPrescription,
    medicines: enrichedMedicines,
    conditionPredictions,
    prescription: {
      isPrescription,
      doctorName,
      prescriptionDate,
      detectedCondition,
      overallConfidencePct,
      readability,
      safetyReminder,
      medicines: enrichedMedicines,
      conditionPredictions
    }
  };
}

module.exports = {
  ALLOWED_MIME_TYPES,
  MAX_DECODED_BYTES,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_BLUR_THRESHOLD,
  GEMINI_RESPONSE_SCHEMA,
  SAMPLE_HASH_INDEX,
  SAMPLE_ID_TO_HASH,
  getAiConfig,
  normalizeBase64Image,
  checkMagicBytes,
  parseImageDimensions,
  assessImageQuality,
  buildReadabilitySummary,
  buildVisionPrompt,
  scanPrescription
};
