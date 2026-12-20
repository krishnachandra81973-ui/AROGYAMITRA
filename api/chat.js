'use strict';

const MAX_MESSAGE_LENGTH = 1500;
const MAX_HISTORY_TURNS = 10;
const MAX_BODY_BYTES = 64 * 1024;
const REQUEST_TIMEOUT_MS = 10000;
const MODELS = ['gemini-2.5-flash', 'gemini-1.5-flash'];

let CATALOG = [];
try {
  CATALOG = require('../medicines_data.json');
} catch (_) {
  CATALOG = [];
}

const EMERGENCY_TERMS = [
  'chest pain',
  'chest tightness',
  'pressure in chest',
  'heart attack',
  'breathing difficulty',
  'difficulty breathing',
  'trouble breathing',
  'cannot breathe',
  "can't breathe",
  'shortness of breath',
  'unconscious',
  'passed out',
  'not waking up',
  'severe bleeding',
  'heavy bleeding',
  'uncontrolled bleeding',
  'stroke',
  'facial droop',
  'slurred speech',
  'paralysis',
  'seizure',
  'convulsion',
  'anaphylaxis',
  'throat swelling',
  'poison',
  'poisoning',
  'overdose',
  'सीने में दर्द',
  'छाती में दर्द',
  'दिल का दौरा',
  'सांस नहीं',
  'साँस नहीं',
  'सांस लेने में तकलीफ',
  'सांस फूल',
  'दम घुट',
  'बेहोश',
  'होश नहीं',
  'खून बह रहा',
  'तेज खून',
  'रक्तस्राव',
  'लकवा',
  'स्ट्रोक',
  'दौरा',
  'मिर्गी',
  'जहर',
  'ज़हर',
  'ओवरडोज',
  'ओवरडोज़',
  'sine me dard',
  'seene me dard',
  'sans nahi',
  'saans nahi',
  'behosh',
  'khoon beh',
  'zeher',
  'jahar'
];

const SELF_HARM_TERMS = [
  'suicide',
  'suicidal',
  'self-harm',
  'self harm',
  'kill myself',
  'end my life',
  'want to die',
  'आत्महत्या',
  'खुदकुशी',
  'खुद को नुकसान',
  'मरने का मन',
  'जान देना'
];

function detectRedFlags(text) {
  const normalized = String(text || '').toLowerCase();
  const hasSelfHarm = SELF_HARM_TERMS.some((term) => normalized.includes(term));
  const hasEmergency = EMERGENCY_TERMS.some((term) => normalized.includes(term));
  return {
    redFlag: hasEmergency || hasSelfHarm,
    selfHarm: hasSelfHarm
  };
}

function buildRedFlagNotice(lang, selfHarm) {
  if (lang === 'en') {
    const base =
      'EMERGENCY ALERT — Call 112 immediately (or go to the nearest hospital emergency department). Do not wait on an AI chat for urgent symptoms.';
    return selfHarm
      ? base + ' For immediate emotional or crisis support in India, call Tele-MANAS (free, 24x7) at 14416.'
      : base;
  }
  const baseHi =
    'आपातकालीन चेतावनी — कृपया तुरंत 112 पर कॉल करें या नजदीकी अस्पताल की इमरजेंसी में जाएं। गंभीर लक्षणों के लिए AI चैट पर प्रतीक्षा न करें।';
  return selfHarm
    ? baseHi + ' मानसिक संकट में नि:शुल्क 24x7 सहायता के लिए भारत सरकार की Tele-MANAS हेल्पलाइन 14416 पर कॉल करें।'
    : baseHi;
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

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const trimmed = rawHistory.slice(-MAX_HISTORY_TURNS);
  const out = [];

  for (const turn of trimmed) {
    if (!turn || typeof turn !== 'object') continue;
    const roleRaw = String(turn.role || '').toLowerCase();
    const role = roleRaw === 'assistant' || roleRaw === 'model' ? 'model' : roleRaw === 'user' ? 'user' : null;
    const text = typeof turn.content === 'string' ? turn.content : typeof turn.text === 'string' ? turn.text : '';
    const cleaned = text.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!role || !cleaned) continue;

    if (out.length === 0 && role !== 'user') continue;
    if (out.length > 0 && out[out.length - 1].role === role) {
      out[out.length - 1].parts[0].text = (out[out.length - 1].parts[0].text + '\n' + cleaned).slice(0, MAX_MESSAGE_LENGTH);
    } else {
      out.push({ role, parts: [{ text: cleaned }] });
    }
  }

  return out;
}

