'use strict';

const fs = require('node:fs');
const path = require('node:path');

let cachedDataset = null;

function loadDataset() {
  if (cachedDataset) return cachedDataset;
  const primaryPath = path.join(__dirname, '..', 'data', 'govt_medicines_dataset.json');
  const fallbackPath = path.join(__dirname, '..', 'medicines_data.json');

  let raw = null;
  if (fs.existsSync(primaryPath)) {
    raw = JSON.parse(fs.readFileSync(primaryPath, 'utf8'));
  } else if (fs.existsSync(fallbackPath)) {
    raw = JSON.parse(fs.readFileSync(fallbackPath, 'utf8'));
  }

  const medicines = Array.isArray(raw) ? raw : Array.isArray(raw && raw.medicines) ? raw.medicines : [];
  const metadata =
    raw && !Array.isArray(raw) && raw.metadata
      ? raw.metadata
      : {
          name: 'ArogyaMitra Official Indian Government Medicine & Salt Dataset',
          sources: ['PMBJP', 'NLEM-2022', 'CDSCO'],
          version: '2026.1',
          total_medicines: medicines.length
        };

  cachedDataset = { metadata, medicines };
  return cachedDataset;
}

function getAllMedicines() {
  return loadDataset().medicines;
}

function getDatasetMetadata() {
  return loadDataset().metadata;
}

function getMedicineById(idOrCode) {
  const meds = getAllMedicines();
  if (idOrCode === undefined || idOrCode === null) return null;
  const str = String(idOrCode).trim();
  const num = Number(str);
  return (
    meds.find(
      (m) =>
        (Number.isFinite(num) && m.id === num) ||
        String(m.catalog_code || '').toLowerCase() === str.toLowerCase() ||
        String(m.pmbjp_code || '').toLowerCase() === str.toLowerCase()
    ) || null
  );
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(str) {
  return normalizeText(str)
    .split(' ')
    .filter((t) => t.length >= 2);
}

function levenshtein(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  const len1 = s1.length;
  const len2 = s2.length;
  if (!len1) return len2;
  if (!len2) return len1;
  const prev = new Array(len2 + 1);
  const curr = new Array(len2 + 1);
  for (let j = 0; j <= len2; j++) prev[j] = j;
  for (let i = 1; i <= len1; i++) {
    curr[0] = i;
    for (let j = 1; j <= len2; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= len2; j++) prev[j] = curr[j];
  }
  return prev[len2];
}

function stringSimilarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const minLen = Math.min(na.length, nb.length);
    const maxLen = Math.max(na.length, nb.length);
    return 0.8 + 0.18 * (minLen / maxLen);
  }
  const dist = levenshtein(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  const charSim = Math.max(0, 1 - dist / maxLen);

  const tokA = new Set(tokenize(na));
  const tokB = new Set(tokenize(nb));
  if (tokA.size === 0 || tokB.size === 0) return charSim;
  let overlap = 0;
  for (const t of tokA) {
    if (tokB.has(t)) overlap += 1;
  }
  const jaccard = overlap / Math.max(tokA.size, tokB.size);
  return Math.max(charSim, jaccard * 0.95);
}

function confidenceLevelFromPct(pct) {
  if (pct >= 85) return 'high';
  if (pct >= 65) return 'medium';
  return 'low';
}

function scoreMedicineMatch(query, med) {
  const normQuery = normalizeText(query);
  if (!normQuery) return { score: 0, matchType: 'none' };

  const candidates = [
    { val: med.brand_name, weight: 1.0, type: 'brand_exact' },
    ...(Array.isArray(med.aliases) ? med.aliases.map((a) => ({ val: a, weight: 0.96, type: 'alias' })) : []),
    { val: med.chemical_salt, weight: 0.95, type: 'salt' },
    { val: med.generic_salt_name, weight: 0.93, type: 'generic_salt' },
    { val: med.pmbjp_code, weight: 1.0, type: 'pmbjp_code' },
    { val: med.catalog_code, weight: 1.0, type: 'catalog_code' }
  ];

  let bestScore = 0;
  let bestType = 'fuzzy';

  for (const cand of candidates) {
    if (!cand.val) continue;
    const sim = stringSimilarity(normQuery, cand.val) * cand.weight;
    if (sim > bestScore) {
      bestScore = sim;
      bestType = cand.type;
    }
  }

  // Token overlap across brand + salt
  const qTokens = tokenize(normQuery);
  const medHay = normalizeText(
    `${med.brand_name} ${(med.aliases || []).join(' ')} ${med.chemical_salt} ${med.strength}`
  );
  if (qTokens.length > 0) {
    let hits = 0;
    for (const qt of qTokens) {
      if (medHay.includes(qt)) hits += 1;
    }
    const tokenRatio = hits / qTokens.length;
    if (tokenRatio > bestScore * 0.95) {
      bestScore = Math.max(bestScore, tokenRatio * 0.92);
      if (hits === qTokens.length) bestType = 'token_match';
    }
  }

  // Strength match bonus/adjustment
  const normStrength = normalizeText(med.strength);
  if (normStrength) {
    const strengthNums = normStrength.match(/\d+/g) || [];
    const qNums = normQuery.match(/\d+/g) || [];
    if (strengthNums.length > 0 && qNums.length > 0) {
      const matchedNum = strengthNums.some((n) => qNums.includes(n));
      if (matchedNum) {
        bestScore = Math.min(1, bestScore + 0.05);
      } else {
        bestScore = Math.max(0, bestScore - 0.12);
      }
    }
  }

  return { score: bestScore, matchType: bestType };
}

