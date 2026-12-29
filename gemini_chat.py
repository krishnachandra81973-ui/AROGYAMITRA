"""
ArogyaMitra (आरोग्यमित्र) - Clinical Information Assistant & Gemini Integration
Reads GEMINI_API_KEY strictly from the environment, escapes all HTML before safe
markdown rendering, enforces red-flag 112 escalation, and aligns reference prices
with database.py / medicines_data.json (90 PMBJP / NLEM-2022 / CDSCO formulations).
"""

import html
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional

import database

CANDIDATE_MODELS = ("gemini-2.5-flash", "gemini-1.5-flash")

SAFETY_DISCLAIMER = (
    "Care guidance & salt reference — consult a licensed doctor or partner medical store "
    "before starting, stopping, or switching medicines. In an emergency, call 112 immediately."
)

EMERGENCY_PATTERNS = [
    r"\bchest\s*pain\b",
    r"\bheart\s*attack\b",
    r"\bcan(?:'|no)?t\s*breathe\b",
    r"\bbreathing\s*(?:difficulty|problem|trouble)\b",
    r"\bshortness\s*of\s*breath\b",
    r"\bunconscious\b",
    r"\bfainted\b",
    r"\bsevere\s*bleeding\b",
    r"\bheavy\s*bleeding\b",
    r"\bstroke\b",
    r"\bparalysis\b",
    r"\bseizure\b",
    r"\bfits\b",
    r"\bpoison(?:ing|ed)?\b",
    r"\boverdose\b",
    r"\bsuicide\b",
    r"\bself[\s-]*harm\b",
    r"\bkill\s*myself\b",
    r"सीने\s*में\s*दर्द",
    r"सांस\s*(?:नहीं|लेने\s*में\s*(?:तकलीफ|दिक्कत))",
    r"बेहोश",
    r"तेज़?\s*खून",
    r"खून\s*बह\s*रहा",
    r"जहर",
    r"ओवरडोज़?",
    r"आत्महत्या",
    r"लकवा",
    r"दौरा",
    r"sine\s*me\s*dard",
    r"saans\s*nahi",
    r"behosh",
    r"khoon\s*bah",
    r"zahar",
]

SYSTEM_PROMPT_CHAT = """
You are "ArogyaMitra (आरोग्यमित्र)", an end-to-end Indian healthcare triage, doctor consultation, and PMBJP Jan Aushadhi generic-salt care assistant.

LANGUAGE RULE:
Reply in the exact same language and script the user used:
- Hinglish -> natural Hinglish
- Hindi (Devanagari) -> clear, simple Hindi
- English -> clear English

STRICT SAFETY RULES:
1. CARE GUIDANCE & CONSULTATION: Never replace a registered physician's evaluation or prescription; ask relevant follow-up questions for symptoms and encourage booking a partner doctor consultation when clinical evaluation is needed.
2. EMERGENCY RED FLAGS: If symptoms suggest chest pain, breathing difficulty, unconsciousness, severe bleeding, stroke, seizure, poisoning/overdose, or self-harm, immediately instruct the user to call **112** or go to the nearest emergency hospital first.
3. GENERIC MEDICINE AWARENESS: When discussing medicines, mention the active chemical salt (API) and note that equivalent generic options may be available at Pradhan Mantri Bhartiya Janaushadhi Kendras (PMBJP). Explicitly advise checking with a registered doctor or licensed pharmacist before switching.
4. DO NOT FABRICATE: Do not invent exact prices, clinical guarantees, or personalized doses. Note uncertainty clearly whenever details are missing or patient-specific (pregnancy, children, kidney/liver disease, allergies).
5. Always end medical/medicine responses with a brief reminder to consult a licensed doctor or pharmacist.
6. Format neatly with short bullet points (•) and bold keywords (**word**).
"""


def get_gemini_api_key() -> str:
    """Strictly read GEMINI_API_KEY from environment variables."""
    return os.environ.get("GEMINI_API_KEY", "").strip()


