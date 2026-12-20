"""
ArogyaMitra AI - Gemini Vision Prescription Decoder Client
Reads GEMINI_API_KEY strictly from the environment and returns honest structured
unconfigured/error states instead of fabricating mock prescriptions.
"""

import base64
import json
import os
import re
import urllib.error
import urllib.request

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
SAFETY_DISCLAIMER = (
    "Informational AI output only — not a medical diagnosis or prescription. "
    "Consult a licensed doctor or registered pharmacist before taking or switching any medicine. "
    "For medical emergencies, call 112 immediately."
)
CANDIDATE_MODELS = ("gemini-2.5-flash", "gemini-1.5-flash")

SYSTEM_PROMPT = """
You are ArogyaMitra AI, an assistive prescription OCR parser for Indian handwritten and printed prescriptions.
Extract visible details carefully without guessing unclear handwriting. Mark uncertain fields clearly.

Output ONLY raw JSON matching this schema:
{
  "doctor_name": "Doctor name if clearly visible, otherwise Not visible",
  "clinic_hospital": "Hospital or clinic name if visible, otherwise Not visible",
  "patient_name": "Patient name if visible, otherwise Anonymous Patient",
  "patient_age": "Age if visible, otherwise Unknown",
  "patient_gender": "Male / Female / Unknown",
  "diagnosis": "Diagnosis if written, otherwise Not specified",
  "medicines_list": [
    {
      "raw_text": "Exact written brand or chemical medicine name",
      "dosage": "Strength or dose form if legible (e.g. 625mg tablet)",
      "timing": "Frequency/timing instruction if legible (e.g. 1-0-1 after food)",
      "duration": "Duration if legible (e.g. 5 days)",
      "uncertainty_note": "Note any ambiguous handwriting, or empty string"
    }
  ],
  "confidence_assessment": 0,
  "handwriting_readability": "Clear | Moderate | Challenging",
  "doctor_notes": "Visible patient instructions, or empty string"
}

Rules:
1. Never invent medicines or dosages that are not legible in the image.
2. Give a conservative numeric confidence_assessment (0-100). If handwriting is unclear, score below 85.
3. Output ONLY valid raw JSON with no markdown fences or extra commentary.
"""


def get_gemini_api_key() -> str:
    """Strictly read GEMINI_API_KEY from environment variables."""
    return os.environ.get("GEMINI_API_KEY", "").strip()


def _unconfigured_response() -> dict:
    return {
        "mode": "unconfigured",
        "configured": False,
        "error": (
            "GEMINI_API_KEY is not configured on this server. "
            "Live prescription scanning is disabled; no prescription data was fabricated."
        ),
        "disclaimer": SAFETY_DISCLAIMER,
        "medicines_list": [],
        "engine": "ArogyaMitra AI Vision (Unconfigured)",
    }


def _error_response(message: str) -> dict:
    return {
        "mode": "error",
        "configured": True,
        "error": message,
        "disclaimer": SAFETY_DISCLAIMER,
        "medicines_list": [],
        "engine": "ArogyaMitra AI Vision (Error)",
    }


def extract_prescription_info(image_bytes: bytes, mime_type: str = "image/jpeg") -> dict:
    """
    Calls Gemini Vision API using x-goog-api-key header.
    Returns structured live extraction, or explicit unconfigured/error JSON (never fake data).
    """
    api_key = get_gemini_api_key()
    if not api_key:
        return _unconfigured_response()

    safe_mime = mime_type if mime_type in ALLOWED_MIME_TYPES else "image/jpeg"
    b64_image = base64.b64encode(image_bytes).decode("ascii")

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": SYSTEM_PROMPT},
                    {
                        "inline_data": {
                            "mime_type": safe_mime,
                            "data": b64_image,
                        }
                    },
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "topP": 0.9,
            "response_mime_type": "application/json",
        },
    }
    encoded_payload = json.dumps(payload).encode("utf-8")

    last_error = "Gemini Vision service did not return a valid prescription response."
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
            with urllib.request.urlopen(req, timeout=15) as response:
                result = json.loads(response.read().decode("utf-8"))
                candidates = result.get("candidates") or []
                if not candidates:
                    last_error = "Gemini Vision returned no candidate output for this image."
                    continue

                parts = candidates[0].get("content", {}).get("parts") or []
                text_content = parts[0].get("text", "") if parts else ""
                clean_json = re.sub(r"^```(?:json)?\s*", "", text_content.strip(), flags=re.IGNORECASE)
                clean_json = re.sub(r"\s*```$", "", clean_json)
                parsed_data = json.loads(clean_json)

                if not isinstance(parsed_data, dict) or not isinstance(parsed_data.get("medicines_list"), list):
                    last_error = "Gemini Vision returned an unexpected JSON structure."
                    continue

                parsed_data["mode"] = "live"
                parsed_data["configured"] = True
                parsed_data["engine"] = f"{model} (Live Google AI)"
                parsed_data["disclaimer"] = SAFETY_DISCLAIMER
                return parsed_data
        except urllib.error.HTTPError as e:
            last_error = f"Gemini Vision API request failed (HTTP {e.code})."
            if e.code in (400, 401, 403):
                # Do not retry auth/invalid-request errors needlessly
                break
        except (urllib.error.URLError, TimeoutError):
            last_error = "Could not reach Gemini Vision API (network error or timeout)."
        except (ValueError, KeyError, json.JSONDecodeError):
            last_error = "Failed to parse structured output from Gemini Vision API."

    return _error_response(last_error)
