'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DOCTOR_CONSULT_NOTE =
  'Consult your doctor before switching or substituting any prescribed medicine.';
const DOCTOR_CONSULT_NOTE_HI =
  'किसी भी निर्धारित दवा को बदलने या विकल्प लेने से पहले अपने डॉक्टर से सलाह लें।';

const CANONICAL_FORMS = new Set([
  'tablet',
  'capsule',
  'syrup',
  'suspension',
  'injection',
  'drops',
  'cream',
  'ointment',
  'gel',
  'inhaler',
  'powder',
  'sachet',
  'other'
]);

const DEFAULT_MATCH_THRESHOLD = 0.8;
const SHORT_STRING_MATCH_THRESHOLD = 0.88;

const DEFAULT_CATALOG_PATH = path.join(__dirname, '..', 'data', 'pmbjp_catalog.json');
const FALLBACK_GOVT_PATH = path.join(__dirname, '..', 'data', 'govt_medicines_dataset.json');

let cachedDefaultCatalog = null;

// Safe orthographic & unambiguous synonym canonicalization.
// Intentionally preserves clinically distinct salts/esters (e.g., sodium vs potassium,
// succinate vs tartrate, dinitrate vs mononitrate, carbonate vs citrate, valerate vs propionate).
const SALT_SYNONYMS = [
  [/\bacetaminophen\b/g, 'paracetamol'],
  [/\bacetylsalicylic\s+acid\b/g, 'aspirin'],
  [/\bamoxycillin\b/g, 'amoxicillin'],
  [/\bpotassium\s+clavulanate\b/g, 'clavulanic acid'],
  [/\bclavulanate\s+potassium\b/g, 'clavulanic acid'],
  [/\bclavulanate\b/g, 'clavulanic acid'],
  [/\bcolecalciferol\b/g, 'cholecalciferol'],
  [/\bvitamin\s*d\s*3\b/g, 'cholecalciferol'],
  [/\bvitamin\s*e\b/g, 'tocopheryl acetate'],
  [/\bvitamin\s*c\b/g, 'ascorbic acid'],
  [/\bvitamin\s*b\s*12\b/g, 'cyanocobalamin'],
  [/\bb\s*12\b/g, 'cyanocobalamin'],
  [/\bvitamin\s*b\s*6\b/g, 'pyridoxine'],
  [/\bb\s*6\b/g, 'pyridoxine'],
  [/\bvitamin\s*b\s*1\b/g, 'thiamine'],
  [/\bb\s*1\b/g, 'thiamine'],
  [/\btorsemide\b/g, 'torasemide'],
  [/\bbeclomethasone\b/g, 'beclometasone'],
  [/\bfrusemide\b/g, 'furosemide'],
  [/\balbuterol\b/g, 'salbutamol'],
  [/\bguaifenesin\b/g, 'guaiphenesin'],
  [/\blevothyroxine\b/g, 'thyroxine'],
  [/\bdicycloverine\b/g, 'dicyclomine'],
  [/\bbesylate\b/g, 'besylate'],
  [/\bbesilate\b/g, 'besylate'],
  [/\bsulphate\b/g, 'sulfate'],
  [/\bbisulphate\b/g, 'bisulfate'],
  [/\baluminium\b/g, 'aluminum'],
  [/\bchlorthalidone\b/g, 'chlortalidone']
];

const FORM_NOISE_REGEX =
  /\b(?:film[\s-]*coated|sugar[\s-]*coated|enteric[\s-]*coated|gastro[\s-]*resistant|dispersible|mouth[\s-]*dissolving|chewable|effervescent|sustained[\s-]*release|extended[\s-]*release|controlled[\s-]*release|modified[\s-]*release|delayed[\s-]*release|prolonged[\s-]*release|oral\s+suspension|dry\s+syrup|nasal\s+drops?|eye\/ear\s+drops?|eye\s+drops?|ear\s+drops?|weekly[\s_]*capsule|softgel|hard\s+gelatin|tablets?|tabs?|capsules?|caps?|syrups?|suspensions?|susp|solutions?|injections?|inj|drops?|creams?|ointments?|oint|gels?|inhalers?|powders?|sachets?|lozenges?|spray|vial|ampoule|infusion|tube|bottle|strip|oral|ip|bp|usp|nf|ph\.?\s*eur\.?|eq\.?\s*to|equivalent\s+to|formula|who|sr|er|xr|cr|mr|dr|xl|la|pr|dt|mdt|odt|ds|ir)\b/gi;

const RELEASE_PATTERNS = [
  { type: 'xr', regex: /\b(?:xr)\b/i },
  { type: 'er', regex: /\b(?:er|extended[\s-]*release|prolonged[\s-]*release)\b/i },
  { type: 'sr', regex: /\b(?:sr|sustained[\s-]*release|slow[\s-]*release)\b/i },
  { type: 'cr', regex: /\b(?:cr|controlled[\s-]*release)\b/i },
  { type: 'mr', regex: /\b(?:mr|modified[\s-]*release)\b/i },
  { type: 'dr', regex: /\b(?:dr|delayed[\s-]*release|gastro[\s-]*resistant|enteric[\s-]*coated)\b/i }
];

// Volume / actuation / dose denominators indicate concentration (e.g. 250mg/5ml), NOT FDC strength pair
const CONCENTRATION_DENOM_UNITS = new Set([
  'ml',
  'l',
  'puff',
  'actuation',
  'actuations',
  'drop',
  'drops',
  'spray',
  'dose',
  'vial',
  'ampoule',
  'sachet',
  'hr',
  'hour'
]);

const STRENGTH_TOKEN_RE =
  /\d[\d,]*(?:\.\d+)?\s*(?:\/\s*\d[\d,]*(?:\.\d+)?\s*)*(?:%\s*w\/[vw]|%|mcg|µg|μg|ug|mg|gm|g|iu|meq|mmol|units?)(?:\s*\/\s*\d*(?:\.\d+)?\s*(?:ml|l|puff|actuations?|drops?|spray|dose|vial|ampoule|sachet|hr|hour|g|w\/[vw]))?/gi;

const PACK_ONLY_RE =
  /^\s*(?:\d+(?:\.\d+)?\s*(?:ml|l|g|gm)\s+(?:syrup|suspension|solution|tube|bottle|jar|cream|ointment|gel|sachet|powder|pack|strip)|(?:capsule|tablet|syrup|multi[\s-]*vitamin\s+tablet|solution|tube|pack|sachet))\s*$/i;

