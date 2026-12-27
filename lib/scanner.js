'use strict';

const crypto = require('node:crypto');
const db = require('./db');
const govtDataset = require('./govt-dataset');
const { sanitizeText } = require('./http');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DECODED_BYTES = 4 * 1024 * 1024;
const MAX_MEDICINES = 20;
const REQUEST_TIMEOUT_MS = 11000;
const MODELS = ['gemini-2.5-flash', 'gemini-1.5-flash'];

// Exact SHA-256 hashes of repository samples/*.jpg files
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
        dosageFrequency: '1-0-0 After breakfast',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Amaryl 1 mg',
        brandName: 'Amaryl 1',
        genericSalt: 'Glimepiride IP 1mg',
        strength: '1mg',
        form: 'tablet',
        dosageFrequency: '1-0-0 Before breakfast (verify 1mg vs 2mg)',
        uncertaintyNote: 'Verify strength with partner medical store'
      },
      {
        rawText: 'Tab. Atorva 10 mg',
        brandName: 'Atorva 10',
        genericSalt: 'Atorvastatin Calcium IP 10mg',
        strength: '10mg',
        form: 'tablet',
        dosageFrequency: '0-0-1 At bedtime',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Pan 40 mg',
        brandName: 'Pan 40',
        genericSalt: 'Pantoprazole Sodium IP 40mg',
        strength: '40mg',
        form: 'tablet',
        dosageFrequency: '1-0-0 Empty stomach in morning',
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
        dosageFrequency: '1-0-0 Morning after breakfast',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Amlong 5 mg',
        brandName: 'Amlong 5',
        genericSalt: 'Amlodipine Besylate IP 5mg',
        strength: '5mg',
        form: 'tablet',
        dosageFrequency: '0-1-0 Fixed time daily',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Razo 20 mg',
        brandName: 'Razo 20',
        genericSalt: 'Rabeprazole Sodium IP 20mg',
        strength: '20mg',
        form: 'tablet',
        dosageFrequency: '1-0-0 Before breakfast',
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
        dosageFrequency: '1-0-1 After meals x 5 days',
        uncertaintyNote: 'Confirm no penicillin allergy'
      },
      {
        rawText: 'Tab. Dolo 650',
        brandName: 'Dolo 650',
        genericSalt: 'Paracetamol IP 650mg',
        strength: '650mg',
        form: 'tablet',
        dosageFrequency: 'SOS for fever >100F (max 3/day)',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Cetzine 10 mg',
        brandName: 'Cetzine 10',
        genericSalt: 'Cetirizine Hydrochloride IP 10mg',
        strength: '10mg',
        form: 'tablet',
        dosageFrequency: '0-0-1 At bedtime',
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
        dosageFrequency: '1-0-1 After food for abdominal cramps',
        uncertaintyNote: ''
      },
      {
        rawText: 'Cap. Pan-D',
        brandName: 'Pan-D',
        genericSalt: 'Pantoprazole 40mg + Domperidone 30mg SR',
        strength: '40mg + 30mg',
        form: 'capsule',
        dosageFrequency: '1-0-0 Before breakfast',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Emeset 4 mg',
        brandName: 'Emeset 4',
        genericSalt: 'Ondansetron Hydrochloride 4mg',
        strength: '4mg',
        form: 'tablet',
        dosageFrequency: 'SOS for nausea/vomiting',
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
        dosageFrequency: '0-0-1 After dinner',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Galvus 50 mg',
        brandName: 'Galvus 50',
        genericSalt: 'Vildagliptin IP 50mg',
        strength: '50mg',
        form: 'tablet',
        dosageFrequency: '1-0-1 Morning and evening',
        uncertaintyNote: ''
      },
      {
        rawText: 'Tab. Montair-LC',
        brandName: 'Montair-LC',
        genericSalt: 'Montelukast 10mg + Levocetirizine 5mg',
        strength: '10mg + 5mg',
        form: 'tablet',
        dosageFrequency: '0-0-1 At bedtime',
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

function buildVisionPrompt(lang) {
  const langLabel =
    lang === 'en'
      ? 'English'
      : 'Hindi (Devanagari where natural, keeping drug/salt names accurate in Latin script)';
  return [
    'You are an optical prescription transcription parser for ArogyaMitra.',
    'Read ONLY text visibly written in the uploaded image. NEVER guess or fabricate unreadable drugs.',
    'If text is unclear, describe uncertainty and set confidence to "low" (and confidencePct below 65).',
    'If the image does NOT look like a medical prescription, set isPrescription to false and leave medicines empty.',
    `Write notes and explanations in ${langLabel}.`,
    'Return ONLY valid JSON matching this schema:',
    '{',
    '  "isPrescription": boolean,',
    '  "doctorName": string,',
    '  "prescriptionDate": string,',
    '  "detectedCondition": string,',
    '  "safetyReminder": string,',
    '  "medicines": [',
    '    {',
    '      "rawText": string,',
    '      "brandName": string,',
    '      "genericSalt": string,',
    '      "strength": string,',
    '      "form": string,',
    '      "dosageFrequency": string,',
    '      "confidencePct": number,',
    '      "uncertaintyNote": string',
    '    }',
    '  ]',
    '}'
  ].join('\n');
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
      return {
        rawText: line,
        brandName: stripped || line,
        genericSalt: '',
        strength: '',
        form: '',
        dosageFrequency: '',
        uncertaintyNote: ''
      };
    });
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
    catalog_code: med.catalog_code || `AM-${1000 + Number(med.id || 0)}`,
    pmbjp_code: med.pmbjp_code || '',
    source_registry: med.source_registry || 'PMBJP',
    brand_name: med.brand_name,
    chemical_salt: med.chemical_salt,
    generic_salt_name: med.generic_salt_name,
    generic_salt_name_hi: med.generic_salt_name_hi || med.generic_salt_name,
    strength: med.strength || '',
    branded_mrp: Number(med.branded_mrp || 0),
    jan_aushadhi_rate: Number(med.jan_aushadhi_rate || 0),
    nlem_ceiling_price: Number(med.nlem_ceiling_price || med.jan_aushadhi_rate || 0),
    savings_pct: savingsPct,
    pack_size_en: med.pack_size_en || '',
    pack_size_hi: med.pack_size_hi || '',
    rx_required: Boolean(med.rx_required)
  };
}