def set_gemini_api_key(new_key: str) -> bool:
    """Updates GEMINI_API_KEY in runtime environment and local .env file (mode 0600)."""
    clean_key = new_key.strip()
    if not clean_key or any(ch in clean_key for ch in ("\n", "\r", "\x00")):
        raise ValueError("Invalid API key format.")

    os.environ["GEMINI_API_KEY"] = clean_key
    env_path = Path(__file__).resolve().parent / ".env"

    lines = []
    found = False
    if env_path.exists():
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                if line.strip().startswith("GEMINI_API_KEY="):
                    lines.append(f"GEMINI_API_KEY={clean_key}\n")
                    found = True
                else:
                    lines.append(line)
    if not found:
        lines.insert(0, f"GEMINI_API_KEY={clean_key}\n")

    with open(env_path, "w", encoding="utf-8") as f:
        f.writelines(lines)
    try:
        os.chmod(env_path, 0o600)
    except OSError:
        pass
    return True


def is_emergency_query(text: str) -> bool:
    """Detects acute emergency / red-flag keywords across English, Hindi, and Hinglish."""
    lower = (text or "").lower()
    return any(re.search(pattern, lower) for pattern in EMERGENCY_PATTERNS)


def build_red_flag_banner_html() -> str:
    return (
        "<div style='background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; "
        "border-radius:8px; padding:10px 12px; margin-bottom:10px; line-height:1.45;'>"
        "<strong>🚨 आपातकालीन चेतावनी / Emergency Alert:</strong> "
        "ये लक्षण गंभीर हो सकते हैं। कृपया तुरंत <strong>112</strong> पर कॉल करें या नज़दीकी अस्पताल के "
        "आपातकालीन विभाग (Emergency Room) में जाएं। इस चैट के उत्तर का इंतज़ार न करें।"
        "</div>"
    )


def format_markdown_to_rich_html(text: str) -> str:
    """Escapes all raw HTML first, then applies safe inline markdown formatting."""
    if not text:
        return ""

    # Escape untrusted content BEFORE applying any HTML tags
    safe_text = html.escape(str(text), quote=True)

    # Process safe headings line-by-line and lists without raw HTML passthrough
    lines = safe_text.splitlines()
    formatted_lines = []
    in_list = False

    def apply_inline_md(s: str) -> str:
        s = re.sub(
            r"\*\*([^\n*]+?)\*\*",
            r"<strong style='color:var(--text-main, var(--text)); font-weight:700;'>\1</strong>",
            s,
        )
        s = re.sub(r"(?<!\*)\*([^\n*]+?)\*(?!\*)", r"<em>\1</em>", s)
        return s

    for line in lines:
        line_strip = line.strip()
        if line_strip.startswith("### "):
            if in_list:
                formatted_lines.append("</ul>")
                in_list = False
            heading = apply_inline_md(line_strip[4:].strip())
            formatted_lines.append(
                "<h4 style='font-size:0.95rem; font-weight:800; color:var(--text-main, var(--text)); "
                "margin:10px 0 6px 0; border-left:3px solid var(--primary); padding-left:8px;'>"
                f"{heading}</h4>"
            )
        elif line_strip.startswith("## "):
            if in_list:
                formatted_lines.append("</ul>")
                in_list = False
            heading = apply_inline_md(line_strip[3:].strip())
            formatted_lines.append(
                "<h3 style='font-size:1.05rem; font-weight:900; color:var(--primary-text, var(--primary)); "
                f"margin:12px 0 8px 0;'>{heading}</h3>"
            )
        elif re.match(r"^[\*\-•]\s+", line_strip):
            content = apply_inline_md(re.sub(r"^[\*\-•]\s+", "", line_strip))
            if not in_list:
                formatted_lines.append(
                    "<ul style='margin:6px 0; padding-left:18px; display:flex; flex-direction:column; gap:4px;'>"
                )
                in_list = True
            formatted_lines.append(f"<li style='line-height:1.4;'>{content}</li>")
        elif line_strip:
            if in_list:
                formatted_lines.append("</ul>")
                in_list = False
            formatted_lines.append(
                f"<div style='margin-bottom:6px; line-height:1.45;'>{apply_inline_md(line_strip)}</div>"
            )
        else:
            if in_list:
                formatted_lines.append("</ul>")
                in_list = False
            formatted_lines.append("<div style='height:4px;'></div>")

    if in_list:
        formatted_lines.append("</ul>")

    return "\n".join(formatted_lines)