function safeStr(value) {
  return value === undefined || value === null ? '' : String(value);
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function normalizeSearchText(raw) {
  return safeStr(raw)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.\s+/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeAlphaNum(raw) {
  return safeStr(raw)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractReleaseType(raw) {
  const text = safeStr(raw).replace(/\./g, ' ').replace(/-/g, ' ');
  if (!text.trim()) return 'ir';
  // Prefer explicit suffix acronyms first (XR/ER/SR/CR/MR/DR), then descriptive phrases
  for (const { type, regex } of RELEASE_PATTERNS) {
    if (regex.test(text)) return type;
  }
  return 'ir';
}

function normalizeForm(raw) {
  const text = safeStr(raw)
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 'other';

  // Specific multi-word matches first
  if (/\b(?:eye\/ear|eye|ear|nasal|ophthalmic|otic|oral)\s+drops?\b/.test(text) || /\bdrops?\b/.test(text)) {
    return 'drops';
  }
  if (/\b(?:oral\s+suspension|dry\s+syrup|suspensions?|susp)\b/.test(text)) {
    return 'suspension';
  }
  if (/\b(?:syrups?|syr|elixirs?|linctus|oral\s+solution|lactulose\s+solution|solution)\b/.test(text)) {
    return 'syrup';
  }
  if (/\b(?:ointments?|oint)\b/.test(text)) {
    return 'ointment';
  }
  if (/\bgels?\b/.test(text)) {
    return 'gel';
  }
  if (/\b(?:creams?|crm)\b/.test(text)) {
    return 'cream';
  }
  if (/\b(?:inhalers?|inh|mdi|dpi|rotacaps?|respules?|nebuli[sz]er|puff)\b/.test(text)) {
    return 'inhaler';
  }
  if (/\b(?:injections?|inj|infusions?|ampoules?|vials?|parenteral)\b/.test(text)) {
    return 'injection';
  }
  if (/\b(?:sachets?|sach)\b/.test(text)) {
    return 'sachet';
  }
  if (/\b(?:powders?|pwd|granules?)\b/.test(text)) {
    return 'powder';
  }
  if (/\b(?:weekly\s+capsule|softgels?|veg\s+caps?|capsules?|caps?)\b/.test(text)) {
    return 'capsule';
  }
  if (/\b(?:tablets?|tabs?|dispersible|chewable|effervescent|lozenges?|dt|mdt|odt)\b/.test(text)) {
    return 'tablet';
  }
  if (CANONICAL_FORMS.has(text)) return text;
  return 'other';
}

function formatCleanNumber(num) {
  if (!Number.isFinite(num)) return '';
  const rounded = Math.round(num * 10000) / 10000;
  return String(rounded).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

function normalizeUnit(unitRaw) {
  const u = safeStr(unitRaw).toLowerCase().replace(/\s+/g, '');
  if (!u) return '';
  if (u === 'gm' || u === 'gram' || u === 'grams') return 'g';
  if (u === 'ug' || u === 'µg' || u === 'μg' || u === 'mcg') return 'mcg';
  if (u === 'unit' || u === 'units' || u === 'iu') return 'iu';
  if (u === '%w/v' || u === '%w/w' || u === '%') return u;
  return u;
}

function normalizeSingleStrengthValue(numStr, unitRaw) {
  const num = Number(String(numStr).replace(/,/g, ''));
  let unit = normalizeUnit(unitRaw);
  if (!Number.isFinite(num)) return '';

  // Convert gram doses < 10g to mg so 0.5g === 500mg, 1g === 1000mg, 1.2g === 1200mg
  // while leaving bulk sachet weights like 21.8g ORS readable as 21.8g.
  if (unit === 'g' && num > 0 && num < 10) {
    return `${formatCleanNumber(num * 1000)}mg`;
  }
  // Convert >= 1000mcg to mg when exact (e.g., 1000mcg -> 1mg)
  if (unit === 'mcg' && num >= 1000 && num % 1000 === 0) {
    return `${formatCleanNumber(num / 1000)}mg`;
  }
  return `${formatCleanNumber(num)}${unit}`;
}

function normalizeStrengthToken(token) {
  const raw = safeStr(token)
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/\b(?:sr|er|xr|cr|mr|dr|xl|la|pr|ir|ip|bp|usp)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return '';

  // Percentage w/v or w/w e.g. "0.1% w/v", "1% w/w", "0.5%"
  const pctMatch = raw.match(/^(\d+(?:\.\d+)?)\s*(%\s*w\/[vw]|%)$/i);
  if (pctMatch) {
    return `${formatCleanNumber(Number(pctMatch[1]))}${normalizeUnit(pctMatch[2])}`;
  }

  // Shorthand FDC ratio with trailing unit: "40/12.5 mg", "500/125mg", "250/50 mcg"
  const fdcRatioMatch = raw.match(
    /^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)+)\s*(mcg|µg|μg|ug|mg|gm|g|iu|%|meq|mmol)$/i
  );
  if (fdcRatioMatch) {
    const nums = fdcRatioMatch[1].split('/').map((n) => n.trim());
    const unit = normalizeUnit(fdcRatioMatch[2]);
    return nums.map((n) => normalizeSingleStrengthValue(n, unit)).join('/');
  }

  // Concentration: "250mg/5ml", "10g/15ml", "100mcg/puff", "50mg/ml"
  const concMatch = raw.match(
    /^(\d+(?:\.\d+)?)\s*(mcg|µg|μg|ug|mg|gm|g|iu|meq|mmol)\s*\/\s*(\d+(?:\.\d+)?)?\s*([a-z]+)$/i
  );
  if (concMatch) {
    const denomNum = concMatch[3] ? formatCleanNumber(Number(concMatch[3])) : '';
    const denomUnit = normalizeUnit(concMatch[4]);
    if (CONCENTRATION_DENOM_UNITS.has(denomUnit) || denomUnit === 'ml') {
      const numVal = Number(concMatch[1]);
      const numUnit = normalizeUnit(concMatch[2]);
      const normNum =
        numUnit === 'g' && numVal > 0 && numVal < 1
          ? normalizeSingleStrengthValue(concMatch[1], numUnit)
          : `${formatCleanNumber(numVal)}${numUnit}`;
      return `${normNum}/${denomNum}${denomUnit}`;
    }
    return `${normalizeSingleStrengthValue(concMatch[1], concMatch[2])}/${normalizeSingleStrengthValue(concMatch[3] || '1', concMatch[4])}`;
  }

  // Single mass/unit: "500 mg", "0.5 g", "60000 iu", "50 mcg"
  const singleMatch = raw.match(/^(\d+(?:\.\d+)?)\s*(mcg|µg|μg|ug|mg|gm|g|iu|meq|mmol|units?)$/i);
  if (singleMatch) {
    return normalizeSingleStrengthValue(singleMatch[1], singleMatch[2]);
  }

  return raw.replace(/\s+/g, '');
}

function normalizeStrength(raw) {
  const cleaned = safeStr(raw)
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/\b(?:sr|er|xr|cr|mr|dr|xl|la|pr|ir|ip|bp|usp)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';

  // Reject pack-only labels (e.g. "100ml Syrup", "20g Tube", "Capsule")
  if (PACK_ONLY_RE.test(cleaned)) return '';

  // Check shorthand multi-strength like "40/12.5 mg" or "400/325/15 mg"
  const pureRatioMatch = cleaned.match(
    /^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)+)\s*(mcg|µg|μg|ug|mg|gm|g|iu|%|meq|mmol)$/i
  );
  if (pureRatioMatch) {
    return normalizeStrengthToken(cleaned);
  }

  // Check pure single concentration like "250mg/5ml", "10g/15ml", "100mcg/puff"
  const pureConcMatch = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*(mcg|µg|μg|ug|mg|gm|g|iu|meq|mmol)\s*\/\s*(\d+(?:\.\d+)?)?\s*([a-z]+)$/i
  );
  if (pureConcMatch && CONCENTRATION_DENOM_UNITS.has(normalizeUnit(pureConcMatch[4]))) {
    return normalizeStrengthToken(cleaned);
  }

  // Split FDC combinations on "+", "&", " and ", " with "
  const parts = cleaned
    .split(/\s*(?:\+|&|\band\b|\bwith\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length > 1) {
    const normalizedParts = parts.map((part) => {
      const m = part.match(STRENGTH_TOKEN_RE);
      return m ? normalizeStrengthToken(m[0]) : '';
    }).filter(Boolean);
    if (normalizedParts.length > 0) {
      return normalizedParts.join('/');
    }
  }

  // Single string may contain embedded strength token(s)
  const matches = cleaned.match(STRENGTH_TOKEN_RE);
  if (!matches || matches.length === 0) return '';
  return matches.map((tok) => normalizeStrengthToken(tok)).filter(Boolean).join('/');
}

