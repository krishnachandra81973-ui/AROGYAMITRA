'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const otp = require('../lib/otp');
const { getClientIp, checkRateLimit } = require('../lib/rate-limit');
const {
  applyCors,
  parseQuery,
  readJsonBody,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 16 * 1024;
const OTP_SEND_WINDOW_MS = 15 * 60 * 1000;
const OTP_SEND_MAX_PER_EMAIL = 5;
const OTP_SEND_MAX_PER_IP = 15;
const OTP_VERIFY_MAX_PER_IP = 25;

module.exports = async function handler(req, res) {
  if (!applyCors(req, res)) {
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const query = parseQuery(req);
  let body = {};
  if (req.method === 'POST' || req.method === 'PATCH') {
    try {
      body = await readJsonBody(req, MAX_BODY_BYTES);
    } catch (err) {
      return sendJson(res, Number(err && err.statusCode) || 400, {
        error: (err && err.message) || 'Invalid JSON body.'
      });
    }
  }

  const action = String(query.action || (body && body.action) || 'session').trim().toLowerCase();

  try {
    if (action === 'session') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      }
      const session = auth.getPatientSession(req);
      if (!session) {
        return sendJson(res, 200, {
          authenticated: false,
          user: null
        });
      }
      let location = session.user.location || '';
      let city = session.user.city || '';
      if (db.isDatabaseConfigured()) {
        try {
          const stored =
            (session.user.id && (await db.findUserById(session.user.id))) ||
            (await db.findUserByEmail(session.user.email));
          if (stored) {
            location = stored.location || stored.city || '';
            city = stored.city || stored.location || '';
          }
        } catch (_) {
          // Preserve valid cookie session if profile enrichment lookup fails
        }
      }
      return sendJson(res, 200, {
        authenticated: true,
        user: {
          ...session.user,
          city,
          location
        }
      });
    }

    if (action === 'logout') {
      if (req.method !== 'POST' && req.method !== 'GET') {
        res.setHeader('Allow', 'POST, GET');
        return sendJson(res, 405, { error: 'Method not allowed.' });
      }
      auth.clearSessionCookie(res, req, auth.SESSION_COOKIE);
      return sendJson(res, 200, {
        ok: true,
        authenticated: false,
        user: null
      });
    }

    if (action === 'send-otp') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const clientIp = getClientIp(req);
      const normEmail = otp.normalizeEmail(body.email);
      const ipLimit = checkRateLimit(`send-otp:ip:${clientIp}`, {
        max: OTP_SEND_MAX_PER_IP,
        windowMs: OTP_SEND_WINDOW_MS
      });
      if (!ipLimit.allowed) {
        return sendJson(
          res,
          429,
          { error: 'Too many OTP requests from this network. Please try again later.' },
          { 'Retry-After': String(ipLimit.retryAfterSec) }
        );
      }
      if (normEmail) {
        const emailLimit = checkRateLimit(`send-otp:email:${normEmail}`, {
          max: OTP_SEND_MAX_PER_EMAIL,
          windowMs: OTP_SEND_WINDOW_MS
        });
        if (!emailLimit.allowed) {
          return sendJson(
            res,
            429,
            { error: 'Too many OTP requests for this Gmail address. Please wait before retrying.' },
            { 'Retry-After': String(emailLimit.retryAfterSec) }
          );
        }
      }
      const lang = body.lang === 'hi' ? 'hi' : 'en';
      const result = await otp.issueOtp({
        name: body.name || body.fullName || body.full_name,
        phone: body.phone,
        email: body.email,
        location: body.location,
        city: body.city,
        pincode: body.pincode,
        lang
      });
      return sendJson(res, 200, {
        ok: true,
        email: result.email,
        location: result.location || '',
        pincode: result.pincode || '',
        expiresAt: result.expiresAt,
        transport: result.transport,
        message:
          lang === 'hi'
            ? `${result.email} पर 6 अंकों का सत्यापन OTP भेजा गया है।`
            : `A 6-digit verification OTP has been sent to ${result.email}.`
      });
    }

    if (action === 'verify-otp') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
      }
      const clientIp = getClientIp(req);
      const verifyLimit = checkRateLimit(`verify-otp:ip:${clientIp}`, {
        max: OTP_VERIFY_MAX_PER_IP,
        windowMs: OTP_SEND_WINDOW_MS
      });
      if (!verifyLimit.allowed) {
        return sendJson(
          res,
          429,
          { error: 'Too many OTP verification attempts. Please try again later.' },
          { 'Retry-After': String(verifyLimit.retryAfterSec) }
        );
      }
      const { user } = await otp.verifyOtp({
        email: body.email,
        otp: body.otp
      });
      const session = auth.issuePatientSession(res, req, user);
      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
        token: session.token,
        user: {
          id: user.id,
          full_name: user.full_name,
          phone: user.phone,
          email: user.email,
          city: user.city || '',
          location: user.location || user.city || '',
          role: user.role || 'patient',
          email_verified: Boolean(user.email_verified)
        }
      });
    }

    return sendJson(res, 400, { error: `Unknown auth action: ${action}` });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Authentication request failed.'
    });
  }
};
