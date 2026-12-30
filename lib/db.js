'use strict';

const crypto = require('node:crypto');
const supabase = require('./supabase');
const cryptoUtil = require('./crypto');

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
    lat: 28.5677,
    lng: 77.2433,
    service_radius_km: 25,
    pharmacist_email: '',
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
    lat: 12.9719,
    lng: 77.6412,
    service_radius_km: 25,
    pharmacist_email: '',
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
    lat: 19.1363,
    lng: 72.8277,
    service_radius_km: 25,
    pharmacist_email: '',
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
    lat: 26.8467,
    lng: 80.9462,
    service_radius_km: 25,
    pharmacist_email: '',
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

const SEED_INVENTORY_TEMPLATES = [
  {
    drug_code: 'PMBJP-0101',
    medicine_name: 'Paracetamol Tablets IP 650mg',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'paracetamol',
    strength_normalized: '650mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 9.5,
    store_price: 9.5,
    stock_qty: 150,
    in_stock: true,
    schedule_class: 'OTC'
  },
  {
    drug_code: 'BRD-PCM-650',
    medicine_name: 'Dolo 650 Tablet',
    brand_name: 'Dolo 650',
    salt_normalized: 'paracetamol',
    strength_normalized: '650mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 34,
    store_price: 32,
    stock_qty: 60,
    in_stock: true,
    schedule_class: 'OTC'
  },
  {
    drug_code: 'PMBJP-0102',
    medicine_name: 'Paracetamol Tablets IP 500mg',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'paracetamol',
    strength_normalized: '500mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 6,
    store_price: 6,
    stock_qty: 120,
    in_stock: true,
    schedule_class: 'OTC'
  },
  {
    drug_code: 'BRD-PCM-500',
    medicine_name: 'Crocin 500 Tablet',
    brand_name: 'Crocin 500',
    salt_normalized: 'paracetamol',
    strength_normalized: '500mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 24,
    store_price: 22,
    stock_qty: 40,
    in_stock: true,
    schedule_class: 'OTC'
  },
  {
    drug_code: 'PMBJP-PCM-SYR',
    medicine_name: 'Paracetamol Oral Suspension IP 250mg/5ml',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'paracetamol',
    strength_normalized: '250mg/5ml',
    form_normalized: 'suspension',
    release_type: 'ir',
    pack_size: '60 ml Bottle',
    mrp: 24,
    store_price: 22,
    stock_qty: 30,
    in_stock: true,
    schedule_class: 'OTC'
  },
  {
    drug_code: 'PMBJP-0103',
    medicine_name: 'Ibuprofen 400mg + Paracetamol 325mg Tablets',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'ibuprofen + paracetamol',
    strength_normalized: '400mg/325mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 11.2,
    store_price: 11.2,
    stock_qty: 80,
    in_stock: true,
    schedule_class: 'OTC'
  },
  {
    drug_code: 'BRD-COMBIFLAM',
    medicine_name: 'Combiflam Tablet',
    brand_name: 'Combiflam',
    salt_normalized: 'ibuprofen + paracetamol',
    strength_normalized: '400mg/325mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 52,
    store_price: 48,
    stock_qty: 45,
    in_stock: true,
    schedule_class: 'OTC'
  },
  {
    drug_code: 'PMBJP-0202',
    medicine_name: 'Pantoprazole Sodium Gastro-resistant Tablets IP 40mg',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'pantoprazole sodium',
    strength_normalized: '40mg',
    form_normalized: 'tablet',
    release_type: 'dr',
    pack_size: '10 Tablets / Strip',
    mrp: 12.5,
    store_price: 12.5,
    stock_qty: 100,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'BRD-PAN-40',
    medicine_name: 'Pan 40 Tablet',
    brand_name: 'Pan 40',
    salt_normalized: 'pantoprazole sodium',
    strength_normalized: '40mg',
    form_normalized: 'tablet',
    release_type: 'dr',
    pack_size: '10 Tablets / Strip',
    mrp: 98,
    store_price: 92,
    stock_qty: 35,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'PMBJP-0201',
    medicine_name: 'Pantoprazole 40mg + Domperidone 30mg SR Capsules',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'domperidone + pantoprazole',
    strength_normalized: '30mg/40mg',
    form_normalized: 'capsule',
    release_type: 'sr',
    pack_size: '10 Capsules / Strip',
    mrp: 27,
    store_price: 27,
    stock_qty: 60,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'BRD-PAN-D',
    medicine_name: 'Pan-D Capsule SR',
    brand_name: 'Pan-D',
    salt_normalized: 'domperidone + pantoprazole',
    strength_normalized: '30mg/40mg',
    form_normalized: 'capsule',
    release_type: 'sr',
    pack_size: '10 Capsules / Strip',
    mrp: 195,
    store_price: 185,
    stock_qty: 20,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'PMBJP-0403',
    medicine_name: 'Atorvastatin Calcium Tablets IP 10mg',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'atorvastatin calcium',
    strength_normalized: '10mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 14.2,
    store_price: 14.2,
    stock_qty: 90,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'BRD-ATORVA-10',
    medicine_name: 'Atorva 10 Tablet',
    brand_name: 'Atorva 10',
    salt_normalized: 'atorvastatin calcium',
    strength_normalized: '10mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 115,
    store_price: 108,
    stock_qty: 25,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'PMBJP-0301',
    medicine_name: 'Telmisartan Tablets IP 40mg',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'telmisartan',
    strength_normalized: '40mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 22,
    store_price: 22,
    stock_qty: 75,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'BRD-TELMA-40',
    medicine_name: 'Telma 40 Tablet',
    brand_name: 'Telma 40',
    salt_normalized: 'telmisartan',
    strength_normalized: '40mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 138,
    store_price: 130,
    stock_qty: 20,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'PMBJP-0501',
    medicine_name: 'Metformin Hydrochloride 500mg SR Tablets IP',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'metformin',
    strength_normalized: '500mg',
    form_normalized: 'tablet',
    release_type: 'sr',
    pack_size: '10 Tablets / Strip',
    mrp: 8.5,
    store_price: 8.5,
    stock_qty: 80,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'PMBJP-0501-IR',
    medicine_name: 'Metformin Hydrochloride 500mg Tablets IP (IR)',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'metformin',
    strength_normalized: '500mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 6,
    store_price: 6,
    stock_qty: 70,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'BRD-GLYCOMET-500-SR',
    medicine_name: 'Glycomet 500 SR Tablet',
    brand_name: 'Glycomet 500 SR',
    salt_normalized: 'metformin',
    strength_normalized: '500mg',
    form_normalized: 'tablet',
    release_type: 'sr',
    pack_size: '10 Tablets / Strip',
    mrp: 42,
    store_price: 40,
    stock_qty: 30,
    in_stock: true,
    schedule_class: 'H'
  },
  {
    drug_code: 'PMBJP-0601',
    medicine_name: 'Amoxicillin 500mg + Clavulanic Acid 125mg Tablets IP',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'amoxicillin + clavulanic acid',
    strength_normalized: '500mg/125mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 60,
    store_price: 60,
    stock_qty: 50,
    in_stock: true,
    schedule_class: 'H1'
  },
  {
    drug_code: 'BRD-AUGMENTIN-625',
    medicine_name: 'Augmentin 625 Duo Tablet',
    brand_name: 'Augmentin 625 Duo',
    salt_normalized: 'amoxicillin + clavulanic acid',
    strength_normalized: '500mg/125mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 205,
    store_price: 195,
    stock_qty: 20,
    in_stock: true,
    schedule_class: 'H1'
  },
  {
    drug_code: 'PMBJP-0602',
    medicine_name: 'Azithromycin Tablets IP 500mg',
    brand_name: 'Jan Aushadhi',
    salt_normalized: 'azithromycin',
    strength_normalized: '500mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '5 Tablets / Strip',
    mrp: 38,
    store_price: 38,
    stock_qty: 0,
    in_stock: false,
    schedule_class: 'H1'
  },
  {
    drug_code: 'BRD-AZITHRAL-500',
    medicine_name: 'Azithral 500 Tablet',
    brand_name: 'Azithral 500',
    salt_normalized: 'azithromycin',
    strength_normalized: '500mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '5 Tablets / Strip',
    mrp: 135,
    store_price: 128,
    stock_qty: 15,
    in_stock: true,
    schedule_class: 'H1'
  },
  {
    drug_code: 'SCHX-MPH-10',
    medicine_name: 'Methylphenidate Hydrochloride 10mg Tablet',
    brand_name: 'Addwize 10',
    salt_normalized: 'methylphenidate',
    strength_normalized: '10mg',
    form_normalized: 'tablet',
    release_type: 'ir',
    pack_size: '10 Tablets / Strip',
    mrp: 180,
    store_price: 170,
    stock_qty: 5,
    in_stock: true,
    schedule_class: 'X'
  }
];