function splitSaltSegments(raw) {
  const text = safeStr(raw)
    .replace(/\u2013|\u2014/g, '-')
    .trim();
  if (!text) return [];

  // Normalize "with", "and", "&" to "+" while keeping "% w/v", "% w/w", "eye/ear" intact
  const prepped = text
    .replace(/\s+\b(?:with|and)\b\s+/gi, ' + ')
    .replace(/\s*&\s*/g, ' + ');

  // Only split on "/" if it separates alphabetical drug words (not "250mg/5ml" or "w/v" or "eye/ear")
  const slashPrepped = prepped.replace(
    /([a-z]{4,})\s*\/\s*([a-z]{4,})/gi,
    (m, a, b) => {
      const pair = `${a.toLowerCase()}/${b.toLowerCase()}`;
      if (pair === 'eye/ear' || pair === 'ear/eye') return m;
      return `${a} + ${b}`;
    }
  );

  return slashPrepped
    .split('+')
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeSingleSalt(raw) {
  let s = safeStr(raw)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

  // Strip safe explanatory parentheticals & dosage parentheticals while keeping chemical names
  s = s.replace(/\(([^)]*)\)/g, (match, inner) => {
    const trimmed = inner.trim();
    if (!trimmed) return ' ';
    // Pure strength/iron amount like "(400mg)", "(100mg iron)", "(0.1%)", "(1% w/w)", "(who formula)"
    if (
      /^\d/.test(trimmed) ||
      /\b(?:who|formula|sr|er|xr|cr|mr|dr|ip|bp|usp)\b/i.test(trimmed)
    ) {
      return ' ';
    }
    // Redundant synonym annotations next to chemical name (e.g. "Aspirin (Acetylsalicylic Acid)", "Cholecalciferol (Vitamin D3)")
    if (/\b(?:acetylsalicylic|vitamin\s*[a-e]\d*|cyanocobalamin)\b/i.test(trimmed)) {
      return ' ';
    }
    return ` ${trimmed} `;
  });

  // Preserve well-known clinical phrase "oral rehydration salts" before stripping "oral"
  s = s.replace(/\boral\s+rehydration\s+salts?\b/gi, '__ors_phrase__');

  // Remove strength tokens, e.g. "500mg", "0.5 g", "10g/15ml", "0.1% w/v", "60,000 iu"
  s = s.replace(STRENGTH_TOKEN_RE, ' ');

  // Canonicalize safe synonyms BEFORE stripping digits so "Vitamin D3", "B1", "B6", "B12" stay intact
  for (const [rx, replacement] of SALT_SYNONYMS) {
    s = s.replace(rx, replacement);
  }

  s = s.replace(/\b\d+(?:\.\d+)?\b/g, ' ');

  // Remove safe pharmacopoeia & form/release noise
  s = s.replace(/i\.p\.|b\.p\.|u\.s\.p\.|ph\.eur\.?/gi, ' ');
  s = s.replace(FORM_NOISE_REGEX, ' ');

  // Safe hydration / hydrochloride stripping (keeps esters/counter-ions like sodium, potassium,
  // succinate, tartrate, valerate, propionate, carbonate, citrate, fumarate, besylate, acetate intact!)
  s = s.replace(
    /\b(?:dihydrochloride|hydrochloride|hcl|monohydrate|dihydrate|trihydrate|hemihydrate|sesquihydrate|anhydrous|dried|precipitated|bp|ip|usp)\b/gi,
    ' '
  );

  // Restore protected phrases
  s = s.replace(/__ors_phrase__/g, 'oral rehydration salts');

  // Clean punctuation
  s = s.replace(/[^a-z\s-]/g, ' ').replace(/\s*-\s*/g, '-').replace(/^-+|-+$/g, '').replace(/\s+/g, ' ').trim();

  // Apply safe canonical synonyms once more after noise removal
  for (const [rx, replacement] of SALT_SYNONYMS) {
    s = s.replace(rx, replacement);
  }

  // Deduplicate adjacent repeated tokens (e.g. "aspirin aspirin")
  const tokens = s.split(/\s+/).filter(Boolean);
  const deduped = [];
  for (const tok of tokens) {
    if (tok !== deduped[deduped.length - 1]) deduped.push(tok);
  }
  return deduped.join(' ').trim();
}

function normalizeSalt(raw) {
  const segments = splitSaltSegments(raw);
  if (segments.length === 0) return '';
  const normalized = [];
  const seen = new Set();
  for (const seg of segments) {
    const clean = normalizeSingleSalt(seg);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }
  normalized.sort((a, b) => a.localeCompare(b));
  return normalized.join(' + ');
}

function extractStrengthFromSegment(seg) {
  const matches = safeStr(seg).match(STRENGTH_TOKEN_RE);
  if (!matches || matches.length === 0) return '';
  return matches.map((tok) => normalizeStrengthToken(tok)).filter(Boolean).join('/');
}

