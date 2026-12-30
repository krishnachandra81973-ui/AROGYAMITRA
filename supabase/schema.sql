-- ==============================================================================
-- ArogyaMitra (आरोग्यमित्र) — Supabase PostgreSQL Schema & Seed Data
-- Target Project: eqwlaapntuerdqgdpvfd
-- Idempotent DDL safe to execute multiple times in Supabase SQL Editor.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Registered Patients / Users
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL UNIQUE,
  city text DEFAULT '',
  location text DEFAULT '',
  role text NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'user', 'pharmacist', 'admin')),
  email_verified boolean NOT NULL DEFAULT false,
  is_deleted boolean NOT NULL DEFAULT false,
  erased_at timestamptz,
  consent_version text DEFAULT '',
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users (phone);

-- 2. Gmail OTP Verification Records
CREATE TABLE IF NOT EXISTS public.otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  phone text NOT NULL,
  full_name text NOT NULL,
  location text DEFAULT '',
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  consumed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_email_created ON public.otp_codes (email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_codes_active ON public.otp_codes (email, consumed, expires_at);

-- Idempotent column upgrades for existing deployments
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS location text DEFAULT '';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS erased_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS consent_version text DEFAULT '';
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role IN ('patient', 'user', 'pharmacist', 'admin'));
ALTER TABLE public.otp_codes ADD COLUMN IF NOT EXISTS location text DEFAULT '';

-- 3. Partner Medical Stores (Tie-ups)
CREATE TABLE IF NOT EXISTS public.partners_medical_stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text NOT NULL,
  area text NOT NULL,
  pincode text NOT NULL,
  phone text NOT NULL,
  license_no text NOT NULL,
  is_jan_aushadhi boolean NOT NULL DEFAULT true,
  timings text NOT NULL DEFAULT '08:00 AM - 10:00 PM',
  lat double precision,
  lng double precision,
  service_radius_km numeric DEFAULT 25,
  pharmacist_email text DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.partners_medical_stores ADD COLUMN IF NOT EXISTS lat double precision;
ALTER TABLE public.partners_medical_stores ADD COLUMN IF NOT EXISTS lng double precision;
ALTER TABLE public.partners_medical_stores ADD COLUMN IF NOT EXISTS service_radius_km numeric DEFAULT 25;
ALTER TABLE public.partners_medical_stores ADD COLUMN IF NOT EXISTS pharmacist_email text DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_stores_pincode_active ON public.partners_medical_stores (pincode, active);
CREATE INDEX IF NOT EXISTS idx_stores_city_active ON public.partners_medical_stores (city, active);

-- 4. Partner Pathology Labs (Tie-ups)
CREATE TABLE IF NOT EXISTS public.partners_pathology_labs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text NOT NULL,
  area text NOT NULL,
  pincode text NOT NULL,
  phone text NOT NULL,
  accreditation text NOT NULL DEFAULT 'NABL Accredited',
  home_collection boolean NOT NULL DEFAULT true,
  packages jsonb NOT NULL DEFAULT '[]'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_labs_pincode_active ON public.partners_pathology_labs (pincode, active);
CREATE INDEX IF NOT EXISTS idx_labs_city_active ON public.partners_pathology_labs (city, active);

-- 5. Partner Doctors (Tie-ups)
CREATE TABLE IF NOT EXISTS public.partners_doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  specialty text NOT NULL,
  qualification text NOT NULL,
  city text NOT NULL,
  registration_no text NOT NULL,
  consultation_fee numeric NOT NULL DEFAULT 299,
  available_slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doctors_specialty_active ON public.partners_doctors (specialty, active);

