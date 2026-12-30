'use strict';

const crypto = require('node:crypto');

const ENVELOPE_PREFIX = 'enc:v1:';
const MAGIC_HEADER = Buffer.from('AMENC1\0', 'ascii');
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function isTestFallbackAllowed() {
  return (
    String(process.env.OTP_TRANSPORT || '').trim().toLowerCase() === 'mock' ||
    String(process.env.NODE_ENV || '').trim().toLowerCase() === 'test'
  );
}

function getRawEncryptionKeyMaterial() {
  const explicit = String(process.env.DATA_ENCRYPTION_KEY || '').trim();
  if (explicit) return explicit;
  if (isTestFallbackAllowed()) {
    return 'arogyamitra-test-only-encryption-key-do-not-use-in-prod';
  }
  return '';
}

function isEncryptionConfigured() {
  return Boolean(String(process.env.DATA_ENCRYPTION_KEY || '').trim());
}

function deriveAesKey() {
  const raw = getRawEncryptionKeyMaterial();
  if (!raw) {
    const err = new Error(
      'DATA_ENCRYPTION_KEY is not configured. Set a 32+ character random secret for AES-256-GCM encryption.'
    );
    err.statusCode = 500;
    throw err;
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  try {
    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === 32 && decoded.toString('base64').replace(/=+$/, '') === raw.replace(/=+$/, '')) {
      return decoded;
    }
  } catch (_) {
    // Fall through to SHA-256 derivation
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function isEncryptedEnvelope(value) {
  return typeof value === 'string' && value.startsWith(ENVELOPE_PREFIX);
}

function encryptText(plaintext) {
  if (plaintext === null || plaintext === undefined) return plaintext;
  const text = String(plaintext);
  if (!text || isEncryptedEnvelope(text)) return text;

  const key = deriveAesKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENVELOPE_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptText(value) {
  if (!isEncryptedEnvelope(value)) return value;
  const parts = value.slice(ENVELOPE_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted text envelope.');
  }
  const key = deriveAesKey();
  const iv = Buffer.from(parts[0], 'base64');
  const tag = Buffer.from(parts[1], 'base64');
  const ciphertext = Buffer.from(parts[2], 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

function isEncryptedBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= MAGIC_HEADER.length + IV_LENGTH + TAG_LENGTH &&
    buf.subarray(0, MAGIC_HEADER.length).equals(MAGIC_HEADER)
  );
}

function encryptBuffer(buffer) {
  const input = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (isEncryptedBuffer(input)) return input;
  const key = deriveAesKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(input), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC_HEADER, iv, tag, encrypted]);
}

function decryptBuffer(buffer) {
  const input = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!isEncryptedBuffer(input)) return input;
  const offsetIv = MAGIC_HEADER.length;
  const offsetTag = offsetIv + IV_LENGTH;
  const offsetData = offsetTag + TAG_LENGTH;
  const key = deriveAesKey();
  const iv = input.subarray(offsetIv, offsetTag);
  const tag = input.subarray(offsetTag, offsetData);
  const ciphertext = input.subarray(offsetData);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function hashIdentifier(value, purpose = 'audit') {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const saltSource =
    String(process.env.DATA_ENCRYPTION_KEY || '').trim() ||
    String(process.env.SESSION_SECRET || '').trim() ||
    (isTestFallbackAllowed() ? 'arogyamitra-test-hash-salt' : 'arogyamitra-default-hash');
  return crypto
    .createHmac('sha256', `${saltSource}:${purpose}`)
    .update(raw, 'utf8')
    .digest('hex')
    .slice(0, 32);
}

function hashPassword(password) {
  const plain = String(password || '');
  if (plain.length < 8) {
    const err = new Error('Password must be at least 8 characters long.');
    err.statusCode = 400;
    throw err;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const plain = String(password || '');
  const stored = String(storedHash || '');
  if (!plain || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const expected = Buffer.from(hexDigest, 'hex');
    const actual = crypto.scryptSync(plain, salt, expected.length);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (_) {
    return false;
  }
}

module.exports = {
  ENVELOPE_PREFIX,
  isEncryptionConfigured,
  isEncryptedEnvelope,
  encryptText,
  decryptText,
  isEncryptedBuffer,
  encryptBuffer,
  decryptBuffer,
  hashIdentifier,
  hashPassword,
  verifyPassword
};