function parseCompositionLine(text, extra = {}) {
  const raw = safeStr(text).trim();
  const combinedForForm = [raw, safeStr(extra.form)].filter(Boolean).join(' ');
  const combinedForRelease = [safeStr(extra.salt), safeStr(extra.strength), raw].filter(Boolean).join(' ');

  const form_normalized = normalizeForm(extra.form || raw);
  const release_type = extra.release_type
    ? extractReleaseType(extra.release_type)
    : extractReleaseType(combinedForRelease);

  const segments = splitSaltSegments(raw);
  const components = [];
  let hasPerSegmentStrength = segments.length > 1;

  for (const seg of segments) {
    const salt = normalizeSingleSalt(seg);
    const strength = extractStrengthFromSegment(seg);
    const segRelease = extractReleaseType(seg);
    if (!salt) continue;
    if (!strength) hasPerSegmentStrength = false;
    components.push({
      salt_raw: seg,
      salt_normalized: salt,
      strength_normalized: strength,
      release_type: segRelease
    });
  }

  // Deduplicate components by normalized salt while keeping first strength seen
  const bySalt = new Map();
  for (const comp of components) {
    if (!bySalt.has(comp.salt_normalized)) {
      bySalt.set(comp.salt_normalized, comp);
    } else if (!bySalt.get(comp.salt_normalized).strength_normalized && comp.strength_normalized) {
      bySalt.get(comp.salt_normalized).strength_normalized = comp.strength_normalized;
    }
  }
  const sortedComponents = [...bySalt.values()].sort((a, b) =>
    a.salt_normalized.localeCompare(b.salt_normalized)
  );

  const salt_normalized = sortedComponents.map((c) => c.salt_normalized).join(' + ');

  let strength_raw = safeStr(extra.strength).trim();
  let strength_normalized = '';

  if (sortedComponents.length > 1 && hasPerSegmentStrength) {
    // Reorder strengths alphabetically by salt name so reversed FDCs match exactly!
    const parts = sortedComponents.map((c) => c.strength_normalized);
    const hasInnerSlash = parts.some((p) => p.includes('/'));
    strength_normalized = parts.join(hasInnerSlash ? ' + ' : '/');
    if (!strength_raw) {
      strength_raw = strength_normalized;
    }
  } else if (sortedComponents.length === 1 && sortedComponents[0].strength_normalized) {
    strength_normalized = sortedComponents[0].strength_normalized;
    if (!strength_raw) {
      strength_raw = (raw.match(STRENGTH_TOKEN_RE) || []).join(' + ');
    }
  } else {
    const fallbackStrengthRaw = strength_raw || (raw.match(STRENGTH_TOKEN_RE) || []).join(' + ');
    strength_raw = fallbackStrengthRaw;
    strength_normalized = normalizeStrength(fallbackStrengthRaw);
  }

  // Preserve original release modifier from any FDC ingredient if overall was 'ir'
  const effectiveRelease =
    release_type !== 'ir'
      ? release_type
      : (sortedComponents.find((c) => c.release_type !== 'ir') || {}).release_type || 'ir';

  return {
    salt_raw: raw,
    salt_normalized,
    strength_raw,
    strength_normalized,
    form_raw: safeStr(extra.form || raw).trim(),
    form_normalized: form_normalized || normalizeForm(combinedForForm),
    release_type: effectiveRelease,
    components: sortedComponents
  };
}

function levenshtein(a, b) {
  const s1 = safeStr(a);
  const s2 = safeStr(b);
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

function diceCoefficient(a, b) {
  const s1 = normalizeAlphaNum(a).replace(/\s+/g, '');
  const s2 = normalizeAlphaNum(b).replace(/\s+/g, '');
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return 0;

  const bigrams = new Map();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
  }
  let intersection = 0;
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams.get(bg) || 0;
    if (count > 0) {
      bigrams.set(bg, count - 1);
      intersection += 1;
    }
  }
  return (2 * intersection) / (s1.length - 1 + (s2.length - 1));
}

function stringSimilarity(a, b) {
  const na = normalizeAlphaNum(a);
  const nb = normalizeAlphaNum(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  const levSim = Math.max(0, 1 - levenshtein(na, nb) / maxLen);
  const diceSim = diceCoefficient(na, nb);
  return round2(Math.max(levSim, diceSim * 0.98) * 100) / 100;
}

function stripFormPrefix(text) {
  return safeStr(text)
    .replace(/^\s*(?:tab(?:let)?s?|cap(?:sule)?s?|syr(?:up)?|susp(?:ension)?|inj(?:ection)?|drops?|cream|oint(?:ment)?|gel|inh(?:aler)?|sachet|powder)\.?\s+/i, '')
    .trim();
}

function extractNumbers(str) {
  const matches = safeStr(str).match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map((n) => String(Number(n))) : [];
}

function hasConflictingStrength(candStrength, candText, entryStrength) {
  const sA = candStrength ? normalizeStrength(candStrength) : '';
  const sB = entryStrength ? normalizeStrength(entryStrength) : '';
  if (sA && sB) return sA !== sB;
  if (!sB) return false;
  const cNums = extractNumbers(candStrength || candText);
  const eNums = extractNumbers(sB);
  if (cNums.length > 0 && eNums.length > 0) {
    return !eNums.some((n) => cNums.includes(n));
  }
  return false;
}

function loadDefaultCatalog() {
  if (cachedDefaultCatalog) return cachedDefaultCatalog;
  if (fs.existsSync(DEFAULT_CATALOG_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(DEFAULT_CATALOG_PATH, 'utf8'));
    cachedDefaultCatalog = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed && parsed.products)
        ? parsed.products
        : [];
    return cachedDefaultCatalog;
  }
  if (fs.existsSync(FALLBACK_GOVT_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(FALLBACK_GOVT_PATH, 'utf8'));
    const meds = Array.isArray(parsed) ? parsed : Array.isArray(parsed && parsed.medicines) ? parsed.medicines : [];
    cachedDefaultCatalog = meds.map((m) => normalizeCatalogEntry(m));
    return cachedDefaultCatalog;
  }
  cachedDefaultCatalog = [];
  return cachedDefaultCatalog;
}

function resetCatalogCache() {
  cachedDefaultCatalog = null;
}

function normalizeCatalogEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const genericSource =
    entry.generic_name || entry.generic_salt_name || entry.chemical_salt || entry.salt_raw || entry.medicine_name || '';
  const compSource = entry.salt_raw || entry.chemical_salt || entry.generic_name || entry.generic_salt_name || '';
  const parsed = parseCompositionLine(compSource, {
    strength: entry.strength_raw || entry.strength || '',
    form: entry.form_raw || entry.form || '',
    release_type: entry.release_type || ''
  });

  const salt_normalized = entry.salt_normalized
    ? normalizeSalt(entry.salt_normalized)
    : parsed.salt_normalized;
  const strength_normalized = entry.strength_normalized
    ? normalizeStrength(entry.strength_normalized)
    : parsed.strength_normalized;
  const form_normalized = entry.form_normalized
    ? normalizeForm(entry.form_normalized)
    : parsed.form_normalized;
  const release_type = entry.release_type
    ? extractReleaseType(entry.release_type)
    : parsed.release_type || extractReleaseType(`${genericSource} ${entry.brand_name || ''}`);

  const brandNames = [];
  if (entry.brand_name) brandNames.push(entry.brand_name);
  if (Array.isArray(entry.brand_names)) {
    for (const b of entry.brand_names) {
      if (b && !brandNames.includes(b)) brandNames.push(b);
    }
  }
  const aliases = Array.isArray(entry.aliases) ? entry.aliases.filter(Boolean) : [];

  return {
    ...entry,
    drug_code: safeStr(entry.drug_code || entry.pmbjp_code || entry.catalog_code || ''),
    generic_name: safeStr(genericSource),
    brand_name: safeStr(entry.brand_name || brandNames[0] || ''),
    brand_names: brandNames,
    aliases,
    salt_raw: safeStr(entry.salt_raw || compSource),
    salt_normalized,
    strength_raw: safeStr(entry.strength_raw || entry.strength || parsed.strength_raw),
    strength_normalized,
    form_raw: safeStr(entry.form_raw || entry.form || parsed.form_raw),
    form_normalized,
    release_type,
    pack_size: safeStr(entry.pack_size || entry.pack_size_en || ''),
    mrp: Number.isFinite(Number(entry.mrp))
      ? Number(entry.mrp)
      : Number.isFinite(Number(entry.jan_aushadhi_rate))
        ? Number(entry.jan_aushadhi_rate)
        : 0,
    branded_mrp: Number.isFinite(Number(entry.branded_mrp)) ? Number(entry.branded_mrp) : null,
    group_name: safeStr(entry.group_name || entry.therapeutic_class || entry.category || ''),
    source: safeStr(entry.source || entry.source_registry || 'PMBJP')
  };
}

