'use strict';

const TRACKED_FIELDS = ['name', 'salt', 'strength', 'dosage', 'duration'];

const PII_FIELD_NAMES = new Set([
  'user_email',
  'user_name',
  'user_phone',
  'user_id',
  'email',
  'phone',
  'mobile',
  'full_name',
  'patient_name',
  'patient_email',
  'patient_phone',
  'address',
  'delivery_address',
  'patient_address',
  'patient_lat',
  'patient_lng',
  'patient_pincode',
  'patient_location_text',
  'ip_hash',
  'user_agent'
]);

function normToken(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/\b(?:tab|tabs|tablet|tablets|cap|caps|capsule|capsules|syp|syrup|inj|injection|ip|bp|usp)\b\.?/gi, ' ')
    .replace(/[^a-z0-9+/.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normStrength(val) {
  const s = String(val || '').toLowerCase().replace(/\s+/g, '');
  if (!s) return '';
  return s
    .replace(/(\d+(?:\.\d+)?)g(?!m)/g, (_, num) => {
      const n = Number(num);
      return Number.isFinite(n) && n > 0 && n < 10 ? `${Math.round(n * 1000)}mg` : `${num}g`;
    })
    .replace(/milligrams?/g, 'mg')
    .replace(/micrograms?|μg/g, 'mcg');
}

function extractMedFields(med) {
  if (!med || typeof med !== 'object') {
    return { name: '', salt: '', strength: '', dosage: '', duration: '', form: '', status: '' };
  }
  return {
    name: String(med.name || med.brandName || med.brand_name || med.rawText || '').trim(),
    salt: String(med.salt || med.chemicalSalt || med.chemical_salt || med.genericSalt || med.generic_salt || '').trim(),
    strength: String(med.strength || '').trim(),
    dosage: String(med.dosage || med.dosageFrequency || med.dosage_frequency || '').trim(),
    duration: String(med.duration || '').trim(),
    form: String(med.form || med.form_normalized || '').trim(),
    status: String(med.status || '').trim().toUpperCase(),
    confidence:
      typeof med.confidence === 'number'
        ? med.confidence
        : typeof med.confidencePct === 'number'
          ? med.confidencePct
          : null,
    schedule_class: String(med.schedule_class || med.scheduleClass || '').trim().toUpperCase(),
    reason: String(med.reason || med.uncertaintyNote || '').trim()
  };
}

function compareField(field, aiVal, phVal) {
  if (field === 'strength') {
    return normStrength(aiVal) === normStrength(phVal);
  }
  if (field === 'salt') {
    const aParts = normToken(aiVal).split('+').map((p) => p.trim()).filter(Boolean).sort();
    const bParts = normToken(phVal).split('+').map((p) => p.trim()).filter(Boolean).sort();
    return aParts.join('+') === bParts.join('+');
  }
  return normToken(aiVal) === normToken(phVal);
}

/**
 * Strip any accidental PII before emitting learning-loop rows or prompt examples.
 */
function stripPiiDeep(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(stripPiiDeep);
  if (typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (PII_FIELD_NAMES.has(String(k).toLowerCase())) continue;
    out[k] = stripPiiDeep(v);
  }
  return out;
}

/**
 * Compare AI-predicted medicine rows against pharmacist-verified rows.
 * Computes per-field real accuracy (`name`, `salt`, `strength`, `dosage`, `duration`),
 * row-level diffs, exact-match flag, and overall `accuracyPct` (0-100).
 */
function diffPredictions(aiMeds = [], pharmacistMeds = []) {
  const aiList = Array.isArray(aiMeds) ? aiMeds.map(extractMedFields) : [];
  const phList = Array.isArray(pharmacistMeds) ? pharmacistMeds.map(extractMedFields) : [];

  const fieldStats = {};
  for (const field of TRACKED_FIELDS) {
    fieldStats[field] = { matched: 0, total: 0, accuracyPct: null };
  }

  const maxLen = Math.max(aiList.length, phList.length);
  const diffs = [];
  let matchedCells = 0;
  let totalCells = 0;
  let exactMatch = aiList.length === phList.length && phList.length > 0;

  for (let i = 0; i < maxLen; i += 1) {
    const ai = aiList[i] || extractMedFields(null);
    const ph = phList[i] || extractMedFields(null);
    const rowChanges = {};
    let rowExact = Boolean(aiList[i] && phList[i]);

    for (const field of TRACKED_FIELDS) {
      const aVal = ai[field];
      const pVal = ph[field];
      // Evaluate every field where pharmacist provided a value OR AI predicted one
      if (!aVal && !pVal) continue;
      fieldStats[field].total += 1;
      totalCells += 1;
      const isMatch = Boolean(aVal && pVal) && compareField(field, aVal, pVal);
      if (isMatch) {
        fieldStats[field].matched += 1;
        matchedCells += 1;
      } else {
        rowExact = false;
        rowChanges[field] = { ai: aVal, pharmacist: pVal };
      }
    }

    if (!rowExact) exactMatch = false;

    if (Object.keys(rowChanges).length > 0 || !aiList[i] || !phList[i]) {
      diffs.push({
        index: i,
        type: !aiList[i] ? 'missed_by_ai' : !phList[i] ? 'extra_by_ai' : 'corrected',
        aiName: ai.name,
        pharmacistName: ph.name,
        fields: rowChanges
      });
    }
  }

  for (const field of TRACKED_FIELDS) {
    const s = fieldStats[field];
    s.accuracyPct = s.total > 0 ? Math.round((s.matched / s.total) * 100) : null;
  }

  const accuracyPct = totalCells > 0 ? Math.round((matchedCells / totalCells) * 100) : 0;

  return {
    accuracyPct,
    exactMatch: Boolean(exactMatch),
    matchedCells,
    totalCells,
    aiCount: aiList.length,
    pharmacistCount: phList.length,
    fieldMetrics: fieldStats,
    diffs
  };
}

function mean(nums) {
  const valid = nums.filter((n) => typeof n === 'number' && Number.isFinite(n));
  if (!valid.length) return null;
  return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1));
}

