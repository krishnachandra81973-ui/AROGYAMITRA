'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  DOCTOR_CONSULT_NOTE,
  DOCTOR_CONSULT_NOTE_HI,
  normalizeSalt,
  normalizeStrength,
  normalizeForm,
  extractReleaseType,
  parseCompositionLine,
  matchMedicine,
  findStrictAlternatives,
  loadDefaultCatalog,
  resetCatalogCache
} = require('../lib/medicine-matcher');

const { parseCsv, parsePmbjpProduct } = require('../scripts/sync-pmbjp');

const CATALOG_PATH = path.resolve(__dirname, '..', 'data', 'pmbjp_catalog.json');

describe('Medicine matcher normalization helpers', () => {
  it('canonicalizes paracetamol/acetaminophen and orders FDC salts alphabetically', () => {
    assert.equal(normalizeSalt('Paracetamol IP 500mg'), 'paracetamol');
    assert.equal(normalizeSalt('Acetaminophen 500 mg'), 'paracetamol');
    assert.equal(
      normalizeSalt('Amoxicillin 500mg + Clavulanic Acid 125mg'),
      normalizeSalt('Clavulanic Acid 125mg + Amoxicillin 500mg')
    );
    assert.equal(
      normalizeSalt('Amoxicillin Trihydrate 500mg + Potassium Clavulanate 125mg'),
      'amoxicillin + clavulanic acid'
    );
    assert.equal(
      normalizeSalt('Calcium Carbonate (500mg) + Vitamin D3 (250 IU)'),
      'calcium carbonate + cholecalciferol'
    );
    assert.equal(
      normalizeSalt('Vitamin B1 + B6 + B12 (Cyanocobalamin)'),
      'cyanocobalamin + pyridoxine + thiamine'
    );
    assert.equal(
      normalizeSalt('Oral Rehydration Salts IP (WHO Formula)'),
      'oral rehydration salts'
    );
  });

  it('preserves clinically distinct salts/esters without careless conflation', () => {
    assert.notEqual(
      normalizeSalt('Diclofenac Sodium IP 50mg'),
      normalizeSalt('Diclofenac Potassium IP 50mg')
    );
    assert.notEqual(
      normalizeSalt('Metoprolol Succinate IP 50mg ER'),
      normalizeSalt('Metoprolol Tartrate IP 50mg')
    );
    assert.notEqual(
      normalizeSalt('Isosorbide Dinitrate IP 5mg'),
      normalizeSalt('Isosorbide Mononitrate IP 5mg')
    );
    assert.notEqual(
      normalizeSalt('Calcium Carbonate 500mg'),
      normalizeSalt('Calcium Citrate 500mg')
    );
  });

  it('normalizes strength spacing, units (0.5g === 500mg), and FDC ratios', () => {
    assert.equal(normalizeStrength('500 mg'), '500mg');
    assert.equal(normalizeStrength('500mg'), '500mg');
    assert.equal(normalizeStrength('0.5 g'), '500mg');
    assert.equal(normalizeStrength('0.5g'), normalizeStrength('500 mg'));
    assert.equal(normalizeStrength('1 g'), '1000mg');
    assert.equal(normalizeStrength('40/12.5 mg'), '40mg/12.5mg');
    assert.equal(normalizeStrength('40mg + 12.5mg'), '40mg/12.5mg');
    assert.equal(normalizeStrength('250 mg / 5 ml'), '250mg/5ml');
    assert.equal(normalizeStrength('60,000 IU'), '60000iu');
    assert.equal(normalizeStrength('1000 mcg'), '1mg');
    assert.equal(normalizeStrength('50 mcg'), '50mcg');
    assert.equal(normalizeStrength('0.1% w/v'), '0.1%w/v');
    assert.equal(normalizeStrength('100ml Syrup'), '');
  });

  it('normalizes dosage forms to canonical enum while preserving release modifiers separately', () => {
    assert.equal(normalizeForm('Tab'), 'tablet');
    assert.equal(normalizeForm('tabs'), 'tablet');
    assert.equal(normalizeForm('Cap.'), 'capsule');
    assert.equal(normalizeForm('caps'), 'capsule');
    assert.equal(normalizeForm('Syr'), 'syrup');
    assert.equal(normalizeForm('Oral Suspension'), 'suspension');
    assert.equal(normalizeForm('Inj.'), 'injection');
    assert.equal(normalizeForm('Eye/Ear Drops'), 'drops');
    assert.equal(normalizeForm('Tab SR'), 'tablet');
    assert.equal(normalizeForm('Transdermal Patch XYZ'), 'other');

    assert.equal(extractReleaseType('Tab. Metformin 500mg SR'), 'sr');
    assert.equal(extractReleaseType('Metoprolol Succinate 50mg ER'), 'er');
    assert.equal(extractReleaseType('Metolar XR 50'), 'xr');
    assert.equal(extractReleaseType('Pantoprazole Gastro-resistant Tablets IP 40mg'), 'dr');
    assert.equal(extractReleaseType('Paracetamol Tablets IP 500mg'), 'ir');
    assert.notEqual(extractReleaseType('Metformin 500mg SR'), extractReleaseType('Metformin 500mg'));
  });

  it('parseCompositionLine pairs reversed FDC strengths with sorted salts', () => {
    const a = parseCompositionLine('Tab. Amoxicillin 500mg + Clavulanic Acid 125mg');
    const b = parseCompositionLine('Tab. Clavulanic Acid 125mg + Amoxicillin 500mg');
    assert.equal(a.salt_normalized, 'amoxicillin + clavulanic acid');
    assert.equal(a.strength_normalized, '500mg/125mg');
    assert.equal(a.form_normalized, 'tablet');
    assert.equal(a.release_type, 'ir');
    assert.deepEqual(
      { salt: a.salt_normalized, str: a.strength_normalized, form: a.form_normalized, rel: a.release_type },
      { salt: b.salt_normalized, str: b.strength_normalized, form: b.form_normalized, rel: b.release_type }
    );

    const sr = parseCompositionLine('Tab. Metformin Hydrochloride 0.5 g SR');
    assert.equal(sr.salt_normalized, 'metformin');
    assert.equal(sr.strength_normalized, '500mg');
    assert.equal(sr.form_normalized, 'tablet');
    assert.equal(sr.release_type, 'sr');

    const cream = parseCompositionLine('Clotrimazole (1% w/w) + Beclometasone (0.025% w/w)', { form: 'cream' });
    assert.equal(cream.strength_normalized, '0.025%w/w + 1%w/w');
    assert.equal(cream.form_normalized, 'cream');
  });
});