def build_medicine_clinical_card(med: dict) -> str:
    """Creates an escaped, accessible reference card for a matched medicine."""
    branded_mrp = float(med.get("branded_mrp") or 0.0)
    jan_rate = float(med.get("jan_aushadhi_rate") or 0.0)
    saved_amt = round(branded_mrp - jan_rate, 2)
    saved_pct = round((saved_amt / branded_mrp) * 100) if branded_mrp > 0 else 0

    brand_name = html.escape(str(med.get("brand_name") or ""), quote=True)
    strength = html.escape(str(med.get("strength") or ""), quote=True)
    chemical_salt = html.escape(str(med.get("chemical_salt") or ""), quote=True)
    generic_name = html.escape(str(med.get("generic_salt_name") or ""), quote=True)
    purpose = html.escape(str(med.get("disease_purpose") or ""), quote=True)
    precautions = html.escape(str(med.get("precautions") or ""), quote=True)

    return f"""
    <div style="background:var(--surface, var(--bg-card)); border:1px solid var(--border); border-radius:12px; padding:12px; margin-top:6px;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:1px solid var(--border); padding-bottom:8px; margin-bottom:8px;">
        <div>
          <span style="font-size:0.95rem; font-weight:800; color:var(--text, var(--text-main));">💊 {brand_name}</span>
          <span style="font-size:0.75rem; color:var(--text-muted); font-family:monospace;">({strength})</span>
          <div style="font-size:0.76rem; color:var(--primary-text, var(--primary)); font-weight:700; margin-top:2px;">
            साल्ट: {chemical_salt}
          </div>
        </div>
        <span style="background:#dcfce7; color:#166534; font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px;">
          Reference Salt Info
        </span>
      </div>

      <div style="background:var(--success-bg, #dcfce7); border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:10px;">
        <div style="font-size:0.75rem; font-weight:800; color:var(--success, #166534); margin-bottom:4px;">
          संदर्भ कीमत तुलना (अनुमानित MRP बनाम PMBJP):
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; font-size:0.75rem;">
          <div>ब्रांडेड MRP: <strong style="text-decoration:line-through; color:var(--text-muted);">₹{branded_mrp:.2f}</strong></div>
          <div>जन औषधि दर: <strong style="color:var(--primary-text, var(--primary)); font-size:0.85rem;">₹{jan_rate:.2f}</strong></div>
          <div>अंतर: <strong style="color:var(--success, #166534);">₹{saved_amt:.2f} ({saved_pct}%)</strong></div>
        </div>
        <div style="font-size:0.72rem; color:var(--text-muted); margin-top:4px;">
          जेनेरिक नाम: <strong>{generic_name}</strong>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:6px; font-size:0.78rem;">
        <div style="background:var(--surface-muted, rgba(13, 148, 136, 0.06)); border-radius:6px; padding:6px 10px; border-left:3px solid var(--primary);">
          <strong>सामान्य उपयोग:</strong><br>{purpose}
        </div>
        <div style="background:var(--warn-bg, #fef3c7); color:var(--warn, #92400e); border-radius:6px; padding:6px 10px; border-left:3px solid var(--warn, #92400e);">
          <strong>सामान्य सावधानियां:</strong><br>{precautions}
        </div>
      </div>

      <div style="margin-top:8px; font-size:0.72rem; color:var(--text-muted);">
        दवा बदलने या लेने से पहले पंजीकृत डॉक्टर या पार्टनर मेडिकल स्टोर से सलाह व पुष्टि लें।
      </div>
    </div>
    """


def search_catalog_for_query(query: str) -> Optional[dict]:
    """Finds a matching medicine from the SQLite reference catalog."""
    q = (query or "").lower().strip()
    stopwords = {
        "kya", "hai", "aur", "theek", "dawa", "dawai", "medicine", "tablet", "tablets", "capsule",
        "kisko", "kaise", "lenge", "le", "batao", "side", "effect", "effects", "rate", "cost",
        "price", "kitna", "jan", "aushadhi", "janaushadhi", "kendra", "center", "kaha", "milegi",
        "shop", "asli", "nakli", "quality", "arogyamitra", "parcha", "prescription", "generic", "branded",
    }
    words = [w for w in re.findall(r"[a-zA-Z0-9]+", q) if len(w) >= 3 and w not in stopwords]
    if not words:
        return None

    all_meds = database.get_all_medicines()

    # 1. Exact whole-token brand name match
    for w in words:
        for m in all_meds:
            b_words = [bw.lower() for bw in re.findall(r"[a-zA-Z0-9]+", m["brand_name"])]
            if w in b_words:
                return m

    # 2. Substring match on brand name or chemical salt
    for w in words:
        for m in all_meds:
            if w in m["brand_name"].lower() or w in m["chemical_salt"].lower():
                return m

    return None