function extractCandidateInfo(candidate) {
  if (typeof candidate === 'string') {
    const raw = stripFormPrefix(candidate);
    const parsed = parseCompositionLine(candidate);
    return {
      raw,
      fullText: candidate.trim(),
      drugCode: '',
      brandText: raw,
      saltText: parsed.salt_normalized,
      strengthNormalized: parsed.strength_normalized,
      formNormalized: candidate.match(/\b(?:tab|cap|syr|susp|inj|drop|cream|oint|gel|inh|sachet|powder)\b/i)
        ? parsed.form_normalized
        : '',
      releaseType: extractReleaseType(candidate),
      hasExplicitRelease: /\b(?:sr|er|xr|cr|mr|dr|sustained|extended|delayed|controlled|modified|gastro[\s-]*resistant|enteric[\s-]*coated)\b/i.test(
        candidate
      )
    };
  }
  if (!candidate || typeof candidate !== 'object') {
    return null;
  }
  const brandText = safeStr(
    candidate.brand_name || candidate.brandName || candidate.name || candidate.rawText || candidate.medicine_name || ''
  ).trim();
  const saltSource = safeStr(
    candidate.salt_normalized ||
      candidate.salt ||
      candidate.genericSalt ||
      candidate.generic_salt ||
      candidate.generic_name ||
      candidate.chemical_salt ||
      candidate.salt_raw ||
      ''
  ).trim();
  const strengthSource = safeStr(
    candidate.strength_normalized || candidate.strength || candidate.strength_raw || ''
  ).trim();
  const formSource = safeStr(candidate.form_normalized || candidate.form || candidate.form_raw || '').trim();
  const releaseSource = safeStr(candidate.release_type || '').trim();
  const fullText = [brandText, saltSource, strengthSource, formSource, releaseSource].filter(Boolean).join(' ');

  const parsedFromSalt = parseCompositionLine(saltSource || brandText, {
    strength: strengthSource,
    form: formSource,
    release_type: releaseSource
  });

  const hasExplicitRelease =
    Boolean(releaseSource) ||
    /\b(?:sr|er|xr|cr|mr|dr|sustained|extended|delayed|controlled|modified|gastro[\s-]*resistant|enteric[\s-]*coated)\b/i.test(
      fullText
    );

  return {
    raw: stripFormPrefix(brandText || saltSource),
    fullText,
    drugCode: safeStr(candidate.drug_code || candidate.pmbjp_code || candidate.catalog_code || '').trim(),
    brandText: stripFormPrefix(brandText),
    saltText: parsedFromSalt.salt_normalized,
    strengthNormalized: strengthSource ? normalizeStrength(strengthSource) : parsedFromSalt.strength_normalized,
    formNormalized: formSource ? normalizeForm(formSource) : '',
    releaseType: releaseSource ? extractReleaseType(releaseSource) : parsedFromSalt.release_type,
    hasExplicitRelease
  };
}

function findCatalogEntryForAlias(aliasObj, normCatalog) {
  if (!aliasObj || typeof aliasObj !== 'object') return null;
  if (aliasObj.entry && typeof aliasObj.entry === 'object') {
    return normalizeCatalogEntry(aliasObj.entry);
  }
  if (aliasObj.medicine && typeof aliasObj.medicine === 'object') {
    return normalizeCatalogEntry(aliasObj.medicine);
  }
  const code = safeStr(aliasObj.drug_code || aliasObj.pmbjp_code || aliasObj.catalog_code || '').toLowerCase();
  if (code) {
    const byCode = normCatalog.find(
      (c) =>
        c.drug_code.toLowerCase() === code ||
        safeStr(c.pmbjp_code).toLowerCase() === code ||
        safeStr(c.catalog_code).toLowerCase() === code
    );
    if (byCode) return byCode;
  }
  const targetSalt = aliasObj.salt_normalized
    ? normalizeSalt(aliasObj.salt_normalized)
    : aliasObj.salt || aliasObj.generic_salt || aliasObj.generic_name
      ? normalizeSalt(aliasObj.salt || aliasObj.generic_salt || aliasObj.generic_name)
      : '';
  const targetStrength = aliasObj.strength_normalized
    ? normalizeStrength(aliasObj.strength_normalized)
    : aliasObj.strength
      ? normalizeStrength(aliasObj.strength)
      : '';
  const targetForm = aliasObj.form_normalized
    ? normalizeForm(aliasObj.form_normalized)
    : aliasObj.form
      ? normalizeForm(aliasObj.form)
      : '';
  const targetRelease = aliasObj.release_type ? extractReleaseType(aliasObj.release_type) : '';

  if (targetSalt) {
    const exactComp = normCatalog.find(
      (c) =>
        c.salt_normalized === targetSalt &&
        (!targetStrength || c.strength_normalized === targetStrength) &&
        (!targetForm || c.form_normalized === targetForm) &&
        (!targetRelease || c.release_type === targetRelease)
    );
    if (exactComp) return exactComp;
  }

  const targetBrand = normalizeAlphaNum(aliasObj.brand_name || aliasObj.brandName || aliasObj.generic_name || '');
  if (targetBrand) {
    const byBrand = normCatalog.find(
      (c) =>
        normalizeAlphaNum(c.brand_name) === targetBrand ||
        normalizeAlphaNum(c.generic_name) === targetBrand ||
        c.brand_names.some((b) => normalizeAlphaNum(b) === targetBrand)
    );
    if (byBrand) return byBrand;
  }

  // Fallback synthetic entry carrying the verified alias metadata
  if (targetSalt || aliasObj.generic_name || aliasObj.brand_name || aliasObj.name) {
    return normalizeCatalogEntry({
      drug_code: aliasObj.drug_code || '',
      brand_name: aliasObj.brand_name || aliasObj.brandName || aliasObj.name || '',
      generic_name: aliasObj.generic_name || aliasObj.generic_salt || aliasObj.salt || '',
      salt_normalized: targetSalt,
      strength_normalized: targetStrength,
      form_normalized: targetForm || 'other',
      release_type: targetRelease || 'ir',
      source: 'pharmacist_alias'
    });
  }
  return null;
}

