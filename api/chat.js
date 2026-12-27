'use strict';

const triage = require('../lib/triage');
const { applyCors, readJsonBody, sendJson } = require('../lib/http');

const MAX_MESSAGE_LENGTH = 1500;
const MAX_HISTORY_TURNS = 10;
const MAX_BODY_BYTES = 64 * 1024;
const REQUEST_TIMEOUT_MS = 10000;
const MODELS = ['gemini-2.5-flash', 'gemini-1.5-flash'];

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const trimmed = rawHistory.slice(-MAX_HISTORY_TURNS);
  const out = [];

  for (const turn of trimmed) {
    if (!turn || typeof turn !== 'object') continue;
    const roleRaw = String(turn.role || '').toLowerCase();
    const role =
      roleRaw === 'assistant' || roleRaw === 'model'
        ? 'model'
        : roleRaw === 'user'
          ? 'user'
          : null;
    const text =
      typeof turn.content === 'string'
        ? turn.content
        : typeof turn.text === 'string'
          ? turn.text
          : '';
    const cleaned = text.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!role || !cleaned) continue;

    out.push({ role, text: cleaned });
  }

  return out;
}

function buildGeminiContents(history, rawMessage) {
  const out = [];
  for (const h of history) {
    if (out.length === 0 && h.role !== 'user') continue;
    if (out.length > 0 && out[out.length - 1].role === h.role) {
      out[out.length - 1].parts[0].text = (
        out[out.length - 1].parts[0].text +
        '\n' +
        h.text
      ).slice(0, MAX_MESSAGE_LENGTH);
    } else {
      out.push({ role: h.role, parts: [{ text: h.text }] });
    }
  }
  if (out.length > 0 && out[out.length - 1].role === 'user') {
    out[out.length - 1].parts[0].text = (
      out[out.length - 1].parts[0].text +
      '\n' +
      rawMessage
    ).slice(0, MAX_MESSAGE_LENGTH);
  } else {
    out.push({ role: 'user', parts: [{ text: rawMessage }] });
  }
  return out;
}

function buildSystemPrompt(lang, triageResult) {
  const langRule =
    lang === 'en'
      ? 'Respond ONLY in clear, supportive English.'
      : 'Respond ONLY in natural, polite Hindi (Devanagari script), keeping medicine salt names accurate in Latin script.';

  const guidanceContext = triageResult.guidance
    ? [
        `Urgency: ${triageResult.guidance.urgency}`,
        `Immediate remedies: ${(triageResult.guidance.remedies || []).join(' | ')}`,
        `Watch for: ${(triageResult.guidance.watchFor || []).join(' | ')}`,
        `Govt salt references: ${(triageResult.guidance.suggestedSalts || [])
          .map((s) => `${s.brand_name} (${s.chemical_salt}) @ Rs ${s.jan_aushadhi_rate}`)
          .join(', ')}`
      ].join('\n')
    : '';

  return [
    'You are ArogyaMitra (आरोग्यमित्र), a comprehensive Indian digital healthcare assistant connecting symptom triage, doctor consultations, and PMBJP Jan Aushadhi generic salt care.',
    'RULES:',
    '1. Frame responses as part of an active, connected care platform (not passive disclaimers). Explain immediate safe self-care steps clearly and encourage booking an ArogyaMitra Partner Doctor consultation when clinical evaluation or a prescription is needed.',
    '2. Never invent prices or unverified drug doses; reference only the verified Govt dataset salts provided below when applicable, and advise confirmation with a doctor or partner medical store.',
    '3. For emergencies (chest pain, breathing trouble, fainting, severe bleeding, stroke, seizure, poisoning), instruct calling 112 immediately (and Tele-MANAS 14416 for mental health crisis).',
    '4. Keep replies concise with short bullet points.',
    langRule,
    guidanceContext ? `\nSTRUCTURED TRIAGE CONTEXT:\n${guidanceContext}` : ''
  ]
    .filter(Boolean)
    .join('\n');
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

  const lang = body.lang === 'hi' ? 'hi' : 'en';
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
  const triageContext =
    body.triageContext && typeof body.triageContext === 'object' ? body.triageContext : {};

  try {
    const result = await triage.evaluateTriage({
      message: rawMessage,
      history,
      triageContext,
      lang
    });

    const apiKey =
      typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';

    // Preserve strict emergency & followup stages deterministically; enrich guidance/general with Gemini when configured
    if (apiKey && (result.stage === 'guidance' || result.stage === 'general')) {
      const systemPrompt = buildSystemPrompt(lang, result);
      const contents = buildGeminiContents(history, rawMessage);
      for (const model of MODELS) {
        const liveReply = await callGeminiModel(model, apiKey, systemPrompt, contents);
        if (liveReply) {
          result.mode = 'live';
          result.configured = true;
          result.model = model;
          result.reply = liveReply;
          break;
        }
      }
    }

    return sendJson(res, 200, result);
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Symptom triage processing failed.'
    });
  }
};