def clinical_knowledge_engine(user_msg: str) -> str:
    """
    Local clinical support fallback using database.py reference prices and safety reminders.
    """
    m = (user_msg or "").lower().strip()

    # Priority 1: General & Informational Queries
    if any(w in m for w in ["kendra", "center", "kaha milegi", "kaha milega", "shop", "address", "kaha pe"]):
        return format_markdown_to_rich_html("""
### 📍 जन औषधि केंद्र (PMBJP Kendra) कैसे खोजें?

• **नेटवर्क:** भारत भर में सरकारी व मान्यता प्राप्त जन औषधि केंद्र उपलब्ध हैं।
• **स्थान:** अक्सर जिला अस्पतालों, सरकारी मेडिकल कॉलेज परिसरों और मुख्य बाजारों के पास स्थित होते हैं।
• **आधिकारिक ऐप:** पिनकोड के अनुसार नज़दीकी केंद्र और स्टॉक देखने के लिए भारत सरकार के **'Jan Aushadhi Sugam'** ऐप का उपयोग करें।
• **सुरक्षा सलाह:** दवा लेते समय अपने डॉक्टर का मूल पर्चा साथ रखें और फार्मासिस्ट से साल्ट व ताकत की पुष्टि करें।
""")

    if any(w in m for w in ["asli", "nakli", "quality", "barabar", "karyakshamta", "fayda", "sahi hai", "surakshit"]):
        return format_markdown_to_rich_html("""
### 🛡️ जन औषधि जेनेरिक दवाइयों के बारे में

• **समान सक्रिय साल्ट:** मानक जेनेरिक दवाइयों में वही Active Pharmaceutical Ingredient (API) होता है जो ब्रांडेड दवा में होता है।
• **गुणवत्ता जांच:** PMBJP केंद्रों पर उपलब्ध दवाइयां मानक परीक्षण प्रक्रिया से गुजरती हैं।
• **कीमत में अंतर क्यों?:** ब्रांडिंग और विज्ञापन खर्च न होने के कारण जेनेरिक दवाइयों की कीमत प्रायः काफी कम होती है।
• **सुरक्षा सलाह:** किसी भी पुरानी या संवेदनशील दवा को बदलने से पहले अपने डॉक्टर या पंजीकृत फार्मासिस्ट से परामर्श अवश्य लें।
""")

    if any(w in m for w in ["arogyamitra", "आरोग्यमित्र", "kya karta hai", "about", "aavishkaar"]):
        return format_markdown_to_rich_html("""
### 🩺 ArogyaMitra (आरोग्यमित्र) के बारे में

• **उद्देश्य:** मरीजों को डॉक्टर के पर्चे की जानकारी सरल भाषा में समझने और PMBJP जन औषधि जेनेरिक साल्ट के बारे में जागरूक होने में सहायता करना।
• **लाइव वेब पोर्टल:** https://arogyamitraai.vercel.app/
• **मुख्य सुविधाएँ:**
  - प्रिस्क्रिप्शन पढ़ने में सहायक AI OCR (जब live API कॉन्फ़िगर हो)।
  - 90 PMBJP / NLEM-2022 / CDSCO संदर्भ दवाओं से जेनेरिक साल्ट और अनुमानित MRP तुलना।
  - फार्मासिस्ट समीक्षा (Human-in-the-Loop) प्रमुख वर्कफ़्लो।
  - हिंदी/अंग्रेज़ी सहायता और सुरक्षा चेतावनियाँ।
• **परामर्श व सहायता:** किसी भी गंभीर लक्षण के लिए हमारे पार्टनर डॉक्टर से परामर्श बुक करें। आपातकाल में **112** पर कॉल करें।
""")

    # Priority 2: Specific medicine match from SQLite reference catalog
    matched_med = search_catalog_for_query(m)
    if matched_med:
        safe_brand = html.escape(str(matched_med["brand_name"]), quote=True)
        prefix_msg = (
            "<div style='font-size:0.84rem; margin-bottom:6px;'>"
            f"<strong>नमस्ते!</strong> संदर्भ डेटाबेस में <strong>{safe_brand}</strong> की जानकारी नीचे दी गई है:"
            "</div>"
        )
        return prefix_msg + build_medicine_clinical_card(matched_med)

    # Priority 3: Common symptom & awareness topics (prices synced with database.py)
    if any(w in m for w in ["bukhar", "fever", "feverish", "taap", "body pain", "badan dard", "sar dard", "headache"]):
        return format_markdown_to_rich_html("""
### 🌡️ बुखार व बदन दर्द (Fever & Body Ache) — सामान्य जानकारी

• **संदर्भ दवा (OTC उदाहरण):** **Paracetamol 650mg** (जैसे Dolo 650)।
• **संदर्भ दर (डेटाबेस अनुसार):** ब्रांडेड MRP **₹34.00** बनाम जन औषधि **₹9.50** (~72% अंतर; पैक व स्थान के अनुसार वास्तविक दर अलग हो सकती है)।
• **सामान्य सावधानियां:**
  - भोजन के बाद पानी के साथ लें; खाली पेट न लें।
  - बिना डॉक्टर की सलाह के 24 घंटे में 4 गोलियों से अधिक न लें; लिवर रोगी या बच्चों के लिए डॉक्टर से पूछें।
• **डॉक्टर को कब दिखाएं:** बुखार 102°F से अधिक हो, 3 दिन से न उतरे, या ठंड लगकर कंपकंपी हो। सांस लेने में दिक्कत या बेहोशी पर तुरंत **112** पर कॉल करें।
""")

    if any(w in m for w in ["gas", "acidity", "jalan", "heartburn", "pet kharab", "khali pet", "pan", "pantocid"]):
        return format_markdown_to_rich_html("""
### 💨 गैस, एसिडिटी व सीने में जलन — सामान्य जानकारी

• **सामान्य साल्ट:** **Pantoprazole 40mg** (Pan 40 समकक्ष) या **Pantoprazole + Domperidone** (Pan-D समकक्ष)।
• **संदर्भ दर (डेटाबेस अनुसार):**
  - *Pan 40:* ब्रांडेड MRP **₹98.00** बनाम जन औषधि **₹12.50** (~87% अंतर)।
  - *Pan-D:* ब्रांडेड MRP **₹195.00** बनाम जन औषधि **₹27.00** (~86% अंतर)।
• **सामान्य उपयोग समय:** अक्सर डॉक्टर नाश्ते से 30 मिनट पहले खाली पेट लेने की सलाह देते हैं।
• **चेतावनी:** सीने में तेज़ दर्द, पसीना या सांस फूलना हार्ट अटैक का संकेत हो सकता है — ऐसा होने पर तुरंत **112** पर कॉल करें। दवा बदलने से पहले डॉक्टर से सलाह लें।
""")

    if any(w in m for w in ["khasi", "cough", "zukam", "cold", "gala", "sore throat", "sneezing", "chheenk"]):
        return format_markdown_to_rich_html("""
### 🤧 सर्दी, जुकाम व खांसी — सामान्य जानकारी

• **एलर्जी/छींक संदर्भ साल्ट:** **Cetirizine 10mg** (Cetzine 10: ब्रांडेड MRP **₹24.00** बनाम जन औषधि **₹4.50**, ~81% अंतर)।
• **बलगम वाली खांसी संदर्भ:** **Ambroxol + Levosalbutamol + Guaiphenesin Syrup** (Ascoril-LS 100ml Syrup: ब्रांडेड MRP **₹125.00** बनाम जन औषधि **₹28.00**, ~78% अंतर)।
• **सामान्य देखभाल:** गुनगुने पानी से गरारे, भाप और पर्याप्त तरल पदार्थ लें।
• **कब डॉक्टर को दिखाएं:** खांसी 2 हफ्ते से अधिक रहे, तेज़ बुखार हो, खून आए या सांस लेने में तकलीफ हो। आपातकाल में **112** पर कॉल करें।
""")

    if any(w in m for w in ["sugar", "diabetes", "diabetic", "madhumeh", "glucose"]):
        return format_markdown_to_rich_html("""
### 🩸 डायबिटीज़ / मधुमेह — सामान्य जानकारी

• **प्रमुख साल्ट उदाहरण:** **Metformin 500mg** (Glycomet 500: MRP **₹42.00** बनाम जन औषधि **₹8.50**) या **Glimepiride 2mg + Metformin 500mg** (Glycomet-GP 2: MRP **₹145.00** बनाम जन औषधि **₹28.00**, ~81% अंतर)।
• **सावधानी:** शुगर की दवा बिना डॉक्टर की सलाह के कभी न बदलें या बंद न करें।
• **हाइपोग्लाइसीमिया चेतावनी:** पसीना आना, चक्कर या कंपकंपी (लो शुगर) होने पर तुरंत मीठा तरल/ग्लूकोज़ लें और डॉक्टर से संपर्क करें। बेहोशी होने पर **112** पर कॉल करें।
""")

    if any(w in m for w in ["bp", "blood pressure", "hypertension", "uchh raktchap"]):
        return format_markdown_to_rich_html("""
### 🫀 हाई ब्लड प्रेशर (Hypertension) — सामान्य जानकारी

• **प्रमुख साल्ट उदाहरण:** **Telmisartan 40mg** (Telma 40: MRP **₹138.00** बनाम जन औषधि **₹22.00**, ~84% अंतर) या **Amlodipine 5mg** (Amlong 5: MRP **₹58.00** बनाम जन औषधि **₹6.80**)।
• **सुरक्षा नियम:** बीपी की दवा डॉक्टर के निर्देशानुसार नियमित समय पर लें और अचानक बंद या स्विच न करें।
• **चेतावनी:** सीने में दर्द, अचानक कमज़ोरी, बोलने में दिक्कत या बहुत तेज़ सिरदर्द पर तुरंत **112** पर कॉल करें।
""")

    if any(w in m for w in ["loose motion", "dast", "diarrhea", "ulti", "vomiting", "pet me marod"]):
        return format_markdown_to_rich_html("""
### 💧 दस्त व उल्टी — सामान्य जानकारी

• **सबसे ज़रूरी:** **ORS (Oral Rehydration Salts)** घोल बार-बार लें ताकि शरीर में पानी और नमक की कमी न हो।
• **उल्टी संदर्भ साल्ट:** **Ondansetron 4mg** (Emeset 4: ब्रांडेड MRP **₹58.00** बनाम जन औषधि **₹8.00**, ~86% अंतर) — डॉक्टर की सलाह पर।
• **कब तुरंत दिखाएं:** पेशाब बहुत कम हो, बेहोशी/अत्यधिक कमज़ोरी लगे, मल में खून आए या उल्टी रुक न रही हो। गंभीर स्थिति में **112** पर कॉल करें।
""")

    # Priority 4: Identity & Greetings
    if any(w in m for w in ["tum kon ho", "who are you", "kya ho", "tera naam", "apna naam", "intro", "kaun ho", "tum kaun ho", "who r u"]):
        return format_markdown_to_rich_html("""
### 🩺 नमस्ते! मैं ArogyaMitra (आरोग्यमित्र) हूँ।

मैं **ArogyaMitra (आरोग्यमित्र)** स्वास्थ्य देखभाल, डॉक्टर परामर्श और **PMBJP जन औषधि जेनेरिक साल्ट** प्लेटफ़ॉर्म सहायक हूँ:
• **जेनेरिक तुलना:** ब्रांडेड दवा के नाम से समान केमिकल साल्ट और संदर्भ कीमत अंतर देखना।
• **पर्चे की जानकारी:** सामान्य दवा समय व सावधानियों की समझ बढ़ाना।
• **सुरक्षा:** मैं निदान (diagnosis) या दवा प्रिस्क्राइब नहीं करता। किसी भी दवा को बदलने से पहले डॉक्टर या लाइसेंस प्राप्त फार्मासिस्ट से सलाह लें। आपातकाल में **112** पर कॉल करें।
""")

    if any(w in m for w in ["hello", "hi", "hey", "namaste", "pranam", "kese ho", "kaise ho"]):
        return format_markdown_to_rich_html("""
### 👋 नमस्ते! ArogyaMitra में आपका स्वागत है।

आप मुझसे पूछ सकते हैं:
• किसी दवा का नाम (जैसे *Augmentin 625, Dolo 650, Pan-D, Glycomet-GP 2, Telma 40*) — उसका साल्ट और संदर्भ जन औषधि दर।
• जन औषधि केंद्र कैसे खोजें या जेनेरिक दवा की गुणवत्ता के बारे में।
• आवश्यकता पड़ने पर आप हमारे पार्टनर डॉक्टर से परामर्श और पार्टनर मेडिकल स्टोर से दवा सत्यापन भी कर सकते हैं।
""")

    # Default guidance
    return format_markdown_to_rich_html("""
### 🩺 ArogyaMitra स्वास्थ्य एवं दवा सहायक

• आप किसी संदर्भ दवा (जैसे *Augmentin, Dolo, Pan-D, Glycomet-GP 2, Telma, Azithral, Shelcal*) का नाम लिखकर उसका सक्रिय साल्ट और संदर्भ जन औषधि दर देख सकते हैं।
• सामान्य स्वास्थ्य जागरूकता (बुखार, गैस, सर्दी, बीपी, शुगर, दस्त) या जन औषधि केंद्र खोजने के बारे में पूछ सकते हैं।
• **सुरक्षा अस्वीकरण:** किसी भी गंभीर या नए लक्षण के लिए पंजीकृत डॉक्टर से मिलें। आपातकाल में **112** पर कॉल करें।
""")


