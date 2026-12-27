'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer,
  resetState,
  apiRequest,
  authenticatePatientViaOtp,
  db
} = require('./helpers');

describe('Symptom Triage & Doctor Consultation Flow (R2)', () => {
  let srv;

  before(async () => {
    srv = await startTestServer();
  });

  after(async () => {
    await srv.close();
  });

  beforeEach(() => {
    resetState();
  });

  it('asks targeted follow-up questions (severity, duration, food intake) before returning remedies', async () => {
    const res = await apiRequest(srv.baseUrl, '/api/chat', {
      method: 'POST',
      body: {
        message: 'I have severe stomach pain since morning',
        lang: 'en'
      }
    });

    assert.equal(res.status, 200);
    assert.equal(res.data.stage, 'followup');
    assert.equal(res.data.redFlag, false);
    assert.ok(Array.isArray(res.data.followUpQuestions), 'followUpQuestions array is required');
    assert.ok(res.data.followUpQuestions.length >= 3, 'Should include targeted follow-up questions');

    const questionText = res.data.followUpQuestions
      .map((q) => `${q.id || ''} ${q.label || ''}`.toLowerCase())
      .join(' ');
    assert.ok(questionText.includes('severity'), 'Must ask about severity');
    assert.ok(questionText.includes('duration') || questionText.includes('onset'), 'Must ask about duration/onset');
    assert.ok(
      questionText.includes('food') || questionText.includes('meal') || questionText.includes('trigger'),
      'Must ask about food intake / triggers'
    );

    const hasPrematureRemedies = Boolean(
      res.data.guidance &&
        Array.isArray(res.data.guidance.remedies) &&
        res.data.guidance.remedies.length > 0
    );
    assert.equal(hasPrematureRemedies, false, 'Must not return final remedies before follow-up answers');
  });

  it('returns tailored remedies, suggestedSalts, and active doctors after follow-up answers', async () => {
    const res = await apiRequest(srv.baseUrl, '/api/chat', {
      method: 'POST',
      body: {
        message: 'It started after eating spicy street food outside, moderate 6/10 with acidity and bloating for 1 day.',
        history: [
          { role: 'user', text: 'I have stomach pain' },
          { role: 'assistant', text: 'Please share severity, duration, and recent food intake.' }
        ],
        triageContext: {
          symptom: 'stomach pain',
          severity: 'Moderate (4-6)',
          duration: '1-2 days',
          foodIntake: 'After heavy/spicy meal',
          relatedSymptoms: 'Acidity/bloating'
        },
        lang: 'en'
      }
    });

    assert.equal(res.status, 200);
    assert.equal(res.data.stage, 'guidance');
    assert.equal(res.data.redFlag, false);
    assert.ok(res.data.guidance, 'guidance object must be present');
    assert.ok(Array.isArray(res.data.guidance.remedies) && res.data.guidance.remedies.length >= 2);
    assert.ok(
      Array.isArray(res.data.guidance.suggestedSalts) && res.data.guidance.suggestedSalts.length >= 1,
      'Should include suggestedSalts from dataset'
    );
    assert.ok(Array.isArray(res.data.doctors) && res.data.doctors.length >= 1, 'Should include partner doctors');
  });

  it('escalates emergency red-flag symptoms with stage="emergency", redFlag=true, and 112', async () => {
    const res = await apiRequest(srv.baseUrl, '/api/chat', {
      method: 'POST',
      body: {
        message: 'severe chest pain and difficulty breathing',
        lang: 'en'
      }
    });

    assert.equal(res.status, 200);
    assert.equal(res.data.stage, 'emergency');
    assert.equal(res.data.redFlag, true);
    assert.equal(res.data.emergencyNumber, '112');
    assert.ok(res.data.reply && res.data.reply.includes('112'));
  });

  it('enforces auth & active doctor validation on POST /api/consultations and creates patient notification', async () => {
    // 1. Unauthenticated booking fails with 401
    const unauthRes = await apiRequest(srv.baseUrl, '/api/consultations', {
      method: 'POST',
      body: {
        doctor_id: db.SEED_DOCTORS[0].id,
        consultation_mode: 'video',
        preferred_date: '2026-12-28',
        preferred_slot: '10:00 AM',
        symptom_summary: 'Stomach pain after spicy food'
      }
    });
    assert.equal(unauthRes.status, 401);

    // 2. Authenticate patient via Gmail OTP
    const auth = await authenticatePatientViaOtp(srv.baseUrl, {
      name: 'Neha Joshi',
      phone: '9898989898',
      email: 'neha.joshi@gmail.com'
    });

    // 3. Invalid doctor_id fails (400 or 404)
    const badDocRes = await apiRequest(srv.baseUrl, '/api/consultations', {
      method: 'POST',
      cookies: auth.cookies,
      body: {
        doctor_id: '99999999-9999-4999-8999-999999999999',
        consultation_mode: 'video',
        preferred_date: '2026-12-28',
        preferred_slot: '10:00 AM',
        symptom_summary: 'Stomach pain'
      }
    });
    assert.ok(badDocRes.status === 400 || badDocRes.status === 404, `Expected 400/404, got ${badDocRes.status}`);

    // 4. Inactive doctor fails
    const inactiveDoc = await db.createDoctor({
      name: 'Dr. Inactive Test',
      specialty: 'General Medicine',
      city: 'Delhi',
      consultation_fee: 350,
      active: false
    });
    const inactiveRes = await apiRequest(srv.baseUrl, '/api/consultations', {
      method: 'POST',
      cookies: auth.cookies,
      body: {
        doctor_id: inactiveDoc.id,
        consultation_mode: 'video',
        preferred_date: '2026-12-28',
        preferred_slot: '10:00 AM',
        symptom_summary: 'Stomach pain'
      }
    });
    assert.ok(
      inactiveRes.status === 400 || inactiveRes.status === 404,
      `Inactive doctor should fail with 400/404, got ${inactiveRes.status}`
    );

    // 5. Valid active doctor booking succeeds and creates notification
    const validDoctor = db.SEED_DOCTORS[1]; // Gastroenterology
    const bookRes = await apiRequest(srv.baseUrl, '/api/consultations', {
      method: 'POST',
      cookies: auth.cookies,
      body: {
        doctor_id: validDoctor.id,
        consultation_mode: 'video',
        preferred_date: '2026-12-28',
        preferred_slot: '11:00 AM',
        symptom_summary: 'Moderate stomach pain with acidity for 1 day',
        triage_urgency: 'priority'
      }
    });
    assert.ok(bookRes.status === 200 || bookRes.status === 201, `Expected 200/201, got ${bookRes.status}`);
    const consultation = bookRes.data.consultation || bookRes.data;
    assert.ok(consultation.id, 'Booked consultation id should be returned');
    assert.equal(consultation.doctor_id, validDoctor.id);
    assert.equal(consultation.doctor_name, validDoctor.name);
    assert.equal(Number(consultation.fee), Number(validDoctor.consultation_fee));
    assert.ok(consultation.meeting_code, 'Meeting code should be generated');

    // Patient can list own consultations
    const listRes = await apiRequest(srv.baseUrl, '/api/consultations', {
      cookies: auth.cookies
    });
    assert.equal(listRes.status, 200);
    const list = listRes.data.consultations || listRes.data;
    assert.ok(Array.isArray(list) && list.some((c) => c.id === consultation.id));

    // Patient received booking notification
    const notifRes = await apiRequest(srv.baseUrl, '/api/notifications', {
      cookies: auth.cookies
    });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.unreadCount >= 1);
    assert.ok(
      notifRes.data.notifications.some(
        (n) =>
          String(n.message || '').includes(validDoctor.name) ||
          String(n.title || '').toLowerCase().includes('consult')
      ),
      'Notification should mention consultation booking'
    );
  });
});
