# ArogyaMitra AI (आरोग्यमित्र)

### Prescription Literacy & PMBJP Jan Aushadhi Generic Salt Awareness Platform

> [!WARNING]
> **Security Notice — Rotate Any Previously Committed API Key Immediately**
> Earlier commits in this repository's history contained a hardcoded/base64-obfuscated Google Gemini API key. Removing it from the current branch does **not** revoke it from git history. Rotate/revoke that key immediately in [Google AI Studio](https://aistudio.google.com/), configure a new restricted key only via environment variables (`GEMINI_API_KEY`), and verify Vercel environment settings.

> [!IMPORTANT]
> **Medical Disclaimer**
> ArogyaMitra AI is an **informational and educational decision-support prototype only**. It does **not** diagnose diseases, prescribe medications, or replace a licensed medical practitioner or registered pharmacist. Always consult a qualified doctor or pharmacist before starting, stopping, or switching any medication. In a medical emergency (such as chest pain, difficulty breathing, unconsciousness, severe bleeding, stroke signs, seizure, or poisoning), **call 112 immediately** or visit the nearest emergency hospital.

---

## Overview

ArogyaMitra AI helps patients and caregivers understand prescriptions in Hindi and English, explore equivalent active chemical salts (API) available through **Pradhan Mantri Bhartiya Janaushadhi Pariyojana (PMBJP)** reference data, and review potential cost differences using a human-in-the-loop pharmacist verification demo workflow.

Key capabilities:
- **Live Gemini Vision Prescription Decoder (when configured):** Reads uploaded prescription images (`JPEG`, `PNG`, `WEBP`) via `GEMINI_API_KEY`. When unconfigured or when an API error occurs, the app reports an honest `unconfigured`/`error` status instead of fabricating mock prescriptions or fake confidence scores.
- **Reference PMBJP Catalog:** 40 reference Indian medicines synced in `medicines_data.json` / `js/data.js` (and seeded in SQLite for the optional local Python server), with pack-unit labels, active salts, and conservative single-prescription comparisons.
- **Bilingual AI Information Assistant:** Hindi & English guidance with emergency red-flag (**112**) escalation and safe HTML-escaped output rendering.
- **Pharmacist Review Demo Queue:** Human-in-the-loop review interface showing how low-confidence items are flagged for verification.

---

## Deployment Modes

### 1. Primary Deployment: Vercel (Static + Serverless Functions)

The live site is served directly from the repository root with zero build step:
- Static frontend: `index.html`, `css/`, `js/`, `assets/`, `favicon.svg`, `samples/`, `medicines_data.json`
- Serverless functions:
  - `POST /api/chat` (`api/chat.js`) — Bilingual AI health literacy assistant with `112` red-flag escalation and offline fallback when `GEMINI_API_KEY` is unset.
  - `POST /api/scan` (`api/scan.js`) — Prescription Vision OCR via Gemini when `GEMINI_API_KEY` is set; returns honest `{ mode: "demo", configured: false }` when unset.

**Required Vercel configuration:**
1. Set **`GEMINI_API_KEY`** in **Vercel Project Settings → Environment Variables**.
2. Deploy from this repo root (`vercel.json` configures static hosting, serverless API functions, and security headers).

### 2. Optional Local Development: Python Backend (`main.py`)

For local testing with SQLite persistence (`arogyamitra.db`, zero external Python packages required):

```bash
cp .env.example .env
# Optional: set GEMINI_API_KEY in .env for live Vision OCR & chat

chmod +x run_demo.sh
ALLOW_LOCAL_DEMO=1 ./run_demo.sh
```

Or run directly:

```bash
ALLOW_LOCAL_DEMO=1 python3 main.py
```

By default `main.py` binds to `127.0.0.1:8080`, disables wildcard CORS, blocks access to dotfiles/source/DB files, validates upload magic bytes (6 MB max), and keeps `/api/pharmacist/*` and `POST /api/config/gemini-key` fail-closed:

| Variable | Default | Purpose |
|---|---|---|
| `HOST` / `PORT` | `127.0.0.1` / `8080` | Local bind interface and port |
| `ALLOWED_ORIGIN` | *(empty = same-origin / localhost)* | Optional comma-separated allowed CORS origins |
| `GEMINI_API_KEY` | *(empty)* | Required for live Gemini OCR & chat (strictly env-only) |
| `AROGYAMITRA_DB_PATH` | `arogyamitra.db` | SQLite database file path (replaces legacy `dosemitra.db`) |
| `PHARMACIST_API_TOKEN` | *(empty)* | Bearer token required for `/api/pharmacist/*` when set |
| `ALLOW_LOCAL_DEMO` | `0` | Set `1` to allow loopback demo access to `/api/pharmacist/*` |
| `ALLOW_LOCAL_KEY_CONFIG` | `0` | Set `1` to allow loopback `POST /api/config/gemini-key` |