-- 6. Prescription Scans & Routing State
CREATE TABLE IF NOT EXISTS public.prescription_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  user_email text NOT NULL,
  user_name text NOT NULL,
  user_phone text NOT NULL,
  image_path text NOT NULL,
  image_url text NOT NULL,
  image_hash text NOT NULL,
  ocr_mode text NOT NULL DEFAULT 'govt-dataset-matcher',
  detected_condition text DEFAULT '',
  extracted_medicines jsonb NOT NULL DEFAULT '[]'::jsonb,
  condition_predictions jsonb NOT NULL DEFAULT '[]'::jsonb,
  overall_confidence_pct numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'scanned' CHECK (
    status IN (
      'scanned',
      'pending_admin_routing',
      'pending_admin_review',
      'routed_to_store',
      'awaiting_admin_approval',
      'store_confirmed',
      'approved',
      'rejected',
      'blurry_retake',
      'no_nearby_shop',
      'clarification_requested'
    )
  ),
  assigned_store_id uuid REFERENCES public.partners_medical_stores(id) ON DELETE SET NULL,
  patient_lat double precision,
  patient_lng double precision,
  patient_pincode text DEFAULT '',
  patient_location_text text DEFAULT '',
  consent_id uuid,
  image_quality_score numeric,
  is_blurry boolean NOT NULL DEFAULT false,
  image_encrypted boolean NOT NULL DEFAULT false,
  read_count integer NOT NULL DEFAULT 0,
  total_count integer NOT NULL DEFAULT 0,
  readability_pct numeric NOT NULL DEFAULT 0,
  admin_notes text DEFAULT '',
  rejection_reason text DEFAULT '',
  approved_by text DEFAULT '',
  approved_at timestamptz,
  rejected_at timestamptz,
  pharmacist_submitted_at timestamptz,
  retention_class text NOT NULL DEFAULT 'standard' CHECK (
    retention_class IN ('standard', 'schedule_h1', 'schedule_x')
  ),
  retention_until timestamptz,
  distance_km numeric,
  ai_raw_medicines jsonb NOT NULL DEFAULT '[]'::jsonb,
  pharmacist_medicines jsonb NOT NULL DEFAULT '[]'::jsonb,
  routed_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Idempotent column upgrades for existing prescription_scans deployments
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS patient_lat double precision;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS patient_lng double precision;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS patient_pincode text DEFAULT '';
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS patient_location_text text DEFAULT '';
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS consent_id uuid;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS image_quality_score numeric;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS is_blurry boolean NOT NULL DEFAULT false;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS image_encrypted boolean NOT NULL DEFAULT false;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS read_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS total_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS readability_pct numeric NOT NULL DEFAULT 0;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS admin_notes text DEFAULT '';
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS rejection_reason text DEFAULT '';
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS approved_by text DEFAULT '';
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS rejected_at timestamptz;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS pharmacist_submitted_at timestamptz;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS retention_class text NOT NULL DEFAULT 'standard';
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS retention_until timestamptz;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS distance_km numeric;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS ai_raw_medicines jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.prescription_scans ADD COLUMN IF NOT EXISTS pharmacist_medicines jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.prescription_scans DROP CONSTRAINT IF EXISTS prescription_scans_status_check;
ALTER TABLE public.prescription_scans ADD CONSTRAINT prescription_scans_status_check CHECK (
  status IN (
    'scanned',
    'pending_admin_routing',
    'pending_admin_review',
    'routed_to_store',
    'awaiting_admin_approval',
    'store_confirmed',
    'approved',
    'rejected',
    'blurry_retake',
    'no_nearby_shop',
    'clarification_requested'
  )
);

ALTER TABLE public.prescription_scans DROP CONSTRAINT IF EXISTS prescription_scans_retention_class_check;
ALTER TABLE public.prescription_scans ADD CONSTRAINT prescription_scans_retention_class_check CHECK (
  retention_class IN ('standard', 'schedule_h1', 'schedule_x')
);