function matchMedicine(rawQuery, options = {}) {
  const meds = getAllMedicines();
  const feedbackEntries = Array.isArray(options.feedbackEntries) ? options.feedbackEntries : [];
  const normQuery = normalizeText(rawQuery);
  if (!normQuery) {
    return {
      matched: null,
      confidencePct: 0,
      confidenceLevel: 'low',
      matchType: 'none',
      feedbackBoosted: false
    };
  }

  // Check store-confirmed feedback first (per-medicine matching; never collapse multi-medicine feedback)
  let bestFeedbackTarget = null;
  const resolveConfirmedMed = (cm) => {
    if (!cm || typeof cm !== 'object') return null;
    const cmName = normalizeText(cm.brandName || cm.brand_name || cm.name || '');
    const cmSalt = normalizeText(cm.chemicalSalt || cm.chemical_salt || cm.salt || '');
    return (
      (cm.catalogId ? getMedicineById(cm.catalogId) : null) ||
      meds.find(
        (m) =>
          (cmName && normalizeText(m.brand_name) === cmName) ||
          (cmSalt && normalizeText(m.chemical_salt) === cmSalt)
      ) ||
      null
    );
  };

  for (const fb of feedbackEntries) {
    const confirmedList = Array.isArray(fb.confirmed_medicines) ? fb.confirmed_medicines : [];
    const predictedList = Array.isArray(fb.predicted_medicines) ? fb.predicted_medicines : [];

    // 1. Direct match against each confirmed medicine (pick highest-scoring match)
    for (const cm of confirmedList) {
      const cmName = normalizeText(cm.brandName || cm.brand_name || cm.name || '');
      const cmSalt = normalizeText(cm.chemicalSalt || cm.chemical_salt || cm.salt || '');
      const nameSim = cmName
        ? cmName === normQuery
          ? 1.0
          : stringSimilarity(normQuery, cmName)
        : 0;
      const saltSim = cmSalt
        ? cmSalt === normQuery
          ? 0.98
          : stringSimilarity(normQuery, cmSalt)
        : 0;
      const score = Math.max(nameSim, saltSim);
      if (score >= 0.72) {
        const med = resolveConfirmedMed(cm);
        if (med && (!bestFeedbackTarget || score > bestFeedbackTarget.score)) {
          bestFeedbackTarget = { med, confirmed: cm, score };
        }
      }
    }

    // 2. Positional mapping: predicted_medicines[idx] -> confirmed_medicines[idx]
    for (let idx = 0; idx < predictedList.length; idx++) {
      if (idx >= confirmedList.length || !confirmedList[idx]) continue;
      const pred = predictedList[idx];
      const predName = normalizeText(
        typeof pred === 'string'
          ? pred
          : pred.brand_name || pred.brandName || pred.name || pred.raw_name || pred.rawText || ''
      );
      const predSalt = normalizeText(
        typeof pred === 'object' && pred
          ? pred.chemical_salt || pred.chemicalSalt || pred.salt || ''
          : ''
      );
      const pNameSim = predName
        ? predName === normQuery
          ? 0.97
          : stringSimilarity(normQuery, predName) * 0.95
        : 0;
      const pSaltSim = predSalt
        ? predSalt === normQuery
          ? 0.95
          : stringSimilarity(normQuery, predSalt) * 0.93
        : 0;
      const pScore = Math.max(pNameSim, pSaltSim);
      if (pScore >= 0.72) {
        const med = resolveConfirmedMed(confirmedList[idx]);
        if (med && (!bestFeedbackTarget || pScore > bestFeedbackTarget.score)) {
          bestFeedbackTarget = { med, confirmed: confirmedList[idx], score: pScore };
        }
      }
    }

    // 3. Single-medicine raw_tokens alias fallback only when confirmedList has exactly 1 medicine
    if (!bestFeedbackTarget && confirmedList.length === 1) {
      const rawHay = normalizeText(fb.raw_tokens || '');
      const matchInRaw = rawHay && (rawHay.includes(normQuery) || normQuery.includes(rawHay));
      if (matchInRaw) {
        const med = resolveConfirmedMed(confirmedList[0]);
        if (med) {
          bestFeedbackTarget = { med, confirmed: confirmedList[0], score: 0.72 };
        }
      }
    }
  }

  if (bestFeedbackTarget) {
    return {
      matched: bestFeedbackTarget.med,
      confidencePct: 98,
      confidenceLevel: 'high',
      matchType: 'store_feedback_confirmed',
      feedbackBoosted: true
    };
  }

  let bestMed = null;
  let best = { score: 0, matchType: 'none' };

  for (const med of meds) {
    const res = scoreMedicineMatch(normQuery, med);
    if (res.score > best.score) {
      best = res;
      bestMed = med;
    }
  }

  const pct = Math.min(99, Math.max(0, Math.round(best.score * 100)));
  if (!bestMed || pct < 38) {
    return {
      matched: null,
      confidencePct: pct,
      confidenceLevel: 'low',
      matchType: 'unmatched',
      feedbackBoosted: false
    };
  }

  return {
    matched: bestMed,
    confidencePct: pct,
    confidenceLevel: confidenceLevelFromPct(pct),
    matchType: best.matchType,
    feedbackBoosted: false
  };
}

