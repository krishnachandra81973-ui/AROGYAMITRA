'use strict';

const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

function sanitizeText(val, maxLen = 300) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseQuery(req) {
  const out = {};
  if (req && req.query && typeof req.query === 'object') {
    for (const [k, v] of Object.entries(req.query)) {
      if (v !== undefined) out[k] = Array.isArray(v) ? v[0] : String(v);
    }
  }
  const rawUrl = req && typeof req.url === 'string' ? req.url : '';
  const qIdx = rawUrl.indexOf('?');
  if (qIdx !== -1) {
    try {
      const params = new URLSearchParams(rawUrl.slice(qIdx + 1));
      for (const [k, v] of params.entries()) {
        if (!(k in out)) {
          out[k] = v;
        }
      }
    } catch (_) {
      // ignore malformed query strings
    }
  }
  return out;
}

function parseCookies(req) {
  const header = req && req.headers ? req.headers.cookie || req.headers.Cookie || '' : '';
  const cookies = {};
  if (!header || typeof header !== 'string') return cookies;
  const parts = header.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch (_) {
      cookies[key] = val;
    }
  }
  return cookies;
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value == null ? '' : String(value))}`];
  parts.push(`Path=${options.path || '/'}`);
  if (options.maxAge !== undefined && options.maxAge !== null) {
    parts.push(`Max-Age=${Math.floor(Number(options.maxAge))}`);
  }
  if (options.httpOnly !== false) {
    parts.push('HttpOnly');
  }
  parts.push(`SameSite=${options.sameSite || 'Lax'}`);
  if (options.secure) {
    parts.push('Secure');
  }
  if (options.domain) {
    parts.push(`Domain=${options.domain}`);
  }
  return parts.join('; ');
}

function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader ? res.getHeader('Set-Cookie') : undefined;
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

function isRequestHttps(req) {
  if (process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV)) return true;
  const proto = req && req.headers ? req.headers['x-forwarded-proto'] || '' : '';
  if (String(proto).toLowerCase().includes('https')) return true;
  return Boolean(req && req.socket && req.socket.encrypted);
}

function isOriginAllowed(req) {
  const origin = req && req.headers ? req.headers.origin : '';
  if (!origin) return true;
  const host = req && req.headers ? req.headers.host : '';
  try {
    const parsedOrigin = new URL(origin);
    if (host && parsedOrigin.host === host) return true;
    if (
      parsedOrigin.hostname === 'localhost' ||
      parsedOrigin.hostname === '127.0.0.1' ||
      parsedOrigin.hostname === '[::1]'
    ) {
      return true;
    }
  } catch (_) {
    return false;
  }
  const configured = String(process.env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!configured.length) return false;
  return configured.includes(origin) || configured.includes('*');
}

function applyCors(req, res) {
  const origin = req && req.headers ? req.headers.origin : '';
  if (!origin) return true;
  if (!isOriginAllowed(req)) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Admin-Key, X-Store-Key'
  );
  return true;
}

function setNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, status, data, headers = {}) {
  setNoStoreHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === 'set-cookie') {
      const list = Array.isArray(v) ? v : [v];
      for (const c of list) appendSetCookie(res, c);
    } else if (v !== undefined) {
      res.setHeader(k, v);
    }
  }
  res.statusCode = status;
  if (typeof res.json === 'function') {
    return res.json(data);
  }
  res.end(JSON.stringify(data));
}

function sendBytes(res, status, buffer, contentType = 'application/octet-stream', headers = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', contentType);
  for (const [k, v] of Object.entries(headers || {})) {
    if (v !== undefined) res.setHeader(k, v);
  }
  res.statusCode = status;
  res.end(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
}

async function readJsonBody(req, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  if (req && req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      const approxSize = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
      if (approxSize > maxBytes) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        throw err;
      }
      return req.body;
    }
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      return JSON.parse(trimmed);
    } catch (_) {
      const err = new Error('Invalid JSON body');
      err.statusCode = 400;
      throw err;
    }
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
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (_) {
    const err = new Error('Invalid JSON body');
    err.statusCode = 400;
    throw err;
  }
}

function getClientIp(req) {
  const xff = req && req.headers ? req.headers['x-forwarded-for'] : '';
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return (req && req.socket && req.socket.remoteAddress) || '127.0.0.1';
}

module.exports = {
  readJsonBody,
  sendJson,
  sendBytes,
  parseQuery,
  parseCookies,
  serializeCookie,
  appendSetCookie,
  isRequestHttps,
  isOriginAllowed,
  applyCors,
  setNoStoreHeaders,
  escapeHtml,
  sanitizeText,
  getClientIp
};
