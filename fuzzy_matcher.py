"""
Fuzzy Matcher Engine for ArogyaMitra AI (आरोग्यमित्र)
Uses token_sort_ratio against SQLite medicines_master to match raw prescription strings.
Evaluates confidence threshold (95%) and generates Hindi informational explanations.
"""

import re
from difflib import SequenceMatcher
from typing import Any, Dict, List, Tuple

try:
    from rapidfuzz import fuzz

    def rapid_token_sort_ratio(s1: str, s2: str) -> float:
        return float(fuzz.token_sort_ratio(s1, s2))
except ImportError:
    def rapid_token_sort_ratio(s1: str, s2: str) -> float:
        """Fallback token_sort_ratio implementation using stdlib SequenceMatcher."""
        def clean_and_sort(s: str) -> str:
            tokens = re.findall(r"[a-zA-Z0-9]+", s.lower())
            tokens.sort()
            return " ".join(tokens)

        t1 = clean_and_sort(s1)
        t2 = clean_and_sort(s2)
        if not t1 or not t2:
            return 0.0
        return round(SequenceMatcher(None, t1, t2).ratio() * 100, 2)


CHRONIC_DURATION_RE = re.compile(r"\b(30\s*days?|1\s*month|monthly|chronic|long[\s-]*term|regular|daily\s*ongoing|30\s*दिन|1\s*माह|महीने)\b", re.IGNORECASE)


