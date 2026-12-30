'use strict';

const crypto = require('node:crypto');
const { parseCookies, serializeCookie, appendSetCookie, isRequestHttps } = require('./http');

const SESSION_COOKIE = 'am_session';
const STORE_COOKIE = 'am_store_session';
const ADMIN_COOKIE = 'am_admin_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const PORTAL_TTL_SECONDS = 12 * 60 * 60;

function isTestFallbackAllowed() {
  return (
    String(process.env.OTP_TRANSPORT || '').trim().toLowerCase() === 'mock' ||
    String(process.env.NODE_ENV || '').trim().toLowerCase() === 'test'
  );
}

function getSessionSecret() {
  const secret = String(process.env.SESSION_SECRET || '').trim();
  if (secret) return secret;
  if (isTestFallbackAllowed()) {
    return 'arogyamitra-test-only-session-secret-do-not-use-in-prod';
  }
  const err = new Error('Server session configuration error: SESSION_SECRET is not set.');
  err.statusCode = 500;
  throw err;
}

function base64UrlEncode(input) {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function signPayload(payloadObj, ttlSeconds = SESSION_TTL_SECONDS) {
  const secret = getSessionSecret();
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payloadObj,
    iat: nowSec,
    exp: nowSec + ttlSeconds
  };
  const encoded = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  let secret;
  try {
    secret = getSessionSecret();
  } catch (_) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded));
    if (!parsed || typeof parsed !== 'object') return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || nowSec >= Number(parsed.exp)) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function getBearerToken(req) {
  const auth = req && req.headers ? req.headers.authorization || req.headers.Authorization || '' : '';
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function extractToken(req, cookieName) {
  const cookies = parseCookies(req);
  if (cookies[cookieName]) return cookies[cookieName];
  return getBearerToken(req);
}

function verifyAccessKey(providedKey, configuredKey) {
  const expected = String(configuredKey || '').trim();
  const given = String(providedKey || '').trim();
  if (!expected || !given) return false;
  const hashA = crypto.createHash('sha256').update(given, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// ---------------------------------------------------------------------------
// Patient Session (am_session)
// ---------------------------------------------------------------------------

function issuePatientSession(res, req, user) {
  const payload = {
    sub: user.id,
    email: user.email,
    full_name: user.full_name,
    phone: user.phone,
    role: user.role || 'patient',
    email_verified: Boolean(user.email_verified)
  };
  const token = signPayload(payload, SESSION_TTL_SECONDS);
  const cookie = serializeCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    secure: isRequestHttps(req)
  });
  if (res) appendSetCookie(res, cookie);
  return { token, cookie, user: payload };
}

function getPatientSession(req) {
  const token = extractToken(req, SESSION_COOKIE);
  const payload = verifyToken(token);
  if (!payload || !payload.email) return null;
  if (payload.role && payload.role !== 'patient' && payload.role !== 'user') return null;
  return {
    authenticated: true,
    token,
    user: {
      id: payload.sub,
      email: payload.email,
      full_name: payload.full_name,
      phone: payload.phone,
      role: payload.role || 'patient',
      email_verified: Boolean(payload.email_verified)
    }
  };
}

function requirePatientSession(req) {
  const session = getPatientSession(req);
  if (!session) {
    const err = new Error('Authentication required. Please verify your Gmail OTP to continue.');
    err.statusCode = 401;
    throw err;
  }
  return session;
}

function clearSessionCookie(res, req, cookieName = SESSION_COOKIE) {
  const cookie = serializeCookie(cookieName, '', {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: 0,
    secure: isRequestHttps(req)
  });
  if (res) appendSetCookie(res, cookie);
  return cookie;
}

// ---------------------------------------------------------------------------
// Partner Medical Store Session (am_store_session / PARTNER_STORE_ACCESS_KEY)
// ---------------------------------------------------------------------------

function issueStoreSession(res, req, storeOrId = null) {
  const details =
    storeOrId && typeof storeOrId === 'object'
      ? storeOrId
      : { store_id: storeOrId || null };
  const payload = {
    role: 'partner_store',
    store_id: details.store_id || null,
    account_id: details.account_id || null,
    email: details.email || null,
    pharmacist_name: details.pharmacist_name || null,
    reg_no: details.reg_no || null
  };
  const token = signPayload(payload, PORTAL_TTL_SECONDS);
  const cookie = serializeCookie(STORE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: PORTAL_TTL_SECONDS,
    secure: isRequestHttps(req)
  });
  if (res) appendSetCookie(res, cookie);
  return { token, cookie, store: payload };
}