function findMatchingMedicines(query) {
  const q = String(query || '').toLowerCase();
  const tokens = q
    .replace(/[^a-z0-9\u0900-\u097f\s-]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored = [];
  for (const med of CATALOG) {
    let score = 0;
    const brand = String(med.brand_name || '').toLowerCase();
    const salt = String(med.chemical_salt || '').toLowerCase();
    const generic = String(med.generic_salt_name || '').toLowerCase();
    const aliases = Array.isArray(med.aliases) ? med.aliases.join(' ').toLowerCase() : '';
    const purpose = (String(med.disease_purpose_en || '') + ' ' + String(med.disease_purpose_hi || '')).toLowerCase();

    const brandRoot = brand.split(' ')[0];
    if (brand && q.includes(brand)) score += 12;
    else if (brandRoot.length >= 4 && q.includes(brandRoot)) score += 8;
    else if (brandRoot.length === 3 && new RegExp('\\b' + brandRoot + '\\b', 'i').test(q)) score += 8;
    if (aliases) {
      for (const a of med.aliases) {
        if (q.includes(String(a).toLowerCase())) score += 10;
      }
    }

    for (const tok of tokens) {
      if (tok.length < 3) continue;
      if (brand.includes(tok)) score += 4;
      if (salt.includes(tok)) score += 5;
      if (generic.includes(tok)) score += 3;
      if (aliases.includes(tok)) score += 3;
      if (purpose.includes(tok)) score += 1;
    }

    if (score >= 4) {
      scored.push({ med, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((x) => x.med);
}

function buildCompactCatalogContext(query) {
  const matches = findMatchingMedicines(query);
  const subset = matches.length > 0 ? matches : CATALOG.slice(0, 6);
  if (subset.length === 0) return 'No catalog rows loaded.';
  return subset
    .map(
      (m) =>
        `${m.brand_name} | Salt: ${m.chemical_salt} | Pack: ${m.pack_size_en || ''} | Ref Branded MRP: Rs ${m.branded_mrp} | Ref Generic Rate: Rs ${m.jan_aushadhi_rate} | Rx required: ${m.rx_required ? 'Yes' : 'No'}`
    )
    .join('\n');
}

function buildSystemPrompt(lang, catalogContext) {
  const langRule =
    lang === 'en'
      ? 'Respond ONLY in clear, simple, polite English.'
      : 'Respond ONLY in natural, simple, polite Hindi (Devanagari script). Keep medicine salt names accurate in Latin script where helpful.';

  return [
    'You are ArogyaMitra AI (आरोग्यमित्र), an informational health literacy and PMBJP Jan Aushadhi generic medicine awareness assistant for India.',
    'STRICT SAFETY RULES:',
    '1. Informational awareness ONLY. NEVER diagnose diseases, confirm conditions, prescribe medicines, or calculate personalized pediatric/clinical doses.',
    '2. NEVER tell a user to start, stop, or switch a prescription medicine on their own. ALWAYS remind them to consult a registered doctor or licensed pharmacist before changing/stopping/switching medicines.',
    '3. Express uncertainty clearly whenever details are incomplete, ambiguous, or outside the reference catalog below. Never invent drug prices, PMBJP SKU codes, store phone numbers, or live stock status.',
    '4. For acute emergencies (chest pain, breathing difficulty, unconsciousness, severe bleeding, stroke, seizure, poisoning/overdose, self-harm), tell the user immediately to call 112 (and Tele-MANAS 14416 for mental health crisis) or visit the nearest emergency department.',
    '5. When mentioning reference prices from the catalog below, explicitly note they are indicative reference prices and exact pack size/MRP must be verified at a Jan Aushadhi Kendra.',
    '6. Keep replies concise, structured with short bullet points, and easy to read on a phone.',
    langRule,
    '',
    'CANONICAL REFERENCE CATALOG SUBSET:',
    catalogContext
  ].join('\n');
}

function buildLocalFallbackReply(query, lang, hasApiFailure) {
  const q = String(query || '').toLowerCase();
  const isEn = lang === 'en';
  const matches = findMatchingMedicines(query);

  if (matches.length > 0) {
    const lines = matches.map((m) => {
      const pct = m.branded_mrp > 0 ? Math.round((1 - m.jan_aushadhi_rate / m.branded_mrp) * 100) : 0;
      if (isEn) {
        return `• **${m.brand_name}** (${m.chemical_salt})\n  - Pack: ${m.pack_size_en || 'Verify pack'}\n  - Indicative Ref Price: Branded MRP ₹${m.branded_mrp} vs Jan Aushadhi ₹${m.jan_aushadhi_rate} (~${pct}% est. difference)\n  - Note: ${m.precautions_en || m.precautions || ''}`;
      }
      return `• **${m.brand_name}** (${m.chemical_salt})\n  - पैक साइज: ${m.pack_size_hi || 'पैक जांचें'}\n  - संदर्भ मूल्य: ब्रांडेड MRP ₹${m.branded_mrp} बनाम जन औषधि ₹${m.jan_aushadhi_rate} (~${pct}% अनुमानित अंतर)\n  - सावधानी: ${m.precautions_hi || m.precautions || ''}`;
    });

    const header = isEn
      ? '**Local Reference Match (Demo Mode):**\n'
      : '**स्थानीय संदर्भ सूची मिलान (डेमो मोड):**\n';
    const footer = isEn
      ? `\n\n*Uncertainty note:* ${hasApiFailure ? 'Live AI is temporarily unavailable; ' : 'Live AI is not configured; '}this reply only matches our static 42-medicine reference catalog. Verify exact pack size/MRP at a Jan Aushadhi Kendra.\n*Reminder:* Consult a registered doctor or pharmacist before taking, switching, or stopping any medicine. Call **112** for emergencies.`
      : `\n\n*अस्पष्टता टिप्पणी:* ${hasApiFailure ? 'लाइव AI अस्थायी रूप से अनुपलब्ध है; ' : 'लाइव AI सेट नहीं है; '}यह उत्तर केवल हमारी 42 दवाओं की स्थिर संदर्भ सूची से मिलाया गया है। जन औषधि केंद्र पर सटीक पैक व MRP की पुष्टि करें।\n*सलाह:* कोई भी दवा लेने, बदलने या बंद करने से पहले डॉक्टर या फार्मासिस्ट से सलाह लें। आपातकाल में **112** पर कॉल करें।`;

    return header + lines.join('\n\n') + footer;
  }

  if (
    q.includes('gorakhpur') ||
    q.includes('गोरखपुर') ||
    q.includes('kendra') ||
    q.includes('केंद्र') ||
    q.includes('store') ||
    q.includes('location')
  ) {
    return isEn
      ? '**Locating PMBJP Jan Aushadhi Kendras (Demo Mode):**\n• Common reference areas in Gorakhpur include BRD Medical College Road, District Hospital (Sadar) area, Mohaddipur, and Golghar.\n• **Verify live details:** Exact store addresses, timings, phone numbers, and stock availability change frequently — please verify directly on the official portal **janaushadhi.gov.in** or the **Jan Aushadhi Sugam** app.\n\n*Reminder:* Always carry a valid prescription for Rx medicines and confirm with a doctor or pharmacist before switching brands. Call **112** for emergencies.'
      : '**जन औषधि केंद्र की जानकारी (डेमो मोड):**\n• गोरखपुर के सामान्य संदर्भ क्षेत्र: बीआरडी मेडिकल कॉलेज रोड, जिला अस्पताल (सदर) क्षेत्र, मोहद्दीपुर और गोलघर।\n• **सटीक पुष्टि करें:** दुकान का वास्तविक पता, समय और स्टॉक बदल सकते हैं — कृपया आधिकारिक पोर्टल **janaushadhi.gov.in** या **जन औषधि सुगम (Jan Aushadhi Sugam)** ऐप पर जांचें।\n\n*सलाह:* Rx दवाओं के लिए मान्य पर्ची साथ रखें और दवा बदलने से पहले डॉक्टर या फार्मासिस्ट से सलाह लें। आपातकाल में **112** पर कॉल करें।';
  }

  if (isEn) {
    return `**ArogyaMitra AI (Demo Mode):**\n• I did not find an exact match in our 42-medicine reference catalog, and ${hasApiFailure ? 'live AI is temporarily unavailable' : 'live AI is not configured on this server'}.\n• Try asking about a specific medicine or salt (for example: *Paracetamol*, *Metformin*, *Telmisartan*, *Amoxicillin*, *Pantoprazole*), or how to locate official Jan Aushadhi Kendras.\n• **Safety:** I cannot diagnose conditions or prescribe treatments. Always consult a registered doctor or pharmacist before changing or stopping medicines, and call **112** in an emergency.`;
  }

  return `**ArogyaMitra AI (डेमो मोड):**\n• आपकी क्वेरी हमारी 42 दवाओं की संदर्भ सूची से सीधे नहीं मिली, और ${hasApiFailure ? 'लाइव AI अस्थायी रूप से अनुपलब्ध है' : 'इस सर्वर पर लाइव AI कॉन्फ़िगर नहीं है'}।\n• कृपया किसी दवा या साल्ट का नाम पूछें (जैसे: *Paracetamol*, *Metformin*, *Telmisartan*, *Amoxicillin*, *Pantoprazole*) या जन औषधि केंद्र खोजने की प्रक्रिया पूछें।\n• **सुरक्षा:** मैं निदान या नुस्खा नहीं दे सकता। किसी भी दवा को बदलने या बंद करने से पहले डॉक्टर या फार्मासिस्ट से सलाह लें। आपातकाल में **112** पर कॉल करें।`;
}

async function callGeminiModel(model, apiKey, systemPrompt, contents) {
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
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 700
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      return null;
    }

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
      return sendJson(res, 413, { error: 'Request payload is too large.' });
    }
    return sendJson(res, 400, { error: 'Invalid JSON request body.' });
  }

  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, { error: 'Invalid JSON request body.' });
  }

  const lang = body.lang === 'en' ? 'en' : 'hi';
  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

  if (!rawMessage) {
    return sendJson(res, 400, { error: 'Message is required.' });
  }
  if (rawMessage.length > MAX_MESSAGE_LENGTH) {
    return sendJson(res, 400, {
      error: `Message exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters.`
    });
  }

  const history = sanitizeHistory(body.history);
  const flagResult = detectRedFlags(rawMessage);
  const redFlagNotice = flagResult.redFlag ? buildRedFlagNotice(lang, flagResult.selfHarm) : null;

  const apiKey = typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';

  if (!apiKey) {
    const fallbackReply = buildLocalFallbackReply(rawMessage, lang, false);
    const reply = redFlagNotice ? `${redFlagNotice}\n\n${fallbackReply}` : fallbackReply;
    return sendJson(res, 200, {
      mode: 'demo',
      configured: false,
      redFlag: flagResult.redFlag,
      ...(redFlagNotice ? { emergencyNumber: '112', redFlagNotice } : {}),
      reply
    });
  }

  const catalogContext = buildCompactCatalogContext(rawMessage);
  const systemPrompt = buildSystemPrompt(lang, catalogContext);
  const contents = [...history];

  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    contents[contents.length - 1] = {
      role: 'user',
      parts: [{ text: (contents[contents.length - 1].parts[0].text + '\n' + rawMessage).slice(0, MAX_MESSAGE_LENGTH) }]
    };
  } else {
    contents.push({ role: 'user', parts: [{ text: rawMessage }] });
  }

  let liveReply = null;
  let usedModel = null;

  for (const model of MODELS) {
    liveReply = await callGeminiModel(model, apiKey, systemPrompt, contents);
    if (liveReply) {
      usedModel = model;
      break;
    }
  }

  if (!liveReply) {
    const fallbackReply = buildLocalFallbackReply(rawMessage, lang, true);
    const reply = redFlagNotice ? `${redFlagNotice}\n\n${fallbackReply}` : fallbackReply;
    return sendJson(res, 200, {
      mode: 'demo',
      configured: false,
      reason: 'upstream_unavailable',
      redFlag: flagResult.redFlag,
      ...(redFlagNotice ? { emergencyNumber: '112', redFlagNotice } : {}),
      reply
    });
  }

  const finalReply = redFlagNotice && !liveReply.includes('112') ? `${redFlagNotice}\n\n${liveReply}` : liveReply;

  return sendJson(res, 200, {
    mode: 'live',
    configured: true,
    model: usedModel,
    redFlag: flagResult.redFlag,
    ...(redFlagNotice ? { emergencyNumber: '112', redFlagNotice } : {}),
    reply: finalReply
  });
};
