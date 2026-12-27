'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const { applyCors, readJsonBody, sanitizeText, sendJson } = require('../lib/http');

const MAX_BODY_BYTES = 32 * 1024;
const VALID_MODES = new Set(['video', 'audio', 'clinic']);
const VALID_URGENCIES = new Set(['routine', 'priority', 'urgent']);

module.exports = async function handler(req, res) {
  if (!applyCors(req, res)) {
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  try {
    const session = auth.requirePatientSession(req);

    if (req.method === 'GET') {
      const consultations = await db.listConsultations({ userEmail: session.user.email });
      return sendJson(res, 200, { consultations });
    }

    if (req.method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req, MAX_BODY_BYTES);
      } catch (err) {
        return sendJson(res, Number(err && err.statusCode) || 400, {
          error: (err && err.message) || 'Invalid JSON body.'
        });
      }

      const doctorId = sanitizeText(body.doctorId || body.doctor_id || '', 120);
      if (!doctorId) {
        return sendJson(res, 400, { error: 'doctor_id is required.' });
      }

      const doctor = await db.getDoctorById(doctorId);
      if (!doctor) {
        return sendJson(res, 404, { error: 'Selected partner doctor was not found.' });
      }
      if (doctor.active === false) {
        return sendJson(res, 400, { error: 'Selected partner doctor is currently unavailable.' });
      }

      const modeRaw = String(body.consultationMode || body.consultation_mode || 'video')
        .trim()
        .toLowerCase();
      const consultationMode = VALID_MODES.has(modeRaw) ? modeRaw : 'video';

      const urgencyRaw = String(body.triageUrgency || body.triage_urgency || 'routine')
        .trim()
        .toLowerCase();
      const triageUrgency = VALID_URGENCIES.has(urgencyRaw) ? urgencyRaw : 'routine';

      const today = new Date().toISOString().slice(0, 10);
      const preferredDate =
        sanitizeText(body.preferredDate || body.preferred_date || '', 40) || today;
      const defaultSlot =
        Array.isArray(doctor.available_slots) && doctor.available_slots.length > 0
          ? doctor.available_slots[0]
          : '10:00 AM';
      const preferredSlot =
        sanitizeText(body.preferredSlot || body.preferred_slot || '', 40) || defaultSlot;
      const symptomSummary =
        sanitizeText(body.symptomSummary || body.symptom_summary || '', 600) ||
        'Symptom triage consultation request';
      const scanId = sanitizeText(body.scanId || body.scan_id || '', 120) || null;
      if (scanId) {
        const scan = await db.getPrescriptionScanById(scanId);
        if (!scan) {
          return sendJson(res, 404, { error: 'Referenced prescription scan was not found.' });
        }
        if (scan.user_email !== session.user.email) {
          return sendJson(res, 403, {
            error: 'Forbidden: you do not have access to the referenced prescription scan.'
          });
        }
      }

      const consultation = await db.createConsultation({
        user_id: session.user.id,
        user_email: session.user.email,
        user_name: sanitizeText(body.patientName || session.user.full_name, 80) || session.user.full_name,
        user_phone: session.user.phone,
        doctor_id: doctor.id,
        doctor_name: doctor.name,
        specialty: doctor.specialty,
        consultation_mode: consultationMode,
        preferred_date: preferredDate,
        preferred_slot: preferredSlot,
        symptom_summary: symptomSummary,
        triage_urgency: triageUrgency,
        scan_id: scanId,
        fee: Number(doctor.consultation_fee || 299),
        status: 'booked'
      });

      await db.createNotification({
        user_id: session.user.id,
        user_email: session.user.email,
        type: 'consultation_booked',
        title: `Doctor Consultation Booked — ${doctor.name}`,
        message: `Your ${consultationMode} consultation with ${doctor.name} (${doctor.specialty}) is booked for ${preferredDate} at ${preferredSlot}. Meeting code: ${consultation.meeting_code}.`,
        metadata: {
          consultationId: consultation.id,
          doctorId: doctor.id,
          doctorName: doctor.name,
          meetingCode: consultation.meeting_code,
          preferredDate,
          preferredSlot
        }
      });

      return sendJson(res, 201, {
        ok: true,
        consultation,
        meetingCode: consultation.meeting_code
      });
    }

    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Consultation booking failed.'
    });
  }
};
