'use strict';

const db = require('./db');
const cryptoUtil = require('./crypto');
const { getClientIp, sanitizeText } = require('./http');

const REDACTED_KEYS = new Set([
  'password',
  'pass',
  'token',
  'otp',
  'secret',
  'apikey',
  'api_key',
  'accesskey',
  'access_key',
  'authorization',
  'cookie',
  'imagebase64',
  'image_base64',
  'service_role_key'
]);

function scrubMetadata(input, depth = 0) {
  if (depth > 4 || input === null || input === undefined) return null;
  if (typeof input === 'string') return sanitizeText(input, 300);
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (Array.isArray(input)) {
    return input.slice(0, 20).map((item) => scrubMetadata(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(input).slice(0, 30)) {
      if (REDACTED_KEYS.has(String(key).toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = scrubMetadata(val, depth + 1);
      }
    }
    return out;
  }
  return String(input).slice(0, 120);
}

async function recordAudit(req, entry = {}) {
  try {
    if (!db.isDatabaseConfigured()) return null;
    const ipHash = req ? cryptoUtil.hashIdentifier(getClientIp(req), 'ip') : '';
    const userAgent =
      req && req.headers && req.headers['user-agent']
        ? sanitizeText(String(req.headers['user-agent']), 160)
        : '';

    return await db.appendAuditLog({
      actor_email: sanitizeText(String(entry.actorEmail || 'anonymous').toLowerCase(), 180),
      actor_role: sanitizeText(String(entry.actorRole || 'anonymous').toLowerCase(), 40),
      actor_id: entry.actorId ? sanitizeText(String(entry.actorId), 120) : null,
      action: sanitizeText(String(entry.action || 'unknown'), 80),
      entity_type: sanitizeText(String(entry.entityType || 'system'), 60),
      entity_id: entry.entityId ? sanitizeText(String(entry.entityId), 120) : '',
      ip_hash: ipHash,
      user_agent: userAgent,
      metadata: scrubMetadata(entry.metadata || {}) || {}
    });
  } catch (_) {
    // Audit helper must not crash user-critical safety responses if optional logging fails transiently.
    return null;
  }
}

module.exports = {
  recordAudit,
  scrubMetadata
};
