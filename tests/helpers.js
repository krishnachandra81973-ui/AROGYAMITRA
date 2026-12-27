'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');

const TEST_ENV = {
  NODE_ENV: 'test',
  AROGYAMITRA_USE_MEMORY_STORE: '1',
  OTP_TRANSPORT: 'mock',
  SESSION_SECRET: 'test-session-secret-arogyamitra-32chars-minimum-ok',
  OTP_SECRET: 'test-otp-secret-arogyamitra-32chars-minimum-ok',
  ADMIN_ACCESS_KEY: 'test-admin-access-key-arogyamitra',
  PARTNER_STORE_ACCESS_KEY: 'test-partner-store-access-key-arogyamitra'
};

function applyTestEnv() {
  for (const [k, v] of Object.entries(TEST_ENV)) {
    process.env[k] = v;
  }
  delete process.env.GEMINI_API_KEY;
  delete process.env.RESEND_API_KEY;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
}

applyTestEnv();

const { startServer } = require('../dev-server');
const db = require('../lib/db');
const mailer = require('../lib/mailer');
const { resetRateLimits } = require('../lib/rate-limit');

// 1x1 transparent PNG (valid PNG header + IHDR + IDAT + IEND)
const BLANK_1X1_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

async function startTestServer() {
  applyTestEnv();
  db.resetMemoryStore();
  mailer.clearMockOutbox();
  resetRateLimits();
  const { server, port, host } = await startServer({ port: 0, host: '127.0.0.1' });
  const baseUrl = `http://${host}:${port}`;
  return {
    server,
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    }
  };
}

function resetState() {
  applyTestEnv();
  db.resetMemoryStore();
  mailer.clearMockOutbox();
  resetRateLimits();
}

function extractCookiesFromResponse(res) {
  const cookies = {};
  const setCookieHeaders =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')]
        : [];

  for (const raw of setCookieHeaders) {
    const firstPart = String(raw).split(';')[0] || '';
    const eq = firstPart.indexOf('=');
    if (eq === -1) continue;
    const name = firstPart.slice(0, eq).trim();
    const val = firstPart.slice(eq + 1).trim();
    if (name) cookies[name] = val;
  }
  return cookies;
}

function formatCookieHeader(cookieMap = {}) {
  return Object.entries(cookieMap)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function apiRequest(baseUrl, urlPath, options = {}) {
  const method = options.method || 'GET';
  const headers = { ...(options.headers || {}) };
  if (options.cookies && Object.keys(options.cookies).length > 0 && !headers.Cookie) {
    headers.Cookie = formatCookieHeader(options.cookies);
  }
  let body = options.body;
  if (body !== undefined && typeof body !== 'string' && !Buffer.isBuffer(body)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body,
    redirect: options.redirect || 'manual'
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = text;
    }
  }
  return {
    status: res.status,
    headers: res.headers,
    cookies: extractCookiesFromResponse(res),
    data,
    text
  };
}

async function apiBinary(baseUrl, urlPath, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.cookies && Object.keys(options.cookies).length > 0 && !headers.Cookie) {
    headers.Cookie = formatCookieHeader(options.cookies);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    redirect: options.redirect || 'manual'
  });
  const buffer = Buffer.from(await res.arrayBuffer());
  return {
    status: res.status,
    headers: res.headers,
    buffer
  };
}

async function authenticatePatientViaOtp(
  baseUrl,
  { name = 'Aarav Sharma', phone = '9876543210', email = 'aarav.sharma@gmail.com' } = {}
) {
  const outboxBefore = mailer.getMockOutbox().length;
  const sendRes = await apiRequest(baseUrl, '/api/auth/send-otp', {
    method: 'POST',
    body: { name, phone, email }
  });
  if (sendRes.status !== 200) {
    throw new Error(`send-otp failed (${sendRes.status}): ${JSON.stringify(sendRes.data)}`);
  }
  const outbox = mailer.getMockOutbox();
  const entry = outbox.slice(outboxBefore).find((m) => m.to === email.trim().toLowerCase());
  if (!entry || !entry.otp) {
    throw new Error('OTP was not recorded in mock outbox');
  }
  const verifyRes = await apiRequest(baseUrl, '/api/auth/verify-otp', {
    method: 'POST',
    body: { email, otp: entry.otp }
  });
  if (verifyRes.status !== 200) {
    throw new Error(`verify-otp failed (${verifyRes.status}): ${JSON.stringify(verifyRes.data)}`);
  }
  return {
    token: verifyRes.data.token,
    user: verifyRes.data.user,
    cookies: verifyRes.cookies
  };
}

function readSampleBase64(filename) {
  const filePath = path.join(ROOT_DIR, 'samples', filename);
  return fs.readFileSync(filePath).toString('base64');
}

module.exports = {
  ROOT_DIR,
  TEST_ENV,
  BLANK_1X1_PNG_BASE64,
  applyTestEnv,
  startTestServer,
  resetState,
  apiRequest,
  apiBinary,
  authenticatePatientViaOtp,
  readSampleBase64,
  db,
  mailer
};