describe('matchMedicine matching safety and pharmacist-alias learning loop', () => {
  it('boosts verified pharmacist aliases first with explicit matchedVia="pharmacist_alias"', () => {
    const res = matchMedicine('Crzn-500 unreadable scribble', {
      aliasList: [
        {
          alias: 'Crzn-500 unreadable scribble',
          drug_code: 'PMBJP-0102',
          salt_normalized: 'paracetamol',
          strength_normalized: '500mg',
          form_normalized: 'tablet'
        }
      ]
    });
    assert.equal(res.matched, true);
    assert.equal(res.matchedVia, 'pharmacist_alias');
    assert.ok(res.confidence >= 0.92);
    assert.equal(res.entry.drug_code, 'PMBJP-0102');
  });

  it('refuses pharmacist alias when explicit strength conflicts (safety check)', () => {
    const res = matchMedicine('Tab. Glm 2mg', {
      aliasList: [
        {
          alias: 'Glm 1mg',
          drug_code: 'PMBJP-0503',
          salt_normalized: 'glimepiride',
          strength_normalized: '1mg',
          form_normalized: 'tablet'
        }
      ]
    });
    assert.equal(res.matchedVia === 'pharmacist_alias', false);
  });

  it('matches exact brands, reversed FDC compositions, and safe minor typos', () => {
    resetCatalogCache();
    const brand = matchMedicine('Tab. Dolo 650');
    assert.equal(brand.matched, true);
    assert.equal(brand.matchedVia, 'brand_exact');
    assert.equal(brand.entry.salt_normalized, 'paracetamol');
    assert.equal(brand.entry.strength_normalized, '650mg');

    const revFdc = matchMedicine('Tab. Clavulanic Acid 125mg + Amoxicillin 500mg');
    assert.equal(revFdc.matched, true);
    assert.equal(revFdc.entry.salt_normalized, 'amoxicillin + clavulanic acid');
    assert.equal(revFdc.entry.strength_normalized, '500mg/125mg');

    const typo = matchMedicine('Azithrl 500');
    assert.equal(typo.matched, true);
    assert.equal(typo.matchedVia, 'fuzzy_brand');
    assert.equal(typo.entry.drug_code, 'PMBJP-0602');
  });

  it('abstains (matched: false) on low-confidence or conflicting-strength/release inputs', () => {
    const nonsense = matchMedicine('Xqzvbnm Unknown Potion 999mg');
    assert.equal(nonsense.matched, false);
    assert.equal(nonsense.entry, null);
    assert.equal(nonsense.reason, 'low_confidence_no_match');

    const wrongStrength = matchMedicine('Dolo 500');
    assert.equal(wrongStrength.matched, false);

    const wrongRelease = matchMedicine('Tab. Metformin 500mg', {
      catalog: [
        {
          drug_code: 'PMBJP-0501',
          brand_name: 'Glycomet 500 SR',
          generic_name: 'Metformin Hydrochloride Sustained Release Tablets IP 500mg',
          salt_normalized: 'metformin',
          strength_normalized: '500mg',
          form_normalized: 'tablet',
          release_type: 'sr'
        }
      ]
    });
    assert.equal(wrongRelease.matched, false);
  });
});

