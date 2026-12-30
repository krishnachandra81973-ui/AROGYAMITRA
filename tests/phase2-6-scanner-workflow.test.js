'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  BLANK_1X1_PNG_BASE64,
  TEST_ENV,
  startTestServer,
  resetState,
  apiRequest,
  apiBinary,
  authenticatePatientViaOtp,
  readSampleBase64,
  db
} = require('./helpers');
const geo = require('../lib/geo');
const learning = require('../lib/learning');
const scanner = require('../lib/scanner');
const cryptoUtil = require('../lib/crypto');

const ALL_REQUIRED_CONSENTS = [
  'prescription_processing',
  'third_party_ai_processing',
  'location_routing'
];

async function grantRequiredConsents(baseUrl, cookies) {
  const res = await apiRequest(baseUrl, '/api/privacy?action=consent', {
    method: 'POST',
    cookies,
    body: { purposes: ALL_REQUIRED_CONSENTS }
  });
  assert.equal(res.status, 201, `Expected 201 granting consents, got ${res.status}: ${res.text}`);
  assert.equal(res.data.allRequiredGranted, true);
  return res.data;
}

describe('Phase 2–6: End-to-End Safe Prescription Scanner, Pharmacist Desk, Admin Final Gate & Learning Loop', () => {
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

  it('computes Haversine distances and cleanly detects nearby vs no-nearby shops', () => {
    const storeDelhi = db.SEED_STORES[0]; // Lajpat Nagar 28.5677, 77.2433
    const storeBlr = db.SEED_STORES[1]; // Indiranagar 12.9719, 77.6412

    const kmSelf = geo.haversineKm(storeDelhi.lat, storeDelhi.lng, storeDelhi.lat, storeDelhi.lng);
    assert.equal(kmSelf, 0);

    const kmDelhiToBlr = geo.haversineKm(
      storeDelhi.lat,
      storeDelhi.lng,
      storeBlr.lat,
      storeBlr.lng
    );
    assert.ok(kmDelhiToBlr > 1700 && kmDelhiToBlr < 1800, `Expected ~1740km, got ${kmDelhiToBlr}`);

    // Near Lajpat Nagar
    const nearRes = geo.findNearbyStores(db.SEED_STORES, { lat: 28.57, lng: 77.24, maxRadiusKm: 15 });
    assert.equal(nearRes.hasNearbyShop, true);
    assert.equal(nearRes.nearby[0].id, storeDelhi.id);
    assert.ok(nearRes.nearestDistanceKm < 2);

    // Remote coordinates (Andaman / Leh far from all 4 seed stores)
    const farRes = geo.findNearbyStores(db.SEED_STORES, { lat: 34.1526, lng: 77.5771, maxRadiusKm: 25 });
    assert.equal(farRes.hasNearbyShop, false);
    assert.equal(farRes.nearby.length, 0);
    assert.ok(farRes.nearestDistanceKm > 500);

    // Pincode fallback exact vs unknown
    const pinNear = geo.findNearbyStores(db.SEED_STORES, { pincode: '560038' });
    assert.equal(pinNear.hasNearbyShop, true);
    assert.equal(pinNear.nearby[0].id, storeBlr.id);

    const pinFar = geo.findNearbyStores(db.SEED_STORES, { pincode: '999999' });
    assert.equal(pinFar.hasNearbyShop, false);
    assert.equal(pinFar.nearby.length, 0);
  });

  it('blocks anonymous requests (401) and missing DPDP consents (403) on /api/scan and /api/prescriptions, with zero raw AI leak', async () => {
    const sample1 = readSampleBase64('sample1.jpg');

    // 1. Anonymous blocked
    const anonScan = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      body: { imageBase64: sample1, mimeType: 'image/jpeg' }
    });
    assert.equal(anonScan.status, 401);

    const anonQuality = await apiRequest(srv.baseUrl, '/api/scan?action=check-quality', {
      method: 'POST',
      body: { imageBase64: sample1, mimeType: 'image/jpeg' }
    });
    assert.equal(anonQuality.status, 401);

    // 2. Authenticated without consent -> quality check allowed (no AI/meds), scan & submit blocked 403
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Neha Verma',
      phone: '9811002233',
      email: 'neha.verma@gmail.com'
    });

    const qualityOk = await apiRequest(srv.baseUrl, '/api/scan?action=check-quality', {
      method: 'POST',
      cookies: patient.cookies,
      body: { imageBase64: sample1, mimeType: 'image/jpeg', blurScore: 180 }
    });
    assert.equal(qualityOk.status, 200);
    assert.equal(qualityOk.data.isBlurry, false);
    assert.equal(qualityOk.data.medicines, undefined);

    const noConsentScan = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      cookies: patient.cookies,
      body: { imageBase64: sample1, mimeType: 'image/jpeg' }
    });
    assert.equal(noConsentScan.status, 403);
    assert.equal(noConsentScan.data.code, 'CONSENT_REQUIRED');

    const noConsentSubmit = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      method: 'POST',
      cookies: patient.cookies,
      body: { imageBase64: sample1, mimeType: 'image/jpeg', pincode: '110024' }
    });
    assert.equal(noConsentSubmit.status, 403);
    assert.equal(noConsentSubmit.data.code, 'CONSENT_REQUIRED');

    // 3. Grant consent -> /api/scan returns quality preview only, ZERO medicine names/salts/dosages
    await grantRequiredConsents(srv.baseUrl, patient.cookies);

    const previewScan = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      cookies: patient.cookies,
      body: { imageBase64: sample1, mimeType: 'image/jpeg', blurScore: 210 }
    });
    assert.equal(previewScan.status, 200);
    assert.equal(previewScan.data.status, 'pending_admin_review');
    assert.equal(previewScan.data.medicines, undefined);
    assert.equal(previewScan.data.conditionPredictions, undefined);
    assert.equal(previewScan.data.prescription, undefined);
    assert.equal(previewScan.data.detectedCondition, undefined);
    const bodyStr = JSON.stringify(previewScan.data).toLowerCase();
    assert.ok(!bodyStr.includes('januvia'), 'Raw AI medicine name must NOT leak from /api/scan');
    assert.ok(!bodyStr.includes('sitagliptin'), 'Raw AI salt name must NOT leak from /api/scan');
    assert.ok(!bodyStr.includes('glimepiride'), 'Raw AI salt name must NOT leak from /api/scan');
  });

  it('handles blurry_retake and no_nearby_shop cleanly without leaking medicine details', async () => {
    const sample1 = readSampleBase64('sample1.jpg');
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Rohan Mehta',
      phone: '9822334455',
      email: 'rohan.mehta@gmail.com'
    });
    await grantRequiredConsents(srv.baseUrl, patient.cookies);

    // 1. Missing location rejected 400
    const noLoc = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      method: 'POST',
      cookies: patient.cookies,
      body: { imageBase64: sample1, mimeType: 'image/jpeg' }
    });
    assert.equal(noLoc.status, 400);
    assert.equal(noLoc.data.code, 'LOCATION_REQUIRED');

    // 2. Client blurScore below threshold -> blurry_retake
    const blurryRes = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        imageBase64: sample1,
        mimeType: 'image/jpeg',
        pincode: '110024',
        blurScore: 18
      }
    });
    assert.equal(blurryRes.status, 201);
    assert.equal(blurryRes.data.status, 'blurry_retake');
    assert.equal(blurryRes.data.isBlurry, true);
    assert.ok(blurryRes.data.retakeMessage.toLowerCase().includes('blurry'));
    assert.deepEqual(blurryRes.data.scan.extracted_medicines, []);

    // 3. Tiny low-res PNG -> blurry_retake
    const lowRes = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        imageBase64: BLANK_1X1_PNG_BASE64,
        mimeType: 'image/png',
        pincode: '110024'
      }
    });
    assert.equal(lowRes.status, 201);
    assert.equal(lowRes.data.status, 'blurry_retake');

    // 4. Remote location -> no_nearby_shop + honest notification
    const noShopRes = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        imageBase64: sample1,
        mimeType: 'image/jpeg',
        lat: 34.1526,
        lng: 77.5771,
        blurScore: 190
      }
    });
    assert.equal(noShopRes.status, 201);
    assert.equal(noShopRes.data.status, 'no_nearby_shop');
    assert.equal(noShopRes.data.hasNearbyShop, false);
    assert.deepEqual(noShopRes.data.scan.extracted_medicines, []);

    const notifs = await apiRequest(srv.baseUrl, '/api/notifications', { cookies: patient.cookies });
    assert.equal(notifs.status, 200);
    assert.ok(notifs.data.notifications.some((n) => n.type === 'no_nearby_shop'));
  });

  it('runs FULL 7-step safe workflow: submit -> admin route -> pharmacist RBAC & review -> awaiting_admin_approval (no leak!) -> admin final approve -> strict alternatives -> Rx-gated order -> learning loop -> zero-PII export', async () => {
    const sample1 = readSampleBase64('sample1.jpg');
    const store1 = db.SEED_STORES[0]; // Lajpat Nagar Delhi
    const store2 = db.SEED_STORES[1]; // Indiranagar Bengaluru
    const adminHeaders = { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY };

    // 1. Admin creates per-shop pharmacist accounts for Store 1 and Store 2
    const acct1Res = await apiRequest(srv.baseUrl, '/api/admin?action=store-accounts', {
      method: 'POST',
      headers: adminHeaders,
      body: {
        storeId: store1.id,
        email: 'pharmacist1@lajpat.in',
        password: 'StrongPassword1!',
        pharmacistName: 'Ramesh Gupta',
        regNo: 'DL-REG-4401'
      }
    });
    assert.equal(acct1Res.status, 201);
    assert.equal(acct1Res.data.account.password_hash, undefined);

    const acct2Res = await apiRequest(srv.baseUrl, '/api/admin?action=store-accounts', {
      method: 'POST',
      headers: adminHeaders,
      body: {
        storeId: store2.id,
        email: 'pharmacist2@indiranagar.in',
        password: 'StrongPassword2!',
        pharmacistName: 'Kavita Rao',
        regNo: 'KA-REG-8812'
      }
    });
    assert.equal(acct2Res.status, 201);

    // 2. Patient registers, grants DPDP consents, submits crisp Rx with Delhi coords
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Priya Kapoor',
      phone: '9876540011',
      email: 'priya.kapoor.secret@gmail.com'
    });
    await grantRequiredConsents(srv.baseUrl, patient.cookies);

    const submitRes = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        imageBase64: sample1,
        mimeType: 'image/jpeg',
        lat: 28.568,
        lng: 77.243,
        pincode: '110024',
        locationText: 'Lajpat Nagar II, New Delhi',
        blurScore: 220
      }
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.data.status, 'pending_admin_review');
    assert.equal(submitRes.data.scan.redacted, true);
    assert.deepEqual(submitRes.data.scan.extracted_medicines, []);
    assert.deepEqual(submitRes.data.scan.ai_raw_medicines, []);
    assert.deepEqual(submitRes.data.scan.pharmacist_medicines, []);
    assert.deepEqual(submitRes.data.scan.condition_predictions, []);
    const scanId = submitRes.data.scan.id;

    // Patient GET /api/prescriptions MUST remain fully redacted!
    const patientListPending = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      cookies: patient.cookies
    });
    assert.equal(patientListPending.status, 200);
    const pendingView = patientListPending.data.scans.find((s) => s.id === scanId);
    assert.equal(pendingView.redacted, true);
    assert.deepEqual(pendingView.extracted_medicines, []);
    assert.ok(!JSON.stringify(pendingView).toLowerCase().includes('januvia'));

    // 3. Admin inspects side-by-side queue (sees raw AI meds, readability X of Y = Z%, ranked nearby stores w/ km)
    const adminRxRes = await apiRequest(srv.baseUrl, '/api/admin?action=prescriptions', {
      headers: adminHeaders
    });
    assert.equal(adminRxRes.status, 200);
    const adminScan = adminRxRes.data.prescriptions.find((s) => s.id === scanId);
    assert.ok(adminScan.ai_raw_medicines.length >= 4);
    assert.match(adminScan.readability.readabilityLabel, /^\d+ of \d+ = \d+%$/);
    assert.equal(adminScan.nearbyStores[0].id, store1.id);
    assert.equal(typeof adminScan.nearbyStores[0].distanceKm, 'number');

    // Admin routes scan to Store 1
    const routeRes = await apiRequest(srv.baseUrl, '/api/admin?action=route-prescription', {
      method: 'POST',
      headers: adminHeaders,
      body: { scanId, storeId: store1.id, adminNotes: 'Nearest connected shop in Lajpat Nagar' }
    });
    assert.equal(routeRes.status, 200);
    assert.equal(routeRes.data.scan.status, 'routed_to_store');

    // 4. Both pharmacists log in with email + password
    const badPw = await apiRequest(srv.baseUrl, '/api/store?action=login', {
      method: 'POST',
      body: { email: 'pharmacist1@lajpat.in', password: 'WrongPassword!' }
    });
    assert.equal(badPw.status, 401);

    const p1Login = await apiRequest(srv.baseUrl, '/api/store?action=login', {
      method: 'POST',
      body: { email: 'pharmacist1@lajpat.in', password: 'StrongPassword1!' }
    });
    assert.equal(p1Login.status, 200);
    assert.equal(p1Login.data.storeId, store1.id);

    const p2Login = await apiRequest(srv.baseUrl, '/api/store?action=login', {
      method: 'POST',
      body: { email: 'pharmacist2@indiranagar.in', password: 'StrongPassword2!' }
    });
    assert.equal(p2Login.status, 200);
    assert.equal(p2Login.data.storeId, store2.id);

    // 5. Cross-shop RBAC checks: Store 2 MUST be blocked from Store 1's queue, inventory, image, and confirm!
    const p2OtherQueue = await apiRequest(
      srv.baseUrl,
      `/api/store?action=queue&storeId=${encodeURIComponent(store1.id)}`,
      { cookies: p2Login.cookies }
    );
    assert.equal(p2OtherQueue.status, 403);

    const p2OtherInv = await apiRequest(
      srv.baseUrl,
      `/api/store?action=inventory&storeId=${encodeURIComponent(store1.id)}`,
      { cookies: p2Login.cookies }
    );
    assert.equal(p2OtherInv.status, 403);

    const p2OtherImg = await apiBinary(
      srv.baseUrl,
      `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`,
      { cookies: p2Login.cookies }
    );
    assert.equal(p2OtherImg.status, 403);

    const p2OtherConfirm = await apiRequest(srv.baseUrl, '/api/store?action=confirm', {
      method: 'POST',
      cookies: p2Login.cookies,
      body: {
        scanId,
        confirmedMedicines: [{ name: 'Pan 40', salt: 'Pantoprazole 40mg', strength: '40mg', form: 'tablet' }]
      }
    });
    assert.equal(p2OtherConfirm.status, 403);

    // 6. Store 1 views image, updates inventory, submits pharmacist verification with corrections + out_of_stock + unreadable + substitute
    const p1Img = await apiBinary(
      srv.baseUrl,
      `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`,
      { cookies: p1Login.cookies }
    );
    assert.equal(p1Img.status, 200);

    const invGet = await apiRequest(srv.baseUrl, '/api/store?action=inventory', {
      cookies: p1Login.cookies
    });
    assert.equal(invGet.status, 200);
    assert.ok(invGet.data.inventory.length >= 10);

    const invUpdate = await apiRequest(srv.baseUrl, '/api/store?action=inventory', {
      method: 'POST',
      cookies: p1Login.cookies,
      body: { drug_code: 'PMBJP-0202', stock_qty: 95, in_stock: true, store_price: 12.5 }
    });
    assert.equal(invUpdate.status, 200);
    assert.equal(invUpdate.data.updated[0].stock_qty, 95);

    const p1Confirm = await apiRequest(srv.baseUrl, '/api/store?action=confirm', {
      method: 'POST',
      cookies: p1Login.cookies,
      body: {
        scanId,
        notes: 'Verified from original slip; Amaryl 1mg corrected to 2mg by handwriting.',
        confirmedMedicines: [
          {
            name: 'Januvia 100',
            salt: 'Sitagliptin Phosphate 100mg',
            strength: '100mg',
            form: 'tablet',
            release_type: 'ir',
            dosage: '1-0-0 After breakfast',
            duration: '30 days',
            status: 'out_of_stock',
            schedule_class: 'H'
          },
          {
            name: 'Amaryl 2',
            salt: 'Glimepiride IP 2mg',
            strength: '2mg',
            form: 'tablet',
            release_type: 'ir',
            dosage: '1-0-0 Before breakfast',
            duration: '30 days',
            status: 'confirmed',
            schedule_class: 'H'
          },
          {
            name: 'Smeared Line 3',
            salt: '',
            strength: '',
            form: '',
            status: 'unreadable',
            notes: 'Ink smudged — patient must confirm with prescribing doctor'
          },
          {
            name: 'Pan 40',
            salt: 'Pantoprazole Sodium IP 40mg',
            strength: '40mg',
            form: 'tablet',
            release_type: 'dr',
            dosage: '1-0-0 Empty stomach in morning',
            duration: '14 days',
            status: 'confirmed',
            schedule_class: 'H',
            substituteApproved: true,
            approvedSubstitute: {
              drug_code: 'PMBJP-0202',
              medicine_name: 'Pantoprazole Sodium Gastro-resistant Tablets IP 40mg',
              brand_name: 'Jan Aushadhi',
              store_price: 12.5
            },
            doctorConsultNote: 'Consult your doctor before switching or substituting any prescribed medicine.'
          }
        ]
      }
    });
    assert.equal(p1Confirm.status, 200);
    assert.equal(p1Confirm.data.status, 'awaiting_admin_approval');
    assert.equal(p1Confirm.data.scan.status, 'awaiting_admin_approval');

    // CRITICAL STEP 6 CHECK: Still ZERO medicines leaked & NO notification sent to patient!
    const patientListAwaiting = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      cookies: patient.cookies
    });
    const awaitingView = patientListAwaiting.data.scans.find((s) => s.id === scanId);
    assert.equal(awaitingView.status, 'awaiting_admin_approval');
    assert.equal(awaitingView.redacted, true);
    assert.deepEqual(awaitingView.extracted_medicines, []);
    assert.deepEqual(awaitingView.pharmacist_medicines, []);
    assert.ok(!JSON.stringify(awaitingView).toLowerCase().includes('amaryl'));

    const notifsBeforeApproval = await apiRequest(srv.baseUrl, '/api/notifications', {
      cookies: patient.cookies
    });
    assert.equal(notifsBeforeApproval.data.notifications.length, 0);

    // Order with awaiting_admin_approval Rx scanId MUST fail 403!
    const orderBeforeApproval = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: store1.id,
        scanId,
        items: [{ drug_code: 'PMBJP-0202', name: 'Jan Aushadhi Pantoprazole 40mg', qty: 1, schedule_class: 'H' }],
        deliveryAddress: 'B-12 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(orderBeforeApproval.status, 403);
    assert.equal(orderBeforeApproval.data.code, 'RX_NOT_APPROVED');

    // 7. Admin gives FINAL APPROVAL (Step 7 gate!)
    const approveRes = await apiRequest(srv.baseUrl, '/api/admin?action=approve-prescription', {
      method: 'POST',
      headers: adminHeaders,
      body: { scanId, approvedBy: 'Dr. Admin Lead' }
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.status, 'approved');
    assert.ok(approveRes.data.alternatives.length >= 1, 'Expected cheaper in-stock Pantoprazole 40mg alternative');
    const panAlt = approveRes.data.alternatives.find((a) => a.drug_code === 'PMBJP-0202');
    assert.ok(panAlt, 'PMBJP-0202 must be offered as cheaper same-salt/strength/form alternative for Pan 40');
    assert.equal(panAlt.in_stock, true);
    assert.equal(panAlt.requiresPharmacistApproval, true);
    assert.ok(panAlt.doctorConsultNote.toLowerCase().includes('doctor'));

    // Patient now gets notification + verified meds + cheaper alternatives!
    const notifsAfter = await apiRequest(srv.baseUrl, '/api/notifications', {
      cookies: patient.cookies
    });
    assert.equal(notifsAfter.data.notifications.length, 1);
    assert.equal(notifsAfter.data.notifications[0].type, 'prescription_approved');
    assert.ok(notifsAfter.data.notifications[0].metadata.doctorConsultNote.toLowerCase().includes('doctor'));

    const patientApproved = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      cookies: patient.cookies
    });
    const approvedView = patientApproved.data.scans.find((s) => s.id === scanId);
    assert.equal(approvedView.redacted, false);
    assert.equal(approvedView.status, 'approved');
    assert.deepEqual(approvedView.ai_raw_medicines, []); // raw unverified AI draft still stripped!
    assert.equal(approvedView.verifiedMedicines.length, 4);
    assert.ok(approvedView.alternatives.some((a) => a.drug_code === 'PMBJP-0202'));

    // 8. Rx-gated ordering checks
    // 8a. Missing scanId for Schedule H drug -> 400 RX_REQUIRED
    const orderNoRx = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: store1.id,
        items: [{ drug_code: 'PMBJP-0202', name: 'Jan Aushadhi Pantoprazole 40mg', qty: 1, schedule_class: 'H' }],
        deliveryAddress: 'B-12 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(orderNoRx.status, 400);
    assert.equal(orderNoRx.data.code, 'RX_REQUIRED');

    // 8b. Out-of-stock SKU (PMBJP-0602 is out-of-stock in Store 1) -> 400 OUT_OF_STOCK
    const orderOos = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: store1.id,
        scanId,
        items: [{ drug_code: 'PMBJP-0602', name: 'Azithromycin 500mg', qty: 1, schedule_class: 'H1' }],
        deliveryAddress: 'B-12 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(orderOos.status, 400);
    assert.equal(orderOos.data.code, 'OUT_OF_STOCK');

    // 8c. Substitute without pharmacist approval + doctor-consult ack -> 400
    const orderSubNoAck = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: store1.id,
        scanId,
        items: [
          {
            drug_code: 'PMBJP-0202',
            name: 'Jan Aushadhi Pantoprazole 40mg',
            qty: 1,
            schedule_class: 'H',
            isSubstitute: true
          }
        ],
        deliveryAddress: 'B-12 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(orderSubNoAck.status, 400);
    assert.equal(orderSubNoAck.data.code, 'SUBSTITUTE_ACK_REQUIRED');

    // 8d. Valid approved Rx + acknowledged cheaper substitute succeeds!
    const orderValid = await apiRequest(srv.baseUrl, '/api/orders', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        orderType: 'medicine',
        partnerId: store1.id,
        scanId,
        items: [
          {
            drug_code: 'PMBJP-0202',
            name: 'Jan Aushadhi Pantoprazole 40mg',
            qty: 2,
            schedule_class: 'H',
            isSubstitute: true,
            pharmacistApproved: true,
            doctorConsultAcknowledged: true
          }
        ],
        deliveryAddress: 'B-12 Lajpat Nagar II, New Delhi',
        pincode: '110024',
        paymentMethod: 'cod_order_request'
      }
    });
    assert.equal(orderValid.status, 201);
    assert.equal(Number(orderValid.data.order.total_amount), 25);

    // 9. Learning Loop stats report Real Accuracy SEPARATELY from AI Confidence & Readability!
    const statsRes = await apiRequest(srv.baseUrl, '/api/admin?action=accuracy-stats', {
      headers: adminHeaders
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.data.sampleCount, 1);
    assert.equal(typeof statsRes.data.realAccuracyPct, 'number');
    assert.ok(statsRes.data.realAccuracyPct < 100, 'Pharmacist edited Amaryl 1->2 & marked smeared line, so real accuracy < 100%');
    assert.equal(typeof statsRes.data.avgAiConfidencePct, 'number');
    assert.equal(typeof statsRes.data.avgReadabilityPct, 'number');
    assert.ok(statsRes.data.fieldAccuracy.strength.total > 0);
    assert.ok(statsRes.data.fieldAccuracy.name.total > 0);
    assert.ok(statsRes.data.fieldAccuracy.salt.total > 0);
    assert.ok(statsRes.data.fieldAccuracy.dosage.total > 0);
    assert.ok(statsRes.data.fieldAccuracy.duration.total > 0);

    // 10. De-identified JSONL & CSV exports contain ZERO patient PII
    const jsonlRes = await apiRequest(srv.baseUrl, '/api/admin?action=export-dataset&format=jsonl', {
      headers: adminHeaders
    });
    assert.equal(jsonlRes.status, 200);
    assert.ok(!jsonlRes.text.includes('Priya Kapoor'));
    assert.ok(!jsonlRes.text.includes('priya.kapoor.secret@gmail.com'));
    assert.ok(!jsonlRes.text.includes('9876540011'));
    assert.ok(!jsonlRes.text.includes('B-12 Lajpat Nagar'));
    const parsedLine = JSON.parse(jsonlRes.text.trim().split('\n')[0]);
    assert.equal(parsedLine.deidentified, true);
    assert.ok(Array.isArray(parsedLine.ai_prediction));
    assert.ok(Array.isArray(parsedLine.pharmacist_correction));

    const csvRes = await apiRequest(srv.baseUrl, '/api/admin?action=export-dataset&format=csv', {
      headers: adminHeaders
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.startsWith('record_id,created_at,model_version'));
    assert.ok(!csvRes.text.includes('Priya Kapoor'));
    assert.ok(!csvRes.text.includes('priya.kapoor.secret@gmail.com'));
    assert.ok(!csvRes.text.includes('9876540011'));

    // 11. Immutable audit trail logged image view, routing, pharmacist submit, approval, export
    const auditRes = await apiRequest(srv.baseUrl, '/api/privacy?action=audit', {
      headers: adminHeaders
    });
    assert.equal(auditRes.status, 200);
    const actions = new Set(auditRes.data.auditLogs.map((l) => l.action));
    assert.ok(actions.has('prescription_image_viewed'));
    assert.ok(actions.has('admin_routed_prescription'));
    assert.ok(actions.has('pharmacist_submitted_review'));
    assert.ok(actions.has('admin_approved_prescription'));
    assert.ok(actions.has('admin_exported_dataset'));
  });

  it('supports admin reject-prescription flow with notification and continued redaction', async () => {
    const sample1 = readSampleBase64('sample1.jpg');
    const adminHeaders = { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY };
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Karan Joshi',
      phone: '9833009988',
      email: 'karan.joshi@gmail.com'
    });
    await grantRequiredConsents(srv.baseUrl, patient.cookies);

    const submitRes = await apiRequest(srv.baseUrl, '/api/prescriptions', {
      method: 'POST',
      cookies: patient.cookies,
      body: { imageBase64: sample1, mimeType: 'image/jpeg', pincode: '110024', blurScore: 200 }
    });
    assert.equal(submitRes.status, 201);
    const scanId = submitRes.data.scan.id;

    const rejectRes = await apiRequest(srv.baseUrl, '/api/admin?action=reject-prescription', {
      method: 'POST',
      headers: adminHeaders,
      body: { scanId, reason: 'Expired prescription (>6 months old). Please upload a valid current prescription.' }
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.data.status, 'rejected');

    const patientList = await apiRequest(srv.baseUrl, '/api/prescriptions', { cookies: patient.cookies });
    const rejectedView = patientList.data.scans.find((s) => s.id === scanId);
    assert.equal(rejectedView.status, 'rejected');
    assert.equal(rejectedView.redacted, true);
    assert.deepEqual(rejectedView.extracted_medicines, []);
    assert.ok(rejectedView.rejection_reason.includes('Expired'));

    const notifs = await apiRequest(srv.baseUrl, '/api/notifications', { cookies: patient.cookies });
    assert.ok(notifs.data.notifications.some((n) => n.type === 'prescription_rejected'));
  });

  it('invokes Gemini Vision adapter with strict responseSchema, de-identified few-shot examples, UNREADABLE handling, and free-tier-pilot tag', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevPaid = process.env.AI_PAID_TIER;
    const prevProvider = process.env.AI_PROVIDER;
    const origFetch = globalThis.fetch;

    let capturedReq = null;
    try {
      // Seed one verified feedback row containing accidental PII to prove few-shot prompt strips PII!
      await db.createScannerFeedback({
        scan_id: 'fb-seed-1',
        predicted_medicines: [
          { name: 'Augmntn 625', salt: '', strength: '625mg', form: 'tablet', status: 'READ', confidence: 72, user_email: 'leak@example.com' }
        ],
        confirmed_medicines: [
          { name: 'Augmentin 625 Duo', salt: 'Amoxicillin 500mg + Clavulanic Acid 125mg', strength: '500mg/125mg', form: 'tablet', status: 'confirmed', user_name: 'Secret Patient Name' }
        ]
      });

      process.env.GEMINI_API_KEY = 'fake-test-gemini-key-unit-only';
      process.env.AI_PROVIDER = 'gemini';
      delete process.env.AI_PAID_TIER;

      globalThis.fetch = async (url, init = {}) => {
        capturedReq = { url, body: JSON.parse(init.body) };
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        isPrescription: true,
                        doctorName: 'Dr. Synthetic Test',
                        prescriptionDate: '2026-12-30',
                        detectedCondition: 'Fever & Acidity',
                        medicines: [
                          { name: 'Dolo 650', salt: 'Paracetamol 650mg', strength: '650mg', form: 'tablet', dosage: '1-0-1', duration: '3 days', confidence: 94, status: 'READ', reason: '' },
                          { name: 'Pan 40', salt: 'Pantoprazole 40mg', strength: '40mg', form: 'tablet', dosage: '1-0-0', duration: '7 days', confidence: 91, status: 'READ', reason: '' },
                          { name: 'Cetzine 10', salt: 'Cetirizine 10mg', strength: '10mg', form: 'tablet', dosage: '0-0-1', duration: '5 days', confidence: 88, status: 'READ', reason: '' },
                          { name: '??? smeared', salt: '', strength: '', form: '', dosage: '', duration: '', confidence: 20, status: 'UNREADABLE', reason: 'Smeared ink' }
                        ]
                      })
                    }
                  ]
                }
              }
            ]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      };

      const scan = await scanner.scanPrescription({
        imageBase64: readSampleBase64('sample1.jpg'),
        mimeType: 'image/jpeg',
        blurScore: 220,
        lang: 'en'
      });

      assert.ok(capturedReq, 'Expected Gemini endpoint to be called');
      assert.ok(capturedReq.url.includes('gemini-2.5-flash'));
      assert.equal(capturedReq.body.generationConfig.responseMimeType, 'application/json');
      assert.ok(capturedReq.body.generationConfig.responseSchema, 'Expected strict responseSchema');
      const promptText = capturedReq.body.contents[0].parts[0].text;
      assert.ok(promptText.includes('Augmentin 625 Duo'), 'Expected verified few-shot correction example in prompt');
      assert.ok(!promptText.includes('leak@example.com'), 'Zero PII allowed in few-shot prompt');
      assert.ok(!promptText.includes('Secret Patient Name'), 'Zero PII allowed in few-shot prompt');

      assert.equal(scan.ocrSource, 'gemini-vision-free-tier');
      assert.equal(scan.aiTier, 'free-tier-pilot');
      assert.equal(scan.fewShotCount, 1);
      assert.deepEqual(scan.readability, {
        readCount: 3,
        totalCount: 4,
        readabilityPct: 75,
        readabilityLabel: '3 of 4 = 75%'
      });
      const unreadable = scan.medicines[3];
      assert.equal(unreadable.status, 'UNREADABLE');
      assert.equal(unreadable.salt, '');
      assert.equal(unreadable.matched_drug_code, null);
    } finally {
      globalThis.fetch = origFetch;
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
      if (prevPaid === undefined) delete process.env.AI_PAID_TIER;
      else process.env.AI_PAID_TIER = prevPaid;
      if (prevProvider === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = prevProvider;
    }
  });
});
