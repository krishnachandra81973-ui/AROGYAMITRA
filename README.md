# ArogyaMitra (आरोग्यमित्र)

### Integrated Healthcare, Prescription Salt Scanner, Symptom Triage & Home Care Platform

**Live Platform:** [https://arogyamitraai.vercel.app/](https://arogyamitraai.vercel.app/)

> [!WARNING]
> **Security Notice — Rotate Any Previously Committed API Key Immediately**
> Earlier commits in this repository's history contained a hardcoded/obfuscated Google Gemini API key. Removing it from the current branch does **not** revoke it from git history. Rotate/revoke that key immediately in [Google AI Studio](https://aistudio.google.com/), configure a restricted key strictly via environment variables (`GEMINI_API_KEY`), and confirm your Vercel environment settings.

> [!IMPORTANT]
> **Medical Disclaimer**
> ArogyaMitra provides decision-support, medicine-salt comparison, and care-navigation workflows and does **not** replace a licensed medical practitioner or registered pharmacist. Always verify diagnoses, prescriptions, and medication substitutions with a qualified doctor or registered pharmacist before starting, stopping, or switching any medicine. In a medical emergency (chest pain, difficulty breathing, unconsciousness, severe bleeding, stroke signs, seizure, poisoning, or self-harm risk), **call 112 immediately** or visit the nearest hospital emergency department.

---

## Overview

ArogyaMitra (**आरोग्यमित्र**) is a bilingual (English default + Hindi) healthcare web platform combining:

- **White, Warm Cream & Official Logo Theme:** Layered daylight canvas (`#FAF7F1` warm ivory-cream, `#FFFFFF` cards, `#F2ECE0` soft cream bands) paired with the official logo **Ocean Teal** (`#074B58` / `#0E8480`) and **Herbal Emerald** (`#126B4A`), an **optional dark mode toggle** (`[data-theme="dark"]`), and a bespoke **VFX footer** featuring ambient teal-emerald-cream artwork (`assets/footer-bg.jpg`).
- **Editorial Bilingual Typography:** **Fraunces** (display serif), **Plus Jakarta Sans** (UI body), **Anek Devanagari** (Hindi Devanagari harmony, with Noto Sans Devanagari fallback), and **JetBrains Mono** (codes, OTPs, and clinical IDs).
- **90 Official Government Medicines & Salts:** Synced across `data/govt_medicines_dataset.json`, `medicines_data.json`, and `js/data.js` (`window.AROGYA_DATA`), covering **10 therapeutic classes** sourced from **PMBJP** (Pradhan Mantri Bhartiya Janaushadhi Pariyojana), **NLEM-2022**, and **CDSCO** formulations.
- **Interactive Symptom Triage & Doctor Consultations:** Guided follow-up questions (severity, duration, food intake), deterministic **112** emergency red-flag escalation, optional Gemini enrichment when `GEMINI_API_KEY` is configured, active partner doctor ranking, and consultation booking with patient notifications.
- **Gmail OTP Authentication & Session Security:** Full Name + 10-digit Indian mobile number (`6–9xxxxxxxxx`) + `@gmail.com` OTP verification delivered via **Gmail SMTP** (TLS 465 / STARTTLS 587) or **Resend API**, featuring:
  - **10-minute OTP TTL** and **5-attempt lockout** (HMAC-SHA256 hashed OTP storage)
  - **Sliding-window rate limiting** returning HTTP `429` with `Retry-After` (15 sends/IP and 5 sends/email per 15 min; 25 verify attempts/IP per 15 min)
  - **`HttpOnly`, `Secure` (HTTPS), `SameSite=Lax` cookie-only browser sessions** (`am_session` 7-day patient cookie; `am_store_session` & `am_admin_session` 12-hour portal cookies)
- **Upgraded Prescription Scanner & Partner Confirmation Loop:** Image upload validation (magic bytes, JPEG/PNG/WEBP, 4 MB decoded / 6 MB request cap), Gemini Vision OCR (`gemini-2.5-flash` / `gemini-1.5-flash` when configured) matched against the 90-medicine govt dataset, returning `conditionPredictions`, active generic salts, and numeric `%` confidence. Low/partial confidence scans route through **Admin routing → Partner Medical Store 100% confirmation → Patient notifications + `scanner_feedback` accuracy loop** (with cross-store IDOR protection).
- **Nearest Store COD Medicine Ordering & Home Pathology Checkups:** Pincode/area/city proximity ranking across active partner medical stores and NABL pathology labs, enforcing a strict **Cash on Delivery (`cod_order_request`)** order policy.
- **Company Admin Panel:** Protected portal for managing registered users, routing prescriptions to partner stores, performing CRUD on partner medical stores, pathology labs, and doctors, and updating order statuses.
- **Supabase Persistence (`eqwlaapntuerdqgdpvfd`):** **11 PostgreSQL tables** with Row Level Security (public `anon`/`authenticated` denied; server uses `SUPABASE_SERVICE_ROLE_KEY`), a **private `prescriptions` storage bucket**, and idempotent seed data via [`supabase/schema.sql`](supabase/schema.sql).
- **Browser & HTTP Security Hardening:** Automatic cleanup of legacy `localStorage` keys (including old `dosemitra_*` and superseded `arogyamitra_*` keys), `302` redirects blocking direct static access to server code, DBs, `.env`, `supabase/`, `lib/`, `data/`, and `tests/` on both Vercel and `dev-server.js`, and strict response headers:
  - **Vercel (`vercel.json`):** `Cross-Origin-Opener-Policy: same-origin`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` (plus `Cache-Control: no-store` on `/api/*`).
  - **Local `dev-server.js` (`applyBaselineSecurityHeaders`):** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY` (plus `Cache-Control: no-store, no-cache, must-revalidate` on `/api/*`).

---

## Quick Start (Local Node.js & Automated Tests)

Requires **Node.js >= 20.0.0** (zero runtime npm dependencies required).

```bash
cp .env.example .env
# Fill in Supabase, OTP email (SMTP or RESEND_API_KEY), and secret keys

npm start
# Starts dev-server.js on http://127.0.0.1:3000 with vercel.json rewrites & blocks
```

Run the full automated test suite (**31 tests across 6 suites** using Node's built-in test runner, in-memory store, and mock OTP outbox):

```bash
AROGYAMITRA_USE_MEMORY_STORE=1 OTP_TRANSPORT=mock npm test
# or simply (tests/helpers.js configures the isolated test environment automatically):
npm test
```

| Test Suite | Tests | Coverage |
|---|---|---|
| `tests/auth-otp.test.js` | 5 | Registration validation, Gmail OTP issuance/expiry/lockout, cookies, rate limits |
| `tests/triage-consult.test.js` | 4 | Follow-up symptom questions, remedies/salts, `112` red flags, consultation booking |
| `tests/scanner-feedback.test.js` | 5 | Real sample scanning, blank-image rejection, store confirmation, feedback boost, cross-store IDOR |
| `tests/orders-admin.test.js` | 4 | Proximity ranking, COD-only ordering, admin auth & partner CRUD, Supabase HTTP formatting |
| `tests/challenger-regression.test.js` | 5 | Edge-case regressions, concurrent confirmations, input bounds validation |
| `tests/security-and-dom.test.js` | 8 | Theme/DOM contracts, banned copy checks, 90-med sync, RLS schema, static blocks, secret scan |

---

## Deployment: Vercel + Supabase (`eqwlaapntuerdqgdpvfd`)

The primary deployment runs directly from the repository root with **zero build step** via `vercel.json` (static frontend + Node.js serverless functions in `api/*.js`, `maxDuration: 25s`, `memory: 512 MB`).

### 1. Initialize Supabase Schema
1. Open the Supabase SQL Editor for project **`eqwlaapntuerdqgdpvfd`**.
2. Execute [`supabase/schema.sql`](supabase/schema.sql) (idempotent DDL safe to re-run).
3. Confirm it creates:
   - **11 RLS-enabled tables:** `users`, `otp_codes`, `partners_medical_stores`, `partners_pathology_labs`, `partners_doctors`, `prescription_scans`, `store_confirmations`, `scanner_feedback`, `notifications`, `orders`, `consultations`
   - **Private storage bucket:** `prescriptions` (`public = false`)
   - **Seed partner records:** 4 medical stores, 3 NABL pathology labs (with home packages), and 4 specialist doctors.

### 2. Configure Vercel Environment Variables
Set these under **Vercel Project Settings → Environment Variables** (never commit `.env` or live secrets):

| Variable | Required | Purpose |
|---|---|---|
| `SUPABASE_URL` | Yes | `https://eqwlaapntuerdqgdpvfd.supabase.co` |
| `SUPABASE_ANON_KEY` | Recommended | Public anon key (tables locked down by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-side DB & private storage access (bypasses RLS) |
| `SUPABASE_STORAGE_BUCKET` | Optional | Defaults to `prescriptions` |
| `SESSION_SECRET` | Yes | 32+ char random HMAC secret for signing session cookies |
| `OTP_SECRET` | Yes | 32+ char random HMAC secret for hashing Gmail OTPs |
| `ADMIN_ACCESS_KEY` | Yes | Secret key protecting `/api/admin` & Admin portal login |
| `PARTNER_STORE_ACCESS_KEY` | Yes | Secret key protecting `/api/store` & Partner Store portal login |
| `RESEND_API_KEY` | One email transport | Resend API key for Gmail OTP delivery (takes precedence over SMTP) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | One email transport | e.g. `smtp.gmail.com` / `465` / `true` (or `587` / `false` STARTTLS) |
| `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | One email transport | SMTP credentials and sender header (`ArogyaMitra <...>`) |
| `GEMINI_API_KEY` | Optional | Enables live Gemini Vision OCR (`api/scan.js`) & triage chat enrichment (`api/chat.js`) |
| `ALLOWED_ORIGIN` | Optional | Comma-separated allowed CORS origins (blank = same-origin / localhost) |
| `OTP_TRANSPORT` | Tests only | Set to `mock` **only** in automated tests (never in production) |
| `AROGYAMITRA_USE_MEMORY_STORE` | Tests only | Set to `1` **only** in automated tests (never in production) |

> **Deployment Packaging:** `.vercelignore` excludes Python files, `*.db`, `*.sh`, `dev-server.js`, `tests/`, `supabase/`, `uploads/`, `*.pdf`, and `.env` while keeping `lib/`, `data/`, `medicines_data.json`, `assets/`, and `samples/` deployed for serverless functions and UI.

---

## API Reference (Vercel Serverless Functions)

`vercel.json` maps friendly auth/store paths via rewrites (e.g., `/api/auth/send-otp` → `/api/auth?action=send-otp`).

| Endpoint | Methods | Auth & Behavior |
|---|---|---|
| `/api/auth` (`send-otp`, `verify-otp`, `session`, `logout`) | `GET`, `POST` | Public OTP flow with rate limiting (`429` + `Retry-After`), 10-min TTL, 5-attempt lockout, and `am_session` cookie |
| `/api/chat` | `POST` | Interactive symptom triage (follow-up questions, `112` red-flag escalation, optional Gemini enrichment) |
| `/api/scan` | `POST` | Prescription image OCR & salt matching with `conditionPredictions` and numeric `%` confidence |
| `/api/prescriptions` (`?action=image&id=...`) | `GET`, `POST` | Patient/Admin scan submission & private prescription image streaming |
| `/api/consultations` | `GET`, `POST` | Patient consultation listing & booking against active partner doctors |
| `/api/partners` | `GET` | Public active medical stores, pathology labs, and doctors ranked nearest to pincode/area/city |
| `/api/orders` | `GET`, `POST` | Patient home medicine & pathology orders (strictly `cod_order_request` COD policy) |
| `/api/notifications` | `GET`, `PATCH` | Patient notification feed & mark-read/mark-all-read |
| `/api/store` (`login`, `session`, `logout`, `queue`, `confirm`) | `GET`, `POST` | Partner medical store portal (`PARTNER_STORE_ACCESS_KEY` / `am_store_session`); confirms prescriptions at 100%, notifies patient, writes `scanner_feedback` |
| `/api/admin` (`login`, `session`, `logout`, `users`, `prescriptions`, `route-prescription`, `partners`, `orders`) | `GET`, `POST`, `PATCH`, `DELETE` | Company Admin portal (`ADMIN_ACCESS_KEY` / `am_admin_session`); user directory, routing, partner CRUD, order status |

> Note: Rate limiting in `lib/rate-limit.js` uses a sliding-window in-memory store per serverless instance; pair with edge/WAF rules for distributed multi-region abuse protection.

---

## Project Structure

```text
.
├── index.html                        # Single-page web app (served from root)
├── package.json                      # Node >=20 metadata & start/test scripts
├── vercel.json                       # Rewrites, sensitive-path redirects, COOP/HSTS/security headers
├── dev-server.js                     # Local Node server mirroring Vercel rewrites & blocks
├── .env.example                      # Environment variable template (no real secrets)
├── .gitignore                        # Git exclusions (keeps arogyamitra.db & legacy dosemitra.db ignored)
├── .vercelignore                     # Vercel deploy exclusions (keeps lib/, data/, medicines_data.json)
├── css/
│   ├── tokens.css                    # White + warm cream + logo ocean-teal/emerald & dark theme tokens
│   ├── base.css                      # Reset, typography, .hidden, scroll-reveal & reduced-motion rules
│   ├── components.css                # Header, nav, buttons, modals, drawers, tables & cards
│   └── pages.css                     # Landing, triage, scanner, store, catalog, orders, admin & VFX footer
├── js/
│   ├── data.js                       # Synced 90-medicine catalog & UI data (window.AROGYA_DATA)
│   ├── i18n.js                       # English (default) & Hindi translations (arogyamitra_lang_v2)
│   ├── app.js                        # Core SPA routing, theme toggle, legacy localStorage cleanup & Rx UI
│   └── platform.js                   # OTP auth, triage/consultations, orders, notifications, store & admin UI
├── data/
│   └── govt_medicines_dataset.json   # Canonical 90-medicine PMBJP/NLEM-2022/CDSCO JSON with metadata
├── medicines_data.json               # Root synced 90-medicine catalog JSON
├── assets/                           # logo-mark.png/svg, logo-badge.png, hero/demo Rx SVGs, footer-bg.jpg
├── favicon.png / favicon.svg         # App icons
├── samples/                          # Prescription sample images (sample1.jpg .. sample4.jpg, reference JPEG)
├── api/                              # 10 Vercel serverless functions (admin, auth, chat, consultations,
│                                     # notifications, orders, partners, prescriptions, scan, store)
├── lib/                              # Shared backend modules (auth, db, govt-dataset, http, mailer,
│                                     # otp, rate-limit, scanner, supabase, triage)
├── supabase/
│   └── schema.sql                    # 11 RLS tables, private prescriptions bucket & seed partner rows
├── tests/                            # 6 Node test suites (31 tests) + helpers.js
├── main.py / database.py / fuzzy_matcher.py / gemini_chat.py / gemini_vision.py / run_demo.sh
│                                     # Optional local Python SQLite prototype server (not deployed to Vercel)
└── uploads/                          # Local upload directory (.gitkeep preserved; contents .gitignored)
```

---

## Optional Local Python Prototype Server (`main.py`)

For standalone local SQLite experimentation (`arogyamitra.db`, zero external Python packages):

```bash
cp .env.example .env
chmod +x run_demo.sh
ALLOW_LOCAL_DEMO=1 ./run_demo.sh
# or: ALLOW_LOCAL_DEMO=1 python3 main.py
```

By default `main.py` binds to `127.0.0.1:8080` and keeps `/api/pharmacist/*` and `POST /api/config/gemini-key` fail-closed unless `PHARMACIST_API_TOKEN` or loopback `ALLOW_LOCAL_DEMO=1` / `ALLOW_LOCAL_KEY_CONFIG=1` is set.

| Variable | Default | Purpose |
|---|---|---|
| `HOST` / `PORT` | `127.0.0.1` / `8080` | Local Python server bind interface and port |
| `ALLOWED_ORIGIN` | *(empty = same-origin / localhost)* | Optional comma-separated allowed CORS origins |
| `GEMINI_API_KEY` | *(empty)* | Required for live Gemini OCR & chat (strictly env-only) |
| `AROGYAMITRA_DB_PATH` | `arogyamitra.db` | SQLite database file path (replaces legacy `dosemitra.db`) |
| `PHARMACIST_API_TOKEN` | *(empty)* | Bearer token required for `/api/pharmacist/*` when set |
| `ALLOW_LOCAL_DEMO` | `0` | Set `1` to allow loopback access to `/api/pharmacist/*` |
| `ALLOW_LOCAL_KEY_CONFIG` | `0` | Set `1` to allow loopback `POST /api/config/gemini-key` |
| `DEFAULT_PHARMACIST_ID` | `LOCAL-DEMO-PHARM` | Default reviewer ID recorded in local SQLite |

> **Legacy DB Migration Note:** If you still have a local SQLite file named `dosemitra.db` from an earlier revision, either set `AROGYAMITRA_DB_PATH=dosemitra.db` or rename it to `arogyamitra.db`. Both filenames remain listed in `.gitignore` so local databases are never committed.

---

## Privacy & DPDP Act 2023 Notice

- **Access Control & Minimization:** Production database tables in Supabase deny direct public `anon`/`authenticated` PostgREST access via RLS; prescription images are stored in the **private** `prescriptions` bucket and served only through authenticated ownership/role checks in `/api/prescriptions?action=image`.
- **Browser Hygiene:** Session state stays in `HttpOnly`, `SameSite=Lax`, `Secure` (HTTPS) cookies rather than `localStorage`; legacy browser keys are cleared automatically on app startup.
- **External AI Processing:** When `GEMINI_API_KEY` is configured, submitted symptom text or prescription images are sent to Google's Gemini API under your API account's terms. Complete formal legal and compliance review under the **DPDP Act 2023** before onboarding real patient health data at scale.

---

## License & Status

Built under the **Aavishkaar Young Entrepreneurs Program (YEP) 2026** initiative. Reference MRP vs PMBJP prices and partner seed entries included in the repository are illustrative reference data and must be verified against current official PMBJP lists and licensed partner pharmacies/labs before clinical or commercial fulfillment.
