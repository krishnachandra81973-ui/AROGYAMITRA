#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  normalizeSalt,
  normalizeStrength,
  normalizeForm,
  extractReleaseType,
  parseCompositionLine
} = require('../lib/medicine-matcher');

const PMBJP_API_URL = 'https://janaushadhi.gov.in:8443/api/v1/website/getAllProductForWeb';
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_GOVT_PATH = path.join(ROOT_DIR, 'data', 'govt_medicines_dataset.json');
const DEFAULT_OUT_PATH = path.join(ROOT_DIR, 'data', 'pmbjp_catalog.json');

function parseArgs(argv) {
  const opts = {
    csvPath: null,
    outPath: DEFAULT_OUT_PATH,
    govtPath: DEFAULT_GOVT_PATH,
    token: process.env.PMBJP_API_TOKEN || '',
    timeoutMs: 10000,
    noNetwork: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--csv' && argv[i + 1]) {
      opts.csvPath = path.resolve(argv[++i]);
    } else if (arg === '--out' && argv[i + 1]) {
      opts.outPath = path.resolve(argv[++i]);
    } else if (arg === '--govt' && argv[i + 1]) {
      opts.govtPath = path.resolve(argv[++i]);
    } else if (arg === '--token' && argv[i + 1]) {
      opts.token = String(argv[++i]);
    } else if (arg === '--timeout' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) opts.timeoutMs = n;
    } else if (arg === '--no-network') {
      opts.noNetwork = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    }
  }
  return opts;
}

// RFC 4180 CSV parser supporting quoted commas, escaped quotes (""), and CRLF/LF.
function parseCsv(content) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  return rows.slice(1).map((vals) => {
    const obj = {};
    for (let i = 0; i < headers.length; i++) {
      obj[headers[i]] = vals[i] !== undefined ? vals[i] : '';
    }
    return obj;
  });
}

function pickField(obj, keys) {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
      return obj[k];
    }
  }
  return '';
}

function parsePmbjpProduct(rawRow, sourceLabel = 'PMBJP') {
  const drug_code = String(
    pickField(rawRow, ['drugCode', 'drug_code', 'Drug Code', 'code', 'product_code', 'pmbjp_code', 'sr_no'])
  ).trim();
  const generic_name = String(
    pickField(rawRow, [
      'genericName',
      'generic_name',
      'Generic Name',
      'productName',
      'product_name',
      'Product Name',
      'name',
      'chemical_name'
    ])
  ).trim();
  const pack_size = String(
    pickField(rawRow, ['unitSize', 'unit_size', 'Unit Size', 'packSize', 'pack_size', 'Pack Size', 'packing'])
  ).trim();
  const mrpRaw = pickField(rawRow, ['mrp', 'MRP', 'price', 'rate', 'mrp_rs']);
  const mrp = Number(String(mrpRaw).replace(/[^0-9.]/g, '')) || 0;
  const group_name = String(
    pickField(rawRow, [
      'groupName',
      'group_name',
      'Group Name',
      'therapeuticGroup',
      'therapeutic_group',
      'therapeutic_class',
      'category'
    ])
  ).trim();

  if (!generic_name && !drug_code) return null;

  const parsed = parseCompositionLine(generic_name);

  return {
    drug_code,
    generic_name,
    salt_raw: parsed.salt_raw,
    salt_normalized: parsed.salt_normalized || normalizeSalt(generic_name),
    strength_raw: parsed.strength_raw,
    strength_normalized: parsed.strength_normalized || normalizeStrength(generic_name),
    form_raw: parsed.form_raw || generic_name,
    form_normalized: parsed.form_normalized || normalizeForm(generic_name),
    release_type: parsed.release_type || extractReleaseType(generic_name),
    pack_size,
    mrp,
    group_name,
    brand_names: [],
    aliases: [],
    source: sourceLabel
  };
}