function computeReadabilityFromAiMeds(aiMeds = []) {
  const list = Array.isArray(aiMeds) ? aiMeds : [];
  if (!list.length) return null;
  const readCount = list.filter((m) => {
    const st = String((m && m.status) || '').trim().toUpperCase();
    if (st === 'READ') return true;
    if (st === 'UNREADABLE') return false;
    // Legacy rows without explicit status count as read when name/salt present
    return Boolean(m && (m.name || m.brandName || m.genericSalt || m.chemicalSalt));
  }).length;
  return Math.round((readCount / list.length) * 100);
}

/**
 * Aggregate real pharmacist-vs-AI accuracy separately from avg AI confidence and avg readability.
 */
function computeAccuracySummary(feedbackRows = []) {
  const rows = Array.isArray(feedbackRows) ? feedbackRows : [];
  const fieldTotals = {};
  for (const f of TRACKED_FIELDS) {
    fieldTotals[f] = { matched: 0, total: 0 };
  }

  const realAccuracies = [];
  const aiConfidences = [];
  const readabilityValues = [];
  let exactMatches = 0;

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const predicted = Array.isArray(row.predicted_medicines) ? row.predicted_medicines : [];
    const confirmed = Array.isArray(row.confirmed_medicines) ? row.confirmed_medicines : [];
    const diff =
      row.field_metrics &&
      typeof row.field_metrics === 'object' &&
      Object.keys(row.field_metrics).length > 0 &&
      typeof row.accuracy_pct === 'number'
        ? {
            accuracyPct: Number(row.accuracy_pct),
            exactMatch: Boolean(row.is_exact_match),
            fieldMetrics: row.field_metrics
          }
        : diffPredictions(predicted, confirmed);

    realAccuracies.push(diff.accuracyPct);
    if (diff.exactMatch) exactMatches += 1;

    for (const f of TRACKED_FIELDS) {
      const m = diff.fieldMetrics && diff.fieldMetrics[f];
      if (m && typeof m.total === 'number' && m.total > 0) {
        fieldTotals[f].matched += Number(m.matched || 0);
        fieldTotals[f].total += Number(m.total || 0);
      }
    }

    // Extract average AI confidence strictly from predicted rows
    const confSamples = predicted
      .map((m) => {
        if (!m || typeof m !== 'object') return null;
        if (typeof m.confidence === 'number') return m.confidence;
        if (typeof m.confidencePct === 'number') return m.confidencePct;
        return null;
      })
      .filter((v) => v !== null && Number.isFinite(v));
    if (confSamples.length) {
      aiConfidences.push(confSamples.reduce((a, b) => a + b, 0) / confSamples.length);
    }

    // Extract readability strictly from predicted rows (separate from confidence & real accuracy)
    const readability =
      typeof row.readability_pct === 'number' && Number.isFinite(row.readability_pct)
        ? row.readability_pct
        : computeReadabilityFromAiMeds(predicted);
    if (readability !== null) {
      readabilityValues.push(readability);
    }
  }

  const fieldAccuracy = {};
  for (const f of TRACKED_FIELDS) {
    const s = fieldTotals[f];
    fieldAccuracy[f] = {
      matched: s.matched,
      total: s.total,
      accuracyPct: s.total > 0 ? Number(((s.matched / s.total) * 100).toFixed(1)) : null
    };
  }

  const sampleCount = rows.length;
  return {
    sampleCount,
    realAccuracyPct: mean(realAccuracies),
    exactMatchRatePct:
      sampleCount > 0 ? Number(((exactMatches / sampleCount) * 100).toFixed(1)) : null,
    exactMatchCount: exactMatches,
    fieldAccuracy,
    avgAiConfidencePct: mean(aiConfidences),
    avgReadabilityPct: mean(readabilityValues),
    note: 'Real Accuracy (AI vs Pharmacist) is computed strictly from pharmacist-verified corrections and is reported separately from AI self-confidence and image readability.'
  };
}