CREATE INDEX IF NOT EXISTS idx_scans_user_email ON public.prescription_scans (user_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scans_status_store ON public.prescription_scans (status, assigned_store_id);
CREATE INDEX IF NOT EXISTS idx_scans_image_hash ON public.prescription_scans (image_hash);
CREATE INDEX IF NOT EXISTS idx_scans_retention_class ON public.prescription_scans (retention_class, retention_until);
CREATE INDEX IF NOT EXISTS idx_scans_patient_pincode ON public.prescription_scans (patient_pincode);

-- 7. Partner Medical Store Confirmations
CREATE TABLE IF NOT EXISTS public.store_confirmations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid NOT NULL REFERENCES public.prescription_scans(id) ON DELETE CASCADE,
  store_id uuid REFERENCES public.partners_medical_stores(id) ON DELETE SET NULL,
  confirmed_by text NOT NULL,
  confirmed_medicines jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text DEFAULT '',
  confidence_pct numeric NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_confirmations_scan_id ON public.store_confirmations (scan_id, created_at DESC);

-- 8. Scanner Accuracy Feedback Loop
CREATE TABLE IF NOT EXISTS public.scanner_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid REFERENCES public.prescription_scans(id) ON DELETE SET NULL,
  image_hash text NOT NULL,
  raw_tokens text NOT NULL DEFAULT '',
  predicted_medicines jsonb NOT NULL DEFAULT '[]'::jsonb,
  confirmed_medicines jsonb NOT NULL DEFAULT '[]'::jsonb,
  salt_mappings jsonb NOT NULL DEFAULT '[]'::jsonb,
  accuracy_pct numeric,
  field_metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_exact_match boolean NOT NULL DEFAULT false,
  model_version text DEFAULT '',
  pharmacist_id text DEFAULT '',
  deidentified boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Idempotent column upgrades for existing scanner_feedback deployments
ALTER TABLE public.scanner_feedback ADD COLUMN IF NOT EXISTS accuracy_pct numeric;
ALTER TABLE public.scanner_feedback ADD COLUMN IF NOT EXISTS field_metrics jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.scanner_feedback ADD COLUMN IF NOT EXISTS is_exact_match boolean NOT NULL DEFAULT false;
ALTER TABLE public.scanner_feedback ADD COLUMN IF NOT EXISTS model_version text DEFAULT '';
ALTER TABLE public.scanner_feedback ADD COLUMN IF NOT EXISTS pharmacist_id text DEFAULT '';
ALTER TABLE public.scanner_feedback ADD COLUMN IF NOT EXISTS deidentified boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_scanner_feedback_hash ON public.scanner_feedback (image_hash);

-- 9. Patient Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  user_email text NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_email ON public.notifications (user_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications (user_email, is_read);

-- 10. Home Medicine Orders & Pathology Checkup Bookings (COD / Order Request)
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  user_email text NOT NULL,
  user_name text NOT NULL,
  user_phone text NOT NULL,
  order_type text NOT NULL CHECK (order_type IN ('medicine', 'pathology')),
  partner_id uuid,
  partner_name text NOT NULL,
  scan_id uuid REFERENCES public.prescription_scans(id) ON DELETE SET NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_amount numeric NOT NULL DEFAULT 0,
  delivery_address text NOT NULL,
  pincode text NOT NULL,
  scheduled_date text DEFAULT '',
  scheduled_slot text DEFAULT '',
  payment_method text NOT NULL DEFAULT 'cod_order_request' CHECK (payment_method IN ('cod_order_request')),
  status text NOT NULL DEFAULT 'placed' CHECK (
    status IN ('placed', 'confirmed', 'in_progress', 'completed', 'cancelled')
  ),
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_email ON public.orders (user_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_type_status ON public.orders (order_type, status);

-- 11. Doctor Consultations
CREATE TABLE IF NOT EXISTS public.consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  user_email text NOT NULL,
  user_name text NOT NULL,
  user_phone text NOT NULL,
  doctor_id uuid REFERENCES public.partners_doctors(id) ON DELETE SET NULL,
  doctor_name text NOT NULL,
  specialty text NOT NULL,
  consultation_mode text NOT NULL DEFAULT 'video' CHECK (consultation_mode IN ('video', 'audio', 'clinic')),
  preferred_date text NOT NULL,
  preferred_slot text NOT NULL,
  symptom_summary text NOT NULL,
  triage_urgency text NOT NULL DEFAULT 'routine',
  scan_id uuid REFERENCES public.prescription_scans(id) ON DELETE SET NULL,
  fee numeric NOT NULL DEFAULT 299,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'completed', 'cancelled')),
  meeting_code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_consultations_user_email ON public.consultations (user_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_doctor_id ON public.consultations (doctor_id);

-- 12. DPDP Act 2023 Itemized User Consents
CREATE TABLE IF NOT EXISTS public.consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  user_email text NOT NULL,
  purpose text NOT NULL,
  consent_version text NOT NULL,
  disclosure_text_hash text DEFAULT '',
  granted boolean NOT NULL DEFAULT true,
  granted_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_consents_user_purpose ON public.consents (user_email, purpose, granted_at DESC);
CREATE INDEX IF NOT EXISTS idx_consents_user_id ON public.consents (user_id);

-- 13. Immutable Audit Logs (Append-Only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email text NOT NULL,
  actor_role text NOT NULL,
  actor_id text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text DEFAULT '',
  ip_hash text DEFAULT '',
  user_agent text DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_entity ON public.audit_logs (action, entity_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs (actor_email);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'public.audit_logs is append-only; UPDATE and DELETE are prohibited';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 14. Per-Shop Pharmacist Accounts (RBAC)
CREATE TABLE IF NOT EXISTS public.store_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES public.partners_medical_stores(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  pharmacist_name text NOT NULL DEFAULT '',
  reg_no text DEFAULT '',
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_accounts_email ON public.store_accounts (email);
CREATE INDEX IF NOT EXISTS idx_store_accounts_store_active ON public.store_accounts (store_id, active);

-- 15. DPDP Privacy Requests (Erasure / Export Ledger — No Raw PII)
CREATE TABLE IF NOT EXISTS public.privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email_hash text NOT NULL,
  request_type text NOT NULL,
  status text NOT NULL DEFAULT 'completed',
  reason text DEFAULT '',
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_privacy_requests_hash ON public.privacy_requests (user_email_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_requests_type_status ON public.privacy_requests (request_type, status);

-- 16. Per-Shop Medicine Inventory (Live Stock, Pricing & Schedule Class)
CREATE TABLE IF NOT EXISTS public.store_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.partners_medical_stores(id) ON DELETE CASCADE,
  drug_code text NOT NULL,
  medicine_name text NOT NULL,
  brand_name text DEFAULT '',
  salt_normalized text NOT NULL,
  strength_normalized text NOT NULL,
  form_normalized text NOT NULL,
  release_type text DEFAULT '',
  pack_size text DEFAULT '',
  mrp numeric NOT NULL DEFAULT 0,
  store_price numeric NOT NULL DEFAULT 0,
  stock_qty integer NOT NULL DEFAULT 0,
  in_stock boolean NOT NULL DEFAULT true,
  schedule_class text NOT NULL DEFAULT 'OTC',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, drug_code)
);

ALTER TABLE public.store_inventory ADD COLUMN IF NOT EXISTS release_type text DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_store_inventory_store_stock ON public.store_inventory (store_id, in_stock);
CREATE INDEX IF NOT EXISTS idx_store_inventory_salt_match ON public.store_inventory (salt_normalized, strength_normalized, form_normalized);

-- ==============================================================================
-- Row Level Security (Lock down direct anon / authenticated PostgREST access)
-- Server-side Node API uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS.
-- ==============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners_medical_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners_pathology_labs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners_doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scanner_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_inventory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS deny_public_users ON public.users;
CREATE POLICY deny_public_users ON public.users FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_otp_codes ON public.otp_codes;
CREATE POLICY deny_public_otp_codes ON public.otp_codes FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_partners_medical_stores ON public.partners_medical_stores;
CREATE POLICY deny_public_partners_medical_stores ON public.partners_medical_stores FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_partners_pathology_labs ON public.partners_pathology_labs;
CREATE POLICY deny_public_partners_pathology_labs ON public.partners_pathology_labs FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_partners_doctors ON public.partners_doctors;
CREATE POLICY deny_public_partners_doctors ON public.partners_doctors FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_prescription_scans ON public.prescription_scans;
CREATE POLICY deny_public_prescription_scans ON public.prescription_scans FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_store_confirmations ON public.store_confirmations;
CREATE POLICY deny_public_store_confirmations ON public.store_confirmations FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_scanner_feedback ON public.scanner_feedback;
CREATE POLICY deny_public_scanner_feedback ON public.scanner_feedback FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_notifications ON public.notifications;
CREATE POLICY deny_public_notifications ON public.notifications FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_orders ON public.orders;
CREATE POLICY deny_public_orders ON public.orders FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_consultations ON public.consultations;
CREATE POLICY deny_public_consultations ON public.consultations FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_consents ON public.consents;
CREATE POLICY deny_public_consents ON public.consents FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_audit_logs ON public.audit_logs;
CREATE POLICY deny_public_audit_logs ON public.audit_logs FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_store_accounts ON public.store_accounts;
CREATE POLICY deny_public_store_accounts ON public.store_accounts FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_privacy_requests ON public.privacy_requests;
CREATE POLICY deny_public_privacy_requests ON public.privacy_requests FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS deny_public_store_inventory ON public.store_inventory;
CREATE POLICY deny_public_store_inventory ON public.store_inventory FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

-- ==============================================================================
-- Private Storage Bucket for Prescription Images
-- ==============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('prescriptions', 'prescriptions', false)
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- Idempotent Seed Partner Data
-- ==============================================================================

INSERT INTO public.partners_medical_stores (id, name, city, area, pincode, phone, license_no, is_jan_aushadhi, timings, lat, lng, service_radius_km, active)
VALUES
  ('11111111-1111-4111-8111-111111111001', 'Pradhan Mantri Jan Aushadhi Kendra - Lajpat Nagar', 'New Delhi', 'Lajpat Nagar II', '110024', '+91-11-41203301', 'DL-20B-2024-1109', true, '08:00 AM - 10:00 PM', 28.5677, 77.2433, 25, true),
  ('11111111-1111-4111-8111-111111111002', 'ArogyaSeva Generic Pharmacy & Jan Aushadhi', 'Bengaluru', 'Indiranagar 100ft Rd', '560038', '+91-80-41528810', 'KA-20B-2024-4418', true, '07:30 AM - 11:00 PM', 12.9719, 77.6412, 25, true),
  ('11111111-1111-4111-8111-111111111003', 'Swasthya Bharat Jan Aushadhi Store', 'Mumbai', 'Andheri West', '400053', '+91-22-48902114', 'MH-20B-2024-7721', true, '08:00 AM - 10:30 PM', 19.1363, 72.8277, 25, true),
  ('11111111-1111-4111-8111-111111111004', 'Navjeevan Generic Medical & Care', 'Lucknow', 'Gomti Nagar', '226010', '+91-522-4019283', 'UP-20B-2024-3190', true, '08:00 AM - 10:00 PM', 26.8467, 80.9462, 25, true)
ON CONFLICT (id) DO NOTHING;

-- Idempotent geo-coordinate backfill for existing seed stores
UPDATE public.partners_medical_stores
SET lat = 28.5677, lng = 77.2433, service_radius_km = COALESCE(service_radius_km, 25)
WHERE id = '11111111-1111-4111-8111-111111111001' AND (lat IS NULL OR lng IS NULL);

UPDATE public.partners_medical_stores
SET lat = 12.9719, lng = 77.6412, service_radius_km = COALESCE(service_radius_km, 25)
WHERE id = '11111111-1111-4111-8111-111111111002' AND (lat IS NULL OR lng IS NULL);

UPDATE public.partners_medical_stores
SET lat = 19.1363, lng = 72.8277, service_radius_km = COALESCE(service_radius_km, 25)
WHERE id = '11111111-1111-4111-8111-111111111003' AND (lat IS NULL OR lng IS NULL);

UPDATE public.partners_medical_stores
SET lat = 26.8467, lng = 80.9462, service_radius_km = COALESCE(service_radius_km, 25)
WHERE id = '11111111-1111-4111-8111-111111111004' AND (lat IS NULL OR lng IS NULL);

INSERT INTO public.partners_pathology_labs (id, name, city, area, pincode, phone, accreditation, home_collection, packages, active)
VALUES
  (
    '22222222-2222-4222-8222-222222222001',
    'ArogyaDiagnostics NABL Reference Lab',
    'New Delhi',
    'South Extension Part I',
    '110049',
    '+91-11-45609100',
    'NABL & CAP Accredited',
    true,
    '[
      {"id":"pkg-cbc","name":"Complete Blood Count (CBC)","price":250,"turnaround":"6 hrs","fasting":false},
      {"id":"pkg-full-body","name":"Arogya Full Body Preventive Checkup (68 Tests)","price":999,"turnaround":"24 hrs","fasting":true},
      {"id":"pkg-diabetes","name":"Diabetes Care Panel (HbA1c + FBS)","price":450,"turnaround":"12 hrs","fasting":true},
      {"id":"pkg-thyroid","name":"Thyroid Profile Total (T3, T4, TSH)","price":380,"turnaround":"12 hrs","fasting":false}
    ]'::jsonb,
    true
  ),
  (
    '22222222-2222-4222-8222-222222222002',
    'Metropolis Wellness Home Pathology',
    'Bengaluru',
    'Koramangala 4th Block',
    '560034',
    '+91-80-49201122',
    'NABL Accredited',
    true,
    '[
      {"id":"pkg-lipid","name":"Lipid Profile & Cardiac Risk","price":420,"turnaround":"12 hrs","fasting":true},
      {"id":"pkg-lft-kft","name":"Liver & Kidney Function Combo (LFT + KFT)","price":690,"turnaround":"18 hrs","fasting":false},
      {"id":"pkg-vitamin","name":"Vitamin D3 & Vitamin B12 Screen","price":790,"turnaround":"24 hrs","fasting":false}
    ]'::jsonb,
    true
  ),
  (
    '22222222-2222-4222-8222-222222222003',
    'Suburban Preventive Lab & Home Care',
    'Mumbai',
    'Bandra West',
    '400050',
    '+91-22-41908877',
    'NABL Accredited',
    true,
    '[
      {"id":"pkg-fever","name":"Fever & Infection Panel (CBC, Malaria, Typhoid, CRP)","price":750,"turnaround":"12 hrs","fasting":false},
      {"id":"pkg-full-body","name":"Arogya Full Body Preventive Checkup (68 Tests)","price":999,"turnaround":"24 hrs","fasting":true}
    ]'::jsonb,
    true
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.partners_doctors (id, name, specialty, qualification, city, registration_no, consultation_fee, available_slots, active)
VALUES
  (
    '33333333-3333-4333-8333-333333333001',
    'Dr. Ananya Sharma',
    'General Physician & Internal Medicine',
    'MBBS, MD (Internal Medicine)',
    'New Delhi',
    'DMC-48291',
    299,
    '["10:00 AM", "11:30 AM", "04:00 PM", "06:30 PM", "08:00 PM"]'::jsonb,
    true
  ),
  (
    '33333333-3333-4333-8333-333333333002',
    'Dr. Rajeshwar Nair',
    'Gastroenterology & Digestive Health',
    'MBBS, MD, DM (Gastroenterology)',
    'Bengaluru',
    'KMC-71904',
    499,
    '["11:00 AM", "01:00 PM", "05:30 PM", "07:30 PM"]'::jsonb,
    true
  ),
  (
    '33333333-3333-4333-8333-333333333003',
    'Dr. Meera Deshmukh',
    'Cardiology & Hypertension',
    'MBBS, MD, DNB (Cardiology)',
    'Mumbai',
    'MMC-62018',
    599,
    '["09:30 AM", "12:30 PM", "04:30 PM", "07:00 PM"]'::jsonb,
    true
  ),
  (
    '33333333-3333-4333-8333-333333333004',
    'Dr. Vivek Kulkarni',
    'Diabetology & Endocrinology',
    'MBBS, MD (Medicine), Fellowship Diabetology',
    'Pune',
    'MMC-55812',
    399,
    '["10:30 AM", "02:30 PM", "06:00 PM", "08:30 PM"]'::jsonb,
    true
  )
ON CONFLICT (id) DO NOTHING;