function matchMedicine(candidate, options = {}) {
  const aliasList = Array.isArray(options.aliasList) ? options.aliasList : [];
  const rawCatalog = Array.isArray(options.catalog) ? options.catalog : loadDefaultCatalog();
  const normCatalog = rawCatalog.map(normalizeCatalogEntry).filter(Boolean);
  const info = extractCandidateInfo(candidate);

  if (!info || (!info.raw && !info.saltText && !info.drugCode)) {
    return {
      matched: false,
      matchedVia: 'none',
      confidence: 0,
      confidencePct: 0,
      entry: null,
      reason: 'empty_candidate',
      parsed: {
        salt_normalized: '',
        strength_normalized: '',
        form_normalized: 'other',
        release_type: 'ir'
      }
    };
  }

  const parsedSummary = {
    salt_normalized: info.saltText,
    strength_normalized: info.strengthNormalized,
    form_normalized: info.formNormalized || 'other',
    release_type: info.releaseType
  };

  const candKey = normalizeAlphaNum(info.brandText || info.raw);
  const candFullKey = normalizeAlphaNum(info.fullText);

  // 1. Check verified pharmacist-correction aliases first
  let bestAlias = null;
  for (const aliasItem of aliasList) {
    if (!aliasItem || typeof aliasItem !== 'object') continue;
    const aliasTexts = [
      aliasItem.alias,
      aliasItem.from,
      aliasItem.rawText,
      aliasItem.ocrText,
      aliasItem.predicted,
      aliasItem.typo,
      aliasItem.query
    ]
      .filter(Boolean)
      .map((t) => stripFormPrefix(t));

    for (const at of aliasTexts) {
      const aliasKey = normalizeAlphaNum(at);
      if (!aliasKey) continue;
      let sim = 0;
      if (aliasKey === candKey || aliasKey === candFullKey) {
        sim = 1;
      } else {
        sim = Math.max(
          candKey ? stringSimilarity(candKey, aliasKey) : 0,
          candFullKey ? stringSimilarity(candFullKey, aliasKey) : 0
        );
      }
      const threshold = Math.min(aliasKey.length, candKey.length || aliasKey.length) < 6 ? 0.92 : 0.86;
      if (sim < threshold) continue;

      const entry = findCatalogEntryForAlias(aliasItem, normCatalog);
      if (!entry) continue;

      // Never boost an alias whose target conflicts on explicit strength or release type
      if (hasConflictingStrength(info.strengthNormalized, info.fullText, entry.strength_normalized)) {
        continue;
      }
      if (info.hasExplicitRelease && info.releaseType !== entry.release_type) {
        continue;
      }

      if (!bestAlias || sim > bestAlias.sim) {
        bestAlias = { sim, entry, aliasUsed: at };
      }
    }
  }

  if (bestAlias) {
    const conf = round2(Math.min(0.99, 0.92 + bestAlias.sim * 0.07));
    return {
      matched: true,
      matchedVia: 'pharmacist_alias',
      confidence: conf,
      confidencePct: Math.round(conf * 100),
      entry: bestAlias.entry,
      aliasUsed: bestAlias.aliasUsed,
      reason: 'matched_verified_pharmacist_alias',
      parsed: parsedSummary
    };
  }

  // 2. Exact drug_code / pmbjp_code / catalog_code match
  if (info.drugCode) {
    const codeLower = info.drugCode.toLowerCase();
    const byCode = normCatalog.find(
      (c) =>
        c.drug_code.toLowerCase() === codeLower ||
        safeStr(c.pmbjp_code).toLowerCase() === codeLower ||
        safeStr(c.catalog_code).toLowerCase() === codeLower
    );
    if (byCode) {
      return {
        matched: true,
        matchedVia: 'drug_code_exact',
        confidence: 1,
        confidencePct: 100,
        entry: byCode,
        reason: 'exact_drug_code_match',
        parsed: parsedSummary
      };
    }
  }

  // 3. Exact brand / catalog alias match (checking strength & release safety)
  if (candKey) {
    const brandExactMatches = normCatalog.filter((c) => {
      const names = [c.brand_name, ...c.brand_names, ...c.aliases]
        .filter(Boolean)
        .map((n) => normalizeAlphaNum(n));
      return names.includes(candKey);
    });
    const safeBrand = brandExactMatches.find(
      (c) =>
        !hasConflictingStrength(info.strengthNormalized, info.fullText, c.strength_normalized) &&
        (!info.hasExplicitRelease || info.releaseType === c.release_type) &&
        (!info.formNormalized || c.form_normalized === info.formNormalized)
    );
    if (safeBrand) {
      return {
        matched: true,
        matchedVia: 'brand_exact',
        confidence: 0.98,
        confidencePct: 98,
        entry: safeBrand,
        reason: 'exact_brand_match',
        parsed: parsedSummary
      };
    }
  }

  // 4. Exact generic_name match (always enforce release_type safety so IR never matches SR/ER/XR/DR)
  if (candKey || candFullKey) {
    const genericExact = normCatalog.find((c) => {
      const gKey = normalizeAlphaNum(stripFormPrefix(c.generic_name));
      if (!gKey) return false;
      if (gKey !== candKey && gKey !== candFullKey) return false;
      if (info.releaseType !== c.release_type) return false;
      if (info.formNormalized && c.form_normalized !== info.formNormalized) return false;
      return true;
    });
    if (genericExact) {
      return {
        matched: true,
        matchedVia: 'generic_exact',
        confidence: 0.97,
        confidencePct: 97,
        entry: genericExact,
        reason: 'exact_generic_match',
        parsed: parsedSummary
      };
    }
  }

  // 5. Exact normalized composition (salt + strength + optional form + strict release_type)
  if (info.saltText && info.strengthNormalized) {
    const compMatch = normCatalog.find(
      (c) =>
        c.salt_normalized === info.saltText &&
        c.strength_normalized === info.strengthNormalized &&
        (!info.formNormalized || c.form_normalized === info.formNormalized) &&
        c.release_type === info.releaseType
    );
    if (compMatch) {
      return {
        matched: true,
        matchedVia: 'composition_exact',
        confidence: 0.96,
        confidencePct: 96,
        entry: compMatch,
        reason: 'exact_composition_match',
        parsed: parsedSummary
      };
    }
  }

  // 6. Cautious fuzzy match (Levenshtein + Dice bigram) with strict abstention threshold
  let bestFuzzy = null;
  for (const entry of normCatalog) {
    if (hasConflictingStrength(info.strengthNormalized, info.fullText, entry.strength_normalized)) {
      continue;
    }
    if (info.releaseType !== entry.release_type) {
      continue;
    }
    if (info.formNormalized && entry.form_normalized && info.formNormalized !== entry.form_normalized) {
      continue;
    }

    const brandCandidates = [entry.brand_name, ...entry.brand_names, ...entry.aliases].filter(Boolean);
    for (const bc of brandCandidates) {
      const bKey = normalizeAlphaNum(bc);
      if (!bKey || !candKey) continue;
      const sim = stringSimilarity(candKey, bKey);
      const minThresh = Math.min(candKey.length, bKey.length) < 6 ? SHORT_STRING_MATCH_THRESHOLD : DEFAULT_MATCH_THRESHOLD;
      if (sim >= minThresh && (!bestFuzzy || sim > bestFuzzy.score)) {
        bestFuzzy = { score: sim, entry, via: 'fuzzy_brand' };
      }
    }

    if (entry.generic_name) {
      const gKey = normalizeAlphaNum(stripFormPrefix(entry.generic_name));
      const queryForGen = candKey || candFullKey;
      if (gKey && queryForGen) {
        const sim = stringSimilarity(queryForGen, gKey);
        const minThresh = Math.min(queryForGen.length, gKey.length) < 6 ? SHORT_STRING_MATCH_THRESHOLD : DEFAULT_MATCH_THRESHOLD;
        if (sim >= minThresh && (!bestFuzzy || sim > bestFuzzy.score)) {
          bestFuzzy = { score: sim, entry, via: 'fuzzy_generic' };
        }
      }
    }

    if (info.saltText && entry.salt_normalized) {
      const sim = stringSimilarity(info.saltText, entry.salt_normalized);
      if (
        sim >= 0.85 &&
        info.strengthNormalized &&
        entry.strength_normalized === info.strengthNormalized &&
        (!bestFuzzy || sim > bestFuzzy.score)
      ) {
        bestFuzzy = { score: round2(sim * 0.96), entry, via: 'fuzzy_generic' };
      }
    }
  }

  if (bestFuzzy) {
    const conf = round2(Math.min(0.95, bestFuzzy.score));
    return {
      matched: true,
      matchedVia: bestFuzzy.via,
      confidence: conf,
      confidencePct: Math.round(conf * 100),
      entry: bestFuzzy.entry,
      reason: 'high_similarity_fuzzy_match',
      parsed: parsedSummary
    };
  }

  return {
    matched: false,
    matchedVia: 'none',
    confidence: 0,
    confidencePct: 0,
    entry: null,
    reason: 'low_confidence_no_match',
    parsed: parsedSummary
  };
}