def query_gemini_chatbot(user_message: str) -> dict:
    """
    Main chat dispatcher:
    1. Detects emergency red-flag symptoms (112 escalation).
    2. Tries Live Gemini API via x-goog-api-key header when GEMINI_API_KEY is configured.
    3. Falls back cleanly to offline SQLite-grounded reference engine without leaking secrets.
    """
    api_key = get_gemini_api_key()
    user_msg_clean = (user_message or "").strip()

    if not user_msg_clean:
        return {
            "success": True,
            "mode": "demo",
            "configured": bool(api_key),
            "red_flag": False,
            "reply": format_markdown_to_rich_html("नमस्ते! कृपया अपनी दवा का नाम अथवा स्वास्थ्य संबंधी प्रश्न लिखें।"),
            "disclaimer": SAFETY_DISCLAIMER,
            "source": "system",
            "timestamp": time.strftime("%H:%M"),
        }

    if len(user_msg_clean) > 1500:
        user_msg_clean = user_msg_clean[:1500]

    red_flag = is_emergency_query(user_msg_clean)
    banner = build_red_flag_banner_html() if red_flag else ""

    if api_key:
        payload = {
            "systemInstruction": {
                "parts": [{"text": SYSTEM_PROMPT_CHAT}]
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": user_msg_clean}],
                }
            ],
            "generationConfig": {
                "temperature": 0.3,
                "topP": 0.9,
                "maxOutputTokens": 900,
            },
        }
        encoded_payload = json.dumps(payload).encode("utf-8")

        for model in CANDIDATE_MODELS:
            endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            req = urllib.request.Request(
                endpoint,
                data=encoded_payload,
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=10) as response:
                    res_data = json.loads(response.read().decode("utf-8"))
                    candidates = res_data.get("candidates") or []
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts") or []
                        raw_text = parts[0].get("text", "") if parts else ""
                        if raw_text.strip():
                            formatted_html = banner + format_markdown_to_rich_html(raw_text.strip())
                            return {
                                "success": True,
                                "mode": "live",
                                "configured": True,
                                "red_flag": red_flag,
                                "reply": formatted_html,
                                "disclaimer": SAFETY_DISCLAIMER,
                                "source": f"{model} (Live Google AI)",
                                "timestamp": time.strftime("%H:%M"),
                            }
            except urllib.error.HTTPError as e:
                if e.code in (400, 401, 403):
                    break
            except Exception:
                continue

    response_html = banner + clinical_knowledge_engine(user_msg_clean)
    return {
        "success": True,
        "mode": "demo",
        "configured": bool(api_key),
        "red_flag": red_flag,
        "reply": response_html,
        "disclaimer": SAFETY_DISCLAIMER,
        "source": "ArogyaMitra Reference Catalog Engine (Local Clinical Support)",
        "timestamp": time.strftime("%H:%M"),
    }