/**
 * Build up to `limit` de-identified few-shot correction examples for LLM prompts.
 * Zero PII is ever included.
 */
function buildFewShotExamples(feedbackRows = [], limit = 5) {
  const rows = Array.isArray(feedbackRows) ? feedbackRows : [];
  const cap = Math.max(0, Math.min(Number(limit) || 5, 10));
  const examples = [];

  for (const row of rows) {
    if (examples.length >= cap) break;
    if (!row || typeof row !== 'object') continue;
    const aiMeds = Array.isArray(row.predicted_medicines) ? row.predicted_medicines : [];
    const phMeds = Array.isArray(row.confirmed_medicines) ? row.confirmed_medicines : [];
    if (!phMeds.length) continue;

    const cleanAi = aiMeds.slice(0, 6).map((m) => {
      const f = extractMedFields(m);
      return {
        name: f.name,
        salt: f.salt,
        strength: f.strength,
        form: f.form,
        dosage: f.dosage,
        duration: f.duration,
        status: f.status || 'READ'
      };
    });

    const cleanPh = phMeds.slice(0, 6).map((m) => {
      const f = extractMedFields(m);
      return {
        name: f.name,
        salt: f.salt,
        strength: f.strength,
        form: f.form,
        dosage: f.dosage,
        duration: f.duration,
        status: f.status || 'CONFIRMED'
      };
    });

    const diff = diffPredictions(cleanAi, cleanPh);
    examples.push({
      id: `ex-${examples.length + 1}`,
      aiDraft: cleanAi,
      pharmacistVerified: cleanPh,
      correctedFields: diff.diffs.map((d) => ({
        type: d.type,
        aiName: d.aiName,
        pharmacistName: d.pharmacistName,
        fields: d.fields
      }))
    });
  }

  return examples;
}

/**
 * Extract normalized OCR-typo / brand -> verified drug/salt alias mappings
 * for `lib/medicine-matcher.js`.
 */
