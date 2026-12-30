'use strict';

const crypto = require('node:crypto');
const supabase = require('./supabase');

const SEED_STORES = [
  {
    id: '11111111-1111-4111-8111-111111111001',
    name: 'Pradhan Mantri Jan Aushadhi Kendra - Lajpat Nagar',
    city: 'New Delhi',
    area: 'Lajpat Nagar II',
    pincode: '110024',
    phone: '+91-11-41203301',
    license_no: 'DL-20B-2024-1109',
    is_jan_aushadhi: true,
    timings: '08:00 AM - 10:00 PM',
    active: true
  },
  {
    id: '11111111-1111-4111-8111-111111111002',
    name: 'ArogyaSeva Generic Pharmacy & Jan Aushadhi',
    city: 'Bengaluru',
    area: 'Indiranagar 100ft Rd',
    pincode: '560038',
    phone: '+91-80-41528810',
    license_no: 'KA-20B-2024-4418',
    is_jan_aushadhi: true,
    timings: '07:30 AM - 11:00 PM',
    active: true
  },
  {
    id: '11111111-1111-4111-8111-111111111003',
    name: 'Swasthya Bharat Jan Aushadhi Store',
    city: 'Mumbai',
    area: 'Andheri West',
    pincode: '400053',
    phone: '+91-22-48902114',
    license_no: 'MH-20B-2024-7721',
    is_jan_aushadhi: true,
    timings: '08:00 AM - 10:30 PM',
    active: true
  },
  {
    id: '11111111-1111-4111-8111-111111111004',
    name: 'Navjeevan Generic Medical & Care',
    city: 'Lucknow',
    area: 'Gomti Nagar',
    pincode: '226010',
    phone: '+91-522-4019283',
    license_no: 'UP-20B-2024-3190',
    is_jan_aushadhi: true,
    timings: '08:00 AM - 10:00 PM',
    active: true
  }
];

const SEED_LABS = [
  {
    id: '22222222-2222-4222-8222-222222222001',
    name: 'ArogyaDiagnostics NABL Reference Lab',
    city: 'New Delhi',
    area: 'South Extension Part I',
    pincode: '110049',
    phone: '+91-11-45609100',
    accreditation: 'NABL & CAP Accredited',
    home_collection: true,
    packages: [
      { id: 'pkg-cbc', name: 'Complete Blood Count (CBC)', price: 250, turnaround: '6 hrs', fasting: false },
      { id: 'pkg-full-body', name: 'Arogya Full Body Preventive Checkup (68 Tests)', price: 999, turnaround: '24 hrs', fasting: true },
      { id: 'pkg-diabetes', name: 'Diabetes Care Panel (HbA1c + FBS)', price: 450, turnaround: '12 hrs', fasting: true },
      { id: 'pkg-thyroid', name: 'Thyroid Profile Total (T3, T4, TSH)', price: 380, turnaround: '12 hrs', fasting: false }
    ],
    active: true
  },
  {
    id: '22222222-2222-4222-8222-222222222002',
    name: 'Metropolis Wellness Home Pathology',
    city: 'Bengaluru',
    area: 'Koramangala 4th Block',
    pincode: '560034',
    phone: '+91-80-49201122',
    accreditation: 'NABL Accredited',
    home_collection: true,
    packages: [
      { id: 'pkg-lipid', name: 'Lipid Profile & Cardiac Risk', price: 420, turnaround: '12 hrs', fasting: true },
      { id: 'pkg-lft-kft', name: 'Liver & Kidney Function Combo (LFT + KFT)', price: 690, turnaround: '18 hrs', fasting: false },
      { id: 'pkg-vitamin', name: 'Vitamin D3 & Vitamin B12 Screen', price: 790, turnaround: '24 hrs', fasting: false }
    ],
    active: true
  },
  {
    id: '22222222-2222-4222-8222-222222222003',
    name: 'Suburban Preventive Lab & Home Care',
    city: 'Mumbai',
    area: 'Bandra West',
    pincode: '400050',
    phone: '+91-22-41908877',
    accreditation: 'NABL Accredited',
    home_collection: true,
    packages: [
      { id: 'pkg-fever', name: 'Fever & Infection Panel (CBC, Malaria, Typhoid, CRP)', price: 750, turnaround: '12 hrs', fasting: false },
      { id: 'pkg-full-body', name: 'Arogya Full Body Preventive Checkup (68 Tests)', price: 999, turnaround: '24 hrs', fasting: true }
    ],
    active: true
  }
];

