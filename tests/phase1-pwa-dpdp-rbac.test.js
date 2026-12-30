'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  ROOT_DIR,
  TEST_ENV,
  BLANK_1X1_PNG_BASE64,
  startTestServer,
  apiRequest,
  authenticatePatientViaOtp,
  db
} = require('./helpers');
const cryptoUtil = require('../lib/crypto');
const supabase = require('../lib/supabase');

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

describe('Phase 1 — PWA, DPDP Privacy, Crypto, Audit Immutability, Store RBAC & Inventory', () => {
  let srv;

  before(async () => {
    srv = await startTestServer();
  });

  after(async () => {
    await srv.close();
  });

  it('manifest.webmanifest and PWA icons exist, are valid PNGs, and sw.js never caches /api/, /admin*, or prescription images', () => {
    const manifest = JSON.parse(readText('manifest.webmanifest'));
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/#scanner');
    assert.equal(manifest.scope, '/');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4);

    for (const icon of manifest.icons) {
      const rel = icon.src.replace(/^\/+/, '');
      const full = path.join(ROOT_DIR, rel);
      assert.ok(fs.existsSync(full), `Missing manifest icon file: ${rel}`);
      const buf = fs.readFileSync(full);
      assert.ok(buf.subarray(0, 8).equals(PNG_MAGIC), `Icon ${rel} is not a valid PNG`);
    }

    const appleIcon = path.join(ROOT_DIR, 'assets/apple-touch-icon.png');
    assert.ok(fs.existsSync(appleIcon), 'Missing assets/apple-touch-icon.png');
    assert.ok(fs.readFileSync(appleIcon).subarray(0, 8).equals(PNG_MAGIC));

    const sw = readText('sw.js');
    assert.match(sw, /path\.startsWith\(['"]\/api\/['"]\)/, 'sw.js must bypass /api/ routes');
    assert.match(sw, /path\.startsWith\(['"]\/admin\/['"]\)|path === ['"]\/admin['"]/, 'sw.js must bypass /admin routes');
    assert.match(sw, /action['"]\)\s*===\s*['"]image['"]/, 'sw.js must bypass action=image requests');
    assert.match(sw, /path\.startsWith\(['"]\/uploads\/['"]\)/, 'sw.js must bypass /uploads/ routes');
    assert.equal(sw.includes('/api/'), true);
    assert.equal(/APP_SHELL\s*=\s*\[[^\]]*\/api\//.test(sw), false, 'APP_SHELL must never precache /api/');
    assert.equal(/APP_SHELL\s*=\s*\[[^\]]*admin\.html/.test(sw), false, 'APP_SHELL must never precache admin.html');
  });

  it('dev-server.js serves manifest.webmanifest, sw.js, /admin, and PWA icons with proper MIME types and headers', async () => {
    const manifestRes = await fetch(`${srv.baseUrl}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    assert.match(manifestRes.headers.get('content-type') || '', /application\/manifest\+json/i);
    assert.match(manifestRes.headers.get('cache-control') || '', /no-cache/i);
    assert.equal(manifestRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(manifestRes.headers.get('x-frame-options'), 'DENY');

    const swRes = await fetch(`${srv.baseUrl}/sw.js`);
    assert.equal(swRes.status, 200);
    assert.match(swRes.headers.get('content-type') || '', /javascript/i);
    assert.equal(swRes.headers.get('service-worker-allowed'), '/');
    assert.match(swRes.headers.get('cache-control') || '', /no-cache/i);

    const iconRes = await fetch(`${srv.baseUrl}/assets/pwa-icon-192.png`);
    assert.equal(iconRes.status, 200);
    assert.match(iconRes.headers.get('content-type') || '', /image\/png/i);

    const adminRes = await fetch(`${srv.baseUrl}/admin`);
    assert.equal(adminRes.status, 200);
    assert.match(adminRes.headers.get('x-robots-tag') || '', /noindex/i);
    assert.match(adminRes.headers.get('cache-control') || '', /no-store/i);
  });

  it('lib/crypto.js performs AES-256-GCM text/buffer encryption, tamper detection, HMAC hashing, and scrypt password verification', () => {
    const secretNote = 'Sensitive patient prescription note — Paracetamol 500mg';
    const encText = cryptoUtil.encryptText(secretNote);
    assert.ok(cryptoUtil.isEncryptedEnvelope(encText));
    assert.notEqual(encText, secretNote);
    assert.equal(cryptoUtil.encryptText(encText), encText, 'encryptText must be idempotent');
    assert.equal(cryptoUtil.decryptText(encText), secretNote);

    // Tamper with ciphertext byte -> must throw
    const parts = encText.slice(cryptoUtil.ENVELOPE_PREFIX.length).split(':');
    const badCipher = Buffer.from(parts[2], 'base64');
    badCipher[0] ^= 0xff;
    const tamperedText = `${cryptoUtil.ENVELOPE_PREFIX}${parts[0]}:${parts[1]}:${badCipher.toString('base64')}`;
    assert.throws(() => cryptoUtil.decryptText(tamperedText));

    // Buffer encryption + tamper detection
    const rawBuf = Buffer.from(BLANK_1X1_PNG_BASE64, 'base64');
    const encBuf = cryptoUtil.encryptBuffer(rawBuf);
    assert.ok(cryptoUtil.isEncryptedBuffer(encBuf));
    assert.ok(cryptoUtil.encryptBuffer(encBuf).equals(encBuf), 'encryptBuffer must be idempotent');
    assert.ok(cryptoUtil.decryptBuffer(encBuf).equals(rawBuf));

    const tamperedBuf = Buffer.from(encBuf);
    tamperedBuf[tamperedBuf.length - 1] ^= 0x01;
    assert.throws(() => cryptoUtil.decryptBuffer(tamperedBuf));

    // scrypt passwords
    assert.throws(() => cryptoUtil.hashPassword('short'));
    const h1 = cryptoUtil.hashPassword('StrongPass!2026');
    const h2 = cryptoUtil.hashPassword('StrongPass!2026');
    assert.notEqual(h1, h2, 'Each scrypt hash must use a random salt');
    assert.ok(h1.startsWith('scrypt:'));
    assert.equal(cryptoUtil.verifyPassword('StrongPass!2026', h1), true);
    assert.equal(cryptoUtil.verifyPassword('WrongPass!2026', h1), false);
    assert.equal(cryptoUtil.verifyPassword('StrongPass!2026', 'plain-text'), false);

    // Purpose-scoped identifier hashing
    const hashIp = cryptoUtil.hashIdentifier('10.0.0.1', 'ip');
    const hashEmail = cryptoUtil.hashIdentifier('10.0.0.1', 'erasure');
    assert.equal(hashIp.length, 32);
    assert.notEqual(hashIp, hashEmail);
  });

  it('api/privacy.js enforces auth, itemized consent, withdraw, redacted export, Rule 65 erasure, and admin-only audit access', async () => {
    const statusRes = await apiRequest(srv.baseUrl, '/api/privacy?action=status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.dpdpCompliantFramework, true);
    assert.ok(statusRes.data.consentVersion);
    assert.ok(statusRes.data.retentionPolicy.schedule_x);
    assert.ok(Array.isArray(statusRes.data.purposes) && statusRes.data.purposes.length >= 3);

    // Anonymous blocked on private endpoints and audit endpoint
    for (const p of [
      '/api/privacy?action=consents',
      '/api/privacy?action=export',
      '/api/privacy?action=audit'
    ]) {
      const r = await apiRequest(srv.baseUrl, p);
      assert.equal(r.status, 401, `Expected 401 for anonymous ${p}`);
    }

    const email = 'dpdp.patient@gmail.com';
    const patient = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Priya Nair',
      phone: '9876501234',
      email
    });

    // Patient must NOT access immutable audit logs
    const patientAudit = await apiRequest(srv.baseUrl, '/api/privacy?action=audit', {
      cookies: patient.cookies
    });
    assert.equal(patientAudit.status, 401);

    // Invalid consent payload rejected
    const badConsent = await apiRequest(srv.baseUrl, '/api/privacy?action=consent', {
      method: 'POST',
      cookies: patient.cookies,
      body: { purposes: ['not_a_real_purpose'] }
    });
    assert.equal(badConsent.status, 400);

    // Partial consent -> allRequiredGranted false
    const partialConsent = await apiRequest(srv.baseUrl, '/api/privacy?action=consent', {
      method: 'POST',
      cookies: patient.cookies,
      body: { purposes: ['prescription_processing'] }
    });
    assert.equal(partialConsent.status, 201);
    assert.equal(partialConsent.data.allRequiredGranted, false);
    assert.equal(await db.hasActiveRequiredConsents(email), false);

    // Grant remaining required purposes
    const fullConsent = await apiRequest(srv.baseUrl, '/api/privacy?action=consent', {
      method: 'POST',
      cookies: patient.cookies,
      body: {
        purposes: ['third_party_ai_processing', 'location_routing', 'order_fulfillment']
      }
    });
    assert.equal(fullConsent.status, 201);
    assert.equal(fullConsent.data.allRequiredGranted, true);
    assert.equal(
      await db.hasActiveRequiredConsents(email, undefined, statusRes.data.consentVersion),
      true
    );

    // Withdraw one required purpose -> active check flips false
    const withdrawOne = await apiRequest(srv.baseUrl, '/api/privacy?action=withdraw', {
      method: 'POST',
      cookies: patient.cookies,
      body: { purpose: 'location_routing' }
    });
    assert.equal(withdrawOne.status, 200);
    assert.equal(withdrawOne.data.withdrawnCount, 1);
    assert.equal(await db.hasActiveRequiredConsents(email), false);

    // Re-grant location_routing before creating test scans
    await apiRequest(srv.baseUrl, '/api/privacy?action=consent', {
      method: 'POST',
      cookies: patient.cookies,
      body: { purposes: ['location_routing'] }
    });

    // Upload encrypted standard scan (unapproved) + Schedule X scan (approved)
    const rawImg = Buffer.from(BLANK_1X1_PNG_BASE64, 'base64');
    const stdUpload = await db.uploadPrescriptionImage('scan-std-dpdp', rawImg, 'image/png', {
      encrypt: true
    });
    assert.equal(stdUpload.encrypted, true);
    const storedRawStd = db.getMemoryStore().storage.get(stdUpload.path).buffer;
    assert.ok(cryptoUtil.isEncryptedBuffer(storedRawStd), 'Stored image must be encrypted at rest');
    const downloadedStd = await db.downloadPrescriptionImage(stdUpload.path);
    assert.ok(downloadedStd.buffer.equals(rawImg), 'downloadPrescriptionImage must decrypt transparently');

    const stdScan = await db.createPrescriptionScan({
      id: 'scan-std-dpdp',
      user_id: patient.user.id,
      user_email: email,
      user_name: 'Priya Nair',
      user_phone: '9876501234',
      image_path: stdUpload.path,
      image_hash: 'hash-std-1',
      image_encrypted: true,
      retention_class: 'standard',
      status: 'pending_admin_review',
      detected_condition: 'Bacterial Infection (unapproved draft)',
      extracted_medicines: [{ name: 'Should Be Redacted' }],
      ai_raw_medicines: [{ name: 'Raw AI Secret' }],
      pharmacist_medicines: [{ name: 'Should Also Be Redacted' }],
      condition_predictions: [{ condition: 'Infection', confidence: 80 }],
      admin_notes: 'Internal reviewer draft note',
      overall_confidence_pct: 88,
      read_count: 1,
      total_count: 2,
      readability_pct: 50
    });

    const awaitingScan = await db.createPrescriptionScan({
      id: 'scan-awaiting-dpdp',
      user_id: patient.user.id,
      user_email: email,
      user_name: 'Priya Nair',
      user_phone: '9876501234',
      image_path: stdUpload.path,
      image_hash: 'hash-awaiting-1',
      image_encrypted: true,
      retention_class: 'standard',
      status: 'awaiting_admin_approval',
      detected_condition: 'Fever (awaiting admin approval)',
      extracted_medicines: [{ name: 'Awaiting Extracted Secret' }],
      ai_raw_medicines: [{ name: 'Awaiting AI Secret' }],
      pharmacist_medicines: [{ name: 'Awaiting Pharmacist Secret' }],
      condition_predictions: [{ condition: 'Viral Fever', confidence: 75 }],
      admin_notes: 'Needs final sign-off',
      overall_confidence_pct: 91,
      read_count: 2,
      total_count: 3,
      readability_pct: 67
    });

    const schXUpload = await db.uploadPrescriptionImage('scan-schx-dpdp', rawImg, 'image/png', {
      encrypt: true
    });
    const schXScan = await db.createPrescriptionScan({
      id: 'scan-schx-dpdp',
      user_id: patient.user.id,
      user_email: email,
      user_name: 'Priya Nair',
      user_phone: '9876501234',
      patient_pincode: '110024',
      patient_lat: 28.5677,
      patient_lng: 77.2433,
      image_path: schXUpload.path,
      image_hash: 'hash-schx-1',
      image_encrypted: true,
      retention_class: 'schedule_x',
      status: 'approved',
      approved_by: 'admin',
      approved_at: new Date().toISOString(),
      extracted_medicines: [{ name: 'Methylphenidate 10mg' }],
      ai_raw_medicines: [{ name: 'Raw AI Should Still Be Hidden' }]
    });

    const order = await db.createOrder({
      user_id: patient.user.id,
      user_email: email,
      user_name: 'Priya Nair',
      user_phone: '9876501234',
      order_type: 'medicine',
      partner_id: db.SEED_STORES[0].id,
      partner_name: db.SEED_STORES[0].name,
      scan_id: stdScan.id,
      items: [{ name: 'Paracetamol 500mg', qty: 1, price: 6 }],
      total_amount: 6,
      delivery_address: '42 Lajpat Nagar II, New Delhi',
      pincode: '110024'
    });

    const consult = await db.createConsultation({
      user_id: patient.user.id,
      user_email: email,
      user_name: 'Priya Nair',
      user_phone: '9876501234',
      doctor_id: db.SEED_DOCTORS[0].id,
      doctor_name: db.SEED_DOCTORS[0].name,
      specialty: db.SEED_DOCTORS[0].specialty,
      preferred_date: '2026-12-31',
      preferred_slot: '10:00 AM',
      symptom_summary: 'Mild fever for 2 days'
    });

    await db.createNotification({
      user_id: patient.user.id,
      user_email: email,
      type: 'info',
      title: 'Test Alert',
      message: 'Will be erased'
    });

    // Export redacts ALL clinical draft fields on pending_admin_review & awaiting_admin_approval
    // and always strips ai_raw_medicines even for approved scans
    const exportRes = await apiRequest(srv.baseUrl, '/api/privacy?action=export', {
      cookies: patient.cookies
    });
    assert.equal(exportRes.status, 200);
    assert.match(exportRes.headers.get('content-disposition') || '', /arogyamitra-my-data\.json/);
    const exportedStd = exportRes.data.prescriptions.find((p) => p.id === stdScan.id);
    const exportedAwaiting = exportRes.data.prescriptions.find((p) => p.id === awaitingScan.id);
    const exportedSchX = exportRes.data.prescriptions.find((p) => p.id === schXScan.id);

    for (const unapproved of [exportedStd, exportedAwaiting]) {
      assert.equal(unapproved.redacted, true);
      assert.equal(unapproved.detected_condition, '');
      assert.deepEqual(unapproved.extracted_medicines, []);
      assert.deepEqual(unapproved.ai_raw_medicines, []);
      assert.deepEqual(unapproved.pharmacist_medicines, []);
      assert.deepEqual(unapproved.condition_predictions, []);
      assert.equal(unapproved.admin_notes, '');
      assert.equal(unapproved.read_count, 0);
      assert.equal(unapproved.total_count, 0);
      assert.equal(unapproved.readability_pct, 0);
      assert.equal(unapproved.overall_confidence_pct, null);
    }

    assert.equal(exportedSchX.redacted, false);
    assert.equal(exportedSchX.extracted_medicines.length, 1);
    assert.deepEqual(exportedSchX.ai_raw_medicines, []);

    // Erase without exact confirmation text fails
    const badErase = await apiRequest(srv.baseUrl, '/api/privacy?action=erase', {
      method: 'DELETE',
      cookies: patient.cookies,
      body: { confirmText: 'delete' }
    });
    assert.equal(badErase.status, 400);

    // Full DPDP erasure
    const eraseRes = await apiRequest(srv.baseUrl, '/api/privacy?action=erase', {
      method: 'DELETE',
      cookies: patient.cookies,
      body: { confirmText: 'DELETE MY DATA', reason: 'user_test_erasure' }
    });
    assert.equal(eraseRes.status, 200);
    assert.equal(eraseRes.data.ok, true);
    assert.equal(eraseRes.data.authenticated, false);
    assert.equal(eraseRes.data.deletedScans, 2);
    assert.equal(eraseRes.data.retainedStatutoryScans, 1);
    assert.equal(eraseRes.data.anonymizedOrders, 1);
    assert.equal(eraseRes.data.anonymizedConsultations, 1);
    assert.equal(eraseRes.data.deletedNotifications, 1);
    assert.ok(eraseRes.data.requestId);
    assert.ok(eraseRes.data.retainedScheduleNote);

    // Standard scan rows + image are completely deleted
    assert.equal(await db.getPrescriptionScanById(stdScan.id), null);
    assert.equal(await db.getPrescriptionScanById(awaitingScan.id), null);
    await assert.rejects(() => db.downloadPrescriptionImage(stdUpload.path));

    // Schedule X scan row + image remain for Rule 65, with PII anonymized
    const retainedScan = await db.getPrescriptionScanById(schXScan.id);
    assert.ok(retainedScan);
    assert.notEqual(retainedScan.user_email, email);
    assert.match(retainedScan.user_email, /^erased-/);
    assert.equal(retainedScan.user_name, 'Erased User');
    assert.equal(retainedScan.user_phone, '');
    assert.equal(retainedScan.patient_pincode, '');
    assert.ok(retainedScan.retention_until);
    assert.ok((await db.downloadPrescriptionImage(schXUpload.path)).buffer.equals(rawImg));

    // Order & consultation anonymized; notification deleted; user tombstoned
    const anonOrder = await db.getOrderById(order.id);
    assert.equal(anonOrder.user_name, 'Erased User');
    assert.equal(anonOrder.delivery_address, '[ERASED]');
    assert.equal(anonOrder.scan_id, null);

    const anonConsult = await db.getConsultationById(consult.id);
    assert.equal(anonConsult.symptom_summary, '[ERASED]');

    assert.equal((await db.listNotificationsByUser(email)).length, 0);
    assert.equal(await db.findUserByEmail(email), null);
    const erasedUserRow = await db.findUserById(patient.user.id);
    assert.equal(erasedUserRow.is_deleted, true);
    assert.ok(erasedUserRow.erased_at);
    assert.match(erasedUserRow.email, /^erased-/);

    // Privacy ledger stores only hashed email
    const privacyReqs = await db.listPrivacyRequests({ requestType: 'erasure' });
    assert.ok(privacyReqs.length >= 1);
    assert.equal(JSON.stringify(privacyReqs).includes(email), false);

    // Admin can inspect immutable audit trail
    const adminAudit = await apiRequest(srv.baseUrl, '/api/privacy?action=audit', {
      headers: { 'x-admin-key': TEST_ENV.ADMIN_ACCESS_KEY }
    });
    assert.equal(adminAudit.status, 200);
    const actions = adminAudit.data.auditLogs.map((l) => l.action);
    assert.ok(actions.includes('consent_granted'));
    assert.ok(actions.includes('consent_withdrawn'));
    assert.ok(actions.includes('data_export'));
    assert.ok(actions.includes('data_erasure'));

    // Audit API exposes no mutators and returns cloned snapshots
    assert.equal(db.updateAuditLog, undefined);
    assert.equal(db.deleteAuditLog, undefined);
    const snapshot = await db.listAuditLogs({ limit: 1 });
    snapshot[0].action = 'TAMPERED';
    const reread = await db.listAuditLogs({ limit: 1 });
    assert.notEqual(reread[0].action, 'TAMPERED');
  });

  it('store_accounts support hashed passwords, uniqueness, safe listing, and updates', async () => {
    const storeId = db.SEED_STORES[0].id;
    const passwordHash = cryptoUtil.hashPassword('RxSecurePass!99');

    const created = await db.createStoreAccount({
      store_id: storeId,
      email: 'Pharmacist.Lajpat@Example.com',
      pharmacist_name: 'R. Verma',
      reg_no: 'DPC-99412',
      password_hash: passwordHash
    });
    assert.equal(created.email, 'pharmacist.lajpat@example.com');
    assert.equal(created.password_hash, undefined, 'createStoreAccount must strip password_hash');

    await assert.rejects(
      () =>
        db.createStoreAccount({
          store_id: storeId,
          email: 'pharmacist.lajpat@example.com',
          password_hash: passwordHash
        }),
      (err) => err.statusCode === 409
    );

    const found = await db.findStoreAccountByEmail('PHARMACIST.LAJPAT@EXAMPLE.COM');
    assert.ok(found && found.password_hash);
    assert.equal(cryptoUtil.verifyPassword('RxSecurePass!99', found.password_hash), true);

    const list = await db.listStoreAccounts({ storeId });
    assert.equal(list.length, 1);
    assert.equal(list[0].password_hash, undefined, 'listStoreAccounts must omit password_hash');

    const toggled = await db.updateStoreAccount(created.id, { active: false, last_login_at: new Date().toISOString() });
    assert.equal(toggled.active, false);
    assert.ok(toggled.last_login_at);
    assert.equal(toggled.password_hash, undefined);
  });

  it('store_inventory seeds realistic pairs (including out-of-stock & Schedule H/H1/X) and supports upsert/filter/get', async () => {
    const store1 = db.SEED_STORES[0];
    assert.equal(store1.lat, 28.5677);
    assert.equal(store1.lng, 77.2433);
    assert.equal(store1.service_radius_km, 25);

    const store1Inv = await db.listStoreInventory(store1.id);
    assert.ok(store1Inv.length >= 20);
    assert.ok(store1Inv.some((r) => r.schedule_class === 'OTC'));
    assert.ok(store1Inv.some((r) => r.schedule_class === 'H'));
    assert.ok(store1Inv.some((r) => r.schedule_class === 'H1'));
    assert.ok(store1Inv.some((r) => r.schedule_class === 'X'));
    assert.ok(store1Inv.some((r) => r.in_stock === false && r.stock_qty === 0));
    assert.ok(store1Inv.some((r) => r.release_type === 'sr'));

    const inStockOnly = await db.listStoreInventory(store1.id, { inStockOnly: true });
    assert.ok(inStockOnly.length < store1Inv.length);
    assert.ok(inStockOnly.every((r) => r.in_stock === true && r.stock_qty > 0));

    const paracetamol = await db.listStoreInventory(store1.id, { saltNormalized: 'paracetamol' });
    assert.ok(paracetamol.length >= 4);

    // Upsert new SKU and then mark out-of-stock
    const added = await db.upsertStoreInventory(store1.id, {
      drug_code: 'PMBJP-TEST-001',
      medicine_name: 'Cetirizine 10mg Tablet',
      brand_name: 'Jan Aushadhi',
      salt_normalized: 'cetirizine',
      strength_normalized: '10mg',
      form_normalized: 'tablet',
      mrp: 18,
      store_price: 5.5,
      stock_qty: 25,
      in_stock: true,
      schedule_class: 'OTC'
    });
    assert.equal(added.in_stock, true);

    const updated = await db.upsertStoreInventory(store1.id, {
      drug_code: 'PMBJP-TEST-001',
      stock_qty: 0,
      in_stock: true // qty 0 must force in_stock=false
    });
    assert.equal(updated.in_stock, false);

    const fetched = await db.getStoreInventoryItem(store1.id, 'PMBJP-TEST-001');
    assert.equal(fetched.store_price, 5.5);
    assert.equal(fetched.stock_qty, 0);
    assert.equal(await db.getStoreInventoryItem(store1.id, 'DOES-NOT-EXIST'), null);

    // deletePrescriptionImage handles missing path gracefully
    const miss = await db.deletePrescriptionImage('nonexistent.png');
    assert.equal(miss.deleted, false);
    assert.equal(typeof supabase.deleteObject, 'function');
  });

  it('supabase/schema.sql contains all 16 RLS-protected tables, Phase 1-6 columns, immutable audit trigger, and seed coordinates', () => {
    const schema = readText('supabase/schema.sql');

    const newTables = [
      'consents',
      'audit_logs',
      'store_accounts',
      'privacy_requests',
      'store_inventory'
    ];
    for (const t of newTables) {
      assert.match(schema, new RegExp(`CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+public\\.${t}\\b`, 'i'));
      assert.match(schema, new RegExp(`ALTER\\s+TABLE\\s+public\\.${t}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i'));
      assert.match(schema, new RegExp(`CREATE\\s+POLICY\\s+deny_public_${t}\\s+ON\\s+public\\.${t}`, 'i'));
    }

    // users extensions
    for (const col of ['is_deleted', 'erased_at', 'consent_version', 'users_role_check']) {
      assert.ok(schema.includes(col), `Missing ${col} in users DDL`);
    }
    assert.match(schema, /CHECK\s*\(\s*role\s+IN\s*\(\s*'patient'\s*,\s*'user'\s*,\s*'pharmacist'\s*,\s*'admin'\s*\)\s*\)/i);

    // partners_medical_stores geo extensions + coordinates
    for (const token of [
      'service_radius_km',
      'pharmacist_email',
      '28.5677',
      '77.2433',
      '12.9719',
      '77.6412',
      '19.1363',
      '72.8277',
      '26.8467',
      '80.9462'
    ]) {
      assert.ok(schema.includes(token), `Missing ${token} in partners_medical_stores DDL/seed`);
    }

    // prescription_scans extensions & expanded status check
    const scanCols = [
      'patient_lat',
      'patient_lng',
      'patient_pincode',
      'patient_location_text',
      'consent_id',
      'image_quality_score',
      'is_blurry',
      'image_encrypted',
      'read_count',
      'total_count',
      'readability_pct',
      'admin_notes',
      'rejection_reason',
      'approved_by',
      'approved_at',
      'rejected_at',
      'pharmacist_submitted_at',
      'retention_class',
      'retention_until',
      'distance_km',
      'ai_raw_medicines',
      'pharmacist_medicines'
    ];
    for (const col of scanCols) {
      assert.ok(schema.includes(col), `Missing ${col} in prescription_scans DDL`);
    }

    const statuses = [
      'scanned',
      'pending_admin_routing',
      'pending_admin_review',
      'routed_to_store',
      'awaiting_admin_approval',
      'store_confirmed',
      'approved',
      'rejected',
      'blurry_retake',
      'no_nearby_shop',
      'clarification_requested'
    ];
    for (const st of statuses) {
      assert.ok(schema.includes(`'${st}'`), `Missing status '${st}' in prescription_scans_status_check`);
    }

    // scanner_feedback extensions
    for (const col of ['accuracy_pct', 'field_metrics', 'is_exact_match', 'model_version', 'pharmacist_id', 'deidentified']) {
      assert.ok(schema.includes(col), `Missing ${col} in scanner_feedback DDL`);
    }

    // Immutable audit log trigger & store_inventory uniqueness
    assert.match(schema, /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.prevent_audit_log_mutation/i);
    assert.match(schema, /BEFORE\s+UPDATE\s+OR\s+DELETE\s+ON\s+public\.audit_logs/i);
    assert.match(schema, /UNIQUE\s*\(\s*store_id\s*,\s*drug_code\s*\)/i);
  });
});