function buildSeedInventory(ts) {
  const rows = [];
  for (let i = 0; i < SEED_STORES.length; i++) {
    const store = SEED_STORES[i];
    for (const tpl of SEED_INVENTORY_TEMPLATES) {
      let stockQty = tpl.stock_qty;
      let inStock = tpl.in_stock;
      // Vary out-of-stock status per store so multi-shop inventory behavior is testable
      if (i === 1 && tpl.drug_code === 'PMBJP-0602') {
        stockQty = 35;
        inStock = true;
      } else if (i === 1 && tpl.drug_code === 'PMBJP-0301') {
        stockQty = 0;
        inStock = false;
      } else if (i === 2 && tpl.drug_code === 'PMBJP-0202') {
        stockQty = 0;
        inStock = false;
      }
      rows.push({
        id: crypto.randomUUID(),
        store_id: store.id,
        ...clone(tpl),
        stock_qty: stockQty,
        in_stock: inStock && stockQty > 0,
        updated_at: ts
      });
    }
  }
  return rows;
}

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
    consents: [],
    audit_logs: [],
    store_accounts: [],
    privacy_requests: [],
    store_inventory: buildSeedInventory(ts),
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
      if (userInput.consent_version !== undefined) existing.consent_version = userInput.consent_version;
      if (userInput.is_deleted !== undefined) existing.is_deleted = Boolean(userInput.is_deleted);
      if (userInput.erased_at !== undefined) existing.erased_at = userInput.erased_at;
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
      is_deleted: Boolean(userInput.is_deleted),
      erased_at: userInput.erased_at || null,
      consent_version: userInput.consent_version || '',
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
  if (userInput.consent_version !== undefined) payload.consent_version = userInput.consent_version;
  if (userInput.is_deleted !== undefined) payload.is_deleted = Boolean(userInput.is_deleted);
  if (userInput.erased_at !== undefined) payload.erased_at = userInput.erased_at;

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
    lat: data.lat !== undefined && data.lat !== null && data.lat !== '' ? Number(data.lat) : null,
    lng: data.lng !== undefined && data.lng !== null && data.lng !== '' ? Number(data.lng) : null,
    service_radius_km:
      data.service_radius_km !== undefined && data.service_radius_km !== null && data.service_radius_km !== ''
        ? Number(data.service_radius_km)
        : 25,
    pharmacist_email: data.pharmacist_email ? String(data.pharmacist_email).trim().toLowerCase() : '',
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

