'use strict';

const crypto = require('node:crypto');
const db = require('./db');
const mailer = require('./mailer');
const { sanitizeText } = require('./http');

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const GMAIL_REGEX = /^[a-z0-9._%+-]+@gmail\.com$/;
const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;

function isTestFallbackAllowed() {
  return (
    String(process.env.OTP_TRANSPORT || '').trim().toLowerCase() === 'mock' ||
    String(process.env.NODE_ENV || '').trim().toLowerCase() === 'test'
  );
}

function getOtpSecret() {
  const secret = String(process.env.OTP_SECRET || '').trim();
  if (secret) return secret;
  if (isTestFallbackAllowed()) {
    return 'arogyamitra-test-only-otp-secret-do-not-use-in-prod';
  }
  const err = new Error('Server OTP configuration error: OTP_SECRET is not set.');
  err.statusCode = 500;
  throw err;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeIndianPhone(phone) {
  const raw = String(phone || '').trim();
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

function validateRegistrationInput(input = {}) {
  const name = sanitizeText(input.name || input.fullName || input.full_name || '', 80);
  const phone = normalizeIndianPhone(input.phone || '');
  const email = normalizeEmail(input.email || '');

  if (!name || name.length < 2 || name.length > 80) {
    return {
      ok: false,
      error: 'Please enter a valid full name (2 to 80 characters).'
    };
  }
  if (!INDIAN_PHONE_REGEX.test(phone)) {
    return {
      ok: false,
      error: 'Please enter a valid 10-digit Indian mobile number starting with 6-9.'
    };
  }
  if (!GMAIL_REGEX.test(email)) {
    return {
      ok: false,
      error: 'Please enter a valid @gmail.com email address.'
    };
  }

  return {
    ok: true,
    normalized: {
      name,
      phone,
      email
    }
  };
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(email, otp) {
  const secret = getOtpSecret();
  const normEmail = normalizeEmail(email);
  return crypto
    .createHmac('sha256', secret)
    .update(`${normEmail}:${String(otp || '').trim()}`)
    .digest('hex');
}

function verifyOtpHash(email, otp, expectedHash) {
  if (!expectedHash || typeof expectedHash !== 'string') return false;
  const computed = hashOtp(email, otp);
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function issueOtp({ name, phone, email, lang = 'en' }) {
  const validation = validateRegistrationInput({ name, phone, email });
  if (!validation.ok) {
    const err = new Error(validation.error);
    err.statusCode = 400;
    throw err;
  }
  const norm = validation.normalized;
  if (!mailer.isMailerConfigured()) {
    const err = new Error(
      'Gmail OTP delivery is not configured on the server. Set SMTP or RESEND_API_KEY.'
    );
    err.statusCode = 503;
    throw err;
  }

  const otp = generateOtpCode();
  const otpHash = hashOtp(norm.email, otp);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

  await db.invalidateActiveOtps(norm.email);
  const record = await db.createOtpCode({
    email: norm.email,
    phone: norm.phone,
    full_name: norm.name,
    otp_hash: otpHash,
    expires_at: expiresAt,
    max_attempts: OTP_MAX_ATTEMPTS
  });

  const delivery = await mailer.sendOtpEmail({
    to: norm.email,
    fullName: norm.name,
    otp,
    lang
  });

  return {
    otpId: record.id,
    email: norm.email,
    expiresAt,
    transport: delivery.transport
  };
}

async function verifyOtp({ email, otp }) {
  const normEmail = normalizeEmail(email);
  const cleanOtp = String(otp || '').trim();

  if (!GMAIL_REGEX.test(normEmail)) {
    const err = new Error('Valid @gmail.com address is required.');
    err.statusCode = 400;
    throw err;
  }
  if (!/^\d{6}$/.test(cleanOtp)) {
    const err = new Error('Please enter a valid 6-digit OTP.');
    err.statusCode = 400;
    throw err;
  }

  const record = await db.getLatestOtpCode(normEmail);
  if (!record) {
    const err = new Error('No active OTP found for this Gmail ID. Please request a new OTP.');
    err.statusCode = 400;
    throw err;
  }

  if (Date.now() > new Date(record.expires_at).getTime()) {
    await db.markOtpConsumed(record.id);
    const err = new Error('OTP has expired. Please request a new verification code.');
    err.statusCode = 400;
    throw err;
  }

  const maxAttempts = Number(record.max_attempts || OTP_MAX_ATTEMPTS);
  if (Number(record.attempts || 0) >= maxAttempts) {
    await db.markOtpConsumed(record.id);
    const err = new Error('Maximum OTP verification attempts exceeded. Please request a new OTP.');
    err.statusCode = 429;
    throw err;
  }

  const match = verifyOtpHash(normEmail, cleanOtp, record.otp_hash);
  if (!match) {
    const updated = await db.incrementOtpAttempts(record.id);
    const remaining = Math.max(0, maxAttempts - Number((updated && updated.attempts) || record.attempts + 1));
    if (remaining <= 0) {
      await db.markOtpConsumed(record.id);
      const err = new Error('Maximum OTP verification attempts exceeded. Please request a new OTP.');
      err.statusCode = 429;
      throw err;
    }
    const err = new Error(`Invalid OTP. ${remaining} attempt(s) remaining.`);
    err.statusCode = 401;
    throw err;
  }

  await db.markOtpConsumed(record.id);

  const user = await db.upsertUser({
    full_name: record.full_name,
    phone: record.phone,
    email: normEmail,
    role: 'patient',
    email_verified: true,
    last_login_at: new Date().toISOString()
  });

  return { user, otpRecord: record };
}

module.exports = {
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  GMAIL_REGEX,
  INDIAN_PHONE_REGEX,
  getOtpSecret,
  normalizeEmail,
  normalizeIndianPhone,
  validateRegistrationInput,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  issueOtp,
  verifyOtp
};
