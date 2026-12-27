'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, resetState, apiRequest, db, mailer } = require('./helpers');

describe('Auth & Gmail OTP Flow (R3)', () => {
  let srv;

  before(async () => {
    srv = await startTestServer();
  });

  after(async () => {
    await srv.close();
  });

  beforeEach(() => {
    resetState();
  });

  it('rejects invalid name, non-10-digit phone, and non-Gmail email addresses', async () => {
    const cases = [
      { name: '', phone: '9876543210', email: 'valid.user@gmail.com', label: 'empty name' },
      { name: 'A', phone: '9876543210', email: 'valid.user@gmail.com', label: 'single-char name' },
      { name: 'Valid Name', phone: '12345', email: 'valid.user@gmail.com', label: 'short phone' },
      { name: 'Valid Name', phone: '5876543210', email: 'valid.user@gmail.com', label: 'invalid Indian prefix phone' },
      { name: 'Valid Name', phone: '9876543210', email: 'valid.user@yahoo.com', label: 'non-gmail domain' },
      { name: 'Valid Name', phone: '9876543210', email: 'not-an-email', label: 'malformed email' }
    ];

    for (const c of cases) {
      const res = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
        method: 'POST',
        body: { name: c.name, phone: c.phone, email: c.email }
      });
      assert.equal(res.status, 400, `Expected 400 for ${c.label}, got ${res.status}`);
      assert.equal(mailer.getMockOutbox().length, 0, `Mock outbox should stay empty on ${c.label}`);
    }
  });

  it('normalizes uppercase/whitespace @GMAIL.COM, dispatches 6-digit OTP via mock outbox, and does not leak OTP in HTTP response', async () => {
    const res = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
      method: 'POST',
      body: {
        name: '  Priya Verma  ',
        phone: '+91 98765-43210',
        email: '  Priya.Verma@GMAIL.COM  '
      }
    });

    assert.equal(res.status, 200);
    assert.equal(res.data.email, 'priya.verma@gmail.com');
    assert.equal(res.data.transport, 'mock');

    const outbox = mailer.getMockOutbox();
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].to, 'priya.verma@gmail.com');
    assert.match(outbox[0].otp, /^\d{6}$/);
    assert.equal(res.text.includes(outbox[0].otp), false, 'HTTP response must never leak the OTP');
  });

  it('invalidates prior OTP on resend and rejects wrong OTP (401), max attempts (429), and expired OTP (400)', async () => {
    // 1. Send first OTP
    const firstSend = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
      method: 'POST',
      body: { name: 'Rohan Mehta', phone: '9811122233', email: 'rohan.mehta@gmail.com' }
    });
    assert.equal(firstSend.status, 200);
    const firstOtp = mailer.getMockOutbox()[0].otp;

    // 2. Resend OTP -> invalidates first OTP
    const secondSend = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
      method: 'POST',
      body: { name: 'Rohan Mehta', phone: '9811122233', email: 'rohan.mehta@gmail.com' }
    });
    assert.equal(secondSend.status, 200);
    const secondOtp = mailer.getMockOutbox()[1].otp;

    if (firstOtp !== secondOtp) {
      const oldOtpTry = await apiRequest(srv.baseUrl, '/api/auth/verify-otp', {
        method: 'POST',
        body: { email: 'rohan.mehta@gmail.com', otp: firstOtp }
      });
      assert.equal(oldOtpTry.status, 401, 'Prior OTP must be rejected after resend');
    }

    // 3. Exhaust max attempts (5 total attempts) with wrong OTP
    const wrongOtp = secondOtp === '000000' ? '111111' : '000000';
    // Reset to fresh OTP so we count cleanly from 0 attempts
    const thirdSend = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
      method: 'POST',
      body: { name: 'Rohan Mehta', phone: '9811122233', email: 'rohan.mehta@gmail.com' }
    });
    assert.equal(thirdSend.status, 200);
    const freshOtp = mailer.getMockOutbox()[2].otp;
    const guaranteedWrong = freshOtp === '999999' ? '888888' : '999999';

    for (let attempt = 1; attempt <= 4; attempt++) {
      const badRes = await apiRequest(srv.baseUrl, '/api/auth/verify-otp', {
        method: 'POST',
        body: { email: 'rohan.mehta@gmail.com', otp: guaranteedWrong }
      });
      assert.equal(badRes.status, 401, `Attempt ${attempt} should return 401`);
    }

    const fifthRes = await apiRequest(srv.baseUrl, '/api/auth/verify-otp', {
      method: 'POST',
      body: { email: 'rohan.mehta@gmail.com', otp: guaranteedWrong }
    });
    assert.equal(fifthRes.status, 429, '5th wrong attempt should exhaust max attempts with 429');

    // Even the real OTP is now consumed/blocked after max attempts
    const afterLockRes = await apiRequest(srv.baseUrl, '/api/auth/verify-otp', {
      method: 'POST',
      body: { email: 'rohan.mehta@gmail.com', otp: freshOtp }
    });
    assert.equal(afterLockRes.status, 400, 'Consumed OTP after max attempts must return 400');

    // 4. Expired OTP rejection (400)
    await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
      method: 'POST',
      body: { name: 'Rohan Mehta', phone: '9811122233', email: 'rohan.mehta@gmail.com' }
    });
    const expOtp = mailer.getMockOutbox()[3].otp;
    const store = db.getMemoryStore();
    const latestRec = store.otp_codes.find((r) => !r.consumed && r.email === 'rohan.mehta@gmail.com');
    assert.ok(latestRec);
    latestRec.expires_at = new Date(Date.now() - 60_000).toISOString();

    const expiredRes = await apiRequest(srv.baseUrl, '/api/auth/verify-otp', {
      method: 'POST',
      body: { email: 'rohan.mehta@gmail.com', otp: expOtp }
    });
    assert.equal(expiredRes.status, 400);
  });

  it('verifies valid OTP, persists user from OTP record, issues signed session cookie/token, and handles session + logout', async () => {
    const sendRes = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
      method: 'POST',
      body: {
        name: 'Kavya Nair',
        phone: '9820098200',
        email: 'Kavya.Nair@GMAIL.COM'
      }
    });
    assert.equal(sendRes.status, 200);
    const otp = mailer.getMockOutbox()[0].otp;

    // Verify without resending name/phone — backend must pull from verified otp_codes record
    const verifyRes = await apiRequest(srv.baseUrl, '/api/auth/verify-otp', {
      method: 'POST',
      body: { email: 'KAVYA.NAIR@gmail.com', otp }
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.authenticated, true);
    assert.ok(verifyRes.data.token, 'Signed session token should be returned');
    assert.ok(verifyRes.cookies.am_session, 'Signed am_session cookie should be set');
    assert.equal(verifyRes.data.user.full_name, 'Kavya Nair');
    assert.equal(verifyRes.data.user.phone, '9820098200');
    assert.equal(verifyRes.data.user.email, 'kavya.nair@gmail.com');
    assert.equal(verifyRes.data.user.email_verified, true);

    // Session check via cookie
    const sessCookieRes = await apiRequest(srv.baseUrl, '/api/auth/session', {
      cookies: { am_session: verifyRes.cookies.am_session }
    });
    assert.equal(sessCookieRes.status, 200);
    assert.equal(sessCookieRes.data.authenticated, true);
    assert.equal(sessCookieRes.data.user.email, 'kavya.nair@gmail.com');

    // Session check via Bearer token
    const sessBearerRes = await apiRequest(srv.baseUrl, '/api/auth/session', {
      headers: { Authorization: `Bearer ${verifyRes.data.token}` }
    });
    assert.equal(sessBearerRes.status, 200);
    assert.equal(sessBearerRes.data.authenticated, true);

    // Logout clears am_session cookie
    const logoutRes = await apiRequest(srv.baseUrl, '/api/auth/logout', {
      method: 'POST',
      cookies: { am_session: verifyRes.cookies.am_session }
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.cookies.am_session, '', 'am_session cookie should be cleared on logout');

    // Unauthenticated session check
    const loggedOutSession = await apiRequest(srv.baseUrl, '/api/auth/session');
    assert.equal(loggedOutSession.status, 200);
    assert.equal(loggedOutSession.data.authenticated, false);
  });

  it('enforces strict rate limiting (429 + Retry-After) on /api/auth/send-otp and sets HttpOnly+Secure+SameSite cookie over HTTPS', async () => {
    for (let i = 1; i <= 5; i++) {
      const r = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
        method: 'POST',
        body: { name: 'Rate Test', phone: '9876501234', email: 'ratelimit.user@gmail.com' }
      });
      assert.equal(r.status, 200, `Request ${i} should succeed`);
    }

    const sixth = await apiRequest(srv.baseUrl, '/api/auth/send-otp', {
      method: 'POST',
      body: { name: 'Rate Test', phone: '9876501234', email: 'ratelimit.user@gmail.com' }
    });
    assert.equal(sixth.status, 429, '6th OTP send in 15 min window must return 429');
    assert.ok(Number(sixth.headers.get('retry-after')) >= 1, '429 must include Retry-After header');

    const latestOtp = mailer.getMockOutbox()[mailer.getMockOutbox().length - 1].otp;
    const verifyHttps = await apiRequest(srv.baseUrl, '/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'X-Forwarded-Proto': 'https' },
      body: { email: 'ratelimit.user@gmail.com', otp: latestOtp }
    });
    assert.equal(verifyHttps.status, 200);
    const setCookies = typeof verifyHttps.headers.getSetCookie === 'function'
      ? verifyHttps.headers.getSetCookie()
      : [verifyHttps.headers.get('set-cookie') || ''];
    const sessionCookie = setCookies.find((c) => c.startsWith('am_session=')) || '';
    assert.match(sessionCookie, /;\s*HttpOnly\b/i, 'am_session cookie must be HttpOnly');
    assert.match(sessionCookie, /;\s*Secure\b/i, 'am_session cookie must be Secure over HTTPS');
    assert.match(sessionCookie, /;\s*SameSite=Lax\b/i, 'am_session cookie must be SameSite=Lax');
  });
});