async function uploadPrescriptionImage(scanId, buffer, mimeType, options = {}) {
  ensureConfigured();
  const ext = extFromMime(mimeType);
  const objectPath = `${scanId}.${ext}`;
  const rawBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const payloadBuffer = options.encrypt === true ? cryptoUtil.encryptBuffer(rawBuffer) : rawBuffer;
  if (isMemoryMode()) {
    memoryStore.storage.set(objectPath, {
      buffer: Buffer.from(payloadBuffer),
      contentType: mimeType
    });
    return {
      bucket: 'prescriptions',
      path: objectPath,
      url: `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`,
      encrypted: cryptoUtil.isEncryptedBuffer(payloadBuffer)
    };
  }
  const cfg = supabase.getConfig();
  await supabase.uploadObject(cfg.bucket, objectPath, payloadBuffer, mimeType);
  return {
    bucket: cfg.bucket,
    path: objectPath,
    url: `/api/prescriptions?action=image&id=${encodeURIComponent(scanId)}`,
    encrypted: cryptoUtil.isEncryptedBuffer(payloadBuffer)
  };
}

async function downloadPrescriptionImage(imagePath, options = {}) {
  ensureConfigured();
  if (!imagePath) {
    const err = new Error('Missing image path');
    err.statusCode = 404;
    throw err;
  }
  let result;
  if (isMemoryMode()) {
    const item = memoryStore.storage.get(imagePath);
    if (!item) {
      const err = new Error('Prescription image not found');
      err.statusCode = 404;
      throw err;
    }
    result = {
      buffer: Buffer.from(item.buffer),
      contentType: item.contentType
    };
  } else {
    const cfg = supabase.getConfig();
    result = await supabase.downloadObject(cfg.bucket, imagePath);
  }
  if (!options.raw && cryptoUtil.isEncryptedBuffer(result.buffer)) {
    result.buffer = cryptoUtil.decryptBuffer(result.buffer);
  }
  return result;
}