const SEED_DOCTORS = [
  {
    id: '33333333-3333-4333-8333-333333333001',
    name: 'Dr. Ananya Sharma',
    specialty: 'General Physician & Internal Medicine',
    qualification: 'MBBS, MD (Internal Medicine)',
    city: 'New Delhi',
    registration_no: 'DMC-48291',
    consultation_fee: 299,
    available_slots: ['10:00 AM', '11:30 AM', '04:00 PM', '06:30 PM', '08:00 PM'],
    active: true
  },
  {
    id: '33333333-3333-4333-8333-333333333002',
    name: 'Dr. Rajeshwar Nair',
    specialty: 'Gastroenterology & Digestive Health',
    qualification: 'MBBS, MD, DM (Gastroenterology)',
    city: 'Bengaluru',
    registration_no: 'KMC-71904',
    consultation_fee: 499,
    available_slots: ['11:00 AM', '01:00 PM', '05:30 PM', '07:30 PM'],
    active: true
  },
  {
    id: '33333333-3333-4333-8333-333333333003',
    name: 'Dr. Meera Deshmukh',
    specialty: 'Cardiology & Hypertension',
    qualification: 'MBBS, MD, DNB (Cardiology)',
    city: 'Mumbai',
    registration_no: 'MMC-62018',
    consultation_fee: 599,
    available_slots: ['09:30 AM', '12:30 PM', '04:30 PM', '07:00 PM'],
    active: true
  },
  {
    id: '33333333-3333-4333-8333-333333333004',
    name: 'Dr. Vivek Kulkarni',
    specialty: 'Diabetology & Endocrinology',
    qualification: 'MBBS, MD (Medicine), Fellowship Diabetology',
    city: 'Pune',
    registration_no: 'MMC-55812',
    consultation_fee: 399,
    available_slots: ['10:30 AM', '02:30 PM', '06:00 PM', '08:30 PM'],
    active: true
  }
];

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function nowIso() {
  return new Date().toISOString();
}

function createMemoryStore() {
  const ts = nowIso();
  return {
    users: [],
    otp_codes: [],
    partners_medical_stores: SEED_STORES.map((s) => ({ ...clone(s), created_at: ts })),
    partners_pathology_labs: SEED_LABS.map((l) => ({ ...clone(l), created_at: ts })),
    partners_doctors: SEED_DOCTORS.map((d) => ({ ...clone(d), created_at: ts })),
    prescription_scans: [],
    store_confirmations: [],
    scanner_feedback: [],
    notifications: [],
    orders: [],
    consultations: [],
    storage: new Map()
  };
}

let memoryStore = createMemoryStore();

function getMemoryStore() {
  return memoryStore;
}

function resetMemoryStore() {
  memoryStore = createMemoryStore();
  return memoryStore;
}

function isMemoryMode() {
  return process.env.AROGYAMITRA_USE_MEMORY_STORE === '1';
}

function isDatabaseConfigured() {
  return isMemoryMode() || supabase.isConfigured();
}

function ensureConfigured() {
  if (!isDatabaseConfigured()) {
    const err = new Error(
      'Database persistence is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or AROGYAMITRA_USE_MEMORY_STORE=1 for tests).'
    );
    err.statusCode = 503;
    throw err;
  }
}

function rankPartnersByLocation(list, query = {}) {
  const qPin = String(query.pincode || '').trim();
  const qCity = String(query.city || '').trim().toLowerCase();
  const qArea = String(query.area || '').trim().toLowerCase();

  return [...list]
    .map((item) => {
      const pin = String(item.pincode || '').trim();
      const city = String(item.city || '').trim().toLowerCase();
      const area = String(item.area || '').trim().toLowerCase();
      let matchScore = 0;
      let matchReason = 'partner_network';

      if (qPin) {
        if (pin === qPin) {
          matchScore += 100;
          matchReason = 'exact_pincode';
        } else if (qPin.length >= 3 && pin.startsWith(qPin.slice(0, 3))) {
          matchScore += 60;
          matchReason = 'nearby_pincode';
        } else if (qPin.length >= 2 && pin.startsWith(qPin.slice(0, 2))) {
          matchScore += 30;
          matchReason = 'region_pincode';
        }
      }
      if (qArea && area.includes(qArea)) {
        matchScore += 40;
        if (matchReason === 'partner_network') matchReason = 'area_match';
      }
      if (qCity && city.includes(qCity)) {
        matchScore += 25;
        if (matchReason === 'partner_network') matchReason = 'city_match';
      }
      return {
        ...item,
        distanceScore: matchScore,
        locationMatch: matchReason
      };
    })
    .sort((a, b) => b.distanceScore - a.distanceScore || String(a.name).localeCompare(String(b.name)));
}