function getAdminSession(req) {
  const configured = String(process.env.ADMIN_ACCESS_KEY || '').trim();
  if (!configured) return null;
  const headerKey =
    (req && req.headers && (req.headers['x-admin-key'] || req.headers['X-Admin-Key'])) || '';
  if (headerKey && verifyAccessKey(headerKey, configured)) {
    return { authenticated: true, role: 'admin', via: 'header' };
  }
  const bearer = getBearerToken(req);
  if (bearer && verifyAccessKey(bearer, configured)) {
    return { authenticated: true, role: 'admin', via: 'bearer-key' };
  }
  const cookies = parseCookies(req);
  const token = cookies[ADMIN_COOKIE] || bearer;
  const payload = verifyToken(token);
  if (payload && payload.role === 'admin') {
    return { authenticated: true, role: 'admin', via: 'session' };
  }
  return null;
}

function requireAdminSession(req) {
  const configured = String(process.env.ADMIN_ACCESS_KEY || '').trim();
  if (!configured) {
    const err = new Error('Admin portal access is not configured (ADMIN_ACCESS_KEY is unset).');
    err.statusCode = 403;
    throw err;
  }
  const session = getAdminSession(req);
  if (!session) {
    const err = new Error('Unauthorized: Valid Admin access key or session is required.');
    err.statusCode = 401;
    throw err;
  }
  return session;
}

function issueAdminSession(res, req) {
  const payload = { role: 'admin' };
  const token = signPayload(payload, PORTAL_TTL_SECONDS);
  const cookie = serializeCookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: PORTAL_TTL_SECONDS,
    secure: isRequestHttps(req)
  });
  if (res) appendSetCookie(res, cookie);
  return { token, cookie };
}

function getStoreSession(req) {
  const admin = getAdminSession(req);
  if (admin) {
    return {
      authenticated: true,
      role: 'admin',
      storeId: null,
      accountId: null,
      email: 'admin',
      pharmacistName: 'Admin',
      regNo: null,
      via: admin.via
    };
  }
  const cookies = parseCookies(req);
  const bearer = getBearerToken(req);
  const token = cookies[STORE_COOKIE] || bearer;
  const payload = verifyToken(token);
  if (payload && payload.role === 'partner_store') {
    return {
      authenticated: true,
      role: 'partner_store',
      storeId: payload.store_id || null,
      accountId: payload.account_id || null,
      email: payload.email || null,
      pharmacistName: payload.pharmacist_name || null,
      regNo: payload.reg_no || null,
      via: 'session'
    };
  }
  const configured = String(process.env.PARTNER_STORE_ACCESS_KEY || '').trim();
  if (!configured) return null;
  const headerKey =
    (req && req.headers && (req.headers['x-store-key'] || req.headers['X-Store-Key'])) || '';
  if (headerKey && verifyAccessKey(headerKey, configured)) {
    return {
      authenticated: true,
      role: 'partner_store',
      storeId: null,
      accountId: null,
      email: 'partner-store-key',
      pharmacistName: 'Partner Pharmacist',
      regNo: null,
      via: 'header'
    };
  }
  if (bearer && verifyAccessKey(bearer, configured)) {
    return {
      authenticated: true,
      role: 'partner_store',
      storeId: null,
      accountId: null,
      email: 'partner-store-key',
      pharmacistName: 'Partner Pharmacist',
      regNo: null,
      via: 'bearer-key'
    };
  }
  return null;
}

function requireStoreSession(req) {
  const session = getStoreSession(req);
  if (session) return session;
  const storeConfigured = String(process.env.PARTNER_STORE_ACCESS_KEY || '').trim();
  const adminConfigured = String(process.env.ADMIN_ACCESS_KEY || '').trim();
  const hasScopedCookie = Boolean(parseCookies(req)[STORE_COOKIE]);
  if (!storeConfigured && !adminConfigured && !hasScopedCookie) {
    const err = new Error(
      'Unauthorized: Sign in with a pharmacist account or configure PARTNER_STORE_ACCESS_KEY.'
    );
    err.statusCode = 401;
    throw err;
  }
  const err = new Error('Unauthorized: Partner Medical Store credentials required.');
  err.statusCode = 401;
  throw err;
}

function getActorSummary(req) {
  const admin = getAdminSession(req);
  if (admin) return { role: 'admin', email: 'admin', id: null };
  const store = getStoreSession(req);
  if (store) {
    return {
      role: 'partner_store',
      email: store.email || 'partner-store',
      id: store.accountId || store.storeId || null
    };
  }
  const patient = getPatientSession(req);
  if (patient) {
    return {
      role: 'patient',
      email: patient.user.email,
      id: patient.user.id || null
    };
  }
  return { role: 'anonymous', email: 'anonymous', id: null };
}

module.exports = {
  SESSION_COOKIE,
  STORE_COOKIE,
  ADMIN_COOKIE,
  SESSION_TTL_SECONDS,
  PORTAL_TTL_SECONDS,
  getSessionSecret,
  signPayload,
  verifyToken,
  verifyAccessKey,
  issuePatientSession,
  getPatientSession,
  requirePatientSession,
  clearSessionCookie,
  issueStoreSession,
  getStoreSession,
  requireStoreSession,
  issueAdminSession,
  getAdminSession,
  requireAdminSession,
  getActorSummary
};
