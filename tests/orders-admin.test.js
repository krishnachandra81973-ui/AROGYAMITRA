'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  TEST_ENV,
  applyTestEnv,
  startTestServer,
  resetState,
  apiRequest,
  authenticatePatientViaOtp,
  db
} = require('./helpers');
const supabase = require('../lib/supabase');

describe('Home Orders, Partners Ranking, Admin Panel & Supabase Formatting (R5, R6, R3)', () => {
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

  it('ranks partner stores and labs nearest to requested pincode/area/city', async () => {
    // Bengaluru Indiranagar 560038 should rank store 1111...1002 first
    const blrRes = await apiRequest(srv.baseUrl, '/api/partners?type=medical_store&pincode=560038&city=Bengaluru');
    assert.equal(blrRes.status, 200);
    const blrStores = blrRes.data.medicalStores || blrRes.data.medical_stores || blrRes.data.stores || [];
    assert.ok(blrStores.length >= 2);
    assert.equal(blrStores[0].pincode, '560038');

    // New Delhi Lajpat Nagar 110024 should rank store 1111...1001 first
    const delRes = await apiRequest(srv.baseUrl, '/api/partners?type=medical_store&pincode=110024&area=Lajpat');
    assert.equal(delRes.status, 200);
    const delStores = delRes.data.medicalStores || delRes.data.medical_stores || delRes.data.stores || [];
    assert.equal(delStores[0].pincode, '110024');

    // Mumbai Bandra 400050 should rank lab 2222...2003 first
    const labRes = await apiRequest(srv.baseUrl, '/api/partners?type=pathology_lab&pincode=400050&city=Mumbai');
    assert.equal(labRes.status, 200);
    const labs = labRes.data.pathologyLabs || labRes.data.pathology_labs || labRes.data.labs || [];
    assert.ok(labs.length >= 2);
    assert.equal(labs[0].pincode, '400050');
  });

  it('enforces auth & COD-only policy on POST /api/orders and persists medicine & pathology orders', async () => {
    const store = db.SEED_STORES[0];
    const lab = db.SEED_LABS[0];

    // 1. Unauthenticated order fails 401
    const unauthOrder = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      body: {
        orderType: 'medicine',
        partnerId: store.id,
        items: [{ catalogId: 1, name: 'Dolo 650', salt: 'Paracetamol IP 650mg', qty: 2, unitPrice: 9.5 }],
        deliveryAddress: 'B-24 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(unauthOrder.status, 401);

    // 2. Authenticate patient
    const auth = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Vikram Singh',
      phone: '9810011223',
      email: 'vikram.singh@gmail.com'
    });

    // 3. Reject non-COD payment methods
    for (const badMethod of ['upi', 'card', 'razorpay', 'online']) {
      const badPayRes = await apiRequest(srv.baseUrl, '/api/orders', {
        method: 'POST',
        cookies: auth.cookies,
        body: {
          orderType: 'medicine',
          partnerId: store.id,
          items: [{ catalogId: 1, name: 'Dolo 650', salt: 'Paracetamol IP 650mg', qty: 1, unitPrice: 9.5 }],
          deliveryAddress: 'B-24 Lajpat Nagar II, New Delhi',
          pincode: '110024',
          paymentMethod: badMethod
        }
      });
      assert.equal(badPayRes.status, 400, `Payment method ${badMethod} must be rejected with 400`);
    }

    // 4. Place Medicine COD order
    const medOrderRes = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: auth.cookies,
      body: {
        orderType: 'medicine',
        partnerId: store.id,
        items: [{ catalogId: 1, name: 'Dolo 650', salt: 'Paracetamol IP 650mg', qty: 2, unitPrice: 9.5 }],
        deliveryAddress: 'B-24 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        notes: 'Call on arrival',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.ok(medOrderRes.status === 200 || medOrderRes.status === 201);
    const medOrder = medOrderRes.data.order || medOrderRes.data;
    assert.equal(medOrder.order_type, 'medicine');
    assert.equal(medOrder.payment_method, 'cod_order_request');
    assert.equal(medOrder.partner_id, store.id);
    assert.equal(Number(medOrder.total_amount), 19);

    // 5. Place Home Pathology Checkup COD booking
    const pkg = lab.packages[0]; // CBC Rs. 250
    const labOrderRes = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: auth.cookies,
      body: {
        orderType: 'pathology',
        partnerId: lab.id,
        items: [{ packageId: pkg.id, name: pkg.name, price: pkg.price }],
        deliveryAddress: 'B-24 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        scheduledDate: '2026-12-28',
        scheduledSlot: '07:00 AM - 08:00 AM',
        notes: 'Home sample collection',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.ok(labOrderRes.status === 200 || labOrderRes.status === 201);
    const labOrder = labOrderRes.data.order || labOrderRes.data;
    assert.equal(labOrder.order_type, 'pathology');
    assert.equal(labOrder.payment_method, 'cod_order_request');
    assert.equal(labOrder.partner_id, lab.id);
    assert.equal(Number(labOrder.total_amount), Number(pkg.price));

    // 6. Both orders appear in user GET /api/orders
    const userOrdersRes = await apiRequest(srv.baseUrl, '/api/orders', {
      cookies: auth.cookies
    });
    assert.equal(userOrdersRes.status, 200);
    const userOrders = userOrdersRes.data.orders || userOrdersRes.data;
    assert.ok(userOrders.some((o) => o.id === medOrder.id));
    assert.ok(userOrders.some((o) => o.id === labOrder.id));

    // 7. Both orders appear in Admin GET /api/admin?action=orders
    const adminOrdersRes = await apiRequest(srv.baseUrl, '/api/admin?action=orders', {
      headers: { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY }
    });
    assert.equal(adminOrdersRes.status, 200);
    const adminOrders = adminOrdersRes.data.orders || [];
    assert.ok(adminOrders.some((o) => o.id === medOrder.id));
    assert.ok(adminOrders.some((o) => o.id === labOrder.id));
  });

  it('enforces Admin auth gate, lists registered users, and performs partner CRUD for stores, labs, and doctors', async () => {
    // 1. Auth gate without key
    for (const path of ['/api/admin?action=users', '/api/admin?action=partners', '/api/admin?action=orders']) {
      const unauth = await apiRequest(srv.baseUrl, path);
      assert.equal(unauth.status, 401, `Expected 401 for unauthenticated ${path}`);
    }

    // Wrong key fails
    const badLogin = await apiRequest(srv.baseUrl, '/api/admin?action=login', {
      method: 'POST',
      body: { accessKey: 'wrong-admin-key' }
    });
    assert.equal(badLogin.status, 401);

    // Valid admin login issues am_admin_session
    const adminLogin = await apiRequest(srv.baseUrl, '/api/admin?action=login', {
      method: 'POST',
      body: { accessKey: TEST_ENV.ADMIN_ACCESS_KEY }
    });
    assert.equal(adminLogin.status, 200);
    assert.ok(adminLogin.cookies.am_admin_session || adminLogin.data.token);
    const adminAuth = {
      cookies: adminLogin.cookies,
      headers: adminLogin.data.token ? { Authorization: `Bearer ${adminLogin.data.token}` } : {}
    };

    // 2. Register a user and verify GET /api/admin?action=users lists them
    await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Anita Desai',
      phone: '9876001122',
      email: 'anita.desai@gmail.com'
    });
    const usersRes = await apiRequest(srv.baseUrl, '/api/admin?action=users', adminAuth);
    assert.equal(usersRes.status, 200);
    const users = usersRes.data.users || usersRes.data;
    assert.ok(Array.isArray(users) && users.some((u) => u.email === 'anita.desai@gmail.com'));

    // 3. Partner CRUD across medical_store, pathology_lab, doctor
    const partnerSpecs = [
      {
        partnerType: 'medical_store',
        createBody: {
          partnerType: 'medical_store',
          type: 'medical_store',
          name: 'Swasthya Kendra Test Store',
          city: 'Jaipur',
          area: 'Malviya Nagar',
          pincode: '302017',
          phone: '+91-141-2550011',
          license_no: 'RJ-20B-9901'
        },
        patchBody: { area: 'Vaishali Nagar', active: true },
        expectedPatchedField: 'area',
        expectedPatchedVal: 'Vaishali Nagar'
      },
      {
        partnerType: 'pathology_lab',
        createBody: {
          partnerType: 'pathology_lab',
          type: 'pathology_lab',
          name: 'Jaipur NABL Diagnostic Lab',
          city: 'Jaipur',
          area: 'C-Scheme',
          pincode: '302001',
          phone: '+91-141-2660022',
          accreditation: 'NABL Accredited',
          packages: [{ id: 'pkg-test', name: 'CBC Panel', price: 240 }]
        },
        patchBody: { accreditation: 'NABL & CAP Accredited' },
        expectedPatchedField: 'accreditation',
        expectedPatchedVal: 'NABL & CAP Accredited'
      },
      {
        partnerType: 'doctor',
        createBody: {
          partnerType: 'doctor',
          type: 'doctor',
          name: 'Dr. Arjun Rathore',
          specialty: 'General Medicine',
          qualification: 'MBBS, MD',
          city: 'Jaipur',
          registration_no: 'RMC-90123',
          consultation_fee: 350
        },
        patchBody: { consultation_fee: 400 },
        expectedPatchedField: 'consultation_fee',
        expectedPatchedVal: 400
      }
    ];

    for (const spec of partnerSpecs) {
      // CREATE
      const createRes = await apiRequest(srv.baseUrl, '/api/admin?action=partners', {
        method: 'POST',
        ...adminAuth,
        body: spec.createBody
      });
      assert.ok(createRes.status === 200 || createRes.status === 201, `Create ${spec.partnerType} failed: ${createRes.status}`);
      const created = createRes.data.partner || createRes.data;
      assert.ok(created && created.id, `Created ${spec.partnerType} must have id`);

      // UPDATE
      const patchRes = await apiRequest(srv.baseUrl, '/api/admin?action=partners', {
        method: 'PATCH',
        ...adminAuth,
        body: {
          id: created.id,
          partnerType: spec.partnerType,
          type: spec.partnerType,
          ...spec.patchBody
        }
      });
      assert.equal(patchRes.status, 200, `Patch ${spec.partnerType} failed: ${patchRes.status}`);
      const updated = patchRes.data.partner || patchRes.data;
      assert.equal(updated[spec.expectedPatchedField], spec.expectedPatchedVal);

      // DELETE
      const delRes = await apiRequest(
        srv.baseUrl,
        `/api/admin?action=partners&partnerType=${encodeURIComponent(spec.partnerType)}&type=${encodeURIComponent(spec.partnerType)}&id=${encodeURIComponent(created.id)}`,
        {
          method: 'DELETE',
          ...adminAuth,
          body: { id: created.id, partnerType: spec.partnerType, type: spec.partnerType }
        }
      );
      assert.equal(delRes.status, 200, `Delete ${spec.partnerType} failed: ${delRes.status}`);
    }
  });

  it('formats Supabase PostgREST and Storage HTTP requests accurately for eqwlaapntuerdqgdpvfd', async () => {
    const prevUrl = process.env.SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevBucket = process.env.SUPABASE_STORAGE_BUCKET;
    const origFetch = globalThis.fetch;

    const captured = [];
    globalThis.fetch = async (url, init = {}) => {
      captured.push({ url, method: init.method, headers: init.headers, body: init.body });
      if (String(url).includes('/storage/v1/object/')) {
        return new Response(JSON.stringify({ Key: 'prescriptions/test-scan.jpg' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify([{ id: 'row-1', email: 'test@gmail.com' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    try {
      process.env.SUPABASE_URL = 'https://eqwlaapntuerdqgdpvfd.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key-for-unit-test';
      process.env.SUPABASE_STORAGE_BUCKET = 'prescriptions';

      const rows = await supabase.select('users', {
        filters: { email: 'test@gmail.com' },
        order: 'created_at.desc',
        limit: 1
      });
      assert.equal(rows.length, 1);
      assert.equal(captured[0].method, 'GET');
      assert.ok(
        captured[0].url.startsWith('https://eqwlaapntuerdqgdpvfd.supabase.co/rest/v1/users?'),
        `Unexpected PostgREST URL: ${captured[0].url}`
      );
      assert.equal(captured[0].headers.apikey, 'mock-service-role-key-for-unit-test');
      assert.equal(captured[0].headers.Authorization, 'Bearer mock-service-role-key-for-unit-test');

      const uploadRes = await supabase.uploadObject(
        'prescriptions',
        'scan-123.jpg',
        Buffer.from('fake-jpeg-bytes'),
        'image/jpeg'
      );
      assert.equal(uploadRes.bucket, 'prescriptions');
      assert.equal(captured[1].method, 'POST');
      assert.equal(
        captured[1].url,
        'https://eqwlaapntuerdqgdpvfd.supabase.co/storage/v1/object/prescriptions/scan-123.jpg'
      );
      assert.equal(captured[1].headers.apikey, 'mock-service-role-key-for-unit-test');
      assert.equal(captured[1].headers.Authorization, 'Bearer mock-service-role-key-for-unit-test');
    } finally {
      globalThis.fetch = origFetch;
      if (prevUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevUrl;
      if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
      if (prevBucket === undefined) delete process.env.SUPABASE_STORAGE_BUCKET;
      else process.env.SUPABASE_STORAGE_BUCKET = prevBucket;
      applyTestEnv();
    }
  });
});