function sortDescByCreated(rows) {
  return [...rows].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

function isMissingLocationColumnError(err) {
  if (!err) return false;
  const details = err.details && typeof err.details === 'object' ? err.details : {};
  const code = String(details.code || '');
  const msg = `${err.message || ''} ${details.message || ''} ${details.hint || ''}`.toLowerCase();
  return (
    (code === '42703' ||
      code === 'PGRST204' ||
      msg.includes('schema cache') ||
      msg.includes('does not exist')) &&
    msg.includes('location')
  );
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

async function upsertUser(userInput) {
  ensureConfigured();
  const email = String(userInput.email || '').trim().toLowerCase();
  const now = nowIso();
  if (isMemoryMode()) {
    let existing = memoryStore.users.find((u) => u.email === email);
    if (existing) {
      existing.full_name = userInput.full_name || existing.full_name;
      existing.phone = userInput.phone || existing.phone;
      if (userInput.city !== undefined) existing.city = userInput.city;
      if (userInput.location !== undefined) existing.location = userInput.location;
      existing.email_verified =
        userInput.email_verified !== undefined ? Boolean(userInput.email_verified) : existing.email_verified;
      existing.last_login_at = userInput.last_login_at || now;
      return clone(existing);
    }
    const created = {
      id: crypto.randomUUID(),
      full_name: userInput.full_name,
      phone: userInput.phone,
      email,
      city: userInput.city || '',
      location: userInput.location || userInput.city || '',
      role: userInput.role || 'patient',
      email_verified: Boolean(userInput.email_verified),
      last_login_at: userInput.last_login_at || now,
      created_at: now
    };
    memoryStore.users.push(created);
    return clone(created);
  }

  const payload = {
    full_name: userInput.full_name,
    phone: userInput.phone,
    email,
    role: userInput.role || 'patient',
    email_verified: Boolean(userInput.email_verified),
    last_login_at: userInput.last_login_at || now
  };
  if (userInput.city !== undefined) payload.city = userInput.city;
  if (userInput.location !== undefined) payload.location = userInput.location;

  let rows;
  try {
    rows = await supabase.upsert('users', payload, { onConflict: 'email' });
  } catch (err) {
    if (!isMissingLocationColumnError(err) || payload.location === undefined) {
      throw err;
    }
    const fallbackPayload = { ...payload };
    delete fallbackPayload.location;
    rows = await supabase.upsert('users', fallbackPayload, { onConflict: 'email' });
  }
  const saved = rows[0] || null;
  if (saved && saved.location === undefined) {
    saved.location = userInput.location !== undefined ? userInput.location : saved.city || '';
  }
  return saved;
}

async function findUserByEmail(email) {
  ensureConfigured();
  const norm = String(email || '').trim().toLowerCase();
  if (!norm) return null;
  if (isMemoryMode()) {
    const found = memoryStore.users.find((u) => u.email === norm);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('users', { filters: { email: norm }, limit: 1 });
  return rows[0] || null;
}

async function findUserById(id) {
  ensureConfigured();
  if (!id) return null;
  if (isMemoryMode()) {
    const found = memoryStore.users.find((u) => u.id === id);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('users', { filters: { id }, limit: 1 });
  return rows[0] || null;
}

async function listUsers() {
  ensureConfigured();
  if (isMemoryMode()) {
    return sortDescByCreated(memoryStore.users).map(clone);
  }
  return supabase.select('users', { order: 'created_at.desc' });
}

// ---------------------------------------------------------------------------
// OTP Codes
// ---------------------------------------------------------------------------

async function invalidateActiveOtps(email) {
  ensureConfigured();
  const norm = String(email || '').trim().toLowerCase();
  if (!norm) return 0;
  if (isMemoryMode()) {
    let count = 0;
    for (const row of memoryStore.otp_codes) {
      if (row.email === norm && !row.consumed) {
        row.consumed = true;
        count += 1;
      }
    }
    return count;
  }
  const updated = await supabase.update(
    'otp_codes',
    { consumed: true },
    { email: norm, consumed: false }
  );
  return updated.length;
}

async function createOtpCode(record) {
  ensureConfigured();
  const norm = String(record.email || '').trim().toLowerCase();
  if (isMemoryMode()) {
    const row = {
      id: crypto.randomUUID(),
      email: norm,
      phone: record.phone,
      full_name: record.full_name,
      location: record.location || '',
      otp_hash: record.otp_hash,
      expires_at: record.expires_at,
      attempts: 0,
      max_attempts: record.max_attempts || 5,
      consumed: false,
      created_at: nowIso()
    };
    memoryStore.otp_codes.push(row);
    return clone(row);
  }
  const payload = {
    email: norm,
    phone: record.phone,
    full_name: record.full_name,
    location: record.location || '',
    otp_hash: record.otp_hash,
    expires_at: record.expires_at,
    attempts: 0,
    max_attempts: record.max_attempts || 5,
    consumed: false
  };
  let rows;
  try {
    rows = await supabase.insert('otp_codes', payload);
  } catch (err) {
    if (!isMissingLocationColumnError(err)) {
      throw err;
    }
    const fallbackPayload = { ...payload };
    delete fallbackPayload.location;
    rows = await supabase.insert('otp_codes', fallbackPayload);
  }
  return rows[0];
}

async function getLatestOtpCode(email) {
  ensureConfigured();
  const norm = String(email || '').trim().toLowerCase();
  if (!norm) return null;
  if (isMemoryMode()) {
    const candidates = sortDescByCreated(
      memoryStore.otp_codes.filter((r) => r.email === norm && !r.consumed)
    );
    return candidates[0] ? clone(candidates[0]) : null;
  }
  const rows = await supabase.select('otp_codes', {
    filters: { email: norm, consumed: false },
    order: 'created_at.desc',
    limit: 1
  });
  return rows[0] || null;
}

async function incrementOtpAttempts(id) {
  ensureConfigured();
  if (isMemoryMode()) {
    const row = memoryStore.otp_codes.find((r) => r.id === id);
    if (!row) return null;
    row.attempts += 1;
    return clone(row);
  }
  const current = await supabase.select('otp_codes', { filters: { id }, limit: 1 });
  const row = current[0];
  if (!row) return null;
  const updated = await supabase.update('otp_codes', { attempts: (row.attempts || 0) + 1 }, { id });
  return updated[0] || null;
}

async function markOtpConsumed(id) {
  ensureConfigured();
  if (isMemoryMode()) {
    const row = memoryStore.otp_codes.find((r) => r.id === id);
    if (!row) return null;
    row.consumed = true;
    return clone(row);
  }
  const updated = await supabase.update('otp_codes', { consumed: true }, { id });
  return updated[0] || null;
}

// ---------------------------------------------------------------------------
// Partners: Medical Stores, Pathology Labs, Doctors
// ---------------------------------------------------------------------------

async function listMedicalStores(opts = {}) {
  ensureConfigured();
  let rows;
  if (isMemoryMode()) {
    rows = memoryStore.partners_medical_stores.map(clone);
  } else {
    rows = await supabase.select('partners_medical_stores', { order: 'created_at.asc' });
  }
  if (opts.activeOnly !== false) {
    rows = rows.filter((r) => r.active !== false);
  }
  if (opts.pincode || opts.city || opts.area) {
    rows = rankPartnersByLocation(rows, opts);
  }
  return rows;
}

async function getMedicalStoreById(id) {
  ensureConfigured();
  if (!id) return null;
  if (isMemoryMode()) {
    const found = memoryStore.partners_medical_stores.find((r) => r.id === id);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('partners_medical_stores', { filters: { id }, limit: 1 });
  return rows[0] || null;
}

async function createMedicalStore(data) {
  ensureConfigured();
  const payload = {
    name: data.name,
    city: data.city,
    area: data.area || '',
    pincode: String(data.pincode || ''),
    phone: data.phone || '',
    license_no: data.license_no || '',
    is_jan_aushadhi: data.is_jan_aushadhi !== false,
    timings: data.timings || '08:00 AM - 10:00 PM',
    active: data.active !== false
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.partners_medical_stores.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('partners_medical_stores', payload);
  return rows[0];
}

async function updateMedicalStore(id, patch) {
  ensureConfigured();
  if (isMemoryMode()) {
    const row = memoryStore.partners_medical_stores.find((r) => r.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return clone(row);
  }
  const rows = await supabase.update('partners_medical_stores', patch, { id });
  return rows[0] || null;
}

async function deleteMedicalStore(id) {
  ensureConfigured();
  if (isMemoryMode()) {
    const idx = memoryStore.partners_medical_stores.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const [removed] = memoryStore.partners_medical_stores.splice(idx, 1);
    return clone(removed);
  }
  const rows = await supabase.delete('partners_medical_stores', { id });
  return rows[0] || null;
}

async function listPathologyLabs(opts = {}) {
  ensureConfigured();
  let rows;
  if (isMemoryMode()) {
    rows = memoryStore.partners_pathology_labs.map(clone);
  } else {
    rows = await supabase.select('partners_pathology_labs', { order: 'created_at.asc' });
  }
  if (opts.activeOnly !== false) {
    rows = rows.filter((r) => r.active !== false);
  }
  if (opts.pincode || opts.city || opts.area) {
    rows = rankPartnersByLocation(rows, opts);
  }
  return rows;
}

async function getPathologyLabById(id) {
  ensureConfigured();
  if (!id) return null;
  if (isMemoryMode()) {
    const found = memoryStore.partners_pathology_labs.find((r) => r.id === id);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('partners_pathology_labs', { filters: { id }, limit: 1 });
  return rows[0] || null;
}

async function createPathologyLab(data) {
  ensureConfigured();
  const payload = {
    name: data.name,
    city: data.city,
    area: data.area || '',
    pincode: String(data.pincode || ''),
    phone: data.phone || '',
    accreditation: data.accreditation || 'NABL Accredited',
    home_collection: data.home_collection !== false,
    packages: Array.isArray(data.packages) ? data.packages : [],
    active: data.active !== false
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.partners_pathology_labs.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('partners_pathology_labs', payload);
  return rows[0];
}

async function updatePathologyLab(id, patch) {
  ensureConfigured();
  if (isMemoryMode()) {
    const row = memoryStore.partners_pathology_labs.find((r) => r.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return clone(row);
  }
  const rows = await supabase.update('partners_pathology_labs', patch, { id });
  return rows[0] || null;
}

async function deletePathologyLab(id) {
  ensureConfigured();
  if (isMemoryMode()) {
    const idx = memoryStore.partners_pathology_labs.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const [removed] = memoryStore.partners_pathology_labs.splice(idx, 1);
    return clone(removed);
  }
  const rows = await supabase.delete('partners_pathology_labs', { id });
  return rows[0] || null;
}

async function listDoctors(opts = {}) {
  ensureConfigured();
  let rows;
  if (isMemoryMode()) {
    rows = memoryStore.partners_doctors.map(clone);
  } else {
    rows = await supabase.select('partners_doctors', { order: 'created_at.asc' });
  }
  if (opts.activeOnly !== false) {
    rows = rows.filter((r) => r.active !== false);
  }
  if (opts.specialty) {
    const sp = String(opts.specialty).trim().toLowerCase();
    rows = rows.filter((r) => String(r.specialty || '').toLowerCase().includes(sp));
  }
  if (opts.city) {
    const ct = String(opts.city).trim().toLowerCase();
    rows = rows.filter((r) => String(r.city || '').toLowerCase().includes(ct));
  }
  return rows;
}

async function getDoctorById(id) {
  ensureConfigured();
  if (!id) return null;
  if (isMemoryMode()) {
    const found = memoryStore.partners_doctors.find((r) => r.id === id);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('partners_doctors', { filters: { id }, limit: 1 });
  return rows[0] || null;
}

async function createDoctor(data) {
  ensureConfigured();
  const payload = {
    name: data.name,
    specialty: data.specialty,
    qualification: data.qualification || 'MBBS, MD',
    city: data.city || '',
    registration_no: data.registration_no || '',
    consultation_fee: Number(data.consultation_fee || 299),
    available_slots: Array.isArray(data.available_slots)
      ? data.available_slots
      : ['10:00 AM', '04:00 PM', '07:00 PM'],
    active: data.active !== false
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.partners_doctors.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('partners_doctors', payload);
  return rows[0];
}

async function updateDoctor(id, patch) {
  ensureConfigured();
  if (isMemoryMode()) {
    const row = memoryStore.partners_doctors.find((r) => r.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return clone(row);
  }
  const rows = await supabase.update('partners_doctors', patch, { id });
  return rows[0] || null;
}

async function deleteDoctor(id) {
  ensureConfigured();
  if (isMemoryMode()) {
    const idx = memoryStore.partners_doctors.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const [removed] = memoryStore.partners_doctors.splice(idx, 1);
    return clone(removed);
  }
  const rows = await supabase.delete('partners_doctors', { id });
  return rows[0] || null;
}

// ---------------------------------------------------------------------------
// Prescription Storage & Scans
// ---------------------------------------------------------------------------

function extFromMime(mimeType) {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

async function uploadPrescriptionImage(scanId, buffer, mimeType) {
  ensureConfigured();
  const ext = extFromMime(mimeType);
  const objectPath = `${scanId}.${ext}`;
  if (isMemoryMode()) {
    memoryStore.storage.set(objectPath, {
      buffer: Buffer.from(buffer),
      contentType: mimeType
    });
    return {
      bucket: 'prescriptions',
      path: objectPath,
      url: `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`
    };
  }
  const cfg = supabase.getConfig();
  await supabase.uploadObject(cfg.bucket, objectPath, buffer, mimeType);
  return {
    bucket: cfg.bucket,
    path: objectPath,
    url: `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`
  };
}

async function downloadPrescriptionImage(imagePath) {
  ensureConfigured();
  if (!imagePath) {
    const err = new Error('Missing image path');
    err.statusCode = 404;
    throw err;
  }
  if (isMemoryMode()) {
    const item = memoryStore.storage.get(imagePath);
    if (!item) {
      const err = new Error('Prescription image not found');
      err.statusCode = 404;
      throw err;
    }
    return {
      buffer: Buffer.from(item.buffer),
      contentType: item.contentType
    };
  }
  const cfg = supabase.getConfig();
  return supabase.downloadObject(cfg.bucket, imagePath);
}

async function createPrescriptionScan(data) {
  ensureConfigured();
  const id = data.id || crypto.randomUUID();
  const payload = {
    id,
    user_id: data.user_id || null,
    user_email: String(data.user_email || '').toLowerCase(),
    user_name: data.user_name || '',
    user_phone: data.user_phone || '',
    image_path: data.image_path,
    image_url: data.image_url || `/api/prescriptions?action=image&id=${encodeURIComponent(id)}`,
    image_hash: data.image_hash || '',
    ocr_mode: data.ocr_mode || 'govt-dataset-matcher',
    detected_condition: data.detected_condition || '',
    extracted_medicines: Array.isArray(data.extracted_medicines) ? data.extracted_medicines : [],
    condition_predictions: Array.isArray(data.condition_predictions) ? data.condition_predictions : [],
    overall_confidence_pct: Number(data.overall_confidence_pct || 0),
    status: data.status || 'pending_admin_routing',
    assigned_store_id: data.assigned_store_id || null,
    routed_at: data.routed_at || null,
    confirmed_at: data.confirmed_at || null
  };
  if (isMemoryMode()) {
    const row = { ...payload, created_at: nowIso() };
    memoryStore.prescription_scans.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('prescription_scans', payload);
  return rows[0];
}

async function getPrescriptionScanById(id) {
  ensureConfigured();
  if (!id) return null;
  if (isMemoryMode()) {
    const found = memoryStore.prescription_scans.find((r) => r.id === id);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('prescription_scans', { filters: { id }, limit: 1 });
  return rows[0] || null;
}

async function listPrescriptionScans(opts = {}) {
  ensureConfigured();
  if (isMemoryMode()) {
    let rows = memoryStore.prescription_scans.map(clone);
    if (opts.userEmail) {
      const em = String(opts.userEmail).toLowerCase();
      rows = rows.filter((r) => r.user_email === em);
    }
    if (opts.status) {
      rows = rows.filter((r) => r.status === opts.status);
    }
    if (opts.assignedStoreId) {
      rows = rows.filter((r) => r.assigned_store_id === opts.assignedStoreId);
    }
    return sortDescByCreated(rows);
  }
  const filters = {};
  if (opts.userEmail) filters.user_email = String(opts.userEmail).toLowerCase();
  if (opts.status) filters.status = opts.status;
  if (opts.assignedStoreId) filters.assigned_store_id = opts.assignedStoreId;
  return supabase.select('prescription_scans', { filters, order: 'created_at.desc' });
}

async function updatePrescriptionScan(id, patch) {
  ensureConfigured();
  if (isMemoryMode()) {
    const row = memoryStore.prescription_scans.find((r) => r.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return clone(row);
  }
  const rows = await supabase.update('prescription_scans', patch, { id });
  return rows[0] || null;
}

// ---------------------------------------------------------------------------
// Store Confirmations & Scanner Feedback
// ---------------------------------------------------------------------------

async function createStoreConfirmation(data) {
  ensureConfigured();
  const payload = {
    scan_id: data.scan_id,
    store_id: data.store_id || null,
    confirmed_by: data.confirmed_by || 'Partner Medical Store',
    confirmed_medicines: Array.isArray(data.confirmed_medicines) ? data.confirmed_medicines : [],
    notes: data.notes || '',
    confidence_pct: data.confidence_pct !== undefined ? Number(data.confidence_pct) : 100
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.store_confirmations.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('store_confirmations', payload);
  return rows[0];
}

async function listStoreConfirmations(scanId) {
  ensureConfigured();
  if (isMemoryMode()) {
    let rows = memoryStore.store_confirmations.map(clone);
    if (scanId) rows = rows.filter((r) => r.scan_id === scanId);
    return sortDescByCreated(rows);
  }
  const filters = scanId ? { scan_id: scanId } : {};
  return supabase.select('store_confirmations', { filters, order: 'created_at.desc' });
}

async function createScannerFeedback(data) {
  ensureConfigured();
  const payload = {
    scan_id: data.scan_id || null,
    image_hash: data.image_hash || '',
    raw_tokens: data.raw_tokens || '',
    predicted_medicines: Array.isArray(data.predicted_medicines) ? data.predicted_medicines : [],
    confirmed_medicines: Array.isArray(data.confirmed_medicines) ? data.confirmed_medicines : [],
    salt_mappings: Array.isArray(data.salt_mappings) ? data.salt_mappings : []
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.scanner_feedback.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('scanner_feedback', payload);
  return rows[0];
}

async function listScannerFeedback() {
  ensureConfigured();
  if (isMemoryMode()) {
    return sortDescByCreated(memoryStore.scanner_feedback).map(clone);
  }
  return supabase.select('scanner_feedback', { order: 'created_at.desc', limit: 200 });
}

async function findScannerFeedback({ imageHash, tokens } = {}) {
  ensureConfigured();
  if (isMemoryMode()) {
    const all = sortDescByCreated(memoryStore.scanner_feedback);
    if (imageHash) {
      const byHash = all.filter((f) => f.image_hash === imageHash);
      if (byHash.length) return byHash.map(clone);
    }
    if (tokens && tokens.length) {
      const lowerTokens = tokens.map((t) => String(t).toLowerCase()).filter(Boolean);
      const byToken = all.filter((f) => {
        const hay = String(f.raw_tokens || '').toLowerCase();
        return lowerTokens.some((tok) => tok.length >= 3 && hay.includes(tok));
      });
      if (byToken.length) return byToken.map(clone);
    }
    return [];
  }
  if (imageHash) {
    const byHash = await supabase.select('scanner_feedback', {
      filters: { image_hash: imageHash },
      order: 'created_at.desc',
      limit: 10
    });
    if (byHash.length) return byHash;
  }
  if (tokens && tokens.length) {
    const all = await supabase.select('scanner_feedback', { order: 'created_at.desc', limit: 100 });
    const lowerTokens = tokens.map((t) => String(t).toLowerCase()).filter(Boolean);
    return all.filter((f) => {
      const hay = String(f.raw_tokens || '').toLowerCase();
      return lowerTokens.some((tok) => tok.length >= 3 && hay.includes(tok));
    });
  }
  return [];
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

async function createNotification(data) {
  ensureConfigured();
  const payload = {
    user_id: data.user_id || null,
    user_email: String(data.user_email || '').toLowerCase(),
    type: data.type || 'info',
    title: data.title,
    message: data.message,
    metadata: data.metadata && typeof data.metadata === 'object' ? data.metadata : {},
    is_read: Boolean(data.is_read)
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.notifications.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('notifications', payload);
  return rows[0];
}

async function listNotificationsByUser(userEmail) {
  ensureConfigured();
  const em = String(userEmail || '').trim().toLowerCase();
  if (!em) return [];
  if (isMemoryMode()) {
    return sortDescByCreated(memoryStore.notifications.filter((n) => n.user_email === em)).map(clone);
  }
  return supabase.select('notifications', {
    filters: { user_email: em },
    order: 'created_at.desc'
  });
}

async function markNotificationRead(id, userEmail) {
  ensureConfigured();
  const em = String(userEmail || '').trim().toLowerCase();
  if (!id || !em) return null;
  if (isMemoryMode()) {
    const row = memoryStore.notifications.find((n) => n.id === id && n.user_email === em);
    if (!row) return null;
    row.is_read = true;
    return clone(row);
  }
  const rows = await supabase.update('notifications', { is_read: true }, { id, user_email: em });
  return rows[0] || null;
}

async function markAllNotificationsRead(userEmail) {
  ensureConfigured();
  const em = String(userEmail || '').trim().toLowerCase();
  if (!em) return 0;
  if (isMemoryMode()) {
    let count = 0;
    for (const row of memoryStore.notifications) {
      if (row.user_email === em && !row.is_read) {
        row.is_read = true;
        count += 1;
      }
    }
    return count;
  }
  const rows = await supabase.update('notifications', { is_read: true }, { user_email: em, is_read: false });
  return rows.length;
}

// ---------------------------------------------------------------------------
// Orders (Medicine & Pathology COD)
// ---------------------------------------------------------------------------

async function createOrder(data) {
  ensureConfigured();
  const payload = {
    user_id: data.user_id || null,
    user_email: String(data.user_email || '').toLowerCase(),
    user_name: data.user_name || '',
    user_phone: data.user_phone || '',
    order_type: data.order_type,
    partner_id: data.partner_id || null,
    partner_name: data.partner_name || '',
    scan_id: data.scan_id || null,
    items: Array.isArray(data.items) ? data.items : [],
    total_amount: Number(data.total_amount || 0),
    delivery_address: data.delivery_address || '',
    pincode: String(data.pincode || ''),
    scheduled_date: data.scheduled_date || '',
    scheduled_slot: data.scheduled_slot || '',
    payment_method: 'cod_order_request',
    status: data.status || 'placed',
    notes: data.notes || ''
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.orders.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('orders', payload);
  return rows[0];
}

async function getOrderById(id) {
  ensureConfigured();
  if (!id) return null;
  if (isMemoryMode()) {
    const found = memoryStore.orders.find((o) => o.id === id);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('orders', { filters: { id }, limit: 1 });
  return rows[0] || null;
}

async function listOrders(opts = {}) {
  ensureConfigured();
  if (isMemoryMode()) {
    let rows = memoryStore.orders.map(clone);
    if (opts.userEmail) {
      const em = String(opts.userEmail).toLowerCase();
      rows = rows.filter((r) => r.user_email === em);
    }
    if (opts.orderType) {
      rows = rows.filter((r) => r.order_type === opts.orderType);
    }
    if (opts.status) {
      rows = rows.filter((r) => r.status === opts.status);
    }
    return sortDescByCreated(rows);
  }
  const filters = {};
  if (opts.userEmail) filters.user_email = String(opts.userEmail).toLowerCase();
  if (opts.orderType) filters.order_type = opts.orderType;
  if (opts.status) filters.status = opts.status;
  return supabase.select('orders', { filters, order: 'created_at.desc' });
}

async function updateOrderStatus(id, status, notes) {
  ensureConfigured();
  const patch = { status };
  if (notes !== undefined) patch.notes = notes;
  if (isMemoryMode()) {
    const row = memoryStore.orders.find((o) => o.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return clone(row);
  }
  const rows = await supabase.update('orders', patch, { id });
  return rows[0] || null;
}

// ---------------------------------------------------------------------------
// Doctor Consultations
// ---------------------------------------------------------------------------

async function createConsultation(data) {
  ensureConfigured();
  const payload = {
    user_id: data.user_id || null,
    user_email: String(data.user_email || '').toLowerCase(),
    user_name: data.user_name || '',
    user_phone: data.user_phone || '',
    doctor_id: data.doctor_id || null,
    doctor_name: data.doctor_name || '',
    specialty: data.specialty || '',
    consultation_mode: data.consultation_mode || 'video',
    preferred_date: data.preferred_date || '',
    preferred_slot: data.preferred_slot || '',
    symptom_summary: data.symptom_summary || '',
    triage_urgency: data.triage_urgency || 'routine',
    scan_id: data.scan_id || null,
    fee: Number(data.fee || 299),
    status: data.status || 'booked',
    meeting_code: data.meeting_code || `AM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
  };
  if (isMemoryMode()) {
    const row = { id: crypto.randomUUID(), ...payload, created_at: nowIso() };
    memoryStore.consultations.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('consultations', payload);
  return rows[0];
}

async function getConsultationById(id) {
  ensureConfigured();
  if (!id) return null;
  if (isMemoryMode()) {
    const found = memoryStore.consultations.find((c) => c.id === id);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('consultations', { filters: { id }, limit: 1 });
  return rows[0] || null;
}

async function listConsultations(opts = {}) {
  ensureConfigured();
  if (isMemoryMode()) {
    let rows = memoryStore.consultations.map(clone);
    if (opts.userEmail) {
      const em = String(opts.userEmail).toLowerCase();
      rows = rows.filter((r) => r.user_email === em);
    }
    if (opts.doctorId) {
      rows = rows.filter((r) => r.doctor_id === opts.doctorId);
    }
    if (opts.status) {
      rows = rows.filter((r) => r.status === opts.status);
    }
    return sortDescByCreated(rows);
  }
  const filters = {};
  if (opts.userEmail) filters.user_email = String(opts.userEmail).toLowerCase();
  if (opts.doctorId) filters.doctor_id = opts.doctorId;
  if (opts.status) filters.status = opts.status;
  return supabase.select('consultations', { filters, order: 'created_at.desc' });
}

async function updateConsultationStatus(id, status) {
  ensureConfigured();
  if (isMemoryMode()) {
    const row = memoryStore.consultations.find((c) => c.id === id);
    if (!row) return null;
    row.status = status;
    return clone(row);
  }
  const rows = await supabase.update('consultations', { status }, { id });
  return rows[0] || null;
}

module.exports = {
  SEED_STORES,
  SEED_LABS,
  SEED_DOCTORS,
  createMemoryStore,
  getMemoryStore,
  resetMemoryStore,
  isMemoryMode,
  isDatabaseConfigured,
  rankPartnersByLocation,
  upsertUser,
  findUserByEmail,
  findUserById,
  listUsers,
  invalidateActiveOtps,
  createOtpCode,
  getLatestOtpCode,
  incrementOtpAttempts,
  markOtpConsumed,
  listMedicalStores,
  getMedicalStoreById,
  createMedicalStore,
  updateMedicalStore,
  deleteMedicalStore,
  listPathologyLabs,
  getPathologyLabById,
  createPathologyLab,
  updatePathologyLab,
  deletePathologyLab,
  listDoctors,
  getDoctorById,
  createDoctor,
  updateDoctor,
  deleteDoctor,
  uploadPrescriptionImage,
  downloadPrescriptionImage,
  createPrescriptionScan,
  getPrescriptionScanById,
  listPrescriptionScans,
  updatePrescriptionScan,
  createStoreConfirmation,
  listStoreConfirmations,
  createScannerFeedback,
  listScannerFeedback,
  findScannerFeedback,
  createNotification,
  listNotificationsByUser,
  markNotificationRead,
  markAllNotificationsRead,
  createOrder,
  getOrderById,
  listOrders,
  updateOrderStatus,
  createConsultation,
  getConsultationById,
  listConsultations,
  updateConsultationStatus
};