describe('findStrictAlternatives strict clinical and stock/price safety', () => {
  const sampleInventory = [
    {
      drug_code: 'JA-MET-500-IR',
      medicine_name: 'Metformin 500mg Tablet (IR)',
      salt_normalized: 'metformin',
      strength_normalized: '500mg',
      form_normalized: 'tablet',
      release_type: 'ir',
      mrp: 10,
      store_price: 8,
      stock_qty: 50,
      in_stock: true
    },
    {
      drug_code: 'JA-MET-500-SR',
      medicine_name: 'Metformin 500mg SR Tablet',
      salt_normalized: 'metformin',
      strength_normalized: '500mg',
      form_normalized: 'tablet',
      release_type: 'sr',
      mrp: 12,
      store_price: 9,
      stock_qty: 40,
      in_stock: true
    },
    {
      drug_code: 'JA-PCM-500-TAB',
      medicine_name: 'Paracetamol 500mg Tablet',
      salt_normalized: 'paracetamol',
      strength_normalized: '500mg',
      form_normalized: 'tablet',
      release_type: 'ir',
      mrp: 8,
      store_price: 6,
      stock_qty: 100,
      in_stock: true
    },
    {
      drug_code: 'JA-PCM-500-SYR',
      medicine_name: 'Paracetamol 500mg Syrup',
      salt_normalized: 'paracetamol',
      strength_normalized: '500mg',
      form_normalized: 'syrup',
      release_type: 'ir',
      mrp: 15,
      store_price: 12,
      stock_qty: 30,
      in_stock: true
    },
    {
      drug_code: 'JA-PCM-500-EXPENSIVE',
      medicine_name: 'Paracetamol Premium 500mg Tablet',
      salt_normalized: 'paracetamol',
      strength_normalized: '500mg',
      form_normalized: 'tablet',
      release_type: 'ir',
      mrp: 35,
      store_price: 30,
      stock_qty: 20,
      in_stock: true
    },
    {
      drug_code: 'JA-PCM-500-OOS',
      medicine_name: 'Paracetamol Generic 500mg Tablet (OOS)',
      salt_normalized: 'paracetamol',
      strength_normalized: '500mg',
      form_normalized: 'tablet',
      release_type: 'ir',
      mrp: 6,
      store_price: 5,
      stock_qty: 0,
      in_stock: false
    },
    {
      drug_code: 'JA-AMOXCLAV-TAB',
      medicine_name: 'Amoxicillin 500mg + Clavulanic Acid 125mg Tablet',
      salt_normalized: 'amoxicillin + clavulanic acid',
      strength_normalized: '500mg/125mg',
      form_normalized: 'tablet',
      release_type: 'ir',
      mrp: 65,
      store_price: 58,
      stock_qty: 12,
      in_stock: true
    }
  ];

  it('never substitutes IR tablet for SR tablet (release_type safety)', () => {
    const res = findStrictAlternatives(
      {
        brand_name: 'Glycomet 500 SR',
        salt: 'Metformin HCl 500mg SR',
        strength: '0.5 g',
        form: 'tablet',
        release_type: 'sr',
        mrp: 42
      },
      sampleInventory,
      []
    );
    assert.equal(res.alternatives.length, 1);
    assert.equal(res.alternatives[0].drug_code, 'JA-MET-500-SR');
    assert.equal(res.alternatives[0].release_type, 'sr');
    assert.equal(res.alternatives[0].requiresPharmacistApproval, true);
    assert.equal(res.alternatives[0].doctorConsultNote, DOCTOR_CONSULT_NOTE);
    assert.equal(res.alternatives[0].doctorConsultNoteHi, DOCTOR_CONSULT_NOTE_HI);
  });

  it('never substitutes syrup for tablet (form safety), excludes out-of-stock and higher-priced items', () => {
    const res = findStrictAlternatives(
      {
        brand_name: 'Crocin 500',
        salt: 'Acetaminophen',
        strength: '0.5g',
        form: 'tab',
        release_type: 'ir',
        mrp: 24
      },
      sampleInventory,
      []
    );
    assert.equal(res.alternatives.length, 1);
    assert.equal(res.alternatives[0].drug_code, 'JA-PCM-500-TAB');
    assert.equal(res.alternatives[0].savings_amount, 18);
    assert.equal(res.alternatives[0].savings_pct, 75);
    assert.ok(res.outOfStockAlternativesCount >= 1);
    assert.equal(res.higherPricedExcludedCount, 1);
  });

  it('matches reversed FDC salts + strengths and includes mandatory pharmacist & doctor notes', () => {
    const res = findStrictAlternatives(
      {
        brand_name: 'Augmentin 625 Duo',
        salt: 'Clavulanic Acid 125mg + Amoxicillin 500mg',
        form: 'tablet',
        mrp: 205
      },
      sampleInventory,
      []
    );
    assert.equal(res.alternatives.length, 1);
    assert.equal(res.alternatives[0].drug_code, 'JA-AMOXCLAV-TAB');
    assert.equal(res.alternatives[0].savings_amount, 147);
    assert.equal(res.alternatives[0].requiresPharmacistApproval, true);
    assert.equal(res.alternatives[0].doctorConsultNote, DOCTOR_CONSULT_NOTE);
  });

  it('reports outOfStockAlternativesCount honestly when matching items exist only out of stock', () => {
    const res = findStrictAlternatives(
      {
        brand_name: 'Crocin 500',
        salt: 'Paracetamol',
        strength: '500mg',
        form: 'tablet',
        release_type: 'ir',
        mrp: 24
      },
      [sampleInventory.find((i) => i.drug_code === 'JA-PCM-500-OOS')],
      [
        {
          drug_code: 'JA-PCM-500-OOS',
          generic_name: 'Paracetamol Tablets IP 500mg',
          salt_normalized: 'paracetamol',
          strength_normalized: '500mg',
          form_normalized: 'tablet',
          release_type: 'ir',
          mrp: 6
        }
      ]
    );
    assert.equal(res.alternatives.length, 0);
    assert.equal(res.outOfStockAlternativesCount, 1);
    assert.equal(res.reason, 'matching_alternatives_out_of_stock');
  });

  it('abstains when composition data is insufficient', () => {
    const res = findStrictAlternatives({ brand_name: 'Unknown Mystery Med', mrp: 100 }, sampleInventory, []);
    assert.equal(res.alternatives.length, 0);
    assert.equal(res.reason, 'insufficient_composition_data');
  });
});

