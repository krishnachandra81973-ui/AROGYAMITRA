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
const govtDataset = require('../lib/govt-dataset');

describe('Prescription Scanner, Govt Salt Dataset & Store Confirmation Feedback Loop (R4)', () => {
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

  it('scans real samples/*.jpg against govt_medicines_dataset.json with salts, conditionPredictions, and numeric confidencePct', async () => {
    const allMeds = govtDataset.getAllMedicines();
    const datasetSalts = new Set(allMeds.map((m) => String(m.chemical_salt || '').toLowerCase()));

    for (const sampleName of ['sample1.jpg', 'sample2.jpg']) {
      const imageBase64 = readSampleBase64(sampleName);
      const res = await apiRequest(srv.baseUrl, '/api/scan', {
        method: 'POST',
        body: {
          imageBase64,
          mimeType: 'image/jpeg',
          lang: 'en'
        }
      });

      assert.equal(res.status, 200, `Expected 200 for ${sampleName}`);
      assert.equal(res.data.isPrescription, true, `${sampleName} should be recognized as prescription`);
      assert.ok(Array.isArray(res.data.medicines) && res.data.medicines.length >= 1, `${sampleName} should extract medicines`);
      assert.equal(typeof res.data.overallConfidencePct, 'number');
      assert.ok(res.data.overallConfidencePct > 0 && res.data.overallConfidencePct <= 100);
      assert.ok(Array.isArray(res.data.conditionPredictions) && res.data.conditionPredictions.length >= 1);

      for (const med of res.data.medicines) {
        assert.equal(typeof med.confidencePct, 'number', 'Each medicine must have numeric confidencePct');
        assert.ok(med.confidencePct >= 0 && med.confidencePct <= 100);
        const salt = String(
          med.chemical_salt ||
            med.chemicalSalt ||
            med.genericSalt ||
            (med.catalogMatch && med.catalogMatch.chemical_salt) ||
            med.salt ||
            ''
        ).toLowerCase();
        assert.ok(salt.length > 0, 'Extracted medicine must include chemical salt');
        const catalogId = med.matchedCatalogId || med.id || (med.catalogMatch && med.catalogMatch.id);
        if (catalogId) {
          assert.ok(
            datasetSalts.has(salt) || allMeds.some((m) => m.id === catalogId),
            'Matched medicine must exist in govt_medicines_dataset.json'
          );
        }
      }
    }
  });

  it('rejects a blank 1x1 PNG without hints as non-prescription with 0% confidence', async () => {
    const res = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      body: {
        imageBase64: BLANK_1X1_PNG_BASE64,
        mimeType: 'image/png',
        lang: 'en'
      }
    });

    assert.equal(res.status, 200);
    assert.equal(res.data.isPrescription, false);
    assert.deepEqual(res.data.medicines, []);
    assert.equal(res.data.overallConfidencePct, 0);
  });

  it('completes end-to-end Admin-routed Partner Medical Store confirmation & feedback accuracy boost', async () => {
    const sample1Base64 = readSampleBase64('sample1.jpg');
    const sample1Buf = Buffer.from(sample1Base64, 'base64');

    // 0. Unauthenticated prescription submit fails 401
    const unauthSubmit = await apiRequest(srv.baseUrl, '/api/prescriptions?action=submit', {
      method: 'POST',
      body: { imageBase64: sample1Base64, mimeType: 'image/jpeg' }
    });
    assert.equal(unauthSubmit.status, 401);

    // 1. Authenticate patient A and patient B
    const patientA = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Siddharth Rao',
      phone: '9845012345',
      email: 'siddharth.rao@gmail.com'
    });
    const patientB = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Other User',
      phone: '9845099999',
      email: 'other.user@gmail.com'
    });

    // 2. Scan first, then submit prescription
    const initialScanRes = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      body: { imageBase64: sample1Base64, mimeType: 'image/jpeg', lang: 'en' }
    });
    assert.equal(initialScanRes.status, 200);

    const submitRes = await apiRequest(srv.baseUrl, '/api/prescriptions?action=submit', {
      method: 'POST',
      cookies: patientA.cookies,
      body: {
        imageBase64: sample1Base64,
        mimeType: 'image/jpeg',
        detectedCondition: initialScanRes.data.detectedCondition || 'Fever & Gastric Care',
        extractedMedicines: initialScanRes.data.medicines,
        conditionPredictions: initialScanRes.data.conditionPredictions,
        overallConfidencePct: initialScanRes.data.overallConfidencePct
      }
    });
    assert.ok(submitRes.status === 200 || submitRes.status === 201);
    const scanId = submitRes.data.scanId || submitRes.data.id || (submitRes.data.scan && submitRes.data.scan.id);
    assert.ok(scanId, 'submit must return scanId');

    // 3. Access control on protected Rx image endpoint
    const unauthImg = await apiBinary(srv.baseUrl, `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`);
    assert.equal(unauthImg.status, 401);

    const otherUserImg = await apiBinary(srv.baseUrl, `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`, {
      cookies: patientB.cookies
    });
    assert.ok(otherUserImg.status === 401 || otherUserImg.status === 403, `Other user should get 401/403, got ${otherUserImg.status}`);

    const ownerImg = await apiBinary(srv.baseUrl, `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`, {
      cookies: patientA.cookies
    });
    assert.equal(ownerImg.status, 200);
    assert.equal(Buffer.compare(ownerImg.buffer, sample1Buf), 0, 'Returned Rx image bytes must match uploaded sample');

    // 4. Unauthenticated route attempt fails 401; Admin routes scanId to Partner Store
    const storeId = db.SEED_STORES[0].id;
    const unauthRoute = await apiRequest(srv.baseUrl, '/api/admin?action=route-prescription', {
      method: 'POST',
      body: { scanId, storeId }
    });
    assert.equal(unauthRoute.status, 401);

    const routeRes = await apiRequest(srv.baseUrl, '/api/admin?action=route-prescription', {
      method: 'POST',
      headers: { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY },
      body: { scanId, storeId }
    });
    assert.equal(routeRes.status, 200);
    const routedScan = routeRes.data.scan || routeRes.data;
    assert.equal(routedScan.status, 'routed_to_store');
    assert.equal(routedScan.assigned_store_id, storeId);

    // 5. Partner Store auth gate
    const unauthQueue = await apiRequest(srv.baseUrl, '/api/store/queue');
    assert.equal(unauthQueue.status, 401);

    const unauthConfirm = await apiRequest(srv.baseUrl, '/api/store/confirm', {
      method: 'POST',
      body: { scanId, storeId, confirmedMedicines: [] }
    });
    assert.equal(unauthConfirm.status, 401);

    const storeLogin = await apiRequest(srv.baseUrl, '/api/store/login', {
      method: 'POST',
      body: { accessKey: TEST_ENV.PARTNER_STORE_ACCESS_KEY, storeId }
    });
    assert.equal(storeLogin.status, 200);
    assert.ok(storeLogin.cookies.am_store_session || storeLogin.data.token);
    const storeHeaders = storeLogin.data.token
      ? { Authorization: `Bearer ${storeLogin.data.token}` }
      : {};

    // 6. Store reads queue, views Rx image, and confirms 100% exact medicine
    const queueRes = await apiRequest(srv.baseUrl, '/api/store/queue', {
      cookies: storeLogin.cookies,
      headers: storeHeaders
    });
    assert.equal(queueRes.status, 200);
    const queueItems = queueRes.data.queue || queueRes.data.scans || queueRes.data;
    assert.ok(Array.isArray(queueItems) && queueItems.some((s) => s.id === scanId));

    const storeImgRes = await apiBinary(srv.baseUrl, `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`, {
      cookies: storeLogin.cookies,
      headers: storeHeaders
    });
    assert.equal(storeImgRes.status, 200);
    assert.equal(Buffer.compare(storeImgRes.buffer, sample1Buf), 0);

    const medFromDataset = govtDataset.getAllMedicines()[0]; // Dolo 650 / Paracetamol IP 650mg
    const confirmRes = await apiRequest(srv.baseUrl, '/api/store/confirm', {
      method: 'POST',
      cookies: storeLogin.cookies,
      headers: storeHeaders,
      body: {
        scanId,
        storeId,
        confirmedBy: 'Pharmacist Ramesh Gupta (Reg #DL-4410)',
        notes: 'Verified 100% against physical prescription & Jan Aushadhi salt stock.',
        confirmedMedicines: [
          {
            catalogId: medFromDataset.id,
            brandName: medFromDataset.brand_name,
            chemicalSalt: medFromDataset.chemical_salt,
            strength: medFromDataset.strength,
            notes: '1 tablet SOS after meal'
          }
        ]
      }
    });
    assert.equal(confirmRes.status, 200);

    // 7. Verify patient received notification and can mark it read
    const notifRes = await apiRequest(srv.baseUrl, '/api/notifications', {
      cookies: patientA.cookies
    });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.unreadCount >= 1);
    const confirmNotif = notifRes.data.notifications.find(
      (n) =>
        n.type === 'prescription_confirmed' ||
        String(n.message || '').includes(medFromDataset.brand_name) ||
        String(n.message || '').includes('100%')
    );
    assert.ok(confirmNotif, 'Patient must receive confirmation notification with confirmed medicine');

    const patchNotifRes = await apiRequest(srv.baseUrl, '/api/notifications', {
      method: 'PATCH',
      cookies: patientA.cookies,
      body: { id: confirmNotif.id }
    });
    assert.equal(patchNotifRes.status, 200);
    assert.equal(patchNotifRes.data.ok, true);
    assert.equal(patchNotifRes.data.unreadCount, notifRes.data.unreadCount - 1);

    // 8. Verify scanner_feedback is saved and re-scanning boosts accuracy
    const feedbackRows = await db.listScannerFeedback();
    assert.ok(feedbackRows.length >= 1, 'scanner_feedback row must be persisted');

    const rescanRes = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      body: {
        imageBase64: sample1Base64,
        mimeType: 'image/jpeg',
        lang: 'en'
      }
    });
    assert.equal(rescanRes.status, 200);
    const boosted =
      Boolean(rescanRes.data.feedbackBoosted) ||
      (Array.isArray(rescanRes.data.medicines) && rescanRes.data.medicines.some((m) => m.feedbackBoosted));
    assert.equal(boosted, true, 'Re-scanning confirmed prescription must report feedbackBoosted: true');
    assert.ok(rescanRes.data.overallConfidencePct >= 90, 'Re-scanned confidence should be boosted >= 90%');
  });

  it('preserves distinct medicines and salts across multi-medicine scanner_feedback re-scan', async () => {
    const sample1Base64 = readSampleBase64('sample1.jpg');
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Meera Iyer',
      phone: '9845112233',
      email: 'meera.iyer@gmail.com'
    });

    const initialScan = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      body: { imageBase64: sample1Base64, mimeType: 'image/jpeg', lang: 'en' }
    });
    assert.equal(initialScan.status, 200);
    assert.ok(Array.isArray(initialScan.data.medicines) && initialScan.data.medicines.length >= 2);

    const submitRes = await apiRequest(srv.baseUrl, '/api/prescriptions?action=submit', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        imageBase64: sample1Base64,
        mimeType: 'image/jpeg',
        detectedCondition: initialScan.data.detectedCondition || 'Diabetes & Cardiac Care',
        extractedMedicines: initialScan.data.medicines,
        conditionPredictions: initialScan.data.conditionPredictions,
        overallConfidencePct: initialScan.data.overallConfidencePct
      }
    });
    assert.ok(submitRes.status === 200 || submitRes.status === 201);
    const scanId = submitRes.data.scanId || submitRes.data.id || (submitRes.data.scan && submitRes.data.scan.id);
    assert.ok(scanId);

    const storeId = db.SEED_STORES[0].id;
    const routeRes = await apiRequest(srv.baseUrl, '/api/admin?action=route-prescription', {
      method: 'POST',
      headers: { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY },
      body: { scanId, storeId }
    });
    assert.equal(routeRes.status, 200);

    const storeLogin = await apiRequest(srv.baseUrl, '/api/store/login', {
      method: 'POST',
      body: { accessKey: TEST_ENV.PARTNER_STORE_ACCESS_KEY, storeId }
    });
    assert.equal(storeLogin.status, 200);
    const storeHeaders = storeLogin.data.token ? { Authorization: `Bearer ${storeLogin.data.token}` } : {};

    const confirmedMedicines = initialScan.data.medicines.slice(0, 2).map((m) => {
      const cat = m.catalogMatch || {};
      return {
        catalogId: cat.id || m.matchedCatalogId || m.id,
        brandName: cat.brand_name || m.brandName || m.brand_name,
        chemicalSalt: cat.chemical_salt || m.genericSalt || m.chemical_salt,
        strength: cat.strength || m.strength,
        notes: 'Verified distinct medicine'
      };
    });
    assert.notEqual(
      String(confirmedMedicines[0].brandName).toLowerCase(),
      String(confirmedMedicines[1].brandName).toLowerCase()
    );

    const confirmRes = await apiRequest(srv.baseUrl, '/api/store/confirm', {
      method: 'POST',
      cookies: storeLogin.cookies,
      headers: storeHeaders,
      body: {
        scanId,
        storeId,
        confirmedBy: 'Pharmacist Anjali Verma',
        notes: 'Confirmed all distinct lines 100%',
        confirmedMedicines
      }
    });
    assert.equal(confirmRes.status, 200);

    const rescanRes = await apiRequest(srv.baseUrl, '/api/scan', {
      method: 'POST',
      body: { imageBase64: sample1Base64, mimeType: 'image/jpeg', lang: 'en' }
    });
    assert.equal(rescanRes.status, 200);
    assert.ok(Array.isArray(rescanRes.data.medicines) && rescanRes.data.medicines.length >= 2);
    const [m0, m1] = rescanRes.data.medicines;

    const boosted =
      Boolean(rescanRes.data.feedbackBoosted) ||
      rescanRes.data.medicines.some((m) => Boolean(m.feedbackBoosted));
    assert.equal(boosted, true, 'Re-scan must apply feedbackBoosted === true');

    const name0 = String(m0.brandName || m0.brand_name || '').toLowerCase();
    const name1 = String(m1.brandName || m1.brand_name || '').toLowerCase();
    const salt0 = String(m0.genericSalt || m0.chemical_salt || (m0.catalogMatch && m0.catalogMatch.chemical_salt) || '').toLowerCase();
    const salt1 = String(m1.genericSalt || m1.chemical_salt || (m1.catalogMatch && m1.catalogMatch.chemical_salt) || '').toLowerCase();

    assert.ok(name0 && name1, 'Both re-scanned medicines must have brand names');
    assert.ok(salt0 && salt1, 'Both re-scanned medicines must have salts');
    assert.notEqual(name1, name0, 'medicines[1] brandName must not collapse to medicines[0]');
    assert.notEqual(salt1, salt0, 'medicines[1] salt must not collapse to medicines[0]');
  });

  it('blocks cross-store IDOR on GET /api/store/queue?storeId=<otherStoreId> with 403', async () => {
    const storeAId = db.SEED_STORES[0].id;
    const storeBId = db.SEED_STORES[1].id;

    const storeALogin = await apiRequest(srv.baseUrl, '/api/store/login', {
      method: 'POST',
      body: { accessKey: TEST_ENV.PARTNER_STORE_ACCESS_KEY, storeId: storeAId }
    });
    assert.equal(storeALogin.status, 200);

    const storeAHeaders = storeALogin.data.token
      ? { Authorization: `Bearer ${storeALogin.data.token}` }
      : {};

    const idorRes = await apiRequest(
      srv.baseUrl,
      `/api/store/queue?storeId=${encodeURIComponent(storeBId)}`,
      {
        cookies: storeALogin.cookies,
        headers: storeAHeaders
      }
    );
    assert.equal(idorRes.status, 403, `Expected 403 Forbidden for cross-store queue query, got ${idorRes.status}`);
  });
});