function buildAliasList(feedbackRows = []) {
  const rows = Array.isArray(feedbackRows) ? feedbackRows : [];
  const seen = new Set();
  const aliases = [];

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const aiMeds = Array.isArray(row.predicted_medicines) ? row.predicted_medicines : [];
    const phMeds = Array.isArray(row.confirmed_medicines) ? row.confirmed_medicines : [];

    for (let i = 0; i < phMeds.length; i += 1) {
      const ph = extractMedFields(phMeds[i]);
      const ai = extractMedFields(aiMeds[i]);
      const rawSalt = ph.salt;
      const rawBrand = ph.name;
      const confirmedObj = phMeds[i] || {};
      const drugCode =
        confirmedObj.matched_drug_code ||
        confirmedObj.drug_code ||
        confirmedObj.catalogCode ||
        confirmedObj.pmbjp_code ||
        null;

      const candidateKeys = [ai.name, rawBrand]
        .map((s) => normToken(s))
        .filter((s) => s.length >= 2);

      for (const aliasKey of candidateKeys) {
        if (!rawSalt && !rawBrand) continue;
        const dedupKey = `${aliasKey}=>${normToken(rawSalt || rawBrand)}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        aliases.push({
          alias: aliasKey,
          raw: ai.name || rawBrand,
          brandName: rawBrand,
          verifiedSalt: rawSalt,
          salt: rawSalt,
          strength: ph.strength,
          form: ph.form,
          drugCode,
          source: 'pharmacist_verified_feedback'
        });
      }
    }
  }

  return aliases;
}

function csvEscape(val) {
  const str = val === null || val === undefined ? '' : String(val);
  // Prevent CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Export de-identified AI-vs-pharmacist correction dataset as JSONL or CSV.
 * Guarantees ZERO patient name, email, phone, address, or user identifiers.
 */
function exportDeidentifiedDataset(feedbackRows = [], format = 'jsonl') {
  const fmt = String(format || 'jsonl').trim().toLowerCase() === 'csv' ? 'csv' : 'jsonl';
  const rows = Array.isArray(feedbackRows) ? feedbackRows : [];

  const records = rows.map((row, idx) => {
    const cleanAi = stripPiiDeep(
      (Array.isArray(row.predicted_medicines) ? row.predicted_medicines : []).map((m) =>
        extractMedFields(m)
      )
    );
    const cleanPh = stripPiiDeep(
      (Array.isArray(row.confirmed_medicines) ? row.confirmed_medicines : []).map((m) =>
        extractMedFields(m)
      )
    );
    const diff = diffPredictions(cleanAi, cleanPh);
    return {
      record_id: `fb-${idx + 1}`,
      created_at: row.created_at || null,
      model_version: row.model_version || '',
      deidentified: true,
      exact_match: diff.exactMatch,
      accuracy_pct: diff.accuracyPct,
      field_metrics: diff.fieldMetrics,
      field_diffs: diff.diffs,
      ai_prediction: cleanAi,
      pharmacist_correction: cleanPh
    };
  });

  if (fmt === 'csv') {
    const headers = [
      'record_id',
      'created_at',
      'model_version',
      'exact_match',
      'accuracy_pct',
      'ai_prediction_json',
      'pharmacist_correction_json',
      'field_diffs_json'
    ];
    const lines = [headers.join(',')];
    for (const r of records) {
      lines.push(
        [
          csvEscape(r.record_id),
          csvEscape(r.created_at || ''),
          csvEscape(r.model_version),
          csvEscape(r.exact_match),
          csvEscape(r.accuracy_pct),
          csvEscape(JSON.stringify(r.ai_prediction)),
          csvEscape(JSON.stringify(r.pharmacist_correction)),
          csvEscape(JSON.stringify(r.field_diffs))
        ].join(',')
      );
    }
    return {
      format: 'csv',
      contentType: 'text/csv; charset=utf-8',
      filename: 'arogyamitra-deidentified-rx-dataset.csv',
      count: records.length,
      body: lines.join('\n')
    };
  }

  return {
    format: 'jsonl',
    contentType: 'application/x-ndjson; charset=utf-8',
    filename: 'arogyamitra-deidentified-rx-dataset.jsonl',
    count: records.length,
    body: records.map((r) => JSON.stringify(r)).join('\n')
  };
}

module.exports = {
  TRACKED_FIELDS,
  PII_FIELD_NAMES,
  diffPredictions,
  computeAccuracySummary,
  computeReadabilityFromAiMeds,
  buildFewShotExamples,
  buildAliasList,
  exportDeidentifiedDataset,
  stripPiiDeep
};
