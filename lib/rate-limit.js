'use strict';

// Sliding-window in-memory rate limiter for serverless API endpoints.
// Note: Caps bursts per runtime instance; combine with edge/WAF rules for multi-region defense.
const buckets = new Map();
const MAX_BUCKETS = 10000;

function pruneExpired(now) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets.entries()) {
    if (!entry || entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

function getClientIp(req) {
  const headers = (req && req.headers) || {};
  const xff = headers['x-forwarded-for'] || headers['X-Forwarded-For'] || '';
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  const realIp = headers['x-real-ip'] || headers['X-Real-IP'] || '';
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  const sockIp = req && req.socket && req.socket.remoteAddress ? String(req.socket.remoteAddress) : '';
  return sockIp.slice(0, 64) || 'unknown';
}

function checkRateLimit(key, { max = 5, windowMs = 15 * 60 * 1000 } = {}) {
  const now = Date.now();
  pruneExpired(now);
  const safeKey = String(key || 'default');
  let entry = buckets.get(safeKey);

  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(safeKey, entry);
  }

  if (entry.count >= max) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec
    };
  }

  entry.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, max - entry.count),
    retryAfterSec: 0
  };
}

function resetRateLimits() {
  buckets.clear();
}

module.exports = {
  getClientIp,
  checkRateLimit,
  resetRateLimits
};