function normalizeInventoryItem(item) {
  if (!item || typeof item !== 'object') return null;
  const compSource =
    item.salt_normalized ||
    item.salt_raw ||
    item.chemical_salt ||
    item.generic_salt ||
    item.generic_name ||
    item.medicine_name ||
    '';
  const parsed = parseCompositionLine(compSource, {
    strength: item.strength_normalized || item.strength_raw || item.strength || '',
    form: item.form_normalized || item.form_raw || item.form || '',
    release_type: item.release_type || ''
  });

  const salt_normalized = item.salt_normalized
    ? normalizeSalt(item.salt_normalized)
    : parsed.salt_normalized;
  const strength_normalized = item.strength_normalized
    ? normalizeStrength(item.strength_normalized)
    : parsed.strength_normalized;
  const form_normalized = item.form_normalized
    ? normalizeForm(item.form_normalized)
    : parsed.form_normalized;
  const release_type = item.release_type
    ? extractReleaseType(item.release_type)
    : extractReleaseType(`${item.medicine_name || ''} ${item.generic_name || ''} ${item.salt_raw || ''} ${item.strength_raw || item.strength || ''}`);

  const stockQty = Number(item.stock_qty ?? item.stockQty ?? 0);
  const inStockFlag = item.in_stock !== undefined ? Boolean(item.in_stock) : Boolean(item.inStock);
  const storePrice = Number(item.store_price ?? item.storePrice ?? item.price ?? item.jan_aushadhi_rate ?? NaN);
  const mrp = Number(item.mrp ?? item.branded_mrp ?? storePrice);

  return {
    raw: item,
    drug_code: safeStr(item.drug_code || item.pmbjp_code || item.catalog_code || ''),
    medicine_name: safeStr(item.medicine_name || item.generic_name || item.brand_name || ''),
    brand_name: safeStr(item.brand_name || item.medicine_name || ''),
    generic_name: safeStr(item.generic_name || item.generic_salt_name || item.medicine_name || ''),
    salt_normalized,
    strength_normalized,
    form_normalized,
    release_type,
    pack_size: safeStr(item.pack_size || item.pack_size_en || ''),
    mrp: Number.isFinite(mrp) ? mrp : 0,
    store_price: Number.isFinite(storePrice) ? storePrice : NaN,
    stock_qty: Number.isFinite(stockQty) ? stockQty : 0,
    in_stock: inStockFlag && Number.isFinite(stockQty) && stockQty > 0,
    schedule_class: safeStr(item.schedule_class || 'OTC'),
    source: safeStr(item.source || 'store_inventory')
  };
}