function normalizeGovtMedicine(med) {
  // Prefer chemical_salt (has explicit per-ingredient strengths like "Amoxicillin (500mg) + Clavulanic Acid (125mg)")
  const saltRaw = String(med.chemical_salt || med.generic_salt_name || '').trim();
  const parsed = parseCompositionLine(saltRaw, {
    form: med.form || '',
    strength: '',
    release_type: ''
  });

  // Fallback strength extraction from med.strength only if saltRaw lacked strengths (e.g. "20mg Zinc + Vitamins")
  const strengthNormalized =
    parsed.strength_normalized || normalizeStrength(med.strength || '') || normalizeStrength(med.generic_salt_name || '');
  const strengthRaw = parsed.strength_raw || String(med.strength || '').trim();

  // Extract release type checking saltRaw, strength, and generic_salt_name (e.g., "500mg SR", "Gastro-resistant", "50mg ER")
  let releaseType = parsed.release_type;
  if (releaseType === 'ir') {
    const relCheck = extractReleaseType(
      `${med.generic_salt_name || ''} ${med.strength || ''} ${med.chemical_salt || ''}`
    );
    if (relCheck !== 'ir') releaseType = relCheck;
  }

  return {
    drug_code: String(med.pmbjp_code || med.catalog_code || '').trim(),
    catalog_code: String(med.catalog_code || '').trim(),
    generic_name: String(med.generic_salt_name || med.chemical_salt || '').trim(),
    brand_name: String(med.brand_name || '').trim(),
    brand_names: med.brand_name ? [String(med.brand_name).trim()] : [],
    aliases: Array.isArray(med.aliases) ? med.aliases.map((a) => String(a).trim()).filter(Boolean) : [],
    salt_raw: saltRaw,
    salt_normalized: parsed.salt_normalized || normalizeSalt(saltRaw),
    strength_raw: strengthRaw,
    strength_normalized: strengthNormalized,
    form_raw: String(med.form || '').trim(),
    form_normalized: normalizeForm(med.form || med.generic_salt_name || ''),
    release_type: releaseType,
    pack_size: String(med.pack_size_en || '').trim(),
    mrp: Number(med.jan_aushadhi_rate) || 0,
    branded_mrp: Number.isFinite(Number(med.branded_mrp)) ? Number(med.branded_mrp) : null,
    nlem_ceiling_price: Number.isFinite(Number(med.nlem_ceiling_price)) ? Number(med.nlem_ceiling_price) : null,
    rx_required: Boolean(med.rx_required),
    group_name: String(med.therapeutic_class || med.category || '').trim(),
    source_registry: String(med.source_registry || '').trim(),
    source: 'govt_dataset_fallback'
  };
}

function loadGovtDataset(govtPath) {
  if (!fs.existsSync(govtPath)) return [];
  const raw = JSON.parse(fs.readFileSync(govtPath, 'utf8'));
  const meds = Array.isArray(raw) ? raw : Array.isArray(raw && raw.medicines) ? raw.medicines : [];
  return meds.map(normalizeGovtMedicine);
}

function compositionKey(item) {
  return [
    item.salt_normalized || '',
    item.strength_normalized || '',
    item.form_normalized || '',
    item.release_type || 'ir'
  ].join('|');
}

function enrichWithGovtMappings(pmbjpProducts, govtProducts) {
  const byKey = new Map();
  for (const gm of govtProducts) {
    const key = compositionKey(gm);
    if (!key || key === '|||ir') continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(gm);
  }

  let enrichedCount = 0;
  for (const prod of pmbjpProducts) {
    const matches = byKey.get(compositionKey(prod));
    if (!matches || matches.length === 0) continue;
    enrichedCount += 1;
    const brandSet = new Set(prod.brand_names || []);
    const aliasSet = new Set(prod.aliases || []);
    let lowestBrandedMrp = prod.branded_mrp || null;
    let rxRequired = false;

    for (const gm of matches) {
      if (gm.brand_name) brandSet.add(gm.brand_name);
      for (const a of gm.aliases || []) aliasSet.add(a);
      if (gm.rx_required) rxRequired = true;
      if (Number.isFinite(gm.branded_mrp) && gm.branded_mrp > 0) {
        lowestBrandedMrp = lowestBrandedMrp === null ? gm.branded_mrp : Math.min(lowestBrandedMrp, gm.branded_mrp);
      }
    }

    prod.brand_names = [...brandSet];
    prod.brand_name = prod.brand_name || prod.brand_names[0] || '';
    prod.aliases = [...aliasSet];
    prod.rx_required = rxRequired;
    if (lowestBrandedMrp !== null) prod.branded_mrp = lowestBrandedMrp;
  }

  return enrichedCount;
}

