"""
ArogyaMitra (आरोग्यमित्र) - Local Development Backend Server
Live Production: https://arogyamitraai.vercel.app/
Zero-external-dependency HTTP server implementing:
- /api/scan-prescription [POST]
- /api/pharmacist/queue [GET]
- /api/pharmacist/approve [POST]
- /api/whatsapp-webhook [POST] (local placeholder notice)
- /api/chat [POST]
- /api/medicines/search [GET]
- /api/samples [GET]
- /api/config/gemini-status [GET]
- /api/config/gemini-key [POST] (loopback + ALLOW_LOCAL_KEY_CONFIG=1 only)
- Safe root static asset serving (dotfiles, .env, .py, .db blocked)
"""

import base64
import hmac
import ipaddress
import json
import mimetypes
import os
import sys
import time
import urllib.parse
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from socketserver import ThreadingMixIn
from typing import Optional
from xml.sax.saxutils import escape as xml_escape

import database
import fuzzy_matcher
import gemini_chat
import gemini_vision

BASE_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BASE_DIR / "uploads"
SAMPLES_DIR = BASE_DIR / "samples"
UPLOADS_DIR.mkdir(exist_ok=True)
SAMPLES_DIR.mkdir(exist_ok=True)

MAX_BODY_BYTES = 6 * 1024 * 1024  # 6 MB strict cap
ALLOWED_IMAGE_MIMES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
ALLOWED_STATIC_EXTENSIONS = {
    ".html", ".css", ".js", ".json", ".svg", ".png", ".jpg", ".jpeg", ".webp",
    ".ico", ".woff", ".woff2", ".pdf", ".txt", ".webmanifest",
}
BLOCKED_EXTENSIONS = {
    ".py", ".pyc", ".pyo", ".db", ".sqlite", ".sqlite3", ".sh", ".env", ".log",
}