function findStrictAlternatives(verifiedMed, storeInventory = [], catalog = []) {
  const safeInventory = Array.isArray(storeInventory) ? storeInventory : [];
  const safeCatalog = Array.isArray(catalog) && catalog.length > 0 ? catalog : loadDefaultCatalog();
  const normCatalog = safeCatalog.map(normalizeCatalogEntry).filter(Boolean);

  if (!verifiedMed || typeof verifiedMed !== 'object') {
    return {
      alternatives: [],
      count: 0,
      outOfStockAlternativesCount: 0,
      higherPricedExcludedCount: 0,
      catalogMatchesCount: 0,
      hasCheaperInStockAlternative: false,
      reason: 'invalid_verified_medicine',
      requiresPharmacistApproval: true,
      doctorConsultNote: DOCTOR_CONSULT_NOTE,
      doctorConsultNoteHi: DOCTOR_CONSULT_NOTE_HI
    };
  }

  // Resolve target composition strictly
  const compSource =
    verifiedMed.salt_normalized ||
    verifiedMed.salt_raw ||
    verifiedMed.chemical_salt ||
    verifiedMed.generic_salt ||
    verifiedMed.genericSalt ||
    verifiedMed.generic_name ||
    verifiedMed.generic_salt_name ||
    '';

  let parsedTarget = parseCompositionLine(compSource, {
    strength: verifiedMed.strength_normalized || verifiedMed.strength_raw || verifiedMed.strength || '',
    form: verifiedMed.form_normalized || verifiedMed.form_raw || verifiedMed.form || '',
    release_type: verifiedMed.release_type || ''
  });

  // Backfill from catalog ONLY when verifiedMed lacks normalized composition
  let matchedCatalog = null;
  if (!parsedTarget.salt_normalized || !parsedTarget.strength_normalized || parsedTarget.form_normalized === 'other') {
    const matchRes = matchMedicine(verifiedMed, { catalog: normCatalog });
    if (matchRes.matched && matchRes.entry) {
      matchedCatalog = matchRes.entry;
      parsedTarget = {
        salt_normalized: parsedTarget.salt_normalized || matchedCatalog.salt_normalized,
        strength_normalized: parsedTarget.strength_normalized || matchedCatalog.strength_normalized,
        form_normalized:
          parsedTarget.form_normalized && parsedTarget.form_normalized !== 'other'
            ? parsedTarget.form_normalized
            : matchedCatalog.form_normalized,
        release_type: verifiedMed.release_type
          ? extractReleaseType(verifiedMed.release_type)
          : parsedTarget.release_type !== 'ir'
            ? parsedTarget.release_type
            : matchedCatalog.release_type
      };
    }
  } else {
    // Also detect explicit release modifier embedded in brand/generic/name if not set directly
    if (!verifiedMed.release_type && parsedTarget.release_type === 'ir') {
      const detectedRel = extractReleaseType(
        `${verifiedMed.brand_name || ''} ${verifiedMed.brandName || ''} ${verifiedMed.name || ''} ${verifiedMed.generic_name || ''} ${verifiedMed.strength || ''}`
      );
      if (detectedRel !== 'ir') parsedTarget.release_type = detectedRel;
    }
  }

  const targetSalt = verifiedMed.salt_normalized
    ? normalizeSalt(verifiedMed.salt_normalized)
    : parsedTarget.salt_normalized;
  const targetStrength = verifiedMed.strength_normalized
    ? normalizeStrength(verifiedMed.strength_normalized)
    : parsedTarget.strength_normalized;
  const targetForm = verifiedMed.form_normalized
    ? normalizeForm(verifiedMed.form_normalized)
    : parsedTarget.form_normalized;
  const targetRelease = verifiedMed.release_type
    ? extractReleaseType(verifiedMed.release_type)
    : parsedTarget.release_type || 'ir';

  if (!targetSalt || !targetStrength || !targetForm || targetForm === 'other') {
    return {
      alternatives: [],
      count: 0,
      outOfStockAlternativesCount: 0,
      higherPricedExcludedCount: 0,
      catalogMatchesCount: 0,
      hasCheaperInStockAlternative: false,
      reason: 'insufficient_composition_data',
      target: {
        salt_normalized: targetSalt,
        strength_normalized: targetStrength,
        form_normalized: targetForm,
        release_type: targetRelease
      },
      requiresPharmacistApproval: true,
      doctorConsultNote: DOCTOR_CONSULT_NOTE,
      doctorConsultNoteHi: DOCTOR_CONSULT_NOTE_HI
    };
  }

  const priceCandidates = [
    verifiedMed.originalPrice,
    verifiedMed.branded_mrp,
    verifiedMed.mrp,
    verifiedMed.store_price,
    verifiedMed.price,
    matchedCatalog && matchedCatalog.branded_mrp,
    matchedCatalog && matchedCatalog.mrp
  ];
  let originalPrice = NaN;
  for (const pc of priceCandidates) {
    const n = Number(pc);
    if (Number.isFinite(n) && n > 0) {
      originalPrice = n;
      break;
    }
  }

  const exactCompositionMatch = (item) =>
    item.salt_normalized === targetSalt &&
    item.strength_normalized === targetStrength &&
    item.form_normalized === targetForm &&
    item.release_type === targetRelease;

  // Check catalog matches for honest out-of-stock reporting
  const catalogMatches = normCatalog.filter(exactCompositionMatch);
  const catalogMatchesCount = catalogMatches.length;

  let outOfStockAlternativesCount = 0;
  let higherPricedExcludedCount = 0;
  const seenInventoryCodes = new Set();
  const alternatives = [];

  for (const rawItem of safeInventory) {
    const item = normalizeInventoryItem(rawItem);
    if (!item) continue;
    if (!exactCompositionMatch(item)) continue;

    if (item.drug_code) seenInventoryCodes.add(item.drug_code.toLowerCase());

    if (!item.in_stock) {
      outOfStockAlternativesCount += 1;
      continue;
    }

    if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
      continue;
    }
    if (!Number.isFinite(item.store_price) || item.store_price <= 0) {
      continue;
    }
    if (item.store_price >= originalPrice) {
      higherPricedExcludedCount += 1;
      continue;
    }

    const savingsAmount = round2(originalPrice - item.store_price);
    const savingsPct = Math.round((savingsAmount / originalPrice) * 100);

    alternatives.push({
      drug_code: item.drug_code,
      medicine_name: item.medicine_name,
      brand_name: item.brand_name,
      generic_name: item.generic_name,
      salt_normalized: item.salt_normalized,
      strength_normalized: item.strength_normalized,
      form_normalized: item.form_normalized,
      release_type: item.release_type,
      pack_size: item.pack_size,
      mrp: item.mrp,
      store_price: item.store_price,
      original_price: originalPrice,
      savings_amount: savingsAmount,
      savings_pct: savingsPct,
      stock_qty: item.stock_qty,
      in_stock: true,
      schedule_class: item.schedule_class,
      source: item.source,
      requiresPharmacistApproval: true,
      doctorConsultNote: DOCTOR_CONSULT_NOTE,
      doctorConsultNoteHi: DOCTOR_CONSULT_NOTE_HI
    });
  }

  // Count catalog exact-matches that are absent from storeInventory (and cheaper if price known)
  for (const catItem of catalogMatches) {
    if (catItem.drug_code && seenInventoryCodes.has(catItem.drug_code.toLowerCase())) {
      continue;
    }
    const catPrice = Number(catItem.mrp);
    if (!Number.isFinite(originalPrice) || (Number.isFinite(catPrice) && catPrice > 0 && catPrice < originalPrice)) {
      outOfStockAlternativesCount += 1;
    }
  }

  alternatives.sort((a, b) => a.store_price - b.store_price || b.savings_amount - a.savings_amount);

  let reason = 'no_exact_composition_match';
  if (alternatives.length > 0) {
    reason = 'cheaper_in_stock_exact_match_found';
  } else if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
    reason = 'missing_original_price';
  } else if (outOfStockAlternativesCount > 0) {
    reason = 'matching_alternatives_out_of_stock';
  } else if (higherPricedExcludedCount > 0) {
    reason = 'no_cheaper_alternative_available';
  }

  return {
    alternatives,
    count: alternatives.length,
    outOfStockAlternativesCount,
    higherPricedExcludedCount,
    catalogMatchesCount,
    hasCheaperInStockAlternative: alternatives.length > 0,
    reason,
    target: {
      salt_normalized: targetSalt,
      strength_normalized: targetStrength,
      form_normalized: targetForm,
      release_type: targetRelease,
      original_price: Number.isFinite(originalPrice) ? originalPrice : null
    },
    requiresPharmacistApproval: true,
    doctorConsultNote: DOCTOR_CONSULT_NOTE,
    doctorConsultNoteHi: DOCTOR_CONSULT_NOTE_HI
  };
}

module.exports = {
  DOCTOR_CONSULT_NOTE,
  DOCTOR_CONSULT_NOTE_HI,
  CANONICAL_FORMS,
  DEFAULT_MATCH_THRESHOLD,
  normalizeSalt,
  normalizeStrength,
  normalizeForm,
  extractReleaseType,
  parseCompositionLine,
  stringSimilarity,
  diceCoefficient,
  levenshtein,
  normalizeCatalogEntry,
  loadDefaultCatalog,
  resetCatalogCache,
  matchMedicine,
  findStrictAlternatives
};
