#!/bin/bash
# ==============================================================================
# ArogyaMitra (आरोग्यमित्र) - Local Development Server Launcher
# ==============================================================================

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

echo "===================================================================="
echo " Starting ArogyaMitra (आरोग्यमित्र) Local Server"
echo " Live Production:   https://arogyamitraai.vercel.app/"
echo " Project Directory: $PROJECT_DIR"
echo " Initializing 90-medicine PMBJP/NLEM-2022/CDSCO SQLite catalog..."
python3 -c "import database; database.init_db()"
echo " Database initialized."
echo " Tip: Set GEMINI_API_KEY in .env for live OCR/chat."
echo " Tip: Set ALLOW_LOCAL_DEMO=1 to enable local pharmacist demo endpoints."
echo "===================================================================="

exec python3 main.py