function searchMedicines(query, options = {}) {
  const meds = getAllMedicines();
  const category = options.category ? String(options.category).trim().toLowerCase() : 'all';
  const limit = Number(options.limit || 90);
  const normQ = normalizeText(query);

  let filtered =
    category && category !== 'all'
      ? meds.filter((m) => String(m.category || '').toLowerCase() === category)
      : meds;

  if (!normQ) {
    return filtered.slice(0, limit);
  }

  return filtered
    .map((m) => {
      const scored = scoreMedicineMatch(normQ, m);
      const purposeHay = normalizeText(
        `${m.disease_purpose_en} ${m.disease_purpose_hi} ${(m.indications || []).join(' ')} ${m.therapeutic_class}`
      );
      const purposeBonus = purposeHay.includes(normQ) ? 0.65 : 0;
      return {
        med: m,
        score: Math.max(scored.score, purposeBonus)
      };
    })
    .filter((entry) => entry.score >= 0.35)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.med);
}

const CONDITION_KEYWORD_MAP = [
  { keywords: ['stomach pain', 'abdominal', 'cramp', 'spasm', 'pet dard', 'marod'], tags: ['stomach_pain', 'abdominal_cramps', 'spasm', 'acidity', 'gastritis'] },
  { keywords: ['acidity', 'acid', 'heartburn', 'gas', 'reflux', 'gerd', 'gastritis', 'jalan', 'bloating'], tags: ['acidity', 'gerd', 'heartburn', 'gastritis', 'bloating', 'indigestion'] },
  { keywords: ['vomit', 'nausea', 'ulti', 'matli'], tags: ['nausea', 'vomiting', 'dehydration'] },
  { keywords: ['diarrhea', 'loose motion', 'dysentery', 'dast'], tags: ['diarrhea', 'dehydration', 'amoebiasis', 'gastroenteritis'] },
  { keywords: ['fever', 'bukhar', 'pyrexia', 'temperature', 'viral'], tags: ['fever', 'viral_fever', 'headache', 'body_pain'] },
  { keywords: ['headache', 'migraine', 'sir dard'], tags: ['headache', 'body_pain', 'fever'] },
  { keywords: ['body pain', 'joint pain', 'muscle', 'back pain', 'toothache', 'dard', 'swelling'], tags: ['body_pain', 'joint_pain', 'muscle_pain', 'back_pain', 'toothache', 'inflammation'] },
  { keywords: ['cough', 'khansi', 'cold', 'jukam', 'sore throat', 'sneezing', 'allergy', 'asthma', 'wheezing'], tags: ['cough', 'wet_cough', 'cold', 'allergy', 'allergic_rhinitis', 'sneezing', 'asthma', 'wheezing'] },
  { keywords: ['diabetes', 'sugar', 'glucose', 'hba1c'], tags: ['diabetes', 'blood_sugar', 'postprandial_sugar'] },
  { keywords: ['bp', 'blood pressure', 'hypertension'], tags: ['hypertension', 'high_bp'] },
  { keywords: ['heart', 'cholesterol', 'cardiac', 'lipid', 'angina'], tags: ['cardiac', 'cholesterol', 'dyslipidemia', 'antiplatelet', 'heart_protection'] },
  { keywords: ['uti', 'urine', 'typhoid', 'bacterial', 'infection'], tags: ['uti', 'urinary_infection', 'typhoid', 'bacterial_infection', 'throat_infection'] },
  { keywords: ['thyroid', 'tsh', 'hypothyroid'], tags: ['hypothyroidism', 'thyroid'] },
  { keywords: ['anemia', 'hemoglobin', 'weakness', 'vitamin', 'calcium', 'fatigue'], tags: ['anemia', 'iron_deficiency', 'vitamin_deficiency', 'vitamin_d_deficiency', 'vitamin_b12_deficiency', 'calcium_deficiency', 'weakness'] },
  { keywords: ['skin', 'rash', 'itching', 'fungal', 'eczema', 'khujli'], tags: ['skin_allergy', 'itching', 'fungal_infection', 'eczema', 'urticaria'] }
];