> Legacy compatibility: If you have an existing local `dosemitra.db`, point `AROGYAMITRA_DB_PATH=dosemitra.db` or rename it to `arogyamitra.db`.

---

## Project Structure

```text
.
├── index.html              # Single-page web app (served from root)
├── css/                    # Design system stylesheets (tokens, base, components, pages)
├── js/                     # Canonical data, i18n, and client scripts
├── assets/                 # Optimized SVG brand marks
├── favicon.svg             # App icon
├── samples/                # Demo prescription images (sample1.jpg .. sample4.jpg)
├── medicines_data.json     # Canonical PMBJP reference catalog JSON
├── api/
│   ├── chat.js             # Vercel serverless AI chat endpoint
│   └── scan.js             # Vercel serverless prescription scan endpoint
├── vercel.json             # Vercel routing & security headers
├── main.py                 # Optional local Python HTTP/API server
├── database.py             # SQLite schema & reference medicine seed
├── gemini_vision.py        # Python Gemini Vision client (env-only, no fake fallback)
├── gemini_chat.py          # Python Gemini chat client (HTML-escaped, 112 escalation)
├── fuzzy_matcher.py        # Token-sort catalog matcher & Hindi summary generator
├── run_demo.sh             # Local Python server launcher
├── .env.example            # Environment variable template (no real secrets)
└── uploads/                # Local uploaded scan storage (.gitignored)
```

---

## API Reference

### Vercel Serverless Endpoints
| Endpoint | Method | Description |
|---|---|---|
| `/api/chat` | `POST` | Informational health chat with emergency `112` detection (`mode: "live" \| "demo"`). |
| `/api/scan` | `POST` | Prescription OCR via Gemini Vision (`imageBase64`, `mimeType`, `lang`). |

### Optional Local Python Endpoints (`main.py`)
| Endpoint | Method | Auth / Notes |
|---|---|---|
| `/api/scan-prescription` | `POST` | Validates image magic bytes (max 6 MB) & restricts `sample_path` to `samples/`. Returns `unconfigured`/`error` honestly if Gemini is unavailable. |
| `/api/chat` | `POST` | Gemini chat with HTML escaping, `112` red-flag banner, and offline reference fallback. |
| `/api/medicines/search` | `GET` | Search SQLite `medicines_master` catalog (`?q=...`). |
| `/api/samples` | `GET` | Lists demo images in `samples/`. |
| `/api/pharmacist/queue` | `GET` | Requires `PHARMACIST_API_TOKEN` or loopback + `ALLOW_LOCAL_DEMO=1`. |
| `/api/pharmacist/approve` | `POST` | Requires `PHARMACIST_API_TOKEN` or loopback + `ALLOW_LOCAL_DEMO=1`. |
| `/api/config/gemini-status` | `GET` | Returns boolean `configured` status only (no key characters). |
| `/api/config/gemini-key` | `POST` | Disabled by default; requires loopback **and** `ALLOW_LOCAL_KEY_CONFIG=1`. |
| `/api/whatsapp-webhook` | `POST` | Local TwiML placeholder notice (no live Twilio signature check or OCR wired). |

---

## Privacy & DPDP Act 2023 Notice

- **Demo / Prototype Scope:** Treat this prototype as an educational demo. Do **not** upload sensitive personal health information (PHI) or third-party patient records without explicit consent.
- **Data Minimization:** In the local Python server, uploaded prescription images are saved to `uploads/` only when live OCR runs; delete `uploads/` and `arogyamitra.db` anytime to purge local data.
- **No Ad Selling / Transparency:** When `GEMINI_API_KEY` is configured, chat text or uploaded images are sent to Google's Gemini API for processing under your API account's terms. Legal/compliance review for production DPDP Act 2023 deployment is required before real patient onboarding.

---

## License & Status

Prototype built for **Aavishkaar Young Entrepreneurs Program (YEP) 2026**. Reference prices and financial projections shown in demo views are **illustrative only** and must be verified against official PMBJP lists and licensed pharmacies.