# Load local .env into os.environ (setdefault preserves shell env vars)
env_file = BASE_DIR / ".env"
if env_file.exists():
    with open(env_file, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

# Initialize SQLite database
database.init_db()


class BadRequestError(Exception):
    pass


class PayloadTooLargeError(Exception):
    pass


def detect_image_mime(data: bytes) -> Optional[str]:
    """Validate image magic bytes and return safe MIME type or None."""
    if not data or len(data) < 12:
        return None
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def is_loopback_ip(ip_str: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
        if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
            return addr.ipv4_mapped.is_loopback
        return addr.is_loopback
    except ValueError:
        return False


class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class ArogyaMitraHandler(BaseHTTPRequestHandler):

    def log_message(self, format, *args):
        sys.stderr.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {args[0]} - {args[1]} {args[2]}\n")

    def _client_is_loopback(self) -> bool:
        return is_loopback_ip(self.client_address[0] if self.client_address else "")

    def _allowed_origin(self) -> Optional[str]:
        origin = (self.headers.get("Origin") or "").strip()
        if not origin:
            return None
        configured = os.environ.get("ALLOWED_ORIGIN", "").strip()
        if configured:
            allowed_list = [o.strip().rstrip("/") for o in configured.split(",") if o.strip()]
            return origin if origin.rstrip("/") in allowed_list else None
        # Default: allow same-origin / localhost only
        parsed = urllib.parse.urlparse(origin)
        host_header = (self.headers.get("Host") or "").strip()
        if parsed.scheme in ("http", "https") and (
            parsed.netloc == host_header
            or parsed.hostname in ("localhost", "127.0.0.1", "::1")
        ):
            return origin
        return None

    def send_security_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()")

    def send_cors_headers(self):
        allowed = self._allowed_origin()
        if allowed:
            self.send_header("Access-Control-Allow-Origin", allowed)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_security_headers()
        self.send_cors_headers()
        self.end_headers()

    def send_json(self, data, status_code=200):
        body = json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_security_headers()
        self.send_cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, message, status_code=400):
        self.send_json({"error": True, "message": message}, status_code=status_code)

    def _authorize_pharmacist(self) -> bool:
        """
        Require Bearer PHARMACIST_API_TOKEN when configured, or ALLOW_LOCAL_DEMO=1 on loopback.
        Fail closed (403) otherwise.
        """
        expected_token = os.environ.get("PHARMACIST_API_TOKEN", "").strip()
        auth_header = (self.headers.get("Authorization") or "").strip()

        if expected_token:
            if auth_header.startswith("Bearer "):
                supplied = auth_header[7:].strip()
                if hmac.compare_digest(supplied, expected_token):
                    return True
            self.send_error_json("Unauthorized: valid pharmacist Bearer token required.", 403)
            return False

        if os.environ.get("ALLOW_LOCAL_DEMO", "0") == "1" and self._client_is_loopback():
            return True

        self.send_error_json(
            "Pharmacist portal endpoints are disabled by default. "
            "Set PHARMACIST_API_TOKEN or run locally with ALLOW_LOCAL_DEMO=1.",
            403,
        )
        return False

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        # API: Pharmacist Queue
        if path == "/api/pharmacist/queue":
            if not self._authorize_pharmacist():
                return
            try:
                pending = database.get_pending_scans()
                all_scans = database.get_all_scans(limit=25)
                self.send_json({
                    "success": True,
                    "pending_count": len(pending),
                    "pending_scans": pending,
                    "recent_scans": all_scans,
                })
            except Exception:
                self.send_error_json("Failed to load pharmacist queue.", 500)
            return

        # API: Search Medicines
        if path == "/api/medicines/search":
            q = query.get("q", [""])[0].strip()
            if not q:
                results = database.get_all_medicines()
            else:
                results = database.search_medicines_db(q)
            self.send_json({"success": True, "count": len(results), "medicines": results})
            return

        # API: Available Demo Samples
        if path == "/api/samples":
            samples = []
            if SAMPLES_DIR.exists():
                for f in sorted(SAMPLES_DIR.glob("sample*.jpg")):
                    samples.append({
                        "name": f.name,
                        "url": f"/samples/{f.name}",
                        "title": f"Demo Sample ({f.stem})",
                        "is_demo_sample": True,
                    })
            self.send_json({"success": True, "samples": samples})
            return

        # API: Gemini Key Status (boolean configured only — never return key characters!)
        if path == "/api/config/gemini-status":
            is_configured = bool(gemini_chat.get_gemini_api_key())
            self.send_json({
                "success": True,
                "configured": is_configured,
                "engine": (
                    "Google Gemini Vision/Chat + Reference Catalog"
                    if is_configured
                    else "Offline Reference Catalog (GEMINI_API_KEY not set)"
                ),
            })
            return

        # Serve static files from BASE_DIR (and /uploads/ images)
        self.serve_static_file(path)

    def serve_static_file(self, path: str):
        decoded = urllib.parse.unquote(path)
        if "\x00" in decoded:
            self.send_response(400)
            self.send_security_headers()
            self.end_headers()
            return

        if decoded in ("/", "/index.html"):
            rel_parts = ["index.html"]
            root_dir = BASE_DIR
        elif decoded.startswith("/uploads/"):
            rel_str = decoded[len("/uploads/"):]
            rel_parts = [p for p in Path(rel_str).parts if p not in ("", ".")]
            root_dir = UPLOADS_DIR
        else:
            rel_str = decoded.lstrip("/")
            rel_parts = [p for p in Path(rel_str).parts if p not in ("", ".")]
            root_dir = BASE_DIR

        # Block hidden files/directories (.env, .git, .gitignore, etc.) and parent traversal
        if not rel_parts or any(part.startswith(".") or part == ".." for part in rel_parts):
            self.send_response(403)
            self.send_security_headers()
            self.end_headers()
            return

        file_path = root_dir.joinpath(*rel_parts)

        try:
            resolved = file_path.resolve()
            root_resolved = root_dir.resolve()
            if not resolved.is_relative_to(root_resolved):
                self.send_response(403)
                self.send_security_headers()
                self.end_headers()
                return
        except Exception:
            self.send_response(404)
            self.send_security_headers()
            self.end_headers()
            return

        ext = resolved.suffix.lower()
        if ext in BLOCKED_EXTENSIONS or (
            root_dir == UPLOADS_DIR and ext not in {".jpg", ".jpeg", ".png", ".webp"}
        ) or ext not in ALLOWED_STATIC_EXTENSIONS:
            self.send_response(403)
            self.send_security_headers()
            self.end_headers()
            return

        if resolved.is_file():
            mime_type, _ = mimetypes.guess_type(str(resolved))
            if not mime_type:
                mime_type = "application/octet-stream"
            try:
                content = resolved.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", mime_type)
                self.send_header("Content-Length", str(len(content)))
                self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
                self.send_security_headers()
                self.send_cors_headers()
                self.end_headers()
                self.wfile.write(content)
            except Exception:
                self.send_error_json("Failed to read requested resource.", 500)
        else:
            self.send_response(404)
            self.send_security_headers()
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(b"404 Not Found")

    def read_body(self) -> bytes:
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            return b""
        try:
            content_length = int(raw_len)
        except ValueError as exc:
            raise BadRequestError("Invalid Content-Length header.") from exc
        if content_length < 0:
            raise BadRequestError("Negative Content-Length header.")
        if content_length > MAX_BODY_BYTES:
            raise PayloadTooLargeError(f"Request body exceeds maximum allowed size ({MAX_BODY_BYTES} bytes).")
        return self.rfile.read(content_length)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            if path == "/api/scan-prescription":
                self.handle_scan_prescription()
                return

            if path == "/api/pharmacist/approve":
                if not self._authorize_pharmacist():
                    return
                self.handle_pharmacist_approve()
                return

            if path == "/api/whatsapp-webhook":
                self.handle_whatsapp_webhook()
                return

            if path == "/api/chat":
                self.handle_chat()
                return

            if path == "/api/config/gemini-key":
                self.handle_set_gemini_key()
                return

            self.send_error_json("Endpoint not found", 404)
        except PayloadTooLargeError as e:
            self.send_error_json(str(e), 413)
        except BadRequestError as e:
            self.send_error_json(str(e), 400)
        except Exception:
            self.send_error_json("Internal server error.", 500)

    def handle_set_gemini_key(self):
        if os.environ.get("ALLOW_LOCAL_KEY_CONFIG") != "1" or not self._client_is_loopback():
            self.send_error_json(
                "Local API key configuration is disabled. Set GEMINI_API_KEY in the server environment "
                "(or loopback with ALLOW_LOCAL_KEY_CONFIG=1 for local setup).",
                403,
            )
            return

        try:
            body = json.loads(self.read_body().decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self.send_error_json("Invalid JSON payload.", 400)
            return

        new_key = str(body.get("api_key", "")).strip()
        if not new_key:
            self.send_error_json("API key cannot be blank.", 400)
            return

        try:
            gemini_chat.set_gemini_api_key(new_key)
        except ValueError as e:
            self.send_error_json(str(e), 400)
            return

        self.send_json({"success": True, "configured": True, "message": "GEMINI_API_KEY saved locally."})

    def _resolve_sample_file(self, sample_path: str) -> Optional[Path]:
        if not isinstance(sample_path, str) or not sample_path.strip():
            return None
        raw = urllib.parse.unquote(sample_path.strip())
        if "\x00" in raw or "\\" in raw:
            return None
        rel = raw.lstrip("/")
        if rel.startswith("samples/"):
            rel = rel[len("samples/"):]
        if Path(rel).is_absolute():
            return None
        candidate = (SAMPLES_DIR / rel).resolve()
        if not candidate.is_relative_to(SAMPLES_DIR.resolve()):
            return None
        if candidate.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            return None
        if not candidate.is_file():
            return None
        return candidate

    def handle_scan_prescription(self):
        content_type = self.headers.get("Content-Type", "")
        raw_body = self.read_body()
        image_bytes = None
        user_whatsapp = ""

        # Case A: JSON body (base64 image or validated sample_path)
        if "application/json" in content_type:
            try:
                req_json = json.loads(raw_body.decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                self.send_error_json("Invalid JSON request.", 400)
                return

            if not isinstance(req_json, dict):
                self.send_error_json("JSON body must be an object.", 400)
                return

            user_whatsapp = str(req_json.get("user_whatsapp", ""))[:40]

            if "image_base64" in req_json and req_json["image_base64"]:
                b64_str = str(req_json["image_base64"]).strip()
                if "," in b64_str:
                    b64_str = b64_str.split(",", 1)[1]
                try:
                    image_bytes = base64.b64decode(b64_str, validate=True)
                except Exception:
                    self.send_error_json("Invalid base64 image encoding.", 400)
                    return
            elif "sample_path" in req_json and req_json["sample_path"]:
                sample_file = self._resolve_sample_file(str(req_json["sample_path"]))
                if not sample_file:
                    self.send_error_json("Invalid or disallowed sample_path.", 403)
                    return
                image_bytes = sample_file.read_bytes()

        # Case B: Multipart form data upload
        elif "multipart/form-data" in content_type and "boundary=" in content_type:
            try:
                boundary = content_type.split("boundary=", 1)[1].split(";", 1)[0].strip().strip('"')
                if not boundary:
                    raise BadRequestError("Missing multipart boundary.")
                delim = f"--{boundary}".encode("utf-8")
                parts = raw_body.split(delim)
                for part in parts:
                    if part in (b"", b"--", b"--\r\n", b"\r\n"):
                        continue
                    if part.startswith(b"\r\n"):
                        part = part[2:]
                    elif part.startswith(b"\n"):
                        part = part[1:]
                    if b"\r\n\r\n" in part:
                        headers_part, body_part = part.split(b"\r\n\r\n", 1)
                        if body_part.endswith(b"\r\n"):
                            body_part = body_part[:-2]
                    elif b"\n\n" in part:
                        headers_part, body_part = part.split(b"\n\n", 1)
                        if body_part.endswith(b"\n"):
                            body_part = body_part[:-1]
                    else:
                        continue

                    if b'filename="' in headers_part and image_bytes is None:
                        image_bytes = body_part
                    elif b'name="user_whatsapp"' in headers_part:
                        user_whatsapp = body_part.strip().decode("utf-8", errors="ignore")[:40]
            except BadRequestError:
                raise
            except Exception:
                self.send_error_json("Failed to parse multipart form upload.", 400)
                return
        else:
            self.send_error_json("Unsupported Content-Type. Use application/json or multipart/form-data.", 415)
            return

        if not image_bytes:
            self.send_error_json("No prescription image provided.", 400)
            return

        detected_mime = detect_image_mime(image_bytes)
        if not detected_mime:
            self.send_error_json("Unsupported or invalid image file. Only JPEG, PNG, and WEBP are accepted.", 400)
            return

        # Step A: Gemini Vision Extraction (returns honest unconfigured/error state when live AI unavailable)
        extraction = gemini_vision.extract_prescription_info(image_bytes, mime_type=detected_mime)
        if extraction.get("mode") in ("unconfigured", "error"):
            self.send_json({
                "success": False,
                "mode": extraction["mode"],
                "configured": extraction.get("configured", False),
                "error": extraction.get("error", "Live prescription OCR unavailable."),
                "message": extraction.get("error", "Live prescription OCR unavailable."),
                "disclaimer": extraction.get("disclaimer", gemini_vision.SAFETY_DISCLAIMER),
            })
            return

        # Save verified image only when live extraction succeeded
        ext = ALLOWED_IMAGE_MIMES[detected_mime]
        scan_id = f"SCAN_{int(time.time())}_{uuid.uuid4().hex[:6].upper()}"
        filename = f"{scan_id}{ext}"
        save_path = UPLOADS_DIR / filename
        save_path.write_bytes(image_bytes)
        image_url = f"/uploads/{filename}"

        medicines_list = extraction.get("medicines_list", [])
        fuzzy_result = fuzzy_matcher.match_prescription_medicines(medicines_list)

        overall_confidence = fuzzy_result["overall_confidence"]
        status = fuzzy_result["status"]
        hindi_explanation = fuzzy_result["hindi_explanation"]

        scan_payload = {
            "id": scan_id,
            "user_whatsapp": user_whatsapp,
            "image_url": image_url,
            "doctor_name": extraction.get("doctor_name", "Not visible"),
            "clinic_hospital": extraction.get("clinic_hospital", "Not visible"),
            "patient_name": extraction.get("patient_name", "Anonymous Patient"),
            "patient_age": extraction.get("patient_age", "Unknown"),
            "patient_gender": extraction.get("patient_gender", "Unknown"),
            "diagnosis": extraction.get("diagnosis", "Not specified"),
            "confidence_score": overall_confidence,
            "status": status,
            "medicines": fuzzy_result["medicines"],
            "financials": fuzzy_result["financials"],
            "hindi_explanation": hindi_explanation,
            "ocr_engine": extraction.get("engine", "Gemini Vision"),
            "doctor_notes": extraction.get("doctor_notes", ""),
            "disclaimer": extraction.get("disclaimer", gemini_vision.SAFETY_DISCLAIMER),
            "mode": "live",
            "created_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        }

        database.save_scan({
            "id": scan_id,
            "user_whatsapp": user_whatsapp,
            "image_url": image_url,
            "ocr_json": scan_payload,
            "confidence_score": overall_confidence,
            "status": status,
            "pharmacist_id": "SYS_AUTO" if status == "AUTO_VERIFIED" else "",
            "hindi_explanation": hindi_explanation,
        })

        self.send_json({"success": True, "mode": "live", "configured": True, "data": scan_payload})

    def handle_pharmacist_approve(self):
        try:
            req_data = json.loads(self.read_body().decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self.send_error_json("Invalid JSON payload.", 400)
            return

        scan_id = str(req_data.get("scan_id") or "").strip()
        default_pharm_id = os.environ.get("DEFAULT_PHARMACIST_ID", "LOCAL-DEMO-PHARM")
        pharmacist_id = str(req_data.get("pharmacist_id") or default_pharm_id).strip()[:64]
        approved_medicines = req_data.get("approved_medicines")
        notes = str(req_data.get("notes") or "Pharmacist verified dosage and salt substitution.")[:1000]

        if not scan_id:
            self.send_error_json("Missing scan_id.", 400)
            return

        success = database.approve_scan(scan_id, pharmacist_id, approved_medicines, notes)
        if success:
            self.send_json({
                "success": True,
                "message": f"Scan {scan_id} marked PHARMACIST_APPROVED by {pharmacist_id}.",
                "status": "PHARMACIST_APPROVED",
            })
        else:
            self.send_error_json("Scan ID not found.", 404)

    def handle_whatsapp_webhook(self):
        # Honest local demo placeholder notice (no live Twilio signature verification or OCR wired here)
        self.read_body()
        notice = (
            "ArogyaMitra (आरोग्यमित्र) — WhatsApp Webhook Placeholder: "
            "यह स्थानीय डेमो एंडपॉइंट अभी लाइव Twilio सत्यापन या स्वचालित OCR से जुड़ा नहीं है। "
            "कृपया वेब पोर्टल का उपयोग करें। दवा लेने या बदलने से पहले डॉक्टर या लाइसेंस प्राप्त फार्मासिस्ट से सलाह लें। "
            "आपातकाल में 112 पर कॉल करें।"
        )
        twiml_xml = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            "<Response>\n"
            f"    <Message>{xml_escape(notice)}</Message>\n"
            "</Response>"
        )
        body = twiml_xml.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/xml; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_security_headers()
        self.send_cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def handle_chat(self):
        try:
            data = json.loads(self.read_body().decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self.send_error_json("Invalid JSON payload.", 400)
            return

        user_msg = str(data.get("message", "")).strip() if isinstance(data, dict) else ""
        chat_response = gemini_chat.query_gemini_chatbot(user_msg)
        self.send_json(chat_response)


def run_server(port=8080):
    host = os.environ.get("HOST", "127.0.0.1").strip() or "127.0.0.1"
    candidate_ports = []
    for p in [port, 8080, 8000, 8089, 5000]:
        if p not in candidate_ports:
            candidate_ports.append(p)

    for try_port in candidate_ports:
        try:
            server = ThreadedHTTPServer((host, try_port), ArogyaMitraHandler)
            print("=" * 65)
            print("  AROGYAMITRA (आरोग्यमित्र) - Local Development Server")
            print("  Live Production:   https://arogyamitraai.vercel.app/")
            print(f"  Access Web App at: http://{host}:{try_port}")
            print(f"  Pharmacist Demo:   http://{host}:{try_port}#pharmacist")
            print(f"  Reference Catalog: {len(database.get_all_medicines())} medicines loaded")
            print(f"  GEMINI_API_KEY:    {'Configured' if gemini_chat.get_gemini_api_key() else 'Not set (offline/demo mode)'}")
            print(f"  ALLOW_LOCAL_DEMO:  {os.environ.get('ALLOW_LOCAL_DEMO', '0')}")
            print("=" * 65)
            sys.stdout.flush()
            server.serve_forever()
            break
        except OSError as e:
            if "Address already in use" in str(e):
                print(f"Port {try_port} busy, attempting next port...")
                continue
            raise e


if __name__ == "__main__":
    port = int(os.getenv("PORT", 8080))
    run_server(port)