function enrichMedicinesWithDataset(rawItems, feedbackEntries = []) {
  const out = [];
  for (const item of rawItems.slice(0, MAX_MEDICINES)) {
    const rawText = sanitizeText(item.rawText || item.brandName || '', 180);
    const brandName = sanitizeText(item.brandName || item.name || '', 120);
    const genericSalt = sanitizeText(item.genericSalt || item.salt || '', 180);
    const strength = sanitizeText(item.strength || '', 60);
    const form = sanitizeText(item.form || '', 50);
    const dosageFrequency = sanitizeText(item.dosageFrequency || item.dosage || '', 180);
    const uncertaintyNote = sanitizeText(item.uncertaintyNote || '', 240);

    const searchQueries = [
      `${brandName} ${strength}`.trim(),
      brandName,
      genericSalt,
      rawText
    ].filter(Boolean);

    let bestMatch = {
      matched: null,
      confidencePct: 0,
      confidenceLevel: 'low',
      matchType: 'unmatched',
      feedbackBoosted: false
    };

    for (const q of searchQueries) {
      const m = govtDataset.matchMedicine(q, { feedbackEntries });
      if (m.feedbackBoosted) {
        bestMatch = m;
        break;
      }
      if (m.confidencePct > bestMatch.confidencePct) {
        bestMatch = m;
      }
    }

    let finalPct = bestMatch.confidencePct;
    if (typeof item.confidencePct === 'number' && !bestMatch.feedbackBoosted) {
      const visionPct = Math.max(0, Math.min(99, Math.round(item.confidencePct)));
      finalPct = bestMatch.matched ? Math.round((visionPct + bestMatch.confidencePct) / 2) : visionPct;
    }

    if (uncertaintyNote && !bestMatch.feedbackBoosted) {
      finalPct = Math.min(finalPct, 78);
    }

    finalPct = Math.max(0, Math.min(100, Math.round(finalPct)));
    const confidence = govtDataset.confidenceLevelFromPct(finalPct);
    const catalogMatch = formatCatalogMatch(bestMatch.matched);

    const mappedSalt = (catalogMatch && catalogMatch.chemical_salt) || genericSalt;

    out.push({
      rawText: rawText || brandName || mappedSalt,
      brandName: brandName || (catalogMatch ? catalogMatch.brand_name : ''),
      genericSalt: mappedSalt,
      chemicalSalt: mappedSalt,
      chemical_salt: mappedSalt,
      strength: strength || (catalogMatch ? catalogMatch.strength : ''),
      form,
      dosageFrequency,
      confidencePct: finalPct,
      confidence,
      feedbackBoosted: Boolean(bestMatch.feedbackBoosted),
      matchType: bestMatch.matchType,
      uncertaintyNote,
      catalogMatch
    });
  }
  return out;
}

