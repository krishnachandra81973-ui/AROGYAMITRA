'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ROOT_DIR, startTestServer, apiRequest } = require('./helpers');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

function listFilesRecursive(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listFilesRecursive(fullPath, results);
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Security, Light-First Theme DOM, Dataset Sync & Static Contracts (R1, R3, R4, R7)', () => {
  let srv;

  before(async () => {
    srv = await startTestServer();
  });

  after(async () => {
    await srv.close();
  });

  it('index.html enforces light theme default with deep dark brand colors, required platform views, branding, logo assets, and language toggle', () => {
    const html = readText('index.html');

    assert.match(html, /<html[^>]*data-theme=["']light["']/i, '<html> must default to data-theme="light"');
    assert.match(
      html,
      /<meta[^>]*name=["']theme-color["'][^>]*content=["']#FAF7F1["']/i,
      'theme-color meta must be #FAF7F1'
    );

    const requiredIds = [
      'page-landing',
      'page-home',
      'page-triage',
      'page-scanner',
      'page-catalog',
      'page-orders',
      'page-store-confirm'
    ];
    for (const id of requiredIds) {
      assert.ok(html.includes(`id="${id}"`) || html.includes(`id='${id}'`), `Missing view #${id} in index.html`);
    }

    assert.equal(html.includes('id="page-admin"'), false, 'Company admin panel must not be embedded in public index.html');
    assert.equal(/href=["']#admin["']/i.test(html), false, 'Public index.html must not link to #admin');
    assert.equal(/href=["']#roadmap["']/i.test(html), false, 'Public index.html must not link to #roadmap (5-Year Vision)');
    assert.equal(html.includes('authOtpNotice'), false, 'Top auth-modal info banner must be removed');

    const adminHtml = readText('admin.html');
    assert.ok(adminHtml.includes('id="page-admin"'), 'Missing standalone #page-admin in admin.html');

    assert.ok(html.includes('ArogyaMitra'), 'Missing ArogyaMitra branding');
    assert.ok(html.includes('आरोग्यमित्र'), 'Missing आरोग्यमित्र Hindi branding');
    assert.ok(html.includes('logo-mark.png'), 'Missing logo-mark.png asset');
    assert.ok(html.includes('logo-badge.png'), 'Missing logo-badge.png asset');
    assert.match(html, /class=["'][^"']*lang-btn[^"']*["'][^>]*data-lang=["']en["']/i);
    assert.match(html, /class=["'][^"']*lang-btn[^"']*["'][^>]*data-lang=["']hi["']/i);
  });

  it('removes Safety announcement banner and all AI-only / informational-only / demo-only copy', () => {
    const html = readText('index.html');
    assert.equal(/aria-label=["']Safety announcement["']/i.test(html), false, 'Safety announcement banner must be removed');

    const bannedPatterns = [
      /safety announcement/i,
      /\bai-only\b/i,
      /informational support only/i,
      /informational only/i,
      /informational tool only/i,
      /demo fallback/i,
      /\bdemo only\b/i,
      /42 generic/i
    ];

    const filesToCheck = ['index.html', 'js/i18n.js', 'js/app.js', 'js/platform.js', 'lib/triage.js', 'lib/scanner.js'];
    const apiDir = path.join(ROOT_DIR, 'api');
    for (const f of fs.readdirSync(apiDir)) {
      if (f.endsWith('.js')) filesToCheck.push(`api/${f}`);
    }

    for (const rel of filesToCheck) {
      const full = path.join(ROOT_DIR, rel);
      if (!fs.existsSync(full)) continue;
      const content = fs.readFileSync(full, 'utf8');
      for (const rx of bannedPatterns) {
        assert.equal(
          rx.test(content),
          false,
          `Banned framing pattern ${rx} found in ${rel}`
        );
      }
    }
  });

  it('css/tokens.css uses light daylight canvas with deep dark accent tokens, keeps dark mode option, and includes responsive media queries', () => {
    const tokens = readText('css/tokens.css');
    assert.match(tokens, /color-scheme\s*:\s*light/i);
    assert.match(tokens, /--bg\s*:\s*#faf7f1/i);
    assert.match(tokens, /--primary\s*:\s*#074b58/i);
    assert.match(tokens, /\[data-theme="dark"\]/i, 'Optional dark theme override must remain defined');

    const cssDir = path.join(ROOT_DIR, 'css');
    const allCss = fs
      .readdirSync(cssDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => fs.readFileSync(path.join(cssDir, f), 'utf8'))
      .join('\n');
    assert.match(allCss, /@media\s*\(/i, 'CSS must include responsive @media queries');
  });

  it('js/i18n.js preserves arogyamitra_lang_v2 and DEFAULT_LANG="en", and js/app.js defaults theme to light', () => {
    const i18n = readText('js/i18n.js');
    assert.ok(i18n.includes('arogyamitra_lang_v2'), 'js/i18n.js must use arogyamitra_lang_v2');
    assert.match(i18n, /DEFAULT_LANG\s*=\s*['"]en['"]/, 'DEFAULT_LANG must be en');

    const appJs = readText('js/app.js');
    assert.match(appJs, /theme\s*:\s*['"]light['"]/, 'js/app.js must default state.theme to light');
    assert.ok(appJs.includes('dosemitra_user'), 'js/app.js must clean up legacy dosemitra_user key');
    assert.ok(appJs.includes('dosemitra_lang'), 'js/app.js must clean up legacy dosemitra_lang key');
    assert.ok(appJs.includes('arogyamitra_theme_v2'), 'js/app.js must clean up legacy arogyamitra_theme_v2 key');
    assert.equal(appJs.includes('authToken'), false, 'js/app.js must not store session authToken in client state');

    const platformJs = readText('js/platform.js');
    assert.equal(platformJs.includes('res.token'), false, 'js/platform.js must rely on HttpOnly cookie instead of storing res.token');
    assert.equal(platformJs.includes('localStorage'), false, 'js/platform.js must not write auth/user data to localStorage');
  });

  it('keeps data/govt_medicines_dataset.json, medicines_data.json, and js/data.js in strict sync (>= 85 medicines)', () => {
    const govtRaw = JSON.parse(readText('data/govt_medicines_dataset.json'));
    const govtMeds = Array.isArray(govtRaw) ? govtRaw : govtRaw.medicines;
    const rootRaw = JSON.parse(readText('medicines_data.json'));
    const rootMeds = Array.isArray(rootRaw) ? rootRaw : rootRaw.medicines;

    const sandbox = { window: {}, globalThis: {} };
    sandbox.self = sandbox.window;
    vm.runInNewContext(readText('js/data.js'), sandbox);
    const dataExport = sandbox.window.AROGYA_DATA || sandbox.globalThis.AROGYA_DATA;
    const jsMeds = (dataExport && dataExport.MEDICINES_DATA) || sandbox.window.MEDICINES_DATA;

    assert.ok(Array.isArray(govtMeds) && govtMeds.length >= 85, `Expected >= 85 medicines, got ${govtMeds.length}`);
    assert.equal(rootMeds.length, govtMeds.length, 'medicines_data.json count must match govt_medicines_dataset.json');
    assert.ok(Array.isArray(jsMeds), 'js/data.js must expose MEDICINES_DATA');
    assert.equal(jsMeds.length, govtMeds.length, 'js/data.js MEDICINES_DATA count must match govt_medicines_dataset.json');

    for (let i = 0; i < govtMeds.length; i++) {
      assert.equal(rootMeds[i].id, govtMeds[i].id, `ID mismatch at index ${i} in medicines_data.json`);
      assert.equal(rootMeds[i].brand_name, govtMeds[i].brand_name, `brand_name mismatch at index ${i} in medicines_data.json`);
      assert.equal(jsMeds[i].id, govtMeds[i].id, `ID mismatch at index ${i} in js/data.js`);
      assert.equal(jsMeds[i].brand_name, govtMeds[i].brand_name, `brand_name mismatch at index ${i} in js/data.js`);
    }
  });

  it('supabase/schema.sql defines all 11 tables with RLS, prescriptions bucket, and seed rows, and .env.example is complete', () => {
    const schema = readText('supabase/schema.sql');
    const tables = [
      'users',
      'otp_codes',
      'partners_medical_stores',
      'partners_pathology_labs',
      'partners_doctors',
      'prescription_scans',
      'store_confirmations',
      'scanner_feedback',
      'notifications',
      'orders',
      'consultations'
    ];

    for (const table of tables) {
      assert.match(
        schema,
        new RegExp(`CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+public\\.${table}\\b`, 'i'),
        `Missing table public.${table} in supabase/schema.sql`
      );
      assert.match(
        schema,
        new RegExp(`ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i'),
        `Missing RLS enablement for public.${table}`
      );
    }

    assert.match(schema, /INSERT\s+INTO\s+storage\.buckets/i);
    assert.ok(schema.includes("'prescriptions'"), 'Missing private prescriptions storage bucket DDL');
    assert.match(schema, /INSERT\s+INTO\s+public\.partners_medical_stores/i);
    assert.match(schema, /INSERT\s+INTO\s+public\.partners_pathology_labs/i);
    assert.match(schema, /INSERT\s+INTO\s+public\.partners_doctors/i);

    const envExample = readText('.env.example');
    const requiredEnvVars = [
      'eqwlaapntuerdqgdpvfd',
      'SUPABASE_URL',
      'SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_STORAGE_BUCKET',
      'GEMINI_API_KEY',
      'SESSION_SECRET',
      'OTP_SECRET',
      'ADMIN_ACCESS_KEY',
      'PARTNER_STORE_ACCESS_KEY',
      'SMTP_HOST',
      'RESEND_API_KEY'
    ];
    for (const key of requiredEnvVars) {
      assert.ok(envExample.includes(key), `.env.example must document ${key}`);
    }
  });

  it('dev-server.js blocks direct static access to sensitive server/data paths with 302 redirect', async () => {
    const blockedPaths = [
      '/lib/db.js',
      '/supabase/schema.sql',
      '/.env',
      '/data/govt_medicines_dataset.json'
    ];

    for (const p of blockedPaths) {
      const res = await apiRequest(srv.baseUrl, p);
      assert.equal(res.status, 302, `Expected 302 redirect for ${p}, got ${res.status}`);
      assert.equal(res.headers.get('location'), '/');
    }
  });

  it('contains zero hardcoded Gemini, Supabase JWT, Resend, or SMTP secrets in repository files', () => {
    const allFiles = listFilesRecursive(ROOT_DIR);
    const textExtensions = new Set(['.js', '.json', '.html', '.css', '.py', '.sql', '.md', '.txt', '.sh', '.example']);
    const secretPatterns = [
      { name: 'Google/Gemini API Key', regex: /AIza[0-9A-Za-z_-]{20,}/ },
      { name: 'JWT / Supabase Service Key', regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
      { name: 'Resend API Key', regex: /\bre_[0-9A-Za-z_]{16,}\b/ },
      { name: 'SMTP Password literal', regex: /SMTP_PASS[ \t]*=[ \t]*(?![ \t]*$)(?!your[-_])[^\r\n]{6,}/ }
    ];

    for (const fullPath of allFiles) {
      const relPath = path.relative(ROOT_DIR, fullPath);
      if (relPath === '.env' || relPath.startsWith('.env.') && relPath !== '.env.example') continue;
      if (relPath.startsWith(`tests${path.sep}`)) continue;
      const ext = path.extname(relPath).toLowerCase();
      if (!textExtensions.has(ext) && relPath !== '.env.example') continue;

      const content = fs.readFileSync(fullPath, 'utf8');
      for (const pat of secretPatterns) {
        assert.equal(
          pat.regex.test(content),
          false,
          `Potential hardcoded ${pat.name} found in ${relPath}`
        );
      }
    }
  });
});
