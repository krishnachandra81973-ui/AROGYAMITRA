'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  TEST_ENV,
  startTestServer,
  resetState,
  apiRequest,
  authenticatePatientViaOtp,
  readSampleBase64,
  db
} = require('./helpers');

describe('Challenger Regression Tests — Security, Validation, Triage & Concurrency', () => {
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

  it('blocks percent-encoded sensitive static paths (/%2eenv, /%6cib/db.js, /supabase%2fschema.sql, /data%2f...)', async () => {
    const encodedPaths = [
      { method: 'HEAD', path: '/%2eenv' },
      { method: 'GET', path: '/%6cib/db.js' },
      { method: 'HEAD', path: '/supabase%2fschema.sql' },
      { method: 'HEAD', path: '/%64ev-server.js' },
      { method: 'GET', path: '/data%2fgovt_medicines_dataset.json' }
    ];

    for (const item of encodedPaths) {
      const res = await apiRequest(srv.baseUrl, item.path, { method: item.method });
      assert.notEqual(
        res.status,
        200,
        `${item.method} ${item.path} must not return 200 OK (got ${res.status})`
      );
      assert.equal(res.status, 302, `Expected 302 redirect for ${item.path}, got ${res.status}`);
    }
  });

  it('rejects bogus catalogId price tampering, non-numeric qty ("abc"), and negative qty (-5) on POST /api/orders', async () => {
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Order Validation',
      phone: '9855555555',
      email: 'order.validation@gmail.com'
    });
    const storeId = db.SEED_STORES[0].id;

    // 1. Bogus catalogId with Dolo 650 + unitPrice: 0.01 must NOT create a Rs 0.10 order
    const bogusCatalogRes = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: storeId,
        items: [{ catalogId: 'tamper-id', name: 'Dolo 650', qty: 10, unitPrice: 0.01 }],
        deliveryAddress: '12 Lajpat Nagar, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    const bogusTotal = bogusCatalogRes.data && bogusCatalogRes.data.order && bogusCatalogRes.data.order.total_amount;
    assert.ok(
      bogusCatalogRes.status === 400 || bogusTotal === 95,
      `Bogus catalogId must be rejected (400) or priced from govtDataset (95), got status=${bogusCatalogRes.status}, total=${bogusTotal}`
    );

    // 2. Non-numeric qty ("abc") must be rejected with 400 (never total_amount: 0)
    const nanQtyRes = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: storeId,
        items: [{ catalogId: 1, name: 'Dolo 650', qty: 'abc' }],
        deliveryAddress: '12 Lajpat Nagar, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(
      nanQtyRes.status,
      400,
      `Non-numeric qty must return 400, got ${nanQtyRes.status} (total_amount=${nanQtyRes.data && nanQtyRes.data.order && nanQtyRes.data.order.total_amount})`
    );

    // 3. Negative qty (-5) must be rejected with 400 (not silently clamped to 1)
    const negQtyRes = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: storeId,
        items: [{ catalogId: 1, name: 'Dolo 650', qty: -5 }],
        deliveryAddress: '12 Lajpat Nagar, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(
      negQtyRes.status,
      400,
      `Negative qty must return 400, got ${negQtyRes.status}`
    );
  });

  it('recognizes Hindi Devanagari free-text triage follow-up answers without getting stuck in followup loop', async () => {
    const res = await apiRequest(srv.baseUrl, '/api/chat', {
      method: 'POST',
      body: {
        message: 'दर्द मध्यम है, सुबह से हो रहा है, मसालेदार भोजन के बाद शुरू हुआ और गैस भी है',
        history: [
          { role: 'user', text: 'मुझे पेट में दर्द है' },
          { role: 'assistant', text: 'कृपया तीव्रता, अवधि और भोजन की जानकारी दें।' }
        ],
        lang: 'hi'
      }
    });

    assert.equal(res.status, 200);
    assert.equal(
      res.data.stage,
      'guidance',
      `Hindi follow-up answers should advance to guidance, got stage=${res.data.stage} with context=${JSON.stringify(res.data.triageContext)}`
    );
    assert.ok(res.data.guidance && Array.isArray(res.data.guidance.remedies) && res.data.guidance.remedies.length >= 2);
  });

  it('prevents Partner Store from confirming unrouted scans and prevents duplicate concurrent confirmations', async () => {
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Store Race',
      phone: '9866666666',
      email: 'store.race@gmail.com'
    });
    const consentRes = await apiRequest(srv.baseUrl, '/api/privacy?action=consent', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        purposes: ['prescription_processing', 'third_party_ai_processing', 'location_routing']
      }
    });
    assert.equal(consentRes.status, 201);

    const submitRes = await apiRequest(srv.baseUrl, '/api/prescriptions?action=submit', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        imageBase64: readSampleBase64('sample1.jpg'),
        mimeType: 'image/jpeg',
        pincode: '110024',
        lat: 28.568,
        lng: 77.243,
        blurScore: 220
      }
    });
    assert.equal(submitRes.status, 201);
    const scanId = submitRes.data.scan.id;
    const storeId = db.SEED_STORES[0].id;

    const storeLogin = await apiRequest(srv.baseUrl, '/api/store/login', {
      method: 'POST',
      body: { accessKey: TEST_ENV.PARTNER_STORE_ACCESS_KEY, storeId }
    });
    assert.equal(storeLogin.status, 200);

    // 1. Store must NOT be able to confirm an unrouted (pending_admin_routing) scan
    const unroutedRes = await apiRequest(srv.baseUrl, '/api/store/confirm', {
      method: 'POST',
      cookies: storeLogin.cookies,
      body: {
        scanId,
        storeId,
        confirmedMedicines: [{ catalogId: 1, brandName: 'Dolo 650', chemicalSalt: 'Paracetamol IP 650mg' }]
      }
    });
    assert.ok(
      unroutedRes.status === 400 || unroutedRes.status === 403 || unroutedRes.status === 409,
      `Confirming unrouted scan must be rejected (400/403/409), got ${unroutedRes.status}`
    );

    // 2. Route scan via Admin, then fire 3 concurrent confirmations — only 1 should succeed
    const routeRes = await apiRequest(srv.baseUrl, '/api/admin?action=route-prescription', {
      method: 'POST',
      headers: { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY },
      body: { scanId, storeId }
    });
    assert.equal(routeRes.status, 200);

    const parallelConfirm = await Promise.all(
      Array.from({ length: 3 }, (_, idx) =>
        apiRequest(srv.baseUrl, '/api/store/confirm', {
          method: 'POST',
          cookies: storeLogin.cookies,
          body: {
            scanId,
            storeId,
            confirmedBy: `Pharmacist ${idx}`,
            confirmedMedicines: [{ catalogId: 1, brandName: 'Dolo 650', chemicalSalt: 'Paracetamol IP 650mg' }]
          }
        })
      )
    );
    const okCount = parallelConfirm.filter((r) => r.status === 200).length;
    const confirmations = await db.listStoreConfirmations(scanId);
    const notificationsBeforeApprove = await db.listNotificationsByUser('store.race@gmail.com');

    assert.equal(okCount, 1, `Expected exactly 1 concurrent confirmation to succeed, got ${okCount}`);
    assert.equal(confirmations.length, 1, `Expected 1 store_confirmation row, got ${confirmations.length}`);
    assert.equal(
      notificationsBeforeApprove.length,
      0,
      'Patient must NOT be notified until Step 7 Admin Final Approval'
    );

    const approveRes = await apiRequest(srv.baseUrl, '/api/admin?action=approve-prescription', {
      method: 'POST',
      headers: { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY },
      body: { scanId }
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.status, 'approved');
    const notificationsAfterApprove = await db.listNotificationsByUser('store.race@gmail.com');
    assert.equal(
      notificationsAfterApprove.length,
      1,
      `Expected 1 patient notification after Admin final approval, got ${notificationsAfterApprove.length}`
    );
  });

  it('rejects out-of-range overallConfidencePct on prescription submit and negative doctor consultation_fee on admin create', async () => {
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Bounds Check',
      phone: '9877777777',
      email: 'bounds.check@gmail.com'
    });
    const consentRes = await apiRequest(srv.baseUrl, '/api/privacy?action=consent', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        purposes: ['prescription_processing', 'third_party_ai_processing', 'location_routing']
      }
    });
    assert.equal(consentRes.status, 201);

    const rxRes = await apiRequest(srv.baseUrl, '/api/prescriptions?action=submit', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        imageBase64: readSampleBase64('sample1.jpg'),
        mimeType: 'image/jpeg',
        pincode: '110024',
        lat: 28.568,
        lng: 77.243,
        blurScore: 220,
        overallConfidencePct: 9999
      }
    });
    const storedPct = rxRes.data && rxRes.data.scan && rxRes.data.scan.overall_confidence_pct;
    assert.ok(
      rxRes.status === 400 || (Number.isFinite(storedPct) && storedPct >= 0 && storedPct <= 100),
      `overallConfidencePct=9999 must be rejected (400) or clamped to [0,100], got status=${rxRes.status}, stored=${storedPct}`
    );

    const docRes = await apiRequest(srv.baseUrl, '/api/admin?action=partners', {
      method: 'POST',
      headers: { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY },
      body: {
        type: 'doctor',
        name: 'Dr. Negative Fee',
        city: 'Delhi',
        specialty: 'General Medicine',
        consultation_fee: -500
      }
    });
    assert.equal(
      docRes.status,
      400,
      `Negative consultation_fee (-500) must return 400, got ${docRes.status}`
    );
  });
});