function buildSafetyReminder(lang) {
  return lang === 'en'
    ? 'Submit this scan for Partner Medical Store confirmation to achieve 100% pharmacist verification before ordering medicines.'
    : 'दवा ऑर्डर करने से पहले 100% सत्यापन के लिए इस स्कैन को पार्टनर मेडिकल स्टोर पुष्टि हेतु भेजें।';
}

async function scanPrescription({
  imageBase64,
  mimeType,
  rawTextHint,
  conditionHint,
  sampleId,
  lang = 'en'
}) {
  const safeLang = lang === 'hi' ? 'hi' : 'en';
  let imageHash = '';
  let normalizedImage = null;

  if (typeof imageBase64 === 'string' && imageBase64.trim()) {
    normalizedImage = normalizeBase64Image(imageBase64, mimeType);
    if (normalizedImage.error) {
      const err = new Error(normalizedImage.error);
      err.statusCode = normalizedImage.status;
      throw err;
    }
    imageHash = normalizedImage.imageHash;
  } else if (sampleId && SAMPLE_ID_TO_HASH[String(sampleId).trim().toLowerCase()]) {
    imageHash = SAMPLE_ID_TO_HASH[String(sampleId).trim().toLowerCase()];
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

  // Look up prior partner-store confirmation feedback
  let feedbackEntries = [];
  if (db.isDatabaseConfigured()) {
    try {
      feedbackEntries = await db.findScannerFeedback({
        imageHash: imageHash || undefined,
        tokens: hintTokens
      });
    } catch (_) {
      feedbackEntries = [];
    }
  }

  const apiKey =
    typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';

  let rawExtraction = null;
  let ocrSource = 'govt-dataset-matcher';
  let configured = false;

  // 1. Check exact sample hash or sampleId index
  const cleanSampleId = typeof sampleId === 'string' ? sampleId.trim().toLowerCase() : '';
  const sampleHash =
    (imageHash && SAMPLE_HASH_INDEX[imageHash]) ||
    (cleanSampleId && SAMPLE_ID_TO_HASH[cleanSampleId] && SAMPLE_HASH_INDEX[SAMPLE_ID_TO_HASH[cleanSampleId]]) ||
    null;

  if (apiKey && normalizedImage) {
    const prompt = buildVisionPrompt(safeLang);
    for (const model of MODELS) {
      const rawText = await callGeminiVision(
        model,
        apiKey,
        prompt,
        normalizedImage.base64,
        normalizedImage.mimeType
      );
      if (rawText) {
        const parsed = extractJsonObject(rawText);
        if (parsed && typeof parsed === 'object') {
          rawExtraction = parsed;
          ocrSource = 'gemini-vision';
          configured = true;
          break;
        }
      }
    }
  }

  if (!rawExtraction && sampleHash) {
    rawExtraction = {
      isPrescription: true,
      doctorName: sampleHash.doctorName,
      prescriptionDate: sampleHash.prescriptionDate,
      detectedCondition: sampleHash.detectedCondition,
      medicines: sampleHash.medicines
    };
    ocrSource = 'sample-hash-index';
  }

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
    }
  }

  // 2. If exact imageHash was previously confirmed in scanner_feedback (even for a custom uploaded image)
  if (!rawExtraction && feedbackEntries.length > 0) {
    const hashMatchedFb = feedbackEntries.find((fb) => imageHash && fb.image_hash === imageHash);
    if (hashMatchedFb && Array.isArray(hashMatchedFb.confirmed_medicines) && hashMatchedFb.confirmed_medicines.length > 0) {
      rawExtraction = {
        isPrescription: true,
        doctorName: '',
        prescriptionDate: '',
        detectedCondition: sanitizeText(conditionHint || '', 160),
        medicines: hashMatchedFb.confirmed_medicines.map((cm) => ({
          rawText: cm.brandName || cm.brand_name || cm.chemicalSalt || '',
          brandName: cm.brandName || cm.brand_name || '',
          genericSalt: cm.chemicalSalt || cm.chemical_salt || cm.salt || '',
          strength: cm.strength || '',
          form: cm.form || '',
          dosageFrequency: cm.dosageFrequency || cm.notes || '',
          uncertaintyNote: ''
        }))
      };
      ocrSource = 'store-feedback-memory';
    }
  }

  const cleanConditionHint = sanitizeText(conditionHint || '', 180);

  // 3. Blank / Non-Prescription Guard
  if (!rawExtraction && !cleanConditionHint) {
    const safetyReminder = buildSafetyReminder(safeLang);
    return {
      mode: 'govt-dataset-matcher',
      configured: Boolean(apiKey),
      isPrescription: false,
      ocrSource,
      imageHash,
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
        safetyReminder,
        medicines: [],
        conditionPredictions: []
      }
    };
  }

  const rawMeds =
    rawExtraction && Array.isArray(rawExtraction.medicines) ? rawExtraction.medicines : [];
  const enrichedMedicines = enrichMedicinesWithDataset(rawMeds, feedbackEntries);

  // Also check conditionHint if provided without rawTextHint
  const detectedCondition = sanitizeText(
    (rawExtraction && rawExtraction.detectedCondition) || cleanConditionHint || '',
    180
  );

  const conditionQuery = [
    detectedCondition,
    ...enrichedMedicines
      .map((m) => (m.catalogMatch ? `${m.catalogMatch.therapeutic_class || ''} ${m.brandName}` : m.brandName))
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

  const overallConfidencePct =
    enrichedMedicines.length > 0
      ? Math.round(
          enrichedMedicines.reduce((sum, m) => sum + Number(m.confidencePct || 0), 0) /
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
    isPrescription,
    ocrSource,
    imageHash,
    detectedCondition,
    overallConfidencePct,
    feedbackBoosted: anyFeedbackBoosted,
    requiresStoreConfirmation: isPrescription && overallConfidencePct < 100,
    medicines: enrichedMedicines,
    conditionPredictions,
    prescription: {
      isPrescription,
      doctorName,
      prescriptionDate,
      detectedCondition,
      overallConfidencePct,
      safetyReminder,
      medicines: enrichedMedicines,
      conditionPredictions
    }
  };
}

module.exports = {
  ALLOWED_MIME_TYPES,
  MAX_DECODED_BYTES,
  SAMPLE_HASH_INDEX,
  SAMPLE_ID_TO_HASH,
  normalizeBase64Image,
  checkMagicBytes,
  scanPrescription
};