describe('Generated pmbjp_catalog.json and CSV sync helpers', () => {
  it('loads data/pmbjp_catalog.json with honest source metadata and normalized fields', () => {
    assert.ok(fs.existsSync(CATALOG_PATH), 'data/pmbjp_catalog.json must exist');
    const raw = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    assert.ok(raw.metadata && typeof raw.metadata.source_counts === 'object');
    assert.equal(
      raw.metadata.source_counts.pmbjp_live +
        raw.metadata.source_counts.pmbjp_csv +
        raw.metadata.source_counts.govt_dataset_fallback,
      raw.products.length
    );
    assert.equal(raw.products.length, 90);
    const catalog = loadDefaultCatalog();
    assert.equal(catalog.length, 90);

    const shelcal = catalog.find((p) => p.drug_code === 'PMBJP-0801');
    assert.equal(shelcal.salt_normalized, 'calcium carbonate + cholecalciferol');
    const neurobion = catalog.find((p) => p.drug_code === 'PMBJP-0803');
    assert.equal(neurobion.salt_normalized, 'cyanocobalamin + pyridoxine + thiamine');
    const electral = catalog.find((p) => p.drug_code === 'PMBJP-0209');
    assert.equal(electral.salt_normalized, 'oral rehydration salts');
    const candidB = catalog.find((p) => p.drug_code === 'PMBJP-1002');
    assert.equal(candidB.strength_normalized, '0.025%w/w + 1%w/w');
  });

  it('parses official PMBJP CSV exports with quoted commas into structured source="PMBJP" rows', () => {
    const csv = [
      'Drug Code,Generic Name,Unit Size,MRP,Group Name',
      '101,"Amoxycillin 500mg and Potassium Clavulanate 125mg Tablets IP",10s,59.50,"Anti-Infective"',
      '102,"Metformin Hydrochloride Prolonged Release 500mg Tablets",10s,7.00,"Antidiabetic"'
    ].join('\n');
    const rows = parseCsv(csv);
    assert.equal(rows.length, 2);
    const p1 = parsePmbjpProduct(rows[0], 'PMBJP');
    assert.equal(p1.drug_code, '101');
    assert.equal(p1.salt_normalized, 'amoxicillin + clavulanic acid');
    assert.equal(p1.strength_normalized, '500mg/125mg');
    assert.equal(p1.form_normalized, 'tablet');
    assert.equal(p1.mrp, 59.5);
    assert.equal(p1.source, 'PMBJP');

    const p2 = parsePmbjpProduct(rows[1], 'PMBJP');
    assert.equal(p2.salt_normalized, 'metformin');
    assert.equal(p2.strength_normalized, '500mg');
    assert.equal(p2.release_type, 'er');
  });
});
