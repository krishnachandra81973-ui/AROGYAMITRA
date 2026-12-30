(function () {
  'use strict';

  const App = window.ArogyaMitraApp;
  const DATA = window.AROGYA_DATA || {};
  if (!App) return;

  const { state, t, escapeHtml, formatMoney, formatSafeChatText, showToast, navigateTo, openAuthModal, closeAuthModal } = App;

  const pState = {
    pendingAuth: null, // { name, phone, email }
    notifications: [],
    unreadCount: 0,
    triage: {
      messages: [],
      context: {},
      followUpQuestions: [],
      guidance: null,
      doctors: [],
      selectedDoctorId: '',
      consultations: []
    },
    orders: {
      activeTab: 'medicine',
      stores: [],
      labs: [],
      selectedStoreId: '',
      selectedLabId: '',
      selectedPackages: new Set(),
      cart: [], // [{ catalogId, name, salt, qty, unitPrice }]
      history: []
    },
    store: {
      authenticated: false,
      storeId: '',
      queue: [],
      confirmedHistory: [],
      stores: [],
      selectedScanId: '',
      zoom: 1,
      rotate: 0,
      confirmRows: []
    },
    admin: {
      authenticated: false,
      activeTab: 'users',
      users: [],
      prescriptions: [],
      stores: [],
      labs: [],
      doctors: [],
      orders: [],
      consultations: []
    }
  };

  function $(id) {
    return document.getElementById(id);
  }

  async function apiJson(url, options) {
    const opts = {
      credentials: 'same-origin',
      ...options
    };
    if (opts.body && typeof opts.body !== 'string') {
      opts.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
      opts.body = JSON.stringify(opts.body);
    }
    const resp = await fetch(url, opts);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(data.error || 'Request failed (' + resp.status + ')');
      err.status = resp.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function formatDateShort(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString(state.lang === 'hi' ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    } catch (_) {
      return String(iso);
    }
  }

  /* ------------------------------------------------------------------------
   * 1. Gmail OTP Authentication & Session
   * ------------------------------------------------------------------------ */
  function clearAuthFieldErrors() {
    ['auth-name-err', 'auth-phone-err', 'auth-email-err', 'auth-otp-err'].forEach((id) => {
      const el = $(id);
      if (el) el.textContent = '';
    });
  }

  function showAuthDetailsStep() {
    const dStep = $('auth-details-step');
    const oStep = $('auth-otp-step');
    if (dStep) dStep.classList.remove('hidden');
    if (oStep) oStep.classList.add('hidden');
  }

  function showAuthOtpStep(message) {
    const dStep = $('auth-details-step');
    const oStep = $('auth-otp-step');
    const info = $('auth-otp-sent-info');
    if (dStep) dStep.classList.add('hidden');
    if (oStep) oStep.classList.remove('hidden');
    if (info) info.textContent = message || '';
    const otpInput = $('auth-otp-code');
    if (otpInput) {
      otpInput.value = '';
      window.setTimeout(() => otpInput.focus(), 40);
    }
  }

  function normalizePhone10(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
  }

  function extractPincode(text) {
    const m = String(text || '').match(/\b([1-9]\d{5})\b/);
    return m ? m[1] : '';
  }

  function prefillLocationFromUser(user) {
    if (!user || !user.location) return;
    const loc = String(user.location).trim();
    if (!loc) return;
    const pinInput = $('orders-pincode-input');
    if (pinInput && !pinInput.value.trim()) {
      pinInput.value = extractPincode(loc) || loc;
    }
    const authLoc = $('auth-location');
    if (authLoc && !authLoc.value.trim()) {
      authLoc.value = loc;
    }
  }

  async function handleDetectLocation() {
    const btn = $('btn-auth-detect-location');
    const input = $('auth-location');
    const hint = $('auth-location-hint');
    if (!input) return;

    if (!navigator.geolocation) {
      if (hint) hint.textContent = t('authLocationFallback');
      showToast(t('authLocationFallback'), 'warn');
      return;
    }

    if (btn) btn.disabled = true;
    if (hint) hint.textContent = t('authLocationDetecting');

    const getPosition = () => new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 6000,
        maximumAge: 120000
      });
    });

    try {
      const pos = await getPosition();
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      let formatted = lat.toFixed(4) + ', ' + lon.toFixed(4);

      try {
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? window.setTimeout(() => controller.abort(), 6000) : null;
        const resp = await fetch(
          'https://nominatim.openstreetmap.org/reverse?format=json&lat=' +
            encodeURIComponent(lat) +
            '&lon=' +
            encodeURIComponent(lon),
          {
            headers: { Accept: 'application/json' },
            signal: controller ? controller.signal : undefined
          }
        );
        if (timer) window.clearTimeout(timer);
        if (resp.ok) {
          const geo = await resp.json().catch(() => null);
          const addr = geo && geo.address ? geo.address : null;
          if (addr) {
            const parts = [
              addr.suburb || addr.neighbourhood || addr.road,
              addr.city || addr.town || addr.village || addr.state_district || addr.county,
              addr.postcode
            ].filter(Boolean);
            if (parts.length) {
              formatted = parts.join(', ').slice(0, 160);
            }
          }
        }
      } catch (_) {
        /* fallback to lat, lon string */
      }

      input.value = formatted;
      if (hint) hint.textContent = t('authLocationDetected');
      showToast(t('authLocationDetected'), 'success');
    } catch (_) {
      if (hint) hint.textContent = t('authLocationFallback');
      showToast(t('authLocationFallback'), 'warn');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleSendOtp(ev) {
    ev.preventDefault();
    clearAuthFieldErrors();

    const name = ($('auth-full-name') ? $('auth-full-name').value : '').trim();
    const phoneRaw = ($('auth-phone') ? $('auth-phone').value : '').trim();
    const phone = normalizePhone10(phoneRaw);
    const email = ($('auth-email') ? $('auth-email').value : '').trim().toLowerCase();
    const location = ($('auth-location') ? $('auth-location').value : '').trim().slice(0, 160);

    let ok = true;
    if (name.length < 2) {
      if ($('auth-name-err')) $('auth-name-err').textContent = t('authErrName');
      ok = false;
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      if ($('auth-phone-err')) $('auth-phone-err').textContent = t('authErrPhone');
      ok = false;
    }
    if (!/^[a-z0-9._%+-]+@gmail\.com$/.test(email)) {
      if ($('auth-email-err')) $('auth-email-err').textContent = t('authErrEmail');
      ok = false;
    }
    if (!ok) return;

    const btn = $('btn-auth-send-otp');
    const prevLabel = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = t('authSendingOtp');
    }
    try {
      const res = await apiJson('/api/auth/send-otp', {
        method: 'POST',
        body: { name, phone, email, location, lang: state.lang }
      });
      pState.pendingAuth = { name, phone, email: res.email || email, location };
      showAuthOtpStep(res.message);
      showToast(res.message || 'OTP sent to Gmail', 'success');
    } catch (err) {
      if ($('auth-email-err')) $('auth-email-err').textContent = err.message;
      showToast(err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prevLabel || t('btnSendOtp');
      }
    }
  }

  async function handleVerifyOtp() {
    clearAuthFieldErrors();
    const otpCode = ($('auth-otp-code') ? $('auth-otp-code').value : '').trim();
    if (!/^\d{6}$/.test(otpCode)) {
      if ($('auth-otp-err')) $('auth-otp-err').textContent = t('authErrOtp');
      return;
    }
    const email = pState.pendingAuth
      ? pState.pendingAuth.email
      : ($('auth-email') ? $('auth-email').value : '').trim().toLowerCase();

    const btn = $('btn-auth-verify-otp');
    if (btn) btn.disabled = true;
    try {
      const res = await apiJson('/api/auth/verify-otp', {
        method: 'POST',
        body: { email, otp: otpCode }
      });
      state.user = res.user;
      prefillLocationFromUser(state.user);
      App.renderAuthUI();
      showAuthDetailsStep();
      closeAuthModal(false);
      showToast(t('toastLoggedIn'), 'success');
      await Promise.all([loadNotifications(), loadConsultations(), loadOrderHistory(), loadNearestPartners()]);
    } catch (err) {
      if ($('auth-otp-err')) $('auth-otp-err').textContent = err.message;
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function hydrateSession() {
    try {
      const res = await apiJson('/api/auth/session', { method: 'GET' });
      state.user = res.authenticated ? res.user : null;
      if (state.user) prefillLocationFromUser(state.user);
      App.renderAuthUI();
      if (state.user) {
        await Promise.all([loadNotifications(), loadConsultations(), loadOrderHistory(), loadNearestPartners()]);
      }
    } catch (_) {
      state.user = null;
      App.renderAuthUI();
    }
  }

  async function handleLogout() {
    try {
      await apiJson('/api/auth/logout', { method: 'POST' });
    } catch (_) {
      /* ignore */
    }
    state.user = null;
    pState.notifications = [];
    pState.unreadCount = 0;
    pState.triage.consultations = [];
    pState.orders.history = [];
    App.renderAuthUI();
    renderNotifications();
    renderMyConsultations();
    renderOrderHistory();
    App.closeMobileDrawer(false);
    showToast(t('toastLoggedOut'), 'info');
  }

  /* ------------------------------------------------------------------------
   * 2. Notifications Bell & Panel
   * ------------------------------------------------------------------------ */
  async function loadNotifications() {
    if (!state.user) {
      pState.notifications = [];
      pState.unreadCount = 0;
      renderNotifications();
      return;
    }
    try {
      const res = await apiJson('/api/notifications', { method: 'GET' });
      pState.notifications = Array.isArray(res.notifications) ? res.notifications : [];
      pState.unreadCount = Number(res.unreadCount || 0);
      renderNotifications();
    } catch (_) {
      /* ignore */
    }
  }

  async function markNotificationRead(id) {
    try {
      const res = await apiJson('/api/notifications', {
        method: 'PATCH',
        body: id ? { id } : { markAllRead: true }
      });
      pState.notifications = Array.isArray(res.notifications) ? res.notifications : pState.notifications;
      pState.unreadCount = Number(res.unreadCount || 0);
      renderNotifications();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderNotifications() {
    App.updateHeaderNotifBadge(pState.unreadCount);
    const listEl = $('home-notif-list');
    const markAllBtn = $('btn-mark-all-notifs');
    if (!listEl) return;

    if (!state.user) {
      if (markAllBtn) markAllBtn.classList.add('hidden');
      listEl.innerHTML =
        '<div class="cta-band-actions" style="justify-content:space-between;">' +
          '<p class="text-muted">' + escapeHtml(t('notifLoginPrompt')) + '</p>' +
          '<button type="button" class="btn btn-primary btn-pill btn-sm" data-open-auth="login">' + escapeHtml(t('btnLogin')) + '</button>' +
        '</div>';
      return;
    }

    if (markAllBtn) markAllBtn.classList.toggle('hidden', pState.unreadCount === 0);

    if (!pState.notifications.length) {
      listEl.innerHTML = '<p class="text-muted">' + escapeHtml(t('notifEmpty')) + '</p>';
      return;
    }

    listEl.innerHTML = pState.notifications
      .map((n, idx) => {
        const unreadCls = n.is_read ? '' : ' is-unread';
        const hasConfirmedMeds =
          n.type === 'prescription_confirmed' &&
          n.metadata &&
          Array.isArray(n.metadata.confirmedMedicines) &&
          n.metadata.confirmedMedicines.length > 0;
        return (
          '<div class="notif-item' + unreadCls + '">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">' +
                '<strong>' + escapeHtml(n.title) + '</strong>' +
                (!n.is_read ? '<span class="badge badge-terracotta">' + escapeHtml(t('notifNewBadge')) + '</span>' : '') +
              '</div>' +
              '<p class="text-muted" style="font-size:var(--text-sm);margin-top:2px;">' + escapeHtml(n.message) + '</p>' +
              '<div class="form-hint">' + escapeHtml(formatDateShort(n.created_at)) + '</div>' +
              (hasConfirmedMeds
                ? '<div style="margin-top:0.45rem;"><button type="button" class="btn btn-terracotta btn-pill btn-sm" data-notif-order-idx="' + idx + '">' + escapeHtml(t('btnOrderConfirmedMeds')) + '</button></div>'
                : '') +
            '</div>' +
            (!n.is_read
              ? '<button type="button" class="btn btn-outline btn-pill btn-sm" data-notif-read-id="' + escapeHtml(n.id) + '">' + escapeHtml(t('notifMarkRead')) + '</button>'
              : '') +
          '</div>'
        );
      })
      .join('');

    listEl.querySelectorAll('[data-notif-read-id]').forEach((btn) => {
      btn.addEventListener('click', () => markNotificationRead(btn.getAttribute('data-notif-read-id')));
    });

    listEl.querySelectorAll('[data-notif-order-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = pState.notifications[Number(btn.getAttribute('data-notif-order-idx'))];
        if (!n || !n.metadata || !Array.isArray(n.metadata.confirmedMedicines)) return;
        n.metadata.confirmedMedicines.forEach((cm) => {
          addMedicineToCart({
            catalogId: cm.catalogId || null,
            name: cm.brandName || cm.chemicalSalt,
            salt: cm.chemicalSalt || '',
            unitPrice: cm.janAushadhiRate || 25
          }, true);
        });
        if (n.metadata.storeId) {
          pState.orders.selectedStoreId = n.metadata.storeId;
        }
        navigateTo('orders');
        switchOrdersTab('medicine');
        showToast(t('ordersConfirmedAddedToast'), 'success');
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 3. Interactive Symptom Triage & Partner Doctor Consultation (#page-triage)
   * ------------------------------------------------------------------------ */
  async function loadPartnerDoctors() {
    try {
      const res = await apiJson('/api/partners?type=doctor', { method: 'GET' });
      pState.triage.doctors = Array.isArray(res.doctors) ? res.doctors : [];
      if (!pState.triage.selectedDoctorId && pState.triage.doctors.length) {
        pState.triage.selectedDoctorId = pState.triage.doctors[0].id;
      }
      renderTriageDoctors();
    } catch (_) {
      /* ignore */
    }
  }

  async function submitTriageTurn(messageText, overrideContext) {
    const text = String(messageText || '').trim();
    if (!text) return;

    const btn = $('btn-triage-analyze');
    if (btn) btn.disabled = true;

    const history = pState.triage.messages.map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      text: m.text
    }));
    pState.triage.messages.push({ role: 'user', text });

    try {
      const res = await apiJson('/api/chat', {
        method: 'POST',
        body: {
          message: text,
          history,
          triageContext: overrideContext || pState.triage.context,
          lang: state.lang
        }
      });

      if (res.triageContext && typeof res.triageContext === 'object') {
        pState.triage.context = { ...pState.triage.context, ...res.triageContext };
      }
      pState.triage.followUpQuestions = Array.isArray(res.followUpQuestions) ? res.followUpQuestions : [];
      pState.triage.guidance = res.guidance || null;
      if (Array.isArray(res.doctors) && res.doctors.length) {
        pState.triage.doctors = res.doctors;
        pState.triage.selectedDoctorId = res.doctors[0].id;
      }

      pState.triage.messages.push({
        role: 'model',
        text: res.reply,
        redFlag: Boolean(res.redFlag),
        redFlagNotice: res.redFlagNotice || ''
      });

      renderTriageState();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function renderTriageState() {
    const logEl = $('triage-log');
    if (logEl) {
      logEl.classList.toggle('hidden', pState.triage.messages.length === 0);
      logEl.innerHTML = pState.triage.messages
        .map((msg) => {
          if (msg.role === 'user') {
            return '<div class="chat-msg chat-msg-user"><div class="chat-bubble">' + escapeHtml(msg.text) + '</div></div>';
          }
          const flagHtml = msg.redFlag
            ? '<div class="chat-redflag" role="alert">' + escapeHtml(msg.redFlagNotice || t('chatRedFlagBanner')) + ' <a href="tel:112"><strong>112</strong></a></div>'
            : '';
          return '<div class="chat-msg chat-msg-ai">' + flagHtml + '<div class="chat-bubble">' + formatSafeChatText(msg.text) + '</div></div>';
        })
        .join('');
      logEl.scrollTop = logEl.scrollHeight;
    }

    // Follow-up card
    const fuCard = $('triage-followup-card');
    const fuContainer = $('triage-followup-questions');
    const questions = pState.triage.followUpQuestions || [];
    if (fuCard && fuContainer) {
      fuCard.classList.toggle('hidden', questions.length === 0);
      fuContainer.innerHTML = questions
        .map((q) => (
          '<div class="triage-question-block">' +
            '<div class="form-label">' + escapeHtml(q.label) + '</div>' +
            '<div class="triage-chip-grid">' +
              (q.options || [])
                .map((opt) => {
                  const sel = pState.triage.context[q.id] === opt;
                  return '<button type="button" class="triage-chip' + (sel ? ' selected' : '') + '" data-triage-q="' + escapeHtml(q.id) + '" data-triage-val="' + escapeHtml(opt) + '">' + escapeHtml(opt) + '</button>';
                })
                .join('') +
            '</div>' +
          '</div>'
        ))
        .join('');

      fuContainer.querySelectorAll('[data-triage-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qid = btn.getAttribute('data-triage-q');
          const val = btn.getAttribute('data-triage-val');
          pState.triage.context[qid] = val;
          renderTriageState();
        });
      });
    }

    // Guidance card
    const gCard = $('triage-guidance-card');
    const gBody = $('triage-guidance-body');
    const uBadge = $('triage-urgency-badge');
    const g = pState.triage.guidance;
    if (gCard && gBody) {
      const hasGuidance = Boolean(g && ((g.remedies && g.remedies.length) || (g.watchFor && g.watchFor.length)));
      gCard.classList.toggle('hidden', !hasGuidance);
      if (hasGuidance) {
        if (uBadge) {
          const urg = String(g.urgency || 'routine');
          uBadge.textContent = urg.toUpperCase();
          uBadge.className = 'badge ' + (urg === 'urgent' ? 'badge-danger' : urg === 'priority' ? 'badge-warn' : 'badge-success');
        }
        const remHtml = (g.remedies || []).map((r) => '<li>' + escapeHtml(r) + '</li>').join('');
        const watchHtml = (g.watchFor || []).map((w) => '<li>' + escapeHtml(w) + '</li>').join('');
        const saltsHtml = (g.suggestedSalts || [])
          .map((s) => (
            '<div class="bento-scan-mock-row">' +
              '<div><strong>' + escapeHtml(s.brand_name) + '</strong><div class="text-soft">' + escapeHtml(s.chemical_salt) + '</div></div>' +
              '<span class="price-pmbjp">' + escapeHtml(formatMoney(s.jan_aushadhi_rate)) + '</span>' +
            '</div>'
          ))
          .join('');
        gBody.innerHTML =
          (remHtml ? '<div><strong>' + escapeHtml(t('triageRemediesTitle')) + '</strong><ul style="padding-left:1.25rem;margin-top:0.35rem;">' + remHtml + '</ul></div>' : '') +
          (watchHtml ? '<div class="alert alert-warn"><div><strong>' + escapeHtml(t('triageWatchTitle')) + '</strong><ul style="padding-left:1.25rem;margin-top:0.35rem;">' + watchHtml + '</ul></div></div>' : '') +
          (saltsHtml ? '<div><strong>' + escapeHtml(t('triageSaltsTitle')) + '</strong><div class="card-body" style="margin-top:0.4rem;">' + saltsHtml + '</div></div>' : '');
      }
    }

    renderTriageDoctors();
  }

  function renderTriageDoctors() {
    const grid = $('triage-doctors-grid');
    const slotSelect = $('triage-consult-slot');
    const hiddenId = $('triage-selected-doctor-id');
    if (!grid) return;

    const docs = pState.triage.doctors || [];
    if (!docs.length) {
      grid.innerHTML =
        '<div class="card-muted" style="grid-column:1 / -1;display:flex;flex-direction:column;gap:0.45rem;">' +
          '<strong>' + escapeHtml(t('triageNoDoctors')) + '</strong>' +
          '<span class="text-soft" style="font-size:var(--text-xs);">' +
            (state.lang === 'hi'
              ? 'पार्टनर डॉक्टर सूची लोड करने के लिए बैकएंड डेटाबेस (Supabase) कनेक्शन सेटअप करें या एडमिन पैनल से डॉक्टर जोड़ें।'
              : 'Partner doctor listings will appear once the backend Supabase directory is connected or doctors are added in Admin.') +
          '</span>' +
        '</div>';
      return;
    }

    if (!docs.some((d) => d.id === pState.triage.selectedDoctorId)) {
      pState.triage.selectedDoctorId = docs[0].id;
    }
    const selectedDoc = docs.find((d) => d.id === pState.triage.selectedDoctorId) || docs[0];
    if (hiddenId) hiddenId.value = selectedDoc.id;

    grid.innerHTML = docs
      .map((d) => {
        const isSel = d.id === selectedDoc.id;
        return (
          '<button type="button" class="doctor-card' + (isSel ? ' selected' : '') + '" data-doc-id="' + escapeHtml(d.id) + '" style="text-align:left;">' +
            '<strong>' + escapeHtml(d.name) + '</strong>' +
            '<span class="text-primary" style="font-size:var(--text-xs);font-weight:600;">' + escapeHtml(d.specialty) + '</span>' +
            '<span class="text-soft" style="font-size:var(--text-xs);">' + escapeHtml(d.qualification || '') + ' · ' + escapeHtml(d.city || '') + '</span>' +
            '<span class="badge badge-terracotta">₹' + escapeHtml(d.consultation_fee) + '</span>' +
          '</button>'
        );
      })
      .join('');

    grid.querySelectorAll('[data-doc-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pState.triage.selectedDoctorId = btn.getAttribute('data-doc-id');
        renderTriageDoctors();
      });
    });

    if (slotSelect) {
      const slots = Array.isArray(selectedDoc.available_slots) && selectedDoc.available_slots.length
        ? selectedDoc.available_slots
        : ['10:00 AM', '04:00 PM', '07:00 PM'];
      slotSelect.innerHTML = slots
        .map((s) => '<option value="' + escapeHtml(s) + '">' + escapeHtml(s) + '</option>')
        .join('');
    }
  }

  async function loadConsultations() {
    if (!state.user) {
      pState.triage.consultations = [];
      renderMyConsultations();
      return;
    }
    try {
      const res = await apiJson('/api/consultations', { method: 'GET' });
      pState.triage.consultations = Array.isArray(res.consultations) ? res.consultations : [];
      renderMyConsultations();
    } catch (_) {
      /* ignore */
    }
  }

  function renderMyConsultations() {
    const box = $('triage-my-consults');
    if (!box) return;
    if (!state.user || !pState.triage.consultations.length) {
      box.innerHTML = '<p class="text-muted">' + escapeHtml(t('triageNoConsults')) + '</p>';
      return;
    }
    box.innerHTML = pState.triage.consultations
      .map((c) => (
        '<div class="bento-scan-mock-row">' +
          '<div>' +
            '<strong>' + escapeHtml(c.doctor_name) + '</strong> (' + escapeHtml(c.consultation_mode) + ')' +
            '<div class="text-soft">' + escapeHtml(c.preferred_date) + ' · ' + escapeHtml(c.preferred_slot) + ' · Code: <code>' + escapeHtml(c.meeting_code) + '</code></div>' +
          '</div>' +
          '<span class="badge badge-success">' + escapeHtml(c.status) + '</span>' +
        '</div>'
      ))
      .join('');
  }

  async function handleBookConsultation(ev) {
    ev.preventDefault();
    if (!state.user) {
      showToast(t('triageNeedAuthBook'), 'warn');
      openAuthModal();
      return;
    }
    const doctorId = ($('triage-selected-doctor-id') ? $('triage-selected-doctor-id').value : '') || pState.triage.selectedDoctorId;
    if (!doctorId) {
      showToast(t('triageNeedDoctor'), 'warn');
      return;
    }

    const mode = $('triage-consult-mode') ? $('triage-consult-mode').value : 'video';
    const preferredDate = $('triage-consult-date') ? $('triage-consult-date').value : '';
    const preferredSlot = $('triage-consult-slot') ? $('triage-consult-slot').value : '';
    const symptomSummary =
      pState.triage.messages.filter((m) => m.role === 'user').map((m) => m.text).join(' | ') ||
      'Symptom triage consultation';

    const btn = $('btn-book-consult');
    if (btn) btn.disabled = true;
    try {
      const res = await apiJson('/api/consultations', {
        method: 'POST',
        body: {
          doctorId,
          consultationMode: mode,
          preferredDate,
          preferredSlot,
          symptomSummary,
          triageUrgency: (pState.triage.guidance && pState.triage.guidance.urgency) || 'routine',
          scanId: state.currentScanResult ? state.currentScanResult.submittedScanId : undefined
        }
      });
      showToast(t('triageBookedToast') + ' ' + (res.meetingCode || ''), 'success');
      await Promise.all([loadConsultations(), loadNotifications()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
   * 4. Prescription Submit for Medical Store Confirmation (#page-scanner)
   * ------------------------------------------------------------------------ */
  async function handleSubmitScanForStore() {
    if (!state.currentScanResult) {
      showToast(t('toastNeedImage'), 'warn');
      return;
    }
    if (!state.user) {
      showToast(t('scanNeedAuthSubmit'), 'warn');
      openAuthModal();
      return;
    }

    let imageBase64 = state.currentScanResult.imageBase64 || (state.uploadedFile && state.uploadedFile.dataUrl) || '';
    let mimeType = state.currentScanResult.mimeType || (state.uploadedFile && state.uploadedFile.mimeType) || 'image/jpeg';

    if (!imageBase64 && state.currentScanResult.sampleId) {
      const sample = (DATA.SAMPLES_DATA || {})[state.currentScanResult.sampleId];
      if (sample && sample.image) {
        try {
          const r = await fetch(sample.image);
          const blob = await r.blob();
          imageBase64 = await new Promise((resolve) => {
            const rd = new FileReader();
            rd.onload = () => resolve(typeof rd.result === 'string' ? rd.result : '');
            rd.readAsDataURL(blob);
          });
          mimeType = sample.mimeType || blob.type || 'image/jpeg';
        } catch (_) {
          /* handled below */
        }
      }
    }

    if (!imageBase64) {
      showToast(t('scanNeedImageSubmit'), 'error');
      return;
    }

    const btn = $('btn-submit-for-store');
    if (btn) btn.disabled = true;
    try {
      const res = await apiJson('/api/prescriptions?action=submit', {
        method: 'POST',
        body: {
          imageBase64,
          mimeType,
          detectedCondition: state.currentScanResult.detectedCondition || '',
          extractedMedicines: state.currentScanResult.rawMedicines || [],
          conditionPredictions: state.currentScanResult.conditionPredictions || [],
          overallConfidencePct: state.currentScanResult.overallConfidencePct || 0,
          ocrMode: state.currentScanResult.ocrSource || 'govt-dataset-matcher',
          sampleId: state.currentScanResult.sampleId || undefined,
          lang: state.lang
        }
      });
      state.currentScanResult.submittedScanId = res.scan.id;
      const statusEl = $('scan-submit-status-text');
      if (statusEl) {
        statusEl.textContent = t('scanSubmittedStatus', { id: res.scan.id.slice(0, 8) });
      }
      showToast(t('scanSubmittedToast'), 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function handleOrderScannedMedicines() {
    if (!state.currentScanResult || !(state.currentScanResult.items || []).length) {
      showToast(t('toastNeedImage'), 'warn');
      return;
    }
    state.currentScanResult.items.forEach((it) => {
      addMedicineToCart({
        catalogId: it.catalogId || null,
        name: it.brand || it.salt,
        salt: it.salt || '',
        unitPrice: Number.isFinite(Number(it.janRate)) ? Number(it.janRate) : 25
      }, true);
    });
    navigateTo('orders');
    switchOrdersTab('medicine');
    showToast(t('scanAddedToCartToast'), 'success');
  }

  /* ------------------------------------------------------------------------
   * 5. Home Medicine Ordering & Pathology Checkups (#page-orders)
   * ------------------------------------------------------------------------ */
  function addMedicineToCart(item, silentToast) {
    if (!item || !item.name) return;
    const existing = pState.orders.cart.find(
      (c) => (item.catalogId && c.catalogId === item.catalogId) || c.name === item.name
    );
    if (existing) {
      existing.qty += 1;
    } else {
      pState.orders.cart.push({
        catalogId: item.catalogId || null,
        name: item.name,
        salt: item.salt || '',
        qty: 1,
        unitPrice: Number(item.unitPrice || 20)
      });
    }
    renderOrderCart();
    if (!silentToast) {
      showToast(item.name + ' ' + t('ordersAddedCartToast'), 'success');
    }
  }

  function switchOrdersTab(tabName) {
    pState.orders.activeTab = tabName;
    document.querySelectorAll('[data-orders-tab]').forEach((btn) => {
      const act = btn.getAttribute('data-orders-tab') === tabName;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });
    if ($('orders-panel-medicine')) $('orders-panel-medicine').classList.toggle('hidden', tabName !== 'medicine');
    if ($('orders-panel-pathology')) $('orders-panel-pathology').classList.toggle('hidden', tabName !== 'pathology');
    if ($('orders-panel-history')) $('orders-panel-history').classList.toggle('hidden', tabName !== 'history');
    if ($('orders-location-bar')) $('orders-location-bar').classList.toggle('hidden', tabName === 'history');
    if (tabName === 'history') loadOrderHistory();
  }

  async function loadNearestPartners() {
    const q = ($('orders-pincode-input') ? $('orders-pincode-input').value : '').trim();
    const params = new URLSearchParams({ type: 'all' });
    if (/^\d{3,6}$/.test(q)) {
      params.set('pincode', q);
    } else if (q) {
      params.set('area', q);
      params.set('city', q);
    }
    try {
      const res = await apiJson('/api/partners?' + params.toString(), { method: 'GET' });
      pState.orders.stores = Array.isArray(res.medical_stores) ? res.medical_stores : [];
      pState.orders.labs = Array.isArray(res.pathology_labs) ? res.pathology_labs : [];
      if (!pState.orders.stores.some((s) => s.id === pState.orders.selectedStoreId) && pState.orders.stores.length) {
        pState.orders.selectedStoreId = pState.orders.stores[0].id;
      }
      if (!pState.orders.labs.some((l) => l.id === pState.orders.selectedLabId) && pState.orders.labs.length) {
        pState.orders.selectedLabId = pState.orders.labs[0].id;
      }
      renderPartnersForOrders();
    } catch (_) {
      pState.orders.stores = [];
      pState.orders.labs = [];
      renderPartnersForOrders();
      const emptyMsg = state.lang === 'hi'
        ? 'पार्टनर स्टोर और पैथोलॉजी लैब सूची अभी उपलब्ध नहीं है — Supabase डेटाबेस कनेक्ट होते ही यहां नजदीकी विकल्प दिखेंगे।'
        : 'Partner medical stores and pathology labs are temporarily unavailable. Connect the Supabase directory in deployment settings to load live partner listings.';
      const storesGrid = $('orders-stores-grid');
      if (storesGrid) {
        storesGrid.innerHTML = '<div class="card-muted" style="grid-column:1 / -1;font-size:var(--text-sm);color:var(--text-muted);">' + escapeHtml(emptyMsg) + '</div>';
      }
      const labsGrid = $('orders-labs-grid');
      if (labsGrid) {
        labsGrid.innerHTML = '<div class="card-muted" style="grid-column:1 / -1;font-size:var(--text-sm);color:var(--text-muted);">' + escapeHtml(emptyMsg) + '</div>';
      }
    }
  }

  function renderPartnersForOrders() {
    const storesGrid = $('orders-stores-grid');
    if (storesGrid) {
      storesGrid.innerHTML = pState.orders.stores
        .map((s) => {
          const sel = s.id === pState.orders.selectedStoreId;
          return (
            '<button type="button" class="partner-card' + (sel ? ' selected' : '') + '" data-order-store-id="' + escapeHtml(s.id) + '" style="text-align:left;">' +
              '<strong>' + escapeHtml(s.name) + '</strong>' +
              '<span class="text-muted" style="font-size:var(--text-xs);">' + escapeHtml(s.area) + ', ' + escapeHtml(s.city) + ' — ' + escapeHtml(s.pincode) + '</span>' +
              '<span class="text-soft" style="font-size:var(--text-xs);">' + escapeHtml(s.timings || '') + ' · ' + escapeHtml(s.phone || '') + '</span>' +
              '<span class="badge badge-primary">' + escapeHtml(s.locationMatch || 'Partner Store') + '</span>' +
            '</button>'
          );
        })
        .join('');

      storesGrid.querySelectorAll('[data-order-store-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          pState.orders.selectedStoreId = btn.getAttribute('data-order-store-id');
          renderPartnersForOrders();
        });
      });
    }

    const labsGrid = $('orders-labs-grid');
    const pkgList = $('orders-lab-packages-list');
    if (labsGrid) {
      labsGrid.innerHTML = pState.orders.labs
        .map((l) => {
          const sel = l.id === pState.orders.selectedLabId;
          return (
            '<button type="button" class="partner-card' + (sel ? ' selected' : '') + '" data-order-lab-id="' + escapeHtml(l.id) + '" style="text-align:left;">' +
              '<strong>' + escapeHtml(l.name) + '</strong>' +
              '<span class="text-muted" style="font-size:var(--text-xs);">' + escapeHtml(l.area) + ', ' + escapeHtml(l.city) + ' — ' + escapeHtml(l.pincode) + '</span>' +
              '<span class="badge badge-success">' + escapeHtml(l.accreditation || 'NABL') + '</span>' +
            '</button>'
          );
        })
        .join('');

      labsGrid.querySelectorAll('[data-order-lab-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          pState.orders.selectedLabId = btn.getAttribute('data-order-lab-id');
          pState.orders.selectedPackages.clear();
          renderPartnersForOrders();
        });
      });
    }

    if (pkgList) {
      const lab = pState.orders.labs.find((l) => l.id === pState.orders.selectedLabId) || pState.orders.labs[0];
      const pkgs = lab && Array.isArray(lab.packages) ? lab.packages : [];
      if (!pkgs.length) {
        pkgList.innerHTML = '<p class="text-muted">' + escapeHtml(t('ordersSelectLabMsg')) + '</p>';
      } else {
        pkgList.innerHTML = pkgs
          .map((p) => {
            const checked = pState.orders.selectedPackages.has(p.id);
            return (
              '<label class="checklist-item">' +
                '<input type="checkbox" data-lab-pkg-id="' + escapeHtml(p.id) + '"' + (checked ? ' checked' : '') + '>' +
                '<span style="flex:1;"><strong>' + escapeHtml(p.name) + '</strong><br><span class="text-soft">' + escapeHtml(p.turnaround || '24 hrs') + (p.fasting ? ' · ' + escapeHtml(t('ordersFastingReq')) : '') + '</span></span>' +
                '<span class="price-pmbjp">₹' + escapeHtml(p.price) + '</span>' +
              '</label>'
            );
          })
          .join('');
        pkgList.querySelectorAll('[data-lab-pkg-id]').forEach((cb) => {
          cb.addEventListener('change', () => {
            const pid = cb.getAttribute('data-lab-pkg-id');
            if (cb.checked) pState.orders.selectedPackages.add(pid);
            else pState.orders.selectedPackages.delete(pid);
          });
        });
      }
    }
  }

  function renderOrderCart() {
    const listEl = $('orders-cart-list');
    const totalEl = $('orders-cart-total');
    if (!listEl) return;

    if (!pState.orders.cart.length) {
      listEl.innerHTML = '<p class="text-muted">' + escapeHtml(t('ordersCartEmpty')) + '</p>';
      if (totalEl) totalEl.textContent = '₹0.00';
      return;
    }

    let total = 0;
    listEl.innerHTML = pState.orders.cart
      .map((item, idx) => {
        const lineTotal = Number(item.unitPrice || 0) * Number(item.qty || 1);
        total += lineTotal;
        return (
          '<div class="cart-item-row">' +
            '<div style="min-width:0;flex:1;">' +
              '<strong>' + escapeHtml(item.name) + '</strong>' +
              '<div class="form-hint">' + escapeHtml(item.salt) + ' · ' + escapeHtml(formatMoney(item.unitPrice)) + '</div>' +
            '</div>' +
            '<div class="qty-stepper">' +
              '<button type="button" data-cart-dec="' + idx + '">-</button>' +
              '<span class="num">' + escapeHtml(item.qty) + '</span>' +
              '<button type="button" data-cart-inc="' + idx + '">+</button>' +
            '</div>' +
            '<span class="price-pmbjp num">' + escapeHtml(formatMoney(lineTotal)) + '</span>' +
          '</div>'
        );
      })
      .join('');

    if (totalEl) totalEl.textContent = formatMoney(total);

    listEl.querySelectorAll('[data-cart-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cart-dec'));
        if (pState.orders.cart[idx].qty > 1) pState.orders.cart[idx].qty -= 1;
        else pState.orders.cart.splice(idx, 1);
        renderOrderCart();
      });
    });
    listEl.querySelectorAll('[data-cart-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cart-inc'));
        pState.orders.cart[idx].qty += 1;
        renderOrderCart();
      });
    });
  }

  async function handlePlaceMedicineOrder(ev) {
    ev.preventDefault();
    if (!state.user) {
      showToast(t('ordersNeedAuthCod'), 'warn');
      openAuthModal();
      return;
    }
    if (!pState.orders.cart.length) {
      showToast(t('ordersNeedCartItem'), 'warn');
      return;
    }
    const partnerId = pState.orders.selectedStoreId;
    const deliveryAddress = ($('orders-med-address') ? $('orders-med-address').value : '').trim();
    const pincode = ($('orders-med-pincode') ? $('orders-med-pincode').value : '').trim();
    if (!partnerId || !deliveryAddress || !/^\d{6}$/.test(pincode)) {
      showToast(t('ordersNeedAddressPin'), 'warn');
      return;
    }

    const btn = $('btn-place-med-order');
    if (btn) btn.disabled = true;
    try {
      await apiJson('/api/orders', {
        method: 'POST',
        body: {
          orderType: 'medicine',
          partnerId,
          scanId: state.currentScanResult ? state.currentScanResult.submittedScanId : undefined,
          items: pState.orders.cart,
          deliveryAddress,
          pincode,
          paymentMethod: 'cod_order_request'
        }
      });
      pState.orders.cart = [];
      renderOrderCart();
      showToast(t('ordersMedPlacedToast'), 'success');
      await Promise.all([loadOrderHistory(), loadNotifications()]);
      switchOrdersTab('history');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleBookPathologyOrder(ev) {
    ev.preventDefault();
    if (!state.user) {
      showToast(t('ordersNeedAuthCod'), 'warn');
      openAuthModal();
      return;
    }
    const lab = pState.orders.labs.find((l) => l.id === pState.orders.selectedLabId);
    if (!lab) {
      showToast(t('ordersNeedLabMsg'), 'warn');
      return;
    }
    const selectedIds = [...pState.orders.selectedPackages];
    if (!selectedIds.length) {
      showToast(t('ordersNeedPkgMsg'), 'warn');
      return;
    }
    const items = (lab.packages || [])
      .filter((p) => selectedIds.includes(p.id))
      .map((p) => ({ packageId: p.id, name: p.name, price: p.price }));

    const deliveryAddress = ($('orders-lab-address') ? $('orders-lab-address').value : '').trim();
    const pincode = ($('orders-lab-pincode') ? $('orders-lab-pincode').value : '').trim();
    const scheduledDate = $('orders-lab-date') ? $('orders-lab-date').value : '';
    const scheduledSlot = $('orders-lab-slot') ? $('orders-lab-slot').value : '';

    if (!deliveryAddress || !/^\d{6}$/.test(pincode)) {
      showToast(t('ordersNeedAddressPin'), 'warn');
      return;
    }

    const btn = $('btn-book-pathology');
    if (btn) btn.disabled = true;
    try {
      await apiJson('/api/orders', {
        method: 'POST',
        body: {
          orderType: 'pathology',
          partnerId: lab.id,
          items,
          deliveryAddress,
          pincode,
          scheduledDate,
          scheduledSlot,
          paymentMethod: 'cod_order_request'
        }
      });
      pState.orders.selectedPackages.clear();
      renderPartnersForOrders();
      showToast(t('ordersLabBookedToast'), 'success');
      await Promise.all([loadOrderHistory(), loadNotifications()]);
      switchOrdersTab('history');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function loadOrderHistory() {
    if (!state.user) {
      pState.orders.history = [];
      renderOrderHistory();
      return;
    }
    try {
      const res = await apiJson('/api/orders', { method: 'GET' });
      pState.orders.history = Array.isArray(res.orders) ? res.orders : [];
      renderOrderHistory();
    } catch (_) {
      /* ignore */
    }
  }

  function renderOrderHistory() {
    const box = $('orders-history-list');
    if (!box) return;
    if (!state.user || !pState.orders.history.length) {
      box.innerHTML = '<p class="text-muted">' + escapeHtml(t('ordersHistoryEmpty')) + '</p>';
      return;
    }
    box.innerHTML = pState.orders.history
      .map((o) => {
        const itemsTxt = (o.items || []).map((i) => i.name + (i.qty ? ' x' + i.qty : '')).join(', ');
        return (
          '<div class="bento-scan-mock-row">' +
            '<div style="min-width:0;flex:1;">' +
              '<strong>' + escapeHtml(o.order_type === 'pathology' ? t('ordersTypePathology') : t('ordersTypeMedicine')) + ' · ' + escapeHtml(o.partner_name) + '</strong>' +
              '<div class="text-muted">' + escapeHtml(itemsTxt) + '</div>' +
              '<div class="form-hint">' + escapeHtml(o.delivery_address) + ' (' + escapeHtml(o.pincode) + ') · ' + escapeHtml(o.scheduled_date || formatDateShort(o.created_at)) + ' ' + escapeHtml(o.scheduled_slot || '') + '</div>' +
            '</div>' +
            '<div style="text-align:right;">' +
              '<div class="price-pmbjp num">' + escapeHtml(formatMoney(o.total_amount)) + '</div>' +
              '<span class="badge badge-primary">' + escapeHtml(o.status) + ' (COD)</span>' +
            '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  /* ------------------------------------------------------------------------
   * 6. Partner Medical Store Confirmation Desk (#page-store-confirm)
   * ------------------------------------------------------------------------ */
  async function checkStoreSession() {
    try {
      const res = await apiJson('/api/store?action=session', { method: 'GET' });
      pState.store.authenticated = Boolean(res.authenticated);
      pState.store.storeId = res.storeId || '';
    } catch (_) {
      pState.store.authenticated = false;
    }
    // Load stores for login dropdown
    try {
      const pRes = await apiJson('/api/partners?type=medical_store', { method: 'GET' });
      pState.store.stores = Array.isArray(pRes.medical_stores) ? pRes.medical_stores : [];
      const sel = $('store-select-id-login');
      if (sel) {
        sel.innerHTML =
          '<option value="">' + escapeHtml(t('storeSelectAll')) + '</option>' +
          pState.store.stores
            .map((s) => '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.name) + ' (' + escapeHtml(s.city) + ')</option>')
            .join('');
      }
    } catch (_) {
      /* ignore */
    }
    renderStoreVisibility();
    if (pState.store.authenticated) {
      await loadStoreQueue();
    }
  }

  function renderStoreVisibility() {
    const authed = pState.store.authenticated;
    if ($('store-unlock-panel')) $('store-unlock-panel').classList.toggle('hidden', authed);
    if ($('store-desk-panel')) $('store-desk-panel').classList.toggle('hidden', !authed);
    if ($('btn-store-lock')) $('btn-store-lock').classList.toggle('hidden', !authed);
  }

  async function handleStoreLogin(ev) {
    ev.preventDefault();
    const accessKey = ($('store-access-key-input') ? $('store-access-key-input').value : '').trim();
    const storeId = ($('store-select-id-login') ? $('store-select-id-login').value : '').trim();
    if (!accessKey) {
      showToast(t('storeNeedKey'), 'warn');
      return;
    }
    try {
      const res = await apiJson('/api/store/login', {
        method: 'POST',
        body: { accessKey, storeId: storeId || undefined }
      });
      pState.store.authenticated = Boolean(res.authenticated);
      pState.store.storeId = res.storeId || '';
      if ($('store-access-key-input')) $('store-access-key-input').value = '';
      renderStoreVisibility();
      await loadStoreQueue();
      showToast(t('storeUnlockedToast'), 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleStoreLock() {
    try {
      await apiJson('/api/store?action=logout', { method: 'POST' });
    } catch (_) {
      /* ignore */
    }
    pState.store.authenticated = false;
    renderStoreVisibility();
  }

  async function loadStoreQueue() {
    if (!pState.store.authenticated) return;
    try {
      const res = await apiJson('/api/store/queue', { method: 'GET' });
      pState.store.queue = Array.isArray(res.queue) ? res.queue : [];
      pState.store.confirmedHistory = Array.isArray(res.confirmedHistory) ? res.confirmedHistory : [];
      if (Array.isArray(res.stores)) pState.store.stores = res.stores;

      const allScans = [...pState.store.queue, ...pState.store.confirmedHistory];
      if (!allScans.some((s) => s.id === pState.store.selectedScanId) && allScans.length) {
        selectStoreScan(allScans[0].id);
      } else {
        renderStoreDesk();
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function selectStoreScan(scanId) {
    pState.store.selectedScanId = scanId;
    pState.store.zoom = 1;
    pState.store.rotate = 0;
    const allScans = [...pState.store.queue, ...pState.store.confirmedHistory];
    const scan = allScans.find((s) => s.id === scanId);
    if (scan) {
      const extracted = Array.isArray(scan.extracted_medicines) ? scan.extracted_medicines : [];
      pState.store.confirmRows = extracted.length
        ? extracted.map((m) => ({
            brandName: m.brandName || (m.catalogMatch && m.catalogMatch.brand_name) || '',
            chemicalSalt: m.genericSalt || (m.catalogMatch && m.catalogMatch.chemical_salt) || '',
            catalogId: (m.catalogMatch && m.catalogMatch.id) || null,
            strength: m.strength || ''
          }))
        : [{ brandName: '', chemicalSalt: '', catalogId: null, strength: '' }];
    }
    renderStoreDesk();
  }

  function applyStoreViewerTransform() {
    const img = $('pharma-viewer-img');
    const readout = $('pharma-zoom-readout');
    if (img) {
      img.style.transform = 'scale(' + pState.store.zoom.toFixed(1) + ') rotate(' + pState.store.rotate + 'deg)';
    }
    if (readout) readout.textContent = Math.round(pState.store.zoom * 100) + '%';
  }

  function renderStoreDesk() {
    const pending = pState.store.queue.length;
    const confirmed = pState.store.confirmedHistory.length;
    const allScans = [...pState.store.queue, ...pState.store.confirmedHistory];

    if ($('store-kpi-pending')) $('store-kpi-pending').textContent = String(pending);
    if ($('store-kpi-confirmed')) $('store-kpi-confirmed').textContent = String(confirmed);
    if ($('store-kpi-total')) $('store-kpi-total').textContent = String(allScans.length);

    if ($('store-queue-empty')) $('store-queue-empty').classList.toggle('hidden', allScans.length > 0);
    if ($('store-active-split')) $('store-active-split').classList.toggle('hidden', allScans.length === 0);

    const tabsEl = $('store-queue-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = allScans
        .map((s) => {
          const active = s.id === pState.store.selectedScanId;
          const label = (s.user_name || s.user_email || 'Rx') + ' · ' + s.id.slice(0, 8) + ' (' + s.status + ')';
          return '<button type="button" role="tab" class="pill-filter' + (active ? ' active' : '') + '" data-store-scan-id="' + escapeHtml(s.id) + '">' + escapeHtml(label) + '</button>';
        })
        .join('');
      tabsEl.querySelectorAll('[data-store-scan-id]').forEach((btn) => {
        btn.addEventListener('click', () => selectStoreScan(btn.getAttribute('data-store-scan-id')));
      });
    }

    const active = allScans.find((s) => s.id === pState.store.selectedScanId);
    if (!active) return;

    if ($('store-viewer-title')) $('store-viewer-title').textContent = 'Rx ' + active.id.slice(0, 8);
    const badge = $('store-case-status-badge');
    if (badge) {
      badge.textContent = active.status === 'store_confirmed' ? t('pharmaStatusApproved') : t('pharmaStatusPending');
      badge.className = 'badge ' + (active.status === 'store_confirmed' ? 'badge-success' : 'badge-warn');
    }

    const img = $('pharma-viewer-img');
    if (img) {
      img.src = active.image_url || '/api/prescriptions?action=image&id=' + encodeURIComponent(active.id);
    }
    applyStoreViewerTransform();

    if ($('store-case-patient')) {
      $('store-case-patient').textContent = (active.user_name || 'Patient') + ' (' + (active.user_phone || active.user_email || '') + ')';
    }
    if ($('store-case-meta')) {
      $('store-case-meta').textContent =
        t('storeCondLabel') + ': ' + (active.detected_condition || 'General') +
        ' · ' + t('storeScannerConfLabel') + ': ' + Math.round(Number(active.overall_confidence_pct || 0)) + '%';
    }

    const extEl = $('store-extracted-list');
    if (extEl) {
      const meds = Array.isArray(active.extracted_medicines) ? active.extracted_medicines : [];
      extEl.innerHTML = meds.length
        ? meds
            .map((m) => (
              '<div class="rx-med-item">' +
                '<div><strong>' + escapeHtml(m.brandName || m.rawText) + '</strong><div class="form-hint">' + escapeHtml(m.genericSalt || '') + ' · ' + escapeHtml(m.dosageFrequency || '') + '</div></div>' +
                '<span class="conf-pct-pill ' + (Number(m.confidencePct) >= 85 ? 'high' : Number(m.confidencePct) >= 65 ? 'medium' : 'low') + '">' + escapeHtml(Math.round(Number(m.confidencePct || 0))) + '%</span>' +
              '</div>'
            ))
            .join('')
        : '<p class="text-muted">' + escapeHtml(t('storeNoExtractedMeds')) + '</p>';
    }

    renderStoreConfirmRows();
  }

  function renderStoreConfirmRows() {
    const box = $('store-confirm-meds-list');
    if (!box) return;
    box.innerHTML = pState.store.confirmRows
      .map((row, idx) => (
        '<div class="confirm-med-row">' +
          '<input type="text" class="form-input" data-cm-brand="' + idx + '" value="' + escapeHtml(row.brandName) + '" placeholder="' + escapeHtml(t('storeBrandPlaceholder')) + '">' +
          '<input type="text" class="form-input" data-cm-salt="' + idx + '" value="' + escapeHtml(row.chemicalSalt) + '" placeholder="' + escapeHtml(t('storeSaltPlaceholder')) + '">' +
          '<button type="button" class="btn btn-outline btn-sm" data-cm-del="' + idx + '">×</button>' +
        '</div>'
      ))
      .join('');

    box.querySelectorAll('[data-cm-brand]').forEach((inp) => {
      inp.addEventListener('input', () => {
        pState.store.confirmRows[Number(inp.getAttribute('data-cm-brand'))].brandName = inp.value;
      });
    });
    box.querySelectorAll('[data-cm-salt]').forEach((inp) => {
      inp.addEventListener('input', () => {
        pState.store.confirmRows[Number(inp.getAttribute('data-cm-salt'))].chemicalSalt = inp.value;
      });
    });
    box.querySelectorAll('[data-cm-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pState.store.confirmRows.splice(Number(btn.getAttribute('data-cm-del')), 1);
        renderStoreConfirmRows();
      });
    });
  }

  async function handleStoreConfirmSubmit(ev) {
    ev.preventDefault();
    const scanId = pState.store.selectedScanId;
    if (!scanId) return;
    const confirmedMedicines = pState.store.confirmRows
      .map((r) => ({
        brandName: String(r.brandName || '').trim(),
        chemicalSalt: String(r.chemicalSalt || '').trim(),
        catalogId: r.catalogId || undefined,
        strength: r.strength || undefined
      }))
      .filter((r) => r.brandName || r.chemicalSalt);

    if (!confirmedMedicines.length) {
      showToast(t('storeNeedConfirmMed'), 'warn');
      return;
    }

    const confirmedBy = ($('store-confirmed-by') ? $('store-confirmed-by').value : '').trim();
    const notes = ($('store-confirm-notes') ? $('store-confirm-notes').value : '').trim();
    const btn = $('btn-store-confirm-submit');
    if (btn) btn.disabled = true;

    try {
      await apiJson('/api/store/confirm', {
        method: 'POST',
        body: {
          scanId,
          storeId: pState.store.storeId || undefined,
          confirmedMedicines,
          confirmedBy: confirmedBy || undefined,
          notes
        }
      });
      showToast(t('storeConfirmedToast'), 'success');
      await Promise.all([loadStoreQueue(), loadNotifications()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
   * 7. Company Admin Panel (#page-admin)
   * ------------------------------------------------------------------------ */
  async function checkAdminSession() {
    if (!$('page-admin')) return;
    try {
      const res = await apiJson('/api/admin?action=session', { method: 'GET' });
      pState.admin.authenticated = Boolean(res.authenticated);
    } catch (_) {
      pState.admin.authenticated = false;
    }
    renderAdminVisibility();
    if (pState.admin.authenticated) {
      await loadAdminData();
    }
  }

  function renderAdminVisibility() {
    const authed = pState.admin.authenticated;
    if ($('admin-unlock-panel')) $('admin-unlock-panel').classList.toggle('hidden', authed);
    if ($('admin-desk-panel')) $('admin-desk-panel').classList.toggle('hidden', !authed);
    if ($('btn-admin-lock')) $('btn-admin-lock').classList.toggle('hidden', !authed);
  }

  async function handleAdminLogin(ev) {
    ev.preventDefault();
    const accessKey = ($('admin-access-key-input') ? $('admin-access-key-input').value : '').trim();
    if (!accessKey) {
      showToast(t('adminNeedKey'), 'warn');
      return;
    }
    try {
      const res = await apiJson('/api/admin?action=login', {
        method: 'POST',
        body: { accessKey }
      });
      pState.admin.authenticated = Boolean(res.authenticated);
      if ($('admin-access-key-input')) $('admin-access-key-input').value = '';
      renderAdminVisibility();
      await loadAdminData();
      showToast(t('adminUnlockedToast'), 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleAdminLock() {
    try {
      await apiJson('/api/admin?action=logout', { method: 'POST' });
    } catch (_) {
      /* ignore */
    }
    pState.admin.authenticated = false;
    renderAdminVisibility();
  }

  function switchAdminTab(tab) {
    pState.admin.activeTab = tab;
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      const act = btn.getAttribute('data-admin-tab') === tab;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });
    ['users', 'routing', 'partners', 'orders'].forEach((tName) => {
      const panel = $('admin-panel-' + tName);
      if (panel) panel.classList.toggle('hidden', tName !== tab);
    });
  }

  async function loadAdminData() {
    if (!pState.admin.authenticated) return;
    try {
      const [uRes, rxRes, pRes, oRes] = await Promise.all([
        apiJson('/api/admin?action=users', { method: 'GET' }),
        apiJson('/api/admin?action=prescriptions', { method: 'GET' }),
        apiJson('/api/admin?action=partners&type=all', { method: 'GET' }),
        apiJson('/api/admin?action=orders', { method: 'GET' })
      ]);
      pState.admin.users = uRes.users || [];
      pState.admin.prescriptions = rxRes.prescriptions || [];
      pState.admin.stores = pRes.medical_stores || rxRes.stores || [];
      pState.admin.labs = pRes.pathology_labs || [];
      pState.admin.doctors = pRes.doctors || [];
      pState.admin.orders = oRes.orders || [];
      pState.admin.consultations = oRes.consultations || [];
      renderAdminPanels();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderAdminPanels() {
    const usersBody = $('admin-users-body');
    if (usersBody) {
      usersBody.innerHTML = pState.admin.users.length
        ? pState.admin.users
            .map((u) => (
              '<tr>' +
                '<td data-label="' + escapeHtml(t('thAdminName')) + '"><strong>' + escapeHtml(u.full_name) + '</strong></td>' +
                '<td data-label="' + escapeHtml(t('thAdminPhone')) + '">' + escapeHtml(u.phone) + '</td>' +
                '<td data-label="' + escapeHtml(t('thAdminEmail')) + '">' + escapeHtml(u.email) + '</td>' +
                '<td data-label="' + escapeHtml(t('thAdminVerified')) + '"><span class="badge badge-success">' + escapeHtml(u.email_verified ? t('adminVerifiedYes') : t('adminVerifiedPending')) + '</span></td>' +
                '<td data-label="' + escapeHtml(t('thAdminJoined')) + '">' + escapeHtml(formatDateShort(u.created_at)) + '</td>' +
              '</tr>'
            ))
            .join('')
        : '<tr><td colspan="5" class="text-muted">' + escapeHtml(t('adminNoUsers')) + '</td></tr>';
    }

    const rxList = $('admin-rx-list');
    if (rxList) {
      const storeOptions = pState.admin.stores
        .filter((s) => s.active !== false)
        .map((s) => '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.name) + ' (' + escapeHtml(s.pincode) + ')</option>')
        .join('');

      rxList.innerHTML = pState.admin.prescriptions.length
        ? pState.admin.prescriptions
            .map((rx) => {
              const medsSummary = (rx.extracted_medicines || [])
                .map((m) => (m.brandName || m.rawText) + ' (' + Math.round(Number(m.confidencePct || 0)) + '%)')
                .join(', ');
              return (
                '<div class="card-muted card-body">' +
                  '<div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;">' +
                    '<div>' +
                      '<strong>Scan ' + escapeHtml(rx.id.slice(0, 8)) + '</strong> · ' + escapeHtml(rx.user_name || rx.user_email) +
                      '<div class="text-muted">' + escapeHtml(medsSummary || t('storeNoExtractedMeds')) + '</div>' +
                      '<div class="form-hint">' + escapeHtml(t('storeScannerConfLabel')) + ': ' + escapeHtml(Math.round(Number(rx.overall_confidence_pct || 0))) + '% · ' + escapeHtml(t('storeCondLabel')) + ': ' + escapeHtml(rx.detected_condition || '—') + '</div>' +
                    '</div>' +
                    '<span class="badge badge-primary">' + escapeHtml(rx.status) + '</span>' +
                  '</div>' +
                  '<div class="cta-band-actions">' +
                    '<select class="form-select" style="max-width:340px;" data-route-store-select="' + escapeHtml(rx.id) + '">' + storeOptions + '</select>' +
                    '<button type="button" class="btn btn-primary btn-pill btn-sm" data-route-scan-id="' + escapeHtml(rx.id) + '">' + escapeHtml(t('btnRouteScan')) + '</button>' +
                  '</div>' +
                '</div>'
              );
            })
            .join('')
        : '<p class="text-muted">' + escapeHtml(t('adminNoRx')) + '</p>';

      rxList.querySelectorAll('[data-route-scan-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const scanId = btn.getAttribute('data-route-scan-id');
          const sel = rxList.querySelector('[data-route-store-select="' + scanId + '"]');
          const storeId = sel ? sel.value : '';
          if (!storeId) return;
          try {
            await apiJson('/api/admin?action=route-prescription', {
              method: 'POST',
              body: { scanId, storeId }
            });
            showToast(t('adminRoutedToast'), 'success');
            await loadAdminData();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    const partnersBox = $('admin-partners-container');
    if (partnersBox) {
      const renderGroup = (title, type, rows) => (
        '<div class="card">' +
          '<div class="card-header"><h3>' + escapeHtml(title) + ' (' + rows.length + ')</h3></div>' +
          '<div class="card-body">' +
            rows
              .map((r) => (
                '<div class="bento-scan-mock-row">' +
                  '<div>' +
                    '<strong>' + escapeHtml(r.name) + '</strong>' +
                    '<div class="text-soft">' + escapeHtml(r.city || '') + ' · ' + escapeHtml(r.area || r.specialty || '') + ' · ' + escapeHtml(r.pincode || ('₹' + (r.consultation_fee || ''))) + '</div>' +
                  '</div>' +
                  '<div class="cta-band-actions">' +
                    '<span class="badge ' + (r.active !== false ? 'badge-success' : 'badge-warn') + '">' + escapeHtml(r.active !== false ? t('adminStatusActive') : t('adminStatusInactive')) + '</span>' +
                    '<button type="button" class="btn btn-outline btn-sm" data-admin-toggle-type="' + escapeHtml(type) + '" data-admin-toggle-id="' + escapeHtml(r.id) + '" data-admin-next-active="' + String(r.active === false) + '">' + escapeHtml(r.active !== false ? t('adminBtnDisable') : t('adminBtnEnable')) + '</button>' +
                    '<button type="button" class="btn btn-danger btn-sm" data-admin-del-type="' + escapeHtml(type) + '" data-admin-del-id="' + escapeHtml(r.id) + '">' + escapeHtml(t('adminBtnDelete')) + '</button>' +
                  '</div>' +
                '</div>'
              ))
              .join('') +
          '</div>' +
        '</div>'
      );

      partnersBox.innerHTML =
        renderGroup(t('adminGroupStores'), 'medical_store', pState.admin.stores) +
        renderGroup(t('adminGroupLabs'), 'pathology_lab', pState.admin.labs) +
        renderGroup(t('adminGroupDoctors'), 'doctor', pState.admin.doctors);

      partnersBox.querySelectorAll('[data-admin-toggle-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const type = btn.getAttribute('data-admin-toggle-type');
          const id = btn.getAttribute('data-admin-toggle-id');
          const active = btn.getAttribute('data-admin-next-active') === 'true';
          try {
            await apiJson('/api/admin?action=partners', {
              method: 'PATCH',
              body: { type, id, active }
            });
            await loadAdminData();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });

      partnersBox.querySelectorAll('[data-admin-del-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const type = btn.getAttribute('data-admin-del-type');
          const id = btn.getAttribute('data-admin-del-id');
          try {
            await apiJson('/api/admin?action=partners&type=' + encodeURIComponent(type) + '&id=' + encodeURIComponent(id), {
              method: 'DELETE'
            });
            showToast(t('adminPartnerRemovedToast'), 'info');
            await loadAdminData();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    const ordersBox = $('admin-orders-list');
    if (ordersBox) {
      ordersBox.innerHTML = pState.admin.orders.length
        ? pState.admin.orders
            .map((o) => (
              '<div class="bento-scan-mock-row">' +
                '<div><strong>' + escapeHtml(o.order_type) + '</strong> · ' + escapeHtml(o.user_name || o.user_email) + ' -> ' + escapeHtml(o.partner_name) + '<div class="text-soft">₹' + escapeHtml(o.total_amount) + ' · ' + escapeHtml(o.pincode) + '</div></div>' +
                '<div class="cta-band-actions">' +
                  '<span class="badge badge-primary">' + escapeHtml(o.status) + '</span>' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-admin-order-confirm="' + escapeHtml(o.id) + '">' + escapeHtml(t('adminBtnConfirm')) + '</button>' +
                '</div>' +
              '</div>'
            ))
            .join('')
        : '<p class="text-muted">' + escapeHtml(t('adminNoOrders')) + '</p>';

      ordersBox.querySelectorAll('[data-admin-order-confirm]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await apiJson('/api/admin?action=orders', {
              method: 'PATCH',
              body: { id: btn.getAttribute('data-admin-order-confirm'), status: 'confirmed', targetType: 'order' }
            });
            await loadAdminData();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    const consultsBox = $('admin-consults-list');
    if (consultsBox) {
      consultsBox.innerHTML = pState.admin.consultations.length
        ? pState.admin.consultations
            .map((c) => (
              '<div class="bento-scan-mock-row">' +
                '<div><strong>' + escapeHtml(c.doctor_name) + '</strong> · ' + escapeHtml(c.user_name || c.user_email) + '<div class="text-soft">' + escapeHtml(c.preferred_date) + ' ' + escapeHtml(c.preferred_slot) + ' · ' + escapeHtml(c.meeting_code) + '</div></div>' +
                '<span class="badge badge-success">' + escapeHtml(c.status) + '</span>' +
              '</div>'
            ))
            .join('')
        : '<p class="text-muted">' + escapeHtml(t('adminNoConsults')) + '</p>';
    }
  }

  async function handleAdminCreatePartner(ev) {
    ev.preventDefault();
    const type = $('admin-partner-type') ? $('admin-partner-type').value : 'medical_store';
    const name = ($('admin-partner-name') ? $('admin-partner-name').value : '').trim();
    const city = ($('admin-partner-city') ? $('admin-partner-city').value : '').trim();
    const areaOrSpec = ($('admin-partner-area') ? $('admin-partner-area').value : '').trim();
    const pinOrFee = ($('admin-partner-pincode') ? $('admin-partner-pincode').value : '').trim();
    const phoneOrReg = ($('admin-partner-phone') ? $('admin-partner-phone').value : '').trim();

    if (!name || !city) {
      showToast(t('adminNeedPartnerNameCity'), 'warn');
      return;
    }

    const payload = { type, name, city };
    if (type === 'doctor') {
      payload.specialty = areaOrSpec || 'General Physician';
      payload.consultation_fee = Number(pinOrFee) || 299;
      payload.registration_no = phoneOrReg;
    } else {
      payload.area = areaOrSpec;
      payload.pincode = pinOrFee;
      payload.phone = phoneOrReg;
      if (type === 'pathology_lab') {
        payload.packages = [
          { id: 'pkg-cbc', name: 'Complete Blood Count (CBC)', price: 250, turnaround: '6 hrs', fasting: false }
        ];
      }
    }

    try {
      await apiJson('/api/admin?action=partners', { method: 'POST', body: payload });
      showToast(t('adminPartnerCreatedToast'), 'success');
      if ($('admin-partner-form')) $('admin-partner-form').reset();
      await loadAdminData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  /* ------------------------------------------------------------------------
   * Bindings & Lifecycle Hooks
   * ------------------------------------------------------------------------ */
  function bindPlatformEvents() {
    if ($('auth-form')) $('auth-form').addEventListener('submit', handleSendOtp);
    if ($('btn-auth-detect-location')) $('btn-auth-detect-location').addEventListener('click', handleDetectLocation);
    if ($('btn-auth-verify-otp')) $('btn-auth-verify-otp').addEventListener('click', handleVerifyOtp);
    if ($('btn-auth-back-details')) $('btn-auth-back-details').addEventListener('click', showAuthDetailsStep);
    if ($('btn-header-logout')) $('btn-header-logout').addEventListener('click', handleLogout);
    if ($('btn-drawer-logout')) $('btn-drawer-logout').addEventListener('click', handleLogout);

    if ($('btn-refresh-notifs')) $('btn-refresh-notifs').addEventListener('click', loadNotifications);
    if ($('btn-mark-all-notifs')) $('btn-mark-all-notifs').addEventListener('click', () => markNotificationRead(null));

    // Triage page
    if ($('triage-form')) {
      $('triage-form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const inp = $('triage-symptom-input');
        const msg = inp ? inp.value.trim() : '';
        if (!msg) return;
        inp.value = '';
        submitTriageTurn(msg);
      });
    }
    document.querySelectorAll('[data-triage-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-triage-quick');
        if ($('triage-symptom-input')) $('triage-symptom-input').value = '';
        submitTriageTurn(text);
      });
    });
    if ($('btn-triage-submit-followup')) {
      $('btn-triage-submit-followup').addEventListener('click', () => {
        const summary = Object.entries(pState.triage.context)
          .filter(([k, v]) => k !== 'symptom' && v)
          .map(([k, v]) => k + ': ' + v)
          .join(', ');
        submitTriageTurn(summary || 'Moderate, 1-2 days, after meal', pState.triage.context);
      });
    }
    if ($('btn-triage-reset')) {
      $('btn-triage-reset').addEventListener('click', () => {
        pState.triage.messages = [];
        pState.triage.context = {};
        pState.triage.followUpQuestions = [];
        pState.triage.guidance = null;
        renderTriageState();
      });
    }
    if ($('triage-booking-form')) $('triage-booking-form').addEventListener('submit', handleBookConsultation);

    // Scanner confirmation & ordering bridge
    if ($('btn-submit-for-store')) $('btn-submit-for-store').addEventListener('click', handleSubmitScanForStore);
    if ($('btn-order-scanned-meds')) $('btn-order-scanned-meds').addEventListener('click', handleOrderScannedMedicines);

    // Orders & pathology
    document.querySelectorAll('[data-orders-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchOrdersTab(btn.getAttribute('data-orders-tab')));
    });
    if ($('btn-find-partners')) $('btn-find-partners').addEventListener('click', loadNearestPartners);
    if ($('orders-med-form')) $('orders-med-form').addEventListener('submit', handlePlaceMedicineOrder);
    if ($('orders-lab-form')) $('orders-lab-form').addEventListener('submit', handleBookPathologyOrder);
    if ($('btn-refresh-orders')) $('btn-refresh-orders').addEventListener('click', loadOrderHistory);

    // Store confirmation desk
    if ($('store-login-form')) $('store-login-form').addEventListener('submit', handleStoreLogin);
    if ($('btn-store-lock')) $('btn-store-lock').addEventListener('click', handleStoreLock);
    if ($('btn-store-refresh-queue')) $('btn-store-refresh-queue').addEventListener('click', loadStoreQueue);
    if ($('btn-store-add-med')) {
      $('btn-store-add-med').addEventListener('click', () => {
        pState.store.confirmRows.push({ brandName: '', chemicalSalt: '', catalogId: null, strength: '' });
        renderStoreConfirmRows();
      });
    }
    if ($('store-confirm-form')) $('store-confirm-form').addEventListener('submit', handleStoreConfirmSubmit);
    if ($('btn-rx-zoom-in')) {
      $('btn-rx-zoom-in').addEventListener('click', () => {
        pState.store.zoom = Math.min(2.4, Number((pState.store.zoom + 0.2).toFixed(1)));
        applyStoreViewerTransform();
      });
    }
    if ($('btn-rx-zoom-out')) {
      $('btn-rx-zoom-out').addEventListener('click', () => {
        pState.store.zoom = Math.max(0.8, Number((pState.store.zoom - 0.2).toFixed(1)));
        applyStoreViewerTransform();
      });
    }
    if ($('btn-rx-rotate')) {
      $('btn-rx-rotate').addEventListener('click', () => {
        pState.store.rotate = (pState.store.rotate + 90) % 360;
        applyStoreViewerTransform();
      });
    }
    if ($('btn-rx-reset-view')) {
      $('btn-rx-reset-view').addEventListener('click', () => {
        pState.store.zoom = 1;
        pState.store.rotate = 0;
        applyStoreViewerTransform();
      });
    }

    // Admin panel (only bound if #page-admin is present in document)
    if ($('page-admin')) {
      if ($('admin-login-form')) $('admin-login-form').addEventListener('submit', handleAdminLogin);
      if ($('btn-admin-lock')) $('btn-admin-lock').addEventListener('click', handleAdminLock);
      if ($('btn-admin-refresh')) $('btn-admin-refresh').addEventListener('click', loadAdminData);
      document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
        btn.addEventListener('click', () => switchAdminTab(btn.getAttribute('data-admin-tab')));
      });
      if ($('admin-partner-form')) $('admin-partner-form').addEventListener('submit', handleAdminCreatePartner);
    }
  }

  function initDates() {
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if ($('triage-consult-date') && !$('triage-consult-date').value) $('triage-consult-date').value = today;
    if ($('orders-lab-date') && !$('orders-lab-date').value) $('orders-lab-date').value = tomorrow;
  }

  window.ArogyaMitraPlatform = {
    init() {
      bindPlatformEvents();
      initDates();
      hydrateSession();
      loadPartnerDoctors();
      loadNearestPartners();
      renderOrderCart();
    },
    onRouteChange(route) {
      if (route === 'home') loadNotifications();
      if (route === 'triage') {
        loadPartnerDoctors();
        loadConsultations();
      }
      if (route === 'orders') {
        loadNearestPartners();
        loadOrderHistory();
      }
      if (route === 'store-confirm') checkStoreSession();
      if (route === 'admin') checkAdminSession();
    },
    onLanguageChange() {
      renderNotifications();
      renderTriageState();
      renderMyConsultations();
      renderPartnersForOrders();
      renderOrderCart();
      renderOrderHistory();
      if (pState.store.authenticated) renderStoreDesk();
      if (pState.admin.authenticated) renderAdminPanels();
    },
    addMedicineToCart
  };
})();