async function fetchLivePmbjp({ token, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: 'https://janaushadhi.gov.in',
      Referer: 'https://janaushadhi.gov.in/'
    };
    if (token) {
      headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
    }
    const res = await fetch(PMBJP_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
      signal: controller.signal
    });

    if (!res.ok) {
      let bodySnippet = '';
      try {
        bodySnippet = (await res.text()).slice(0, 200);
      } catch (_) {}
      return {
        ok: false,
        status: `http_${res.status}`,
        httpCode: res.status,
        note: `PMBJP endpoint returned HTTP ${res.status}${bodySnippet ? `: ${bodySnippet}` : ''}`,
        rows: []
      };
    }

    const data = await res.json();
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data && data.data)
        ? data.data
        : Array.isArray(data && data.products)
          ? data.products
          : Array.isArray(data && data.result)
            ? data.result
            : [];

    if (list.length === 0) {
      return {
        ok: false,
        status: 'empty_response',
        httpCode: res.status,
        note: 'PMBJP endpoint returned HTTP 200 with zero product rows.',
        rows: []
      };
    }

    return {
      ok: true,
      status: 'ok',
      httpCode: res.status,
      note: `Fetched ${list.length} raw product rows from live PMBJP API.`,
      rows: list
    };
  } catch (err) {
    const isAbort = err && err.name === 'AbortError';
    return {
      ok: false,
      status: isAbort ? 'timeout' : 'network_error',
      httpCode: null,
      note: isAbort
        ? `PMBJP endpoint timed out after ${timeoutMs}ms.`
        : `PMBJP fetch failed: ${err && err.message ? err.message : String(err)}`,
      rows: []
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      'Usage: node scripts/sync-pmbjp.js [--csv <path>] [--out <path>] [--token <bearer>] [--timeout <ms>] [--no-network]'
    );
    process.exit(0);
  }

  const govtProducts = loadGovtDataset(opts.govtPath);
  let pmbjpProducts = [];
  let pmbjpLiveCount = 0;
  let pmbjpCsvCount = 0;
  let liveFetchStatus = 'skipped';
  let liveFetchNote = '';

  if (opts.csvPath) {
    if (!fs.existsSync(opts.csvPath)) {
      console.error(`ERROR: CSV file not found: ${opts.csvPath}`);
      process.exit(1);
    }
    const csvText = fs.readFileSync(opts.csvPath, 'utf8');
    const rawCsvRows = parseCsv(csvText);
    pmbjpProducts = rawCsvRows.map((r) => parsePmbjpProduct(r, 'PMBJP')).filter(Boolean);
    pmbjpCsvCount = pmbjpProducts.length;
    liveFetchStatus = 'csv_import';
    liveFetchNote = `Imported ${pmbjpCsvCount} rows from CSV file ${path.basename(opts.csvPath)}.`;
  } else if (opts.noNetwork) {
    liveFetchStatus = 'skipped_no_network';
    liveFetchNote = 'Skipped live PMBJP network call (--no-network).';
  } else {
    const liveRes = await fetchLivePmbjp({ token: opts.token, timeoutMs: opts.timeoutMs });
    liveFetchStatus = liveRes.status;
    liveFetchNote = liveRes.note;
    if (liveRes.ok) {
      pmbjpProducts = liveRes.rows.map((r) => parsePmbjpProduct(r, 'PMBJP')).filter(Boolean);
      pmbjpLiveCount = pmbjpProducts.length;
    }
  }

  let products = [];
  let govtFallbackCount = 0;
  let enrichedFromGovtCount = 0;

  if (pmbjpProducts.length > 0) {
    enrichedFromGovtCount = enrichWithGovtMappings(pmbjpProducts, govtProducts);
    // Append any govt dataset entries whose exact composition isn't already represented in PMBJP rows
    const pmbjpKeys = new Set(pmbjpProducts.map(compositionKey));
    const missingGovt = govtProducts.filter((gm) => !pmbjpKeys.has(compositionKey(gm)));
    govtFallbackCount = missingGovt.length;
    products = [...pmbjpProducts, ...missingGovt];
  } else {
    products = govtProducts;
    govtFallbackCount = govtProducts.length;
  }

  const output = {
    metadata: {
      name: 'ArogyaMitra PMBJP & Local Govt Medicine Catalog',
      endpoint: PMBJP_API_URL,
      generated_at: new Date().toISOString(),
      is_live_complete: pmbjpLiveCount > 0,
      live_fetch_status: liveFetchStatus,
      live_fetch_note: liveFetchNote,
      total_entries: products.length,
      source_counts: {
        pmbjp_live: pmbjpLiveCount,
        pmbjp_csv: pmbjpCsvCount,
        govt_dataset_fallback: govtFallbackCount
      },
      govt_dataset_brand_mappings_total: govtProducts.length,
      pmbjp_rows_enriched_with_brands: enrichedFromGovtCount,
      notes:
        pmbjpLiveCount > 0 || pmbjpCsvCount > 0
          ? 'PMBJP rows use source="PMBJP"; local govt dataset supplement rows use source="govt_dataset_fallback". No SKUs fabricated.'
          : 'Live PMBJP API was not accessible in this run (no SKUs fabricated). Catalog contains normalized rows strictly from local data/govt_medicines_dataset.json tagged source="govt_dataset_fallback". Pass --csv <official_pmbjp_export.csv> or PMBJP_API_TOKEN to load official PMBJP rows.'
    },
    products
  };

  fs.mkdirSync(path.dirname(opts.outPath), { recursive: true });
  fs.writeFileSync(opts.outPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  console.log('=== PMBJP Catalog Sync Report ===');
  console.log(`Output file:            ${opts.outPath}`);
  console.log(`Live fetch status:      ${liveFetchStatus}`);
  console.log(`Live fetch detail:      ${liveFetchNote}`);
  console.log(`PMBJP live rows:        ${pmbjpLiveCount}`);
  console.log(`PMBJP CSV rows:         ${pmbjpCsvCount}`);
  console.log(`Govt fallback rows:     ${govtFallbackCount}`);
  console.log(`Total catalog entries:  ${products.length}`);
  console.log(`Fabricated SKUs:        0`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('sync-pmbjp failed:', err);
    process.exit(1);
  });
}

module.exports = {
  parseCsv,
  parsePmbjpProduct,
  normalizeGovtMedicine,
  enrichWithGovtMappings,
  fetchLivePmbjp
};