async function deletePrescriptionImage(imagePath) {
  ensureConfigured();
  if (!imagePath) {
    return { deleted: false, bucket: 'prescriptions', path: '' };
  }
  if (isMemoryMode()) {
    const deleted = memoryStore.storage.delete(imagePath);
    return { deleted, bucket: 'prescriptions', path: imagePath };
  }
  const cfg = supabase.getConfig();
  return supabase.deleteObject(cfg.bucket, imagePath);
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
    patient_lat:
      data.patient_lat !== undefined && data.patient_lat !== null && data.patient_lat !== ''
        ? Number(data.patient_lat)
        : null,
    patient_lng:
      data.patient_lng !== undefined && data.patient_lng !== null && data.patient_lng !== ''
        ? Number(data.patient_lng)
        : null,
    patient_pincode: data.patient_pincode ? String(data.patient_pincode) : '',
    patient_location_text: data.patient_location_text || '',
    consent_id: data.consent_id || null,
    image_quality_score:
      data.image_quality_score !== undefined && data.image_quality_score !== null && data.image_quality_score !== ''
        ? Number(data.image_quality_score)
        : null,
    is_blurry: Boolean(data.is_blurry),
    image_encrypted: Boolean(data.image_encrypted),
    read_count: Number(data.read_count || 0),
    total_count: Number(data.total_count || 0),
    readability_pct: Number(data.readability_pct || 0),
    admin_notes: data.admin_notes || '',
    rejection_reason: data.rejection_reason || '',
    approved_by: data.approved_by || '',
    approved_at: data.approved_at || null,
    rejected_at: data.rejected_at || null,
    pharmacist_submitted_at: data.pharmacist_submitted_at || null,
    retention_class: data.retention_class || 'standard',
    retention_until: data.retention_until || null,
    distance_km:
      data.distance_km !== undefined && data.distance_km !== null && data.distance_km !== ''
        ? Number(data.distance_km)
        : null,
    ai_raw_medicines: Array.isArray(data.ai_raw_medicines) ? data.ai_raw_medicines : [],
    pharmacist_medicines: Array.isArray(data.pharmacist_medicines) ? data.pharmacist_medicines : [],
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
    salt_mappings: Array.isArray(data.salt_mappings) ? data.salt_mappings : [],
    accuracy_pct:
      data.accuracy_pct !== undefined && data.accuracy_pct !== null && data.accuracy_pct !== ''
        ? Number(data.accuracy_pct)
        : null,
    field_metrics: data.field_metrics && typeof data.field_metrics === 'object' ? data.field_metrics : {},
    is_exact_match: Boolean(data.is_exact_match),
    model_version: data.model_version || '',
    pharmacist_id: data.pharmacist_id ? String(data.pharmacist_id) : '',
    deidentified: data.deidentified !== false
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

// ---------------------------------------------------------------------------
// DPDP Consents
// ---------------------------------------------------------------------------

const DEFAULT_REQUIRED_PURPOSES = [
  'prescription_processing',
  'third_party_ai_processing',
  'location_routing'
];

async function createConsent(data) {
  ensureConfigured();
  const payload = {
    user_id: data.user_id || null,
    user_email: String(data.user_email || '').trim().toLowerCase(),
    purpose: String(data.purpose || '').trim(),
    consent_version: String(data.consent_version || '').trim(),
    disclosure_text_hash: data.disclosure_text_hash ? String(data.disclosure_text_hash) : '',
    granted: data.granted !== false,
    granted_at: data.granted_at || nowIso(),
    withdrawn_at: data.withdrawn_at || null,
    metadata: data.metadata && typeof data.metadata === 'object' ? data.metadata : {}
  };
  if (!payload.user_email || !payload.purpose || !payload.consent_version) {
    const err = new Error('user_email, purpose, and consent_version are required for consent.');
    err.statusCode = 400;
    throw err;
  }
  if (isMemoryMode()) {
    const row = { id: data.id || crypto.randomUUID(), ...payload };
    memoryStore.consents.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('consents', payload);
  return rows[0];
}

async function listUserConsents(userEmail) {
  ensureConfigured();
  const em = String(userEmail || '').trim().toLowerCase();
  if (!em) return [];
  if (isMemoryMode()) {
    return [...memoryStore.consents]
      .filter((c) => c.user_email === em)
      .sort((a, b) => new Date(b.granted_at).getTime() - new Date(a.granted_at).getTime())
      .map(clone);
  }
  return supabase.select('consents', {
    filters: { user_email: em },
    order: 'granted_at.desc'
  });
}

async function hasActiveRequiredConsents(
  userEmail,
  requiredPurposes = DEFAULT_REQUIRED_PURPOSES,
  consentVersion = null
) {
  ensureConfigured();
  const em = String(userEmail || '').trim().toLowerCase();
  if (!em) return false;
  const required = Array.isArray(requiredPurposes) && requiredPurposes.length
    ? requiredPurposes
    : DEFAULT_REQUIRED_PURPOSES;
  const consents = await listUserConsents(em);
  const active = new Set(
    consents
      .filter(
        (c) =>
          c.granted === true &&
          !c.withdrawn_at &&
          (!consentVersion || c.consent_version === consentVersion)
      )
      .map((c) => c.purpose)
  );
  return required.every((purpose) => active.has(purpose));
}

async function withdrawConsent(userEmail, purpose = null) {
  ensureConfigured();
  const em = String(userEmail || '').trim().toLowerCase();
  if (!em) return [];
  const normPurpose = purpose ? String(purpose).trim() : null;
  const withdrawnAt = nowIso();
  if (isMemoryMode()) {
    const updated = [];
    for (const row of memoryStore.consents) {
      if (row.user_email !== em) continue;
      if (normPurpose && row.purpose !== normPurpose) continue;
      if (row.withdrawn_at) continue;
      row.withdrawn_at = withdrawnAt;
      updated.push(clone(row));
    }
    return updated;
  }
  const filters = { user_email: em, withdrawn_at: null };
  if (normPurpose) filters.purpose = normPurpose;
  return supabase.update('consents', { withdrawn_at: withdrawnAt }, filters);
}

// ---------------------------------------------------------------------------
// Immutable Audit Logs (Append-Only — No Update or Delete Functions Exposed)
// ---------------------------------------------------------------------------

async function appendAuditLog(data) {
  ensureConfigured();
  const payload = {
    actor_email: String(data.actor_email || 'anonymous').trim().toLowerCase(),
    actor_role: String(data.actor_role || 'anonymous').trim().toLowerCase(),
    actor_id: data.actor_id ? String(data.actor_id) : null,
    action: String(data.action || 'unknown').trim(),
    entity_type: String(data.entity_type || 'system').trim(),
    entity_id: data.entity_id ? String(data.entity_id) : '',
    ip_hash: data.ip_hash ? String(data.ip_hash) : '',
    user_agent: data.user_agent ? String(data.user_agent) : '',
    metadata: data.metadata && typeof data.metadata === 'object' ? clone(data.metadata) : {}
  };
  if (isMemoryMode()) {
    const row = {
      id: crypto.randomUUID(),
      ...payload,
      created_at: nowIso()
    };
    memoryStore.audit_logs.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('audit_logs', payload);
  return rows[0];
}

async function listAuditLogs(opts = {}) {
  ensureConfigured();
  const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 500);
  if (isMemoryMode()) {
    let rows = memoryStore.audit_logs.map(clone);
    if (opts.action) {
      const a = String(opts.action).trim();
      rows = rows.filter((r) => r.action === a);
    }
    if (opts.entityType) {
      const e = String(opts.entityType).trim();
      rows = rows.filter((r) => r.entity_type === e);
    }
    if (opts.actorEmail) {
      const em = String(opts.actorEmail).trim().toLowerCase();
      rows = rows.filter((r) => r.actor_email === em);
    }
    return sortDescByCreated(rows).slice(0, limit);
  }
  const filters = {};
  if (opts.action) filters.action = String(opts.action).trim();
  if (opts.entityType) filters.entity_type = String(opts.entityType).trim();
  if (opts.actorEmail) filters.actor_email = String(opts.actorEmail).trim().toLowerCase();
  return supabase.select('audit_logs', {
    filters,
    order: 'created_at.desc',
    limit
  });
}

// ---------------------------------------------------------------------------
// Per-Shop Pharmacist Accounts (RBAC)
// ---------------------------------------------------------------------------

function stripPasswordHash(row) {
  if (!row) return null;
  const copy = clone(row);
  delete copy.password_hash;
  return copy;
}

async function createStoreAccount(data) {
  ensureConfigured();
  const email = String(data.email || '').trim().toLowerCase();
  const passwordHash = String(data.password_hash || '').trim();
  if (!email || !passwordHash) {
    const err = new Error('email and password_hash are required to create a store account.');
    err.statusCode = 400;
    throw err;
  }
  const payload = {
    store_id: data.store_id || null,
    email,
    pharmacist_name: String(data.pharmacist_name || '').trim(),
    reg_no: String(data.reg_no || '').trim(),
    password_hash: passwordHash,
    active: data.active !== false,
    last_login_at: data.last_login_at || null
  };
  if (isMemoryMode()) {
    const exists = memoryStore.store_accounts.some((a) => a.email === email);
    if (exists) {
      const err = new Error('A pharmacist account with this email already exists.');
      err.statusCode = 409;
      throw err;
    }
    const row = {
      id: data.id || crypto.randomUUID(),
      ...payload,
      created_at: nowIso()
    };
    memoryStore.store_accounts.push(row);
    return stripPasswordHash(row);
  }
  const rows = await supabase.insert('store_accounts', payload);
  return stripPasswordHash(rows[0] || null);
}

async function findStoreAccountByEmail(email) {
  ensureConfigured();
  const norm = String(email || '').trim().toLowerCase();
  if (!norm) return null;
  if (isMemoryMode()) {
    const found = memoryStore.store_accounts.find((a) => a.email === norm);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('store_accounts', { filters: { email: norm }, limit: 1 });
  return rows[0] || null;
}

async function listStoreAccounts(opts = {}) {
  ensureConfigured();
  let rows;
  if (isMemoryMode()) {
    rows = memoryStore.store_accounts.map(clone);
    if (opts.storeId) rows = rows.filter((a) => a.store_id === opts.storeId);
    if (opts.activeOnly === true) rows = rows.filter((a) => a.active !== false);
    rows = sortDescByCreated(rows);
  } else {
    const filters = {};
    if (opts.storeId) filters.store_id = opts.storeId;
    if (opts.activeOnly === true) filters.active = true;
    rows = await supabase.select('store_accounts', { filters, order: 'created_at.desc' });
  }
  return opts.includePasswordHash === true ? rows : rows.map(stripPasswordHash);
}

async function updateStoreAccount(id, patch = {}) {
  ensureConfigured();
  if (!id) return null;
  const allowed = {};
  for (const key of ['store_id', 'email', 'pharmacist_name', 'reg_no', 'password_hash', 'active', 'last_login_at']) {
    if (patch[key] !== undefined) {
      allowed[key] = key === 'email' ? String(patch[key] || '').trim().toLowerCase() : patch[key];
    }
  }
  if (Object.keys(allowed).length === 0) return null;
  if (isMemoryMode()) {
    const row = memoryStore.store_accounts.find((a) => a.id === id);
    if (!row) return null;
    if (
      allowed.email &&
      allowed.email !== row.email &&
      memoryStore.store_accounts.some((a) => a.email === allowed.email && a.id !== id)
    ) {
      const err = new Error('A pharmacist account with this email already exists.');
      err.statusCode = 409;
      throw err;
    }
    Object.assign(row, allowed);
    return stripPasswordHash(row);
  }
  const rows = await supabase.update('store_accounts', allowed, { id });
  return stripPasswordHash(rows[0] || null);
}

// ---------------------------------------------------------------------------
// Per-Shop Medicine Inventory
// ---------------------------------------------------------------------------

async function upsertStoreInventory(storeId, item = {}) {
  ensureConfigured();
  const effectiveStoreId = String(storeId || item.store_id || '').trim();
  const drugCode = String(item.drug_code || '').trim();
  if (!effectiveStoreId || !drugCode) {
    const err = new Error('storeId and item.drug_code are required for store inventory upsert.');
    err.statusCode = 400;
    throw err;
  }
  const updatedAt = nowIso();
  const existing = isMemoryMode()
    ? memoryStore.store_inventory.find(
        (r) => r.store_id === effectiveStoreId && r.drug_code === drugCode
      )
    : (
        await supabase.select('store_inventory', {
          filters: { store_id: effectiveStoreId, drug_code: drugCode },
          limit: 1
        })
      )[0] || null;

  const stockQty =
    item.stock_qty !== undefined && item.stock_qty !== null && item.stock_qty !== ''
      ? Math.max(0, Math.floor(Number(item.stock_qty)))
      : existing
        ? Math.max(0, Math.floor(Number(existing.stock_qty ?? 0)))
        : 0;
  const requestedInStock =
    item.in_stock !== undefined
      ? Boolean(item.in_stock)
      : existing
        ? item.stock_qty !== undefined
          ? stockQty > 0
          : Boolean(existing.in_stock)
        : stockQty > 0;
  const inStock = requestedInStock && stockQty > 0;

  const payload = {
    store_id: effectiveStoreId,
    drug_code: drugCode,
    medicine_name:
      item.medicine_name !== undefined
        ? String(item.medicine_name).trim()
        : existing
          ? existing.medicine_name
          : String(item.brand_name || drugCode).trim(),
    brand_name:
      item.brand_name !== undefined
        ? String(item.brand_name).trim()
        : existing
          ? existing.brand_name
          : '',
    salt_normalized:
      item.salt_normalized !== undefined
        ? String(item.salt_normalized).trim().toLowerCase()
        : existing
          ? existing.salt_normalized
          : '',
    strength_normalized:
      item.strength_normalized !== undefined
        ? String(item.strength_normalized).trim().toLowerCase()
        : existing
          ? existing.strength_normalized
          : '',
    form_normalized:
      item.form_normalized !== undefined
        ? String(item.form_normalized).trim().toLowerCase()
        : existing
          ? existing.form_normalized
          : '',
    release_type:
      item.release_type !== undefined
        ? String(item.release_type).trim().toLowerCase()
        : existing
          ? existing.release_type || ''
          : '',
    pack_size:
      item.pack_size !== undefined
        ? String(item.pack_size).trim()
        : existing
          ? existing.pack_size || ''
          : '',
    mrp:
      item.mrp !== undefined && item.mrp !== null && item.mrp !== ''
        ? Number(item.mrp)
        : existing
          ? Number(existing.mrp ?? 0)
          : 0,
    store_price:
      item.store_price !== undefined && item.store_price !== null && item.store_price !== ''
        ? Number(item.store_price)
        : item.mrp !== undefined && item.mrp !== null && item.mrp !== ''
          ? Number(item.mrp)
          : existing
            ? Number(existing.store_price ?? existing.mrp ?? 0)
            : 0,
    stock_qty: stockQty,
    in_stock: inStock,
    schedule_class:
      item.schedule_class !== undefined
        ? String(item.schedule_class || 'OTC').trim().toUpperCase()
        : existing
          ? String(existing.schedule_class || 'OTC').trim().toUpperCase()
          : 'OTC',
    updated_at: updatedAt
  };
  if (isMemoryMode()) {
    if (existing) {
      Object.assign(existing, payload);
      return clone(existing);
    }
    const row = { id: crypto.randomUUID(), ...payload };
    memoryStore.store_inventory.push(row);
    return clone(row);
  }
  const rows = await supabase.upsert('store_inventory', payload, { onConflict: 'store_id,drug_code' });
  return rows[0] || null;
}

async function listStoreInventory(storeId, opts = {}) {
  ensureConfigured();
  const effectiveStoreId = storeId ? String(storeId).trim() : '';
  if (isMemoryMode()) {
    let rows = memoryStore.store_inventory.map(clone);
    if (effectiveStoreId) rows = rows.filter((r) => r.store_id === effectiveStoreId);
    if (opts.inStockOnly === true) rows = rows.filter((r) => r.in_stock === true && r.stock_qty > 0);
    if (opts.saltNormalized) {
      const s = String(opts.saltNormalized).trim().toLowerCase();
      rows = rows.filter((r) => r.salt_normalized === s);
    }
    if (opts.strengthNormalized) {
      const st = String(opts.strengthNormalized).trim().toLowerCase();
      rows = rows.filter((r) => r.strength_normalized === st);
    }
    if (opts.formNormalized) {
      const fm = String(opts.formNormalized).trim().toLowerCase();
      rows = rows.filter((r) => r.form_normalized === fm);
    }
    if (opts.scheduleClass) {
      const sc = String(opts.scheduleClass).trim().toUpperCase();
      rows = rows.filter((r) => String(r.schedule_class || 'OTC').toUpperCase() === sc);
    }
    if (opts.drugCode) {
      const dc = String(opts.drugCode).trim();
      rows = rows.filter((r) => r.drug_code === dc);
    }
    if (opts.search) {
      const q = String(opts.search).trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          String(r.medicine_name || '').toLowerCase().includes(q) ||
          String(r.brand_name || '').toLowerCase().includes(q) ||
          String(r.salt_normalized || '').toLowerCase().includes(q) ||
          String(r.drug_code || '').toLowerCase().includes(q)
      );
    }
    return rows.sort((a, b) => String(a.medicine_name).localeCompare(String(b.medicine_name)));
  }
  const filters = {};
  if (effectiveStoreId) filters.store_id = effectiveStoreId;
  if (opts.inStockOnly === true) {
    filters.in_stock = true;
    filters.stock_qty = { gt: 0 };
  }
  if (opts.saltNormalized) filters.salt_normalized = String(opts.saltNormalized).trim().toLowerCase();
  if (opts.strengthNormalized) filters.strength_normalized = String(opts.strengthNormalized).trim().toLowerCase();
  if (opts.formNormalized) filters.form_normalized = String(opts.formNormalized).trim().toLowerCase();
  if (opts.scheduleClass) filters.schedule_class = String(opts.scheduleClass).trim().toUpperCase();
  if (opts.drugCode) filters.drug_code = String(opts.drugCode).trim();
  const rows = await supabase.select('store_inventory', { filters, order: 'medicine_name.asc' });
  if (opts.search) {
    const q = String(opts.search).trim().toLowerCase();
    return rows.filter(
      (r) =>
        String(r.medicine_name || '').toLowerCase().includes(q) ||
        String(r.brand_name || '').toLowerCase().includes(q) ||
        String(r.salt_normalized || '').toLowerCase().includes(q) ||
        String(r.drug_code || '').toLowerCase().includes(q)
    );
  }
  return rows;
}

async function getStoreInventoryItem(storeId, drugCode) {
  ensureConfigured();
  const sid = String(storeId || '').trim();
  const dc = String(drugCode || '').trim();
  if (!sid || !dc) return null;
  if (isMemoryMode()) {
    const found = memoryStore.store_inventory.find((r) => r.store_id === sid && r.drug_code === dc);
    return found ? clone(found) : null;
  }
  const rows = await supabase.select('store_inventory', {
    filters: { store_id: sid, drug_code: dc },
    limit: 1
  });
  return rows[0] || null;
}

// ---------------------------------------------------------------------------
// DPDP Privacy Requests & Data Erasure (Rule 65 Statutory Holds)
// ---------------------------------------------------------------------------

async function createPrivacyRequest(data) {
  ensureConfigured();
  const payload = {
    user_email_hash: String(data.user_email_hash || '').trim(),
    request_type: String(data.request_type || 'erasure').trim(),
    status: String(data.status || 'completed').trim(),
    reason: String(data.reason || '').trim(),
    summary: data.summary && typeof data.summary === 'object' ? clone(data.summary) : {}
  };
  if (isMemoryMode()) {
    const row = {
      id: data.id || crypto.randomUUID(),
      ...payload,
      created_at: nowIso()
    };
    memoryStore.privacy_requests.push(row);
    return clone(row);
  }
  const rows = await supabase.insert('privacy_requests', payload);
  return rows[0];
}

async function listPrivacyRequests(opts = {}) {
  ensureConfigured();
  const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 500);
  if (isMemoryMode()) {
    let rows = memoryStore.privacy_requests.map(clone);
    if (opts.userEmailHash) rows = rows.filter((r) => r.user_email_hash === opts.userEmailHash);
    if (opts.requestType) rows = rows.filter((r) => r.request_type === opts.requestType);
    if (opts.status) rows = rows.filter((r) => r.status === opts.status);
    return sortDescByCreated(rows).slice(0, limit);
  }
  const filters = {};
  if (opts.userEmailHash) filters.user_email_hash = opts.userEmailHash;
  if (opts.requestType) filters.request_type = opts.requestType;
  if (opts.status) filters.status = opts.status;
  return supabase.select('privacy_requests', { filters, order: 'created_at.desc', limit });
}

function isStatutoryRetentionScan(scan) {
  const cls = String((scan && scan.retention_class) || 'standard').trim().toLowerCase();
  return cls === 'schedule_h1' || cls === 'schedule_x';
}

async function eraseUserData(userEmail, options = {}) {
  ensureConfigured();
  const em = String(userEmail || '').trim().toLowerCase();
  if (!em) {
    const err = new Error('userEmail is required for data erasure.');
    err.statusCode = 400;
    throw err;
  }

  const now = nowIso();
  const emailHash = cryptoUtil.hashIdentifier(em, 'erasure');
  const anonEmail = `erased-${emailHash.slice(0, 16)}@erased.invalid`;
  const statutoryUntilFallback = new Date(Date.now() + 730 * 24 * 60 * 60 * 1000).toISOString();

  const withdrawnConsents = (await withdrawConsent(em, null)).length;
  const scans = await listPrescriptionScans({ userEmail: em });

  let deletedScans = 0;
  let retainedStatutoryScans = 0;
  let deletedNotifications = 0;
  let deletedOtps = 0;
  let anonymizedOrders = 0;
  let anonymizedConsultations = 0;
  let userErased = false;

  if (isMemoryMode()) {
    const deletedScanIds = new Set();
    for (const scan of scans) {
      const idx = memoryStore.prescription_scans.findIndex((s) => s.id === scan.id);
      if (idx === -1) continue;
      if (isStatutoryRetentionScan(scan)) {
        const row = memoryStore.prescription_scans[idx];
        row.user_email = anonEmail;
        row.user_name = 'Erased User';
        row.user_phone = '';
        row.patient_lat = null;
        row.patient_lng = null;
        row.patient_pincode = '';
        row.patient_location_text = '';
        row.retention_until = row.retention_until || statutoryUntilFallback;
        retainedStatutoryScans += 1;
      } else {
        if (scan.image_path) {
          memoryStore.storage.delete(scan.image_path);
        }
        deletedScanIds.add(scan.id);
        memoryStore.prescription_scans.splice(idx, 1);
        deletedScans += 1;
      }
    }

    if (deletedScanIds.size > 0) {
      memoryStore.store_confirmations = memoryStore.store_confirmations.filter(
        (c) => !deletedScanIds.has(c.scan_id)
      );
      for (const fb of memoryStore.scanner_feedback) {
        if (deletedScanIds.has(fb.scan_id)) fb.scan_id = null;
      }
    }

    for (const order of memoryStore.orders) {
      if (deletedScanIds.has(order.scan_id)) order.scan_id = null;
      if (order.user_email === em) {
        order.user_email = anonEmail;
        order.user_name = 'Erased User';
        order.user_phone = '';
        order.delivery_address = '[ERASED]';
        order.notes = '';
        anonymizedOrders += 1;
      }
    }

    for (const consult of memoryStore.consultations) {
      if (deletedScanIds.has(consult.scan_id)) consult.scan_id = null;
      if (consult.user_email === em) {
        consult.user_email = anonEmail;
        consult.user_name = 'Erased User';
        consult.user_phone = '';
        consult.symptom_summary = '[ERASED]';
        anonymizedConsultations += 1;
      }
    }

    const beforeNotifs = memoryStore.notifications.length;
    memoryStore.notifications = memoryStore.notifications.filter((n) => n.user_email !== em);
    deletedNotifications = beforeNotifs - memoryStore.notifications.length;

    const beforeOtps = memoryStore.otp_codes.length;
    memoryStore.otp_codes = memoryStore.otp_codes.filter((o) => o.email !== em);
    deletedOtps = beforeOtps - memoryStore.otp_codes.length;

    const userRow = memoryStore.users.find((u) => u.email === em);
    if (userRow) {
      userRow.full_name = 'Erased User';
      userRow.phone = '';
      userRow.email = anonEmail;
      userRow.city = '';
      userRow.location = '';
      userRow.email_verified = false;
      userRow.is_deleted = true;
      userRow.erased_at = now;
      userErased = true;
    }
  } else {
    for (const scan of scans) {
      if (isStatutoryRetentionScan(scan)) {
        await supabase.update(
          'prescription_scans',
          {
            user_email: anonEmail,
            user_name: 'Erased User',
            user_phone: '',
            patient_lat: null,
            patient_lng: null,
            patient_pincode: '',
            patient_location_text: '',
            retention_until: scan.retention_until || statutoryUntilFallback
          },
          { id: scan.id }
        );
        retainedStatutoryScans += 1;
      } else {
        if (scan.image_path) {
          try {
            await deletePrescriptionImage(scan.image_path);
          } catch (err) {
            if (!err || err.statusCode !== 404) throw err;
          }
        }
        await supabase.delete('prescription_scans', { id: scan.id });
        deletedScans += 1;
      }
    }

    const anonOrders = await supabase.update(
      'orders',
      {
        user_email: anonEmail,
        user_name: 'Erased User',
        user_phone: '',
        delivery_address: '[ERASED]',
        notes: ''
      },
      { user_email: em }
    );
    anonymizedOrders = anonOrders.length;

    const anonConsults = await supabase.update(
      'consultations',
      {
        user_email: anonEmail,
        user_name: 'Erased User',
        user_phone: '',
        symptom_summary: '[ERASED]'
      },
      { user_email: em }
    );
    anonymizedConsultations = anonConsults.length;

    const delNotifs = await supabase.delete('notifications', { user_email: em });
    deletedNotifications = delNotifs.length;

    const delOtps = await supabase.delete('otp_codes', { email: em });
    deletedOtps = delOtps.length;

    const updatedUsers = await supabase.update(
      'users',
      {
        full_name: 'Erased User',
        phone: '',
        email: anonEmail,
        city: '',
        location: '',
        email_verified: false,
        is_deleted: true,
        erased_at: now
      },
      { email: em }
    );
    userErased = updatedUsers.length > 0;
  }

  const summary = {
    deletedScans,
    retainedStatutoryScans,
    deletedNotifications,
    deletedOtps,
    anonymizedOrders,
    anonymizedConsultations,
    withdrawnConsents,
    userErased
  };

  const privacyReq = await createPrivacyRequest({
    user_email_hash: emailHash,
    request_type: 'erasure',
    status: 'completed',
    reason: String(options.reason || 'dpdp_user_request'),
    summary
  });

  return {
    requestId: privacyReq.id,
    userEmailHash: emailHash,
    ...summary,
    retainedScheduleNote:
      retainedStatutoryScans > 0
        ? 'Schedule H1/X prescription records were anonymized and retained solely to satisfy Drugs & Cosmetics Rule 65 statutory retention.'
        : null
  };
}

module.exports = {
  SEED_STORES,
  SEED_LABS,
  SEED_DOCTORS,
  SEED_INVENTORY_TEMPLATES,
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
  deletePrescriptionImage,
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
  updateConsultationStatus,
  createConsent,
  listUserConsents,
  hasActiveRequiredConsents,
  withdrawConsent,
  appendAuditLog,
  listAuditLogs,
  createStoreAccount,
  findStoreAccountByEmail,
  listStoreAccounts,
  updateStoreAccount,
  upsertStoreInventory,
  listStoreInventory,
  getStoreInventoryItem,
  createPrivacyRequest,
  listPrivacyRequests,
  eraseUserData
};