function predictByCondition(conditionText, options = {}) {
  const limit = Number(options.limit || 5);
  const meds = getAllMedicines();
  const norm = normalizeText(conditionText);
  if (!norm) return [];

  const targetTags = new Set();
  for (const mapping of CONDITION_KEYWORD_MAP) {
    if (mapping.keywords.some((kw) => norm.includes(kw))) {
      for (const tag of mapping.tags) targetTags.add(tag);
    }
  }
  const tokens = tokenize(norm);
  for (const tok of tokens) targetTags.add(tok);

  const scored = meds
    .map((m) => {
      const indications = Array.isArray(m.indications) ? m.indications.map((i) => i.toLowerCase()) : [];
      const purpose = normalizeText(`${m.disease_purpose_en} ${m.therapeutic_class} ${m.category}`);
      let tagHits = 0;
      for (const tag of targetTags) {
        if (indications.includes(tag) || indications.some((ind) => ind.includes(tag))) {
          tagHits += 2;
        } else if (purpose.includes(tag.replace(/_/g, ' '))) {
          tagHits += 1;
        }
      }
      if (tagHits === 0) return null;
      const matchScorePct = Math.min(96, 62 + tagHits * 9);
      return {
        id: m.id,
        catalog_code: m.catalog_code,
        pmbjp_code: m.pmbjp_code,
        source_registry: m.source_registry,
        brand_name: m.brand_name,
        chemical_salt: m.chemical_salt,
        strength: m.strength,
        category: m.category,
        therapeutic_class: m.therapeutic_class,
        jan_aushadhi_rate: m.jan_aushadhi_rate,
        branded_mrp: m.branded_mrp,
        rx_required: m.rx_required,
        matchScorePct,
        reason: m.disease_purpose_en
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.matchScorePct - a.matchScorePct || a.jan_aushadhi_rate - b.jan_aushadhi_rate);

  return scored.slice(0, limit);
}

function getDatasetStats() {
  const meds = getAllMedicines();
  const registries = {};
  const categories = {};
  const therapeuticClasses = new Set();

  for (const m of meds) {
    const reg = m.source_registry || 'PMBJP';
    registries[reg] = (registries[reg] || 0) + 1;
    const cat = m.category || 'general';
    categories[cat] = (categories[cat] || 0) + 1;
    if (m.therapeutic_class) therapeuticClasses.add(m.therapeutic_class);
  }

  return {
    totalMedicines: meds.length,
    therapeuticClassCount: therapeuticClasses.size,
    therapeuticClasses: [...therapeuticClasses],
    registries,
    categories
  };
}

module.exports = {
  loadDataset,
  getAllMedicines,
  getDatasetMetadata,
  getMedicineById,
  normalizeText,
  stringSimilarity,
  confidenceLevelFromPct,
  matchMedicine,
  searchMedicines,
  predictByCondition,
  getDatasetStats
};