class PrescriptionFuzzyMatcher:
    CONFIDENCE_THRESHOLD = 95.0

    def __init__(self, db_conn):
        self.conn = db_conn
        self._load_master_catalog()

    def _load_master_catalog(self):
        cursor = self.conn.cursor()
        cursor.execute("""
            SELECT id, brand_name, chemical_salt, strength, branded_mrp,
                   generic_salt_name, jan_aushadhi_rate, precautions, disease_purpose
            FROM medicines_master;
        """)
        self.catalog = [dict(row) for row in cursor.fetchall()]

    @staticmethod
    def clean_text(text: str) -> str:
        if not text:
            return ""
        t = text.lower()
        t = re.sub(r"(\d+)\s*(mg|mcg|gm|ml)\b", r"\1 \2", t)
        t = re.sub(r"\b(tab|cap|capsule|tablet|syp|syrup|inj|injection|strip|oral|tablets|dr|rx)\b", " ", t)
        t = re.sub(r"\b(mg|mcg|gm|ml|iu)\b", " ", t)
        t = re.sub(r"[^a-z0-9\s]", " ", t)
        return re.sub(r"\s+", " ", t).strip()

    @staticmethod
    def extract_timing_and_frequency(text: str) -> Tuple[str, str]:
        t = (text or "").lower()
        freq = "Not specified"
        freq_hi = "डॉक्टर के पर्चे अनुसार"
        if re.search(r"\b(1-0-1|1\s*-\s*0\s*-\s*1|bd|bid|twice daily|दो बार)\b", t):
            freq = "1-0-1"
            freq_hi = "दिन में 2 बार (सुबह और शाम)"
        elif re.search(r"\b(1-1-1|1\s*-\s*1\s*-\s*1|tds|tid|thrice daily|तीन बार)\b", t):
            freq = "1-1-1"
            freq_hi = "दिन में 3 बार (सुबह, दोपहर और रात)"
        elif re.search(r"\b(0-0-1|0\s*-\s*0\s*-\s*1|hs|bedtime|रात को|सोते समय)\b", t):
            freq = "0-0-1"
            freq_hi = "रात को सोते समय"
        elif re.search(r"\b(sos|as needed|जब ज़रूरत हो|दर्द होने पर)\b", t):
            freq = "SOS"
            freq_hi = "ज़रूरत पड़ने पर (SOS)"
        elif re.search(r"\b(1-0-0|1\s*-\s*0\s*-\s*0|od|once daily|सुबह)\b", t):
            freq = "1-0-0"
            freq_hi = "दिन में एक बार"

        food_hi = "पर्चे व फार्मासिस्ट के निर्देशानुसार"
        if re.search(r"\b(empty stomach|before food|before breakfast|khali pet|खाली पेट|ac)\b", t):
            food_hi = "खाली पेट (नाश्ते से लगभग 30 मिनट पहले)"
        elif re.search(r"\b(with food|with meals|खाने के साथ)\b", t):
            food_hi = "भोजन के साथ"
        elif re.search(r"\b(after food|after meals|after dinner|after lunch|khane ke baad|खाने के बाद|pc)\b", t):
            food_hi = "भोजन के बाद"

        return f"{freq} ({freq_hi})", food_hi

    def match_raw_medicine(self, raw_med_text: str) -> Dict[str, Any]:
        """Fuzzy matches raw text against medicines_master using token_sort_ratio."""
        clean_query = self.clean_text(raw_med_text)
        timing_str, food_str = self.extract_timing_and_frequency(raw_med_text)

        if not clean_query:
            return {
                "raw_text": raw_med_text,
                "matched": False,
                "confidence_score": 0.0,
                "is_confident": False,
                "medicine_id": None,
                "brand_name": raw_med_text or "Unreadable text",
                "chemical_salt": "Unverified Salt",
                "dosage": "-",
                "strength": "-",
                "duration": "",
                "disease_purpose": "फार्मासिस्ट द्वारा सत्यापन आवश्यक है।",
                "precautions": "सत्यापन से पहले उपयोग या बदलाव न करें।",
                "timing": timing_str,
                "food_instruction": food_str,
                "branded_mrp": 0.0,
                "generic_salt_name": "Pending Verification",
                "jan_aushadhi_rate": 0.0,
                "savings_amount": 0.0,
                "savings_percentage": 0.0,
            }

        best_med = None
        best_ratio = 0.0

        for med in self.catalog:
            clean_brand = self.clean_text(med["brand_name"])
            ratio_brand = rapid_token_sort_ratio(clean_query, clean_brand)

            clean_salt = self.clean_text(med["chemical_salt"])
            ratio_salt = rapid_token_sort_ratio(clean_query, clean_salt)

            # Only award substring boost when both sides are meaningful non-empty strings
            sub_boost = 0.0
            if (
                len(clean_query) >= 3
                and len(clean_brand) >= 3
                and (clean_brand in clean_query or clean_query in clean_brand)
            ):
                sub_boost = 15.0

            ratio = max(ratio_brand + sub_boost, ratio_salt)
            if ratio > best_ratio:
                best_ratio = min(ratio, 100.0)
                best_med = med

        is_high_conf = best_ratio >= self.CONFIDENCE_THRESHOLD and best_med is not None

        if best_med and best_ratio >= 50.0:
            branded_mrp = float(best_med["branded_mrp"])
            jan_rate = float(best_med["jan_aushadhi_rate"])
            saving_amt = round(branded_mrp - jan_rate, 2)
            saving_pct = round((saving_amt / branded_mrp) * 100, 1) if branded_mrp > 0 else 0.0

            return {
                "raw_text": raw_med_text,
                "matched": True,
                "confidence_score": round(best_ratio, 1),
                "is_confident": is_high_conf,
                "medicine_id": best_med["id"],
                "brand_name": best_med["brand_name"],
                "chemical_salt": best_med["chemical_salt"],
                "dosage": best_med["strength"] or "",
                "strength": best_med["strength"],
                "duration": "",
                "disease_purpose": best_med["disease_purpose"],
                "precautions": best_med["precautions"],
                "timing": timing_str,
                "food_instruction": food_str,
                "branded_mrp": branded_mrp,
                "generic_salt_name": best_med["generic_salt_name"],
                "jan_aushadhi_rate": jan_rate,
                "savings_amount": saving_amt,
                "savings_percentage": saving_pct,
            }

        return {
            "raw_text": raw_med_text,
            "matched": False,
            "confidence_score": round(best_ratio, 1),
            "is_confident": False,
            "medicine_id": None,
            "brand_name": raw_med_text,
            "chemical_salt": "Unverified Salt",
            "dosage": "-",
            "strength": "-",
            "duration": "",
            "disease_purpose": "फार्मासिस्ट द्वारा सत्यापन आवश्यक है।",
            "precautions": "सत्यापन से पहले उपयोग या बदलाव न करें।",
            "timing": timing_str,
            "food_instruction": food_str,
            "branded_mrp": 0.0,
            "generic_salt_name": "Pending Verification",
            "jan_aushadhi_rate": 0.0,
            "savings_amount": 0.0,
            "savings_percentage": 0.0,
        }

    def process_extracted_medicines(self, raw_medicines_list: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Processes extracted medicines from Gemini Vision OCR.
        Tags status as 'AUTO_VERIFIED' (non-empty and all >= 95%) or 'PENDING_PHARMACIST_REVIEW'.
        """
        matched_items = []
        scores = []
        requires_review = False
        is_likely_chronic = False

        for item in raw_medicines_list or []:
            if isinstance(item, dict):
                text = str(item.get("raw_text") or item.get("name") or "")
                dosage = str(item.get("dosage") or "").strip()
                timing = str(item.get("timing") or "").strip()
                food_instruction = str(item.get("food_instruction") or "").strip()
                duration = str(item.get("duration") or "").strip()
                uncertainty_note = str(item.get("uncertainty_note") or "").strip()
            else:
                text = str(item)
                dosage = ""
                timing = ""
                food_instruction = ""
                duration = ""
                uncertainty_note = ""

            match_res = self.match_raw_medicine(text)

            # Map each extracted field to its own property without overwriting siblings
            if dosage:
                match_res["dosage"] = dosage
            if timing:
                match_res["timing"] = timing
                if not food_instruction:
                    _, extracted_food = self.extract_timing_and_frequency(timing)
                    match_res["food_instruction"] = extracted_food
            if food_instruction:
                match_res["food_instruction"] = food_instruction
            if duration:
                match_res["duration"] = duration
                if CHRONIC_DURATION_RE.search(duration):
                    is_likely_chronic = True
            if uncertainty_note:
                match_res["uncertainty_note"] = uncertainty_note
                requires_review = True

            matched_items.append(match_res)
            scores.append(match_res["confidence_score"])
            if not match_res["is_confident"]:
                requires_review = True

        overall_confidence = round(sum(scores) / len(scores), 1) if scores else 0.0
        status = (
            "PENDING_PHARMACIST_REVIEW"
            if (not matched_items or requires_review or overall_confidence < self.CONFIDENCE_THRESHOLD)
            else "AUTO_VERIFIED"
        )

        # Single-prescription reference comparison (do NOT unconditionally multiply by 12!)
        total_branded = round(sum(m["branded_mrp"] for m in matched_items), 2)
        total_generic = round(sum(m["jan_aushadhi_rate"] for m in matched_items), 2)
        single_rx_savings = round(total_branded - total_generic, 2)
        savings_pct = round((single_rx_savings / total_branded) * 100, 1) if total_branded > 0 else 0.0

        hindi_explanation = self.generate_hindi_speech_text(
            matched_items, total_branded, total_generic, single_rx_savings, savings_pct
        )

        return {
            "overall_confidence": overall_confidence,
            "status": status,
            "medicines": matched_items,
            "financials": {
                "total_branded_cost": total_branded,
                "total_jan_aushadhi_cost": total_generic,
                "single_rx_savings": single_rx_savings,
                "estimated_monthly_if_chronic": single_rx_savings if is_likely_chronic else None,
                "savings_percentage": savings_pct,
                "savings_basis": (
                    "Single-prescription reference estimate. Monthly savings apply only if this "
                    "prescription repeats monthly for chronic care; actual store prices vary."
                ),
            },
            "hindi_explanation": hindi_explanation,
        }

    @staticmethod
    def generate_hindi_speech_text(
        medicines: List[Dict[str, Any]], total_b: float, total_g: float, saved: float, pct: float
    ) -> str:
        lines = [
            f"नमस्ते! ArogyaMitra AI ने आपके डॉक्टर के पर्चे का प्रारंभिक विश्लेषण किया है। कुल {len(medicines)} दवाइयों की प्रविष्टियाँ मिली हैं:"
        ]
        for idx, m in enumerate(medicines, 1):
            if m["matched"]:
                lines.append(
                    f"{idx}. {m['brand_name']} ({m.get('dosage') or '-'}) — {m['disease_purpose']} समय: {m['timing']}, {m['food_instruction']}।"
                )
            else:
                lines.append(
                    f"{idx}. {m['raw_text']} — यह नाम अस्पष्ट है; फार्मासिस्ट सत्यापन आवश्यक है।"
                )

        if total_b > 0:
            lines.append(
                f"अनुमानित संदर्भ तुलना (इस एक पर्चे पर): ब्रांडेड MRP लगभग ₹{total_b:.2f} बनाम जन औषधि संदर्भ दर ₹{total_g:.2f}, संभावित अंतर लगभग ₹{saved:.2f} ({pct}%)। वास्तविक कीमत केंद्र के अनुसार भिन्न हो सकती है।"
            )
        lines.append(
            "ज़रूरी सुरक्षा सलाह: यह केवल सूचनात्मक जानकारी है। किसी भी दवा को लेने या बदलने से पहले अपने डॉक्टर या लाइसेंस प्राप्त फार्मासिस्ट से सलाह लें और मूल पर्चा अवश्य दिखाएं।"
        )
        return " ".join(lines)


def match_prescription_medicines(raw_medicines_list: list) -> dict:
    """Convenience module function that opens a DB connection and runs the matcher."""
    import database

    conn = database.get_connection()
    try:
        matcher = PrescriptionFuzzyMatcher(conn)
        return matcher.process_extracted_medicines(raw_medicines_list)
    finally:
        conn.close()
