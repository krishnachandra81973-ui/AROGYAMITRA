(function () {
  'use strict';

  const App = window.ArogyaMitraApp;
  const DATA = window.AROGYA_DATA || {};
  if (!App) return;

  const { state, t, escapeHtml, formatMoney, formatSafeChatText, showToast, navigateTo, openAuthModal, closeAuthModal } = App;

  const BLUR_LAPLACIAN_THRESHOLD = 80;
  let platformInitialized = false;

  const pState = {
    pendingAuth: null, // { name, phone, email, location }
    notifications: [],
    unreadCount: 0,
    privacy: {
      consentVersion: '2026-12-v1',
      purposes: [],
      aiDisclosure: null,
      activePurposes: new Set(),
      allRequiredGranted: false,
      consents: []
    },
    scanner: {
      step: 1,
      lat: null,
      lng: null,
      pincode: '',
      city: '',
      locationText: '',
      blurScore: null,
      isBlurry: null,
      myScans: [],
      selectedScanId: '',
      altAcks: {}
    },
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
      selectedScanId: '',
      selectedPackages: new Set(),
      cart: [], // [{ catalogId, name, salt, qty, unitPrice, rxRequired, scheduleClass, isSubstitute, pharmacistApproved, doctorConsultAcknowledged }]
      history: []
    },
    store: {
      authenticated: false,
      authTab: 'account',
      subTab: 'queue',
      storeId: '',
      queue: [],
      awaitingApproval: [],
      confirmedHistory: [],
      stores: [],
      inventory: [],
      selectedScanId: '',
      zoom: 1,
      rotate: 0,
      confirmRows: []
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

  function isApprovedScanStatus(status) {
    return status === 'approved' || status === 'store_confirmed';
  }

  function humanScanStatus(status) {
    const map = {
      pending_admin_review: 'Pending Admin Review',
      pending_admin_routing: 'Pending Admin Review',
      routed_to_store: 'Routed to Shop',
      awaiting_admin_approval: 'Awaiting Admin Approval',
      store_confirmed: 'Approved & Verified',
      approved: 'Approved & Verified',
      rejected: 'Rejected',
      blurry_retake: 'Blurry — Retake Needed',
      no_nearby_shop: 'No Nearby Shop',
      clarification_requested: 'Clarification Requested'
    };
    return map[status] || String(status || 'Unknown').replace(/_/g, ' ');
  }

  function statusBadgeClass(status) {
    if (isApprovedScanStatus(status)) return 'badge-success';
    if (status === 'rejected' || status === 'blurry_retake' || status === 'no_nearby_shop') return 'badge-danger';
    if (status === 'awaiting_admin_approval') return 'badge-terracotta';
    if (status === 'routed_to_store') return 'badge-primary';
    return 'badge-warn';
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
    if ($('auth-details-step')) $('auth-details-step').classList.remove('hidden');
    if ($('auth-otp-step')) $('auth-otp-step').classList.add('hidden');
  }

  function showAuthOtpStep(message) {
    if ($('auth-details-step')) $('auth-details-step').classList.add('hidden');
    if ($('auth-otp-step')) $('auth-otp-step').classList.remove('hidden');
    if ($('auth-otp-sent-info')) $('auth-otp-sent-info').textContent = message || '';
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
    const pin = extractPincode(loc);
    const pinInput = $('orders-pincode-input');
    if (pinInput && !pinInput.value.trim()) pinInput.value = pin || loc;
    const rxPin = $('rx-pincode-input');
    if (rxPin && !rxPin.value.trim() && pin) rxPin.value = pin;
    const rxCity = $('rx-city-input');
    if (rxCity && !rxCity.value.trim() && !pin) rxCity.value = loc;
    if ($('auth-location') && !$('auth-location').value.trim()) $('auth-location').value = loc;
  }

  function getGeolocationOnce(options) {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });
  }

  async function resolveReverseGeocode(lat, lng) {
    // 1. Prefer server-side reverse geocode (Nominatim w/ User-Agent + BigDataCloud fallback)
    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), 7000) : null;
      const resp = await fetch(
        '/api/partners?action=reverse-geocode&lat=' +
          encodeURIComponent(lat) +
          '&lng=' +
          encodeURIComponent(lng),
        { headers: { Accept: 'application/json' }, signal: controller ? controller.signal : undefined }
      );
      if (timer) window.clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data && data.ok) {
          return {
            area: data.area || '',
            city: data.city || '',
            state: data.state || '',
            pincode: String(data.pincode || '').replace(/\D/g, '').slice(0, 6),
            formatted: data.formatted || ''
          };
        }
      }
    } catch (_) {
      /* continue to client fallback */
    }

    // 2. Direct client fallback (BigDataCloud allows browser CORS without User-Agent limits)
    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), 5000) : null;
      const resp = await fetch(
        'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' +
          encodeURIComponent(lat) +
          '&longitude=' +
          encodeURIComponent(lng) +
          '&localityLanguage=en',
        { headers: { Accept: 'application/json' }, signal: controller ? controller.signal : undefined }
      );
      if (timer) window.clearTimeout(timer);
      if (resp.ok) {
        const geo = await resp.json().catch(() => null);
        if (geo) {
          const area = geo.locality || '';
          const city = geo.city || geo.locality || '';
          const state = geo.principalSubdivision || '';
          const pincode = String(geo.postcode || '').replace(/\D/g, '').slice(0, 6);
          const formatted = [area !== city ? area : '', city || state, pincode]
            .filter(Boolean)
            .join(', ')
            .slice(0, 160);
          return { area, city, state, pincode, formatted };
        }
      }
    } catch (_) {
      /* coords-only fallback below */
    }

    return {
      area: '',
      city: '',
      state: '',
      pincode: '',
      formatted: Number(lat).toFixed(4) + ', ' + Number(lng).toFixed(4)
    };
  }

  async function detectApproxNetworkLocation() {
    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), 6000) : null;
      const resp = await fetch('/api/partners?action=locate', {
        headers: { Accept: 'application/json' },
        signal: controller ? controller.signal : undefined
      });
      if (timer) window.clearTimeout(timer);
      if (!resp.ok) return null;
      const data = await resp.json().catch(() => null);
      return data && data.ok ? data : null;
    } catch (_) {
      return null;
    }
  }

  async function detectBestLocation(opts = {}) {
    let gpsError = null;
    if (navigator.geolocation) {
      // First try accurate fix (if requested), then automatically retry coarse/Wi-Fi fix
      const attempts = opts.highAccuracy
        ? [
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
          ]
        : [
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 180000 }
          ];

      for (const cfg of attempts) {
        try {
          const pos = await getGeolocationOnce(cfg);
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const rev = await resolveReverseGeocode(lat, lng);
          return {
            ok: true,
            approx: false,
            source: 'gps',
            lat,
            lng,
            area: rev.area,
            city: rev.city,
            state: rev.state,
            pincode: rev.pincode,
            formatted: rev.formatted || lat.toFixed(4) + ', ' + lng.toFixed(4)
          };
        } catch (err) {
          gpsError = err;
          // Do not retry if the user explicitly denied location permission
          if (err && err.code === 1) break;
        }
      }
    }

    // Fallback: Vercel IP geolocation headers (no third-party tracker, works indoors/desktop)
    const approx = await detectApproxNetworkLocation();
    if (approx) {
      return {
        ok: true,
        approx: true,
        source: approx.source || 'network',
        lat: approx.lat !== null && approx.lat !== undefined ? Number(approx.lat) : null,
        lng: approx.lng !== null && approx.lng !== undefined ? Number(approx.lng) : null,
        area: approx.area || '',
        city: approx.city || '',
        state: approx.state || '',
        pincode: String(approx.pincode || '').replace(/\D/g, '').slice(0, 6),
        formatted: approx.formatted || '',
        gpsErrorCode: gpsError ? gpsError.code : null
      };
    }

    return {
      ok: false,
      gpsErrorCode: gpsError ? gpsError.code : null,
      hasApi: Boolean(navigator.geolocation)
    };
  }

  function formatLocationFailureMessage(result) {
    if (!result || !result.hasApi) {
      return t('authLocationFallback');
    }
    if (result.gpsErrorCode === 1) {
      return state.lang === 'hi'
        ? 'ब्राउज़र में लोकेशन अनुमति बंद है। एड्रेस बार के लॉक/सेटिंग्स आइकन से Location Allow करें या 6 अंकों का पिनकोड मैन्युअली डालें।'
        : 'Location permission is blocked in your browser. Click the site-info/lock icon in the address bar to Allow Location, or enter your 6-digit pincode manually.';
    }
    if (result.gpsErrorCode === 3) {
      return state.lang === 'hi'
        ? 'GPS सिग्नल टाइमआउट हो गया। कृपया दोबारा प्रयास करें या अपना 6 अंकों का पिनकोड / शहर मैन्युअली लिखें।'
        : 'GPS signal timed out. Please try again or enter your 6-digit pincode / city manually.';
    }
    return t('authLocationFallback');
  }

  async function handleDetectLocation() {
    const btn = $('btn-auth-detect-location');
    const input = $('auth-location');
    const hint = $('auth-location-hint');
    if (!input) return;

    if (btn) btn.disabled = true;
    if (hint) hint.textContent = t('authLocationDetecting');

    try {
      const result = await detectBestLocation({ highAccuracy: false });
      if (result.ok) {
        pState.scanner.lat = result.lat;
        pState.scanner.lng = result.lng;
        if (result.pincode) {
          pState.scanner.pincode = result.pincode;
          if ($('rx-pincode-input')) $('rx-pincode-input').value = result.pincode;
        }
        if (result.city) {
          pState.scanner.city = result.city;
          if ($('rx-city-input')) $('rx-city-input').value = result.city;
        }
        pState.scanner.locationText = result.formatted;
        input.value = result.formatted;
        const msg = result.approx
          ? (state.lang === 'hi'
            ? 'अनुमानित नेटवर्क लोकेशन मिल गई (' + result.formatted + ') — कृपया पिनकोड जांच लें।'
            : 'Approximate city detected from network — please verify your pincode.')
          : t('authLocationDetected');
        if (hint) hint.textContent = msg;
        showToast(msg, result.approx ? 'info' : 'success');
        renderScannerStepUI();
      } else {
        const msg = formatLocationFailureMessage(result);
        if (hint) hint.textContent = msg;
        showToast(msg, 'warn');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleSendOtp(ev) {
    ev.preventDefault();
    clearAuthFieldErrors();

    const name = ($('auth-full-name') ? $('auth-full-name').value : '').trim();
    const phone = normalizePhone10(($('auth-phone') ? $('auth-phone').value : '').trim());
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
      await Promise.all([
        loadNotifications(),
        loadConsultations(),
        loadOrderHistory(),
        loadNearestPartners(),
        loadUserConsents(),
        loadPatientScans()
      ]);
      renderScannerStepUI();
      if (state.route === 'scanner' && pState.scanner.step === 1) {
        goToRxStep(pState.privacy.allRequiredGranted ? 3 : 2);
      }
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
      await loadPrivacyStatus();
      if (state.user) {
        await Promise.all([
          loadNotifications(),
          loadConsultations(),
          loadOrderHistory(),
          loadNearestPartners(),
          loadUserConsents(),
          loadPatientScans()
        ]);
      }
      renderDpdpControls();
      renderRxConsentGate();
      renderScannerStepUI();
    } catch (_) {
      state.user = null;
      App.renderAuthUI();
      renderScannerStepUI();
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
    pState.privacy.activePurposes = new Set();
    pState.privacy.allRequiredGranted = false;
    pState.privacy.consents = [];
    pState.scanner.myScans = [];
    pState.scanner.selectedScanId = '';
    pState.triage.consultations = [];
    pState.orders.history = [];
    pState.orders.selectedScanId = '';
    App.renderAuthUI();
    renderNotifications();
    renderMyConsultations();
    renderOrderHistory();
    renderDpdpControls();
    renderRxConsentGate();
    renderScannerStepUI();
    renderOrdersRxLinkBox();
    App.closeMobileDrawer(false);
    showToast(t('toastLoggedOut'), 'info');
  }

  /* ------------------------------------------------------------------------
   * 2. DPDP Act 2023 Privacy, Consent Gate, Export & Erasure
   * ------------------------------------------------------------------------ */
  async function loadPrivacyStatus() {
    try {
      const res = await apiJson('/api/privacy?action=status', { method: 'GET' });
      pState.privacy.consentVersion = res.consentVersion || '2026-12-v1';
      pState.privacy.purposes = Array.isArray(res.purposes) ? res.purposes : [];
      pState.privacy.aiDisclosure = res.aiProcessing || null;
      renderDpdpControls();
      renderRxConsentGate();
    } catch (_) {
      /* ignore */
    }
  }

  async function loadUserConsents() {
    if (!state.user) {
      pState.privacy.activePurposes = new Set();
      pState.privacy.allRequiredGranted = false;
      pState.privacy.consents = [];
      renderDpdpControls();
      renderRxConsentGate();
      return;
    }
    try {
      const res = await apiJson('/api/privacy?action=consents', { method: 'GET' });
      pState.privacy.consentVersion = res.consentVersion || pState.privacy.consentVersion;
      if (Array.isArray(res.purposes) && res.purposes.length) {
        pState.privacy.purposes = res.purposes;
      }
      pState.privacy.activePurposes = new Set(Array.isArray(res.activePurposes) ? res.activePurposes : []);
      pState.privacy.allRequiredGranted = Boolean(res.allRequiredGranted);
      pState.privacy.consents = Array.isArray(res.consents) ? res.consents : [];
      renderDpdpControls();
      renderRxConsentGate();
      renderScannerStepUI();
    } catch (_) {
      /* ignore */
    }
  }

  function renderAiDisclosureBox(boxId, textId) {
    const box = $(boxId);
    const txt = $(textId);
    if (!box || !txt) return;
    const ai = pState.privacy.aiDisclosure;
    if (ai && ai.warning) {
      txt.textContent = ai.warning;
      box.classList.remove('hidden');
    } else if (ai && ai.provider) {
      txt.textContent = 'AI provider: ' + ai.provider + ' (' + (ai.tier || 'configured') + ')';
      box.classList.remove('hidden');
    } else {
      box.classList.add('hidden');
    }
  }

  function renderDpdpControls() {
    if ($('dpdp-version-badge')) {
      $('dpdp-version-badge').textContent = 'DPDP · ' + pState.privacy.consentVersion;
    }
    renderAiDisclosureBox('dpdp-ai-disclosure', 'dpdp-ai-disclosure-text');

    const listEl = $('dpdp-consents-list');
    const exportBtn = $('btn-dpdp-export');
    const withdrawAllBtn = $('btn-dpdp-withdraw-all');
    const eraseBtn = $('btn-dpdp-erase-open');
    const authed = Boolean(state.user);

    if (exportBtn) exportBtn.disabled = !authed;
    if (withdrawAllBtn) withdrawAllBtn.disabled = !authed || pState.privacy.activePurposes.size === 0;
    if (eraseBtn) eraseBtn.disabled = !authed;

    if (!listEl) return;
    if (!authed) {
      listEl.innerHTML = '<p class="form-hint">' + escapeHtml(t('dpdpLoginHint')) + '</p>';
      return;
    }

    const activeSet = pState.privacy.activePurposes;
    if (!activeSet.size) {
      listEl.innerHTML = '<p class="form-hint">' + escapeHtml(t('dpdpNoConsents')) + '</p>';
      return;
    }

    const purposeMap = new Map(pState.privacy.purposes.map((p) => [p.id, p]));
    listEl.innerHTML = [...activeSet]
      .map((pid) => {
        const meta = purposeMap.get(pid);
        const label = meta
          ? (state.lang === 'hi' ? meta.label_hi : meta.label_en)
          : pid;
        return (
          '<div class="dpdp-consent-row">' +
            '<div style="min-width:0;flex:1;">' +
              '<strong>' + escapeHtml(label) + '</strong>' +
              '<span class="dpdp-consent-meta">' + escapeHtml(pid) + ' · Active (' + escapeHtml(pState.privacy.consentVersion) + ')</span>' +
            '</div>' +
            '<button type="button" class="btn btn-outline btn-pill btn-sm" data-dpdp-withdraw-purpose="' + escapeHtml(pid) + '">' + escapeHtml(t('dpdpWithdrawBtn')) + '</button>' +
          '</div>'
        );
      })
      .join('');

    listEl.querySelectorAll('[data-dpdp-withdraw-purpose]').forEach((btn) => {
      btn.addEventListener('click', () => handleWithdrawConsent(btn.getAttribute('data-dpdp-withdraw-purpose')));
    });
  }

  function renderRxConsentGate() {
    if ($('rx-consent-version-badge')) {
      $('rx-consent-version-badge').textContent = 'DPDP · ' + pState.privacy.consentVersion;
    }
    renderAiDisclosureBox('rx-ai-tier-warning', 'rx-ai-tier-warning-text');

    const container = $('rx-consent-list');
    if (!container) return;

    const purposes = pState.privacy.purposes || [];
    if (!purposes.length) {
      container.innerHTML = '<p class="form-hint">Loading DPDP consent disclosures...</p>';
      return;
    }

    // Checkboxes ALWAYS start unchecked by default (explicit opt-in!).
    container.innerHTML = purposes
      .map((p) => {
        const title = state.lang === 'hi' ? p.label_hi : p.label_en;
        const desc = state.lang === 'hi' ? p.desc_hi : p.desc_en;
        const already = pState.privacy.activePurposes.has(p.id);
        return (
          '<label class="consent-purpose-card">' +
            '<input type="checkbox" data-rx-consent-purpose="' + escapeHtml(p.id) + '" data-rx-consent-required="' + String(Boolean(p.required)) + '">' +
            '<span style="min-width:0;flex:1;">' +
              '<span class="consent-purpose-title">' +
                '<span>' + escapeHtml(title) + '</span>' +
                (p.required ? '<span class="badge badge-terracotta">Required</span>' : '<span class="badge badge-neutral">Optional</span>') +
                (already ? '<span class="badge badge-success">Active</span>' : '') +
              '</span>' +
              '<span class="consent-purpose-desc">' + escapeHtml(desc) + '</span>' +
            '</span>' +
          '</label>'
        );
      })
      .join('');
  }

  async function handleSaveRxConsent() {
    const errEl = $('rx-consent-error');
    if (errEl) errEl.textContent = '';

    if (!state.user) {
      showToast(t('rxStepLoginTitle'), 'warn');
      openAuthModal();
      return;
    }

    const boxes = Array.from(document.querySelectorAll('[data-rx-consent-purpose]'));
    const checked = boxes.filter((b) => b.checked).map((b) => b.getAttribute('data-rx-consent-purpose'));
    const requiredIds = boxes
      .filter((b) => b.getAttribute('data-rx-consent-required') === 'true')
      .map((b) => b.getAttribute('data-rx-consent-purpose'));

    const missing = requiredIds.filter((id) => !checked.includes(id) && !pState.privacy.activePurposes.has(id));
    if (missing.length > 0) {
      if (errEl) errEl.textContent = t('rxConsentRequiredErr');
      showToast(t('rxConsentRequiredErr'), 'warn');
      return;
    }

    // If user didn't check new boxes because all required consents are already active, proceed cleanly.
    if (!checked.length && pState.privacy.allRequiredGranted) {
      goToRxStep(3);
      return;
    }

    const btn = $('btn-save-rx-consent');
    if (btn) btn.disabled = true;
    try {
      const res = await apiJson('/api/privacy?action=consent', {
        method: 'POST',
        body: { purposes: checked }
      });
      pState.privacy.activePurposes = new Set(Array.isArray(res.activePurposes) ? res.activePurposes : checked);
      pState.privacy.allRequiredGranted = Boolean(res.allRequiredGranted);
      showToast(t('rxConsentSavedToast'), 'success');
      await loadUserConsents();
      goToRxStep(3);
    } catch (err) {
      if (errEl) errEl.textContent = err.message;
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleWithdrawConsent(purpose) {
    if (!state.user) return;
    try {
      await apiJson('/api/privacy?action=withdraw', {
        method: 'POST',
        body: purpose ? { purpose } : {}
      });
      showToast(t('dpdpWithdrawDone'), 'info');
      await loadUserConsents();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleDpdpExport() {
    if (!state.user) {
      openAuthModal();
      return;
    }
    try {
      const data = await apiJson('/api/privacy?action=export', { method: 'GET' });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'arogyamitra-my-data.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(t('dpdpExportDone'), 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openEraseModal() {
    if (!state.user) {
      openAuthModal();
      return;
    }
    const modal = $('dpdp-erase-modal');
    const inp = $('dpdp-erase-input');
    const okBtn = $('btn-dpdp-erase-confirm');
    if (inp) inp.value = '';
    if (okBtn) okBtn.disabled = true;
    if (modal) {
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeEraseModal() {
    const modal = $('dpdp-erase-modal');
    if (modal) {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  async function handleConfirmErase() {
    const inp = $('dpdp-erase-input');
    const confirmText = (inp ? inp.value : '').trim().toUpperCase();
    if (confirmText !== 'DELETE MY DATA') return;

    const btn = $('btn-dpdp-erase-confirm');
    if (btn) btn.disabled = true;
    try {
      const res = await apiJson('/api/privacy?action=erase', {
        method: 'DELETE',
        body: { confirmText: 'DELETE MY DATA', reason: 'dpdp_user_request' }
      });
      closeEraseModal();
      const retained = Number(res.retainedStatutoryScans || 0);
      const msg = t('dpdpEraseDone') +
        (retained > 0
          ? ' (' + retained + ' Schedule H1/X statutory record(s) anonymized per Rule 65.)'
          : '');
      showToast(msg, 'success');
      state.user = null;
      pState.privacy.activePurposes = new Set();
      pState.privacy.allRequiredGranted = false;
      pState.scanner.myScans = [];
      pState.orders.history = [];
      pState.notifications = [];
      pState.unreadCount = 0;
      App.renderAuthUI();
      renderDpdpControls();
      renderRxConsentGate();
      renderScannerStepUI();
      renderNotifications();
      renderOrderHistory();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
   * 3. 5-Step Prescription Scanner Flow (Safety-Gated)
   * ------------------------------------------------------------------------ */
  function goToRxStep(stepNum) {
    const step = Math.max(1, Math.min(5, Number(stepNum) || 1));
    pState.scanner.step = step;
    for (let i = 1; i <= 5; i += 1) {
      const panel = $('rx-panel-step-' + i);
      if (panel) panel.classList.toggle('hidden', i !== step);
    }
    renderScannerStepUI();
    if (step === 5 && state.user) {
      loadPatientScans();
    }
  }

  function renderScannerStepUI() {
    const authed = Boolean(state.user);
    const consentDone = authed && pState.privacy.allRequiredGranted;
    const locDone = Boolean(
      (pState.scanner.lat !== null && pState.scanner.lng !== null) ||
      (pState.scanner.pincode && /^\d{6}$/.test(pState.scanner.pincode))
    );
    const photoDone = Boolean(state.uploadedFile && state.uploadedFile.dataUrl);

    const stepDone = {
      1: authed,
      2: consentDone,
      3: locDone,
      4: photoDone,
      5: pState.scanner.myScans.length > 0
    };

    document.querySelectorAll('[data-rx-step-btn]').forEach((btn) => {
      const s = Number(btn.getAttribute('data-rx-step-btn'));
      if (!btn.classList.contains('rx-step-item')) return;
      const isActive = s === pState.scanner.step;
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-done', !isActive && Boolean(stepDone[s]));
      btn.setAttribute('aria-selected', String(isActive));
    });

    const loginBadge = $('rx-login-status-badge');
    const loginDesc = $('rx-login-desc');
    const openLoginBtn = $('btn-rx-open-login');
    const nextConsentBtn = $('btn-rx-next-consent');
    if (loginBadge) {
      loginBadge.textContent = authed ? 'Signed In' : 'Sign In Required';
      loginBadge.className = 'badge ' + (authed ? 'badge-success' : 'badge-warn');
    }
    if (loginDesc && authed) {
      loginDesc.textContent = 'Signed in as ' + (state.user.full_name || state.user.email) + ' (' + state.user.email + ').';
    }
    if (openLoginBtn) openLoginBtn.classList.toggle('hidden', authed);
    if (nextConsentBtn) nextConsentBtn.classList.toggle('hidden', !authed);

    const locBadge = $('rx-location-badge');
    if (locBadge) {
      locBadge.textContent = locDone ? 'Ready' : 'Pending';
      locBadge.className = 'badge ' + (locDone ? 'badge-success' : 'badge-neutral');
    }
  }

  async function handleRxUseGps() {
    const btn = $('btn-rx-use-gps');
    const readout = $('rx-gps-coords-readout');
    if (btn) btn.disabled = true;
    if (readout) {
      readout.textContent = state.lang === 'hi' ? 'लोकेशन खोजी जा रही है...' : 'Detecting GPS location...';
    }

    try {
      const result = await detectBestLocation({ highAccuracy: true });
      if (result.ok) {
        pState.scanner.lat = result.lat;
        pState.scanner.lng = result.lng;
        if (result.pincode && $('rx-pincode-input')) {
          $('rx-pincode-input').value = result.pincode;
          pState.scanner.pincode = result.pincode;
        }
        if (result.city && $('rx-city-input')) {
          $('rx-city-input').value = result.city;
          pState.scanner.city = result.city;
        }
        pState.scanner.locationText = result.formatted;
        if ($('auth-location') && !$('auth-location').value.trim()) {
          $('auth-location').value = result.formatted;
        }
        if (readout) {
          if (result.approx) {
            readout.textContent =
              (state.lang === 'hi' ? 'अनुमानित लोकेशन: ' : 'Approx. network location: ') +
              (result.formatted || (result.lat !== null ? result.lat.toFixed(4) + ', ' + result.lng.toFixed(4) : '')) +
              (state.lang === 'hi' ? ' — कृपया पिनकोड जांच लें।' : ' — please verify pincode.');
          } else {
            readout.textContent =
              'GPS: ' +
              result.formatted +
              (result.lat !== null && result.lng !== null
                ? ' (' + result.lat.toFixed(4) + ', ' + result.lng.toFixed(4) + ')'
                : '');
          }
        }
        renderScannerStepUI();
        showToast(
          result.approx
            ? (state.lang === 'hi'
              ? 'अनुमानित लोकेशन मिल गई — कृपया पिनकोड सत्यापित करें।'
              : 'Approximate location detected — please verify your pincode.')
            : (state.lang === 'hi' ? 'GPS लोकेशन मिल गई।' : 'GPS location captured.'),
          result.approx ? 'info' : 'success'
        );
      } else {
        const msg = formatLocationFailureMessage(result);
        if (readout) readout.textContent = msg;
        showToast(msg, 'warn');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function handleRxContinuePhoto() {
    const pin = ($('rx-pincode-input') ? $('rx-pincode-input').value : '').replace(/\D/g, '').slice(0, 6);
    const city = ($('rx-city-input') ? $('rx-city-input').value : '').trim();
    pState.scanner.pincode = pin;
    pState.scanner.city = city;
    pState.scanner.locationText = [city, pin].filter(Boolean).join(', ');

    const hasGps = pState.scanner.lat !== null && pState.scanner.lng !== null;
    if (!hasGps && !/^\d{6}$/.test(pin)) {
      showToast('Please capture browser GPS or enter a valid 6-digit pincode.', 'warn');
      return;
    }
    if ($('rx-location-status')) $('rx-location-status').classList.add('hidden');
    goToRxStep(4);
  }

  async function runClientBlurCheck(dataUrl) {
    const panel = $('rx-blur-panel');
    const badge = $('rx-blur-status-badge');
    const bar = $('rx-blur-bar');
    const scoreText = $('rx-blur-score-text');
    const retakeBtn = $('btn-rx-retake');
    const advice = $('rx-blur-advice');
    if (!dataUrl) return null;

    if (badge) badge.textContent = 'Measuring sharpness...';

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 512;
          const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(16, Math.round(img.width * ratio));
          const h = Math.max(16, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const pixels = ctx.getImageData(0, 0, w, h).data;
          const gray = new Float32Array(w * h);
          for (let i = 0, j = 0; i < pixels.length; i += 4, j += 1) {
            gray[j] = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
          }
          let sum = 0;
          let sumSq = 0;
          let count = 0;
          for (let y = 1; y < h - 1; y += 1) {
            const row = y * w;
            for (let x = 1; x < w - 1; x += 1) {
              const idx = row + x;
              const lap = gray[idx - w] + gray[idx + w] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
              sum += lap;
              sumSq += lap * lap;
              count += 1;
            }
          }
          const mean = count ? sum / count : 0;
          const variance = count ? Math.max(0, sumSq / count - mean * mean) : 0;
          const score = Number(variance.toFixed(1));
          const isBlurry = score < BLUR_LAPLACIAN_THRESHOLD;

          pState.scanner.blurScore = score;
          pState.scanner.isBlurry = isBlurry;

          if (panel) {
            panel.classList.toggle('is-blurry', isBlurry);
            panel.classList.toggle('is-sharp', !isBlurry);
          }
          if (badge) {
            badge.textContent = isBlurry ? t('rxBlurWarning') : t('rxBlurSharp');
            badge.className = 'badge ' + (isBlurry ? 'badge-danger' : 'badge-success');
          }
          if (bar) {
            const pct = Math.min(100, Math.max(4, Math.round((Math.log10(score + 1) / Math.log10(3500)) * 100)));
            bar.style.width = pct + '%';
          }
          if (scoreText) {
            scoreText.textContent = 'Sharpness (Laplacian variance): ' + score + ' (threshold: ' + BLUR_LAPLACIAN_THRESHOLD + ')';
          }
          if (retakeBtn) retakeBtn.classList.toggle('hidden', !isBlurry);
          if (advice) {
            advice.textContent = isBlurry
              ? 'This photo looks blurry or out of focus. Retake in bright daylight with the page flat — or submit to test server retake gating.'
              : 'Image sharpness looks crisp for pharmacist review.';
            advice.classList.remove('hidden');
          }
          renderScannerStepUI();
          if (state.user && state.uploadedFile && state.uploadedFile.dataUrl) {
            apiJson('/api/scan?action=check-quality', {
              method: 'POST',
              body: {
                imageBase64: state.uploadedFile.dataUrl,
                mimeType: state.uploadedFile.mimeType || 'image/png',
                blurScore: score
              }
            }).then((qRes) => {
              if (qRes && qRes.quality) {
                const srvBlurry = Boolean(qRes.isBlurry);
                pState.scanner.isBlurry = srvBlurry;
                if (panel) {
                  panel.classList.toggle('is-blurry', srvBlurry);
                  panel.classList.toggle('is-sharp', !srvBlurry);
                }
                if (badge) {
                  badge.textContent = srvBlurry ? t('rxBlurWarning') : t('rxBlurSharp');
                  badge.className = 'badge ' + (srvBlurry ? 'badge-danger' : 'badge-success');
                }
                if (advice && (qRes.retakeMessage || qRes.retakeMessageHi)) {
                  advice.textContent = state.lang === 'hi' ? (qRes.retakeMessageHi || qRes.retakeMessage) : qRes.retakeMessage;
                  advice.classList.remove('hidden');
                }
                if (retakeBtn) retakeBtn.classList.toggle('hidden', !srvBlurry);
              }
            }).catch(() => {});
          }
          resolve({ blurScore: score, isBlurry });
        } catch (_) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  async function loadSyntheticFixture(filename, label) {
    try {
      const resp = await fetch('/samples/' + filename);
      if (!resp.ok) throw new Error('Fixture not found.');
      const blob = await resp.blob();
      const dataUrl = await new Promise((resolve, reject) => {
        const rd = new FileReader();
        rd.onload = () => resolve(typeof rd.result === 'string' ? rd.result : '');
        rd.onerror = () => reject(new Error('read_failed'));
        rd.readAsDataURL(blob);
      });
      state.uploadedFile = { dataUrl, mimeType: blob.type || 'image/png', name: filename, size: blob.size };
      state.selectedSampleId = filename.replace(/\.png$/i, '');
      const img = $('scan-preview-img');
      const empty = $('scan-preview-empty');
      if (img) {
        img.src = dataUrl;
        img.alt = label;
        img.classList.remove('hidden');
      }
      if (empty) empty.classList.add('hidden');
      if ($('scan-preview-badge')) {
        $('scan-preview-badge').textContent = label;
        $('scan-preview-badge').className = 'badge badge-primary';
      }
      await runClientBlurCheck(dataUrl);
      showToast(label + ' loaded.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function resetBlurPanel() {
    pState.scanner.blurScore = null;
    pState.scanner.isBlurry = null;
    const panel = $('rx-blur-panel');
    if (panel) panel.classList.remove('is-blurry', 'is-sharp');
    if ($('rx-blur-status-badge')) {
      $('rx-blur-status-badge').textContent = t('rxBlurPending');
      $('rx-blur-status-badge').className = 'badge badge-neutral';
    }
    if ($('rx-blur-bar')) $('rx-blur-bar').style.width = '0%';
    if ($('rx-blur-score-text')) $('rx-blur-score-text').textContent = 'Sharpness (Laplacian variance): —';
    if ($('btn-rx-retake')) $('btn-rx-retake').classList.add('hidden');
    if ($('rx-blur-advice')) $('rx-blur-advice').classList.add('hidden');
  }

  async function handleSubmitScanForStore() {
    if (!state.user) {
      showToast(t('rxStepLoginTitle'), 'warn');
      goToRxStep(1);
      openAuthModal();
      return;
    }
    if (!pState.privacy.allRequiredGranted) {
      showToast(t('rxConsentRequiredErr'), 'warn');
      goToRxStep(2);
      return;
    }

    const pin = ($('rx-pincode-input') ? $('rx-pincode-input').value : pState.scanner.pincode || '').replace(/\D/g, '').slice(0, 6);
    const city = ($('rx-city-input') ? $('rx-city-input').value : pState.scanner.city || '').trim();
    pState.scanner.pincode = pin;
    pState.scanner.city = city;

    if (pState.scanner.lat === null && !/^\d{6}$/.test(pin)) {
      showToast('Please capture browser GPS or enter a valid 6-digit pincode.', 'warn');
      goToRxStep(3);
      return;
    }

    const imageBase64 = state.uploadedFile && state.uploadedFile.dataUrl ? state.uploadedFile.dataUrl : '';
    const mimeType = state.uploadedFile && state.uploadedFile.mimeType ? state.uploadedFile.mimeType : 'image/png';
    if (!imageBase64) {
      showToast(t('toastNeedImage'), 'warn');
      goToRxStep(4);
      return;
    }

    if (pState.scanner.blurScore === null) {
      await runClientBlurCheck(imageBase64);
    }

    const btn = $('btn-submit-for-store');
    const spinner = $('scan-spinner');
    const statusTxt = $('scan-submit-status-text');
    if (btn) btn.disabled = true;
    if (spinner) spinner.classList.remove('hidden');

    try {
      const res = await apiJson('/api/prescriptions?action=submit', {
        method: 'POST',
        body: {
          imageBase64,
          mimeType,
          pincode: pin || undefined,
          city: city || undefined,
          locationText: pState.scanner.locationText || [city, pin].filter(Boolean).join(', ') || undefined,
          lat: pState.scanner.lat !== null ? pState.scanner.lat : undefined,
          lng: pState.scanner.lng !== null ? pState.scanner.lng : undefined,
          blurScore: pState.scanner.blurScore,
          isBlurry: Boolean(pState.scanner.isBlurry),
          sampleId: state.selectedSampleId || undefined,
          lang: state.lang
        }
      });

      const scan = res.scan || res;
      if (scan && scan.id) {
        pState.scanner.selectedScanId = scan.id;
      }
      const effStatus = res.status || scan.status;

      if (effStatus === 'blurry_retake') {
        const msg = state.lang === 'hi' ? (res.retakeMessageHi || res.retakeMessage || t('rxBlurryRetakeBanner')) : (res.retakeMessage || t('rxBlurryRetakeBanner'));
        showToast(msg, 'warn');
        if (statusTxt) statusTxt.textContent = msg;
      } else if (effStatus === 'no_nearby_shop') {
        const msg = res.message || t('rxNoNearbyShopAlert');
        showToast(msg, 'warn');
        if (statusTxt) statusTxt.textContent = msg;
      } else {
        showToast(res.message || 'Prescription submitted for Admin & Pharmacist verification.', 'success');
        if (statusTxt) statusTxt.textContent = 'Submitted ID: #' + String(scan.id || '').slice(0, 8) + ' — ' + humanScanStatus(effStatus);
      }

      await loadPatientScans();
      goToRxStep(5);
    } catch (err) {
      if (err.status === 401) {
        goToRxStep(1);
        openAuthModal();
      } else if (err.status === 403) {
        await loadUserConsents();
        goToRxStep(2);
      }
      if (statusTxt) statusTxt.textContent = err.message;
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
      if (spinner) spinner.classList.add('hidden');
    }
  }

  async function loadPatientScans() {
    if (!state.user) {
      pState.scanner.myScans = [];
      renderPatientScans();
      renderOrdersRxLinkBox();
      return;
    }
    try {
      const res = await apiJson('/api/prescriptions', { method: 'GET' });
      pState.scanner.myScans = Array.isArray(res.scans) ? res.scans : [];
      if (!pState.scanner.myScans.some((s) => s.id === pState.scanner.selectedScanId) && pState.scanner.myScans.length) {
        pState.scanner.selectedScanId = pState.scanner.myScans[0].id;
      }
      renderPatientScans();
      renderOrdersRxLinkBox();
    } catch (_) {
      /* ignore */
    }
  }

  function renderPatientScans() {
    const strip = $('rx-my-scans-list');
    const statusBox = $('rx-active-status-box');
    const approvedSec = $('rx-approved-results-section');
    if (!strip || !statusBox || !approvedSec) return;

    const scans = pState.scanner.myScans;
    if (!scans.length) {
      strip.innerHTML = '';
      statusBox.innerHTML = '<p class="text-muted">' + escapeHtml(t('rxNoScansYet')) + '</p>';
      approvedSec.classList.add('hidden');
      return;
    }

    strip.innerHTML = scans
      .map((s) => {
        const active = s.id === pState.scanner.selectedScanId;
        return (
          '<button type="button" class="pill-filter' + (active ? ' active' : '') + '" data-rx-select-scan="' + escapeHtml(s.id) + '">' +
            '#' + escapeHtml(String(s.id || '').slice(0, 8)) + ' · ' + escapeHtml(humanScanStatus(s.status)) +
          '</button>'
        );
      })
      .join('');

    strip.querySelectorAll('[data-rx-select-scan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pState.scanner.selectedScanId = btn.getAttribute('data-rx-select-scan');
        renderPatientScans();
      });
    });

    const scan = scans.find((s) => s.id === pState.scanner.selectedScanId) || scans[0];
    const st = String(scan.status || 'pending_admin_review');
    const isApproved = isApprovedScanStatus(st);

    const tlStages = [
      { key: 'pending_admin_review', label: t('rxTlPending') },
      { key: 'routed_to_store', label: t('rxTlRouted') },
      { key: 'awaiting_admin_approval', label: t('rxTlAwaiting') },
      { key: 'approved', label: t('rxTlApproved') }
    ];
    const stageOrder = {
      pending_admin_review: 0,
      pending_admin_routing: 0,
      routed_to_store: 1,
      awaiting_admin_approval: 2,
      approved: 3,
      store_confirmed: 3
    };
    const activeIdx = stageOrder[st] !== undefined ? stageOrder[st] : -1;

    const tlHtml =
      '<div class="rx-timeline">' +
        tlStages
          .map((stg, idx) => {
            let cls = '';
            if (activeIdx > idx || (isApproved && idx === 3)) cls = ' is-complete';
            else if (activeIdx === idx) cls = ' is-current';
            else if (activeIdx === -1 && idx === 0) cls = ' is-alert';
            return (
              '<div class="rx-tl-node' + cls + '">' +
                '<strong>' + escapeHtml((idx + 1) + '. ' + stg.label) + '</strong>' +
                '<span>' + (cls === ' is-complete' ? 'Done' : cls === ' is-current' ? 'In Progress' : cls === ' is-alert' ? 'Action Needed' : 'Pending') + '</span>' +
              '</div>'
            );
          })
          .join('') +
      '</div>';

    let noticeHtml = '';
    if (st === 'blurry_retake') {
      noticeHtml =
        '<div class="alert alert-danger" role="alert">' +
          '<svg class="icon icon-sm" aria-hidden="true"><use href="#i-alert"/></svg>' +
          '<div class="alert-content"><strong>' + escapeHtml(t('rxBlurryRetakeBanner')) + '</strong>' +
            (scan.rejection_reason ? '<div>' + escapeHtml(scan.rejection_reason) + '</div>' : '') +
            '<div style="margin-top:0.4rem;"><button type="button" class="btn btn-primary btn-pill btn-sm" id="btn-rx-retake-from-status">' + escapeHtml(t('rxRetakeBtn')) + '</button></div>' +
          '</div>' +
        '</div>';
    } else if (st === 'no_nearby_shop') {
      noticeHtml =
        '<div class="alert alert-warn" role="alert">' +
          '<svg class="icon icon-sm" aria-hidden="true"><use href="#i-alert"/></svg>' +
          '<div class="alert-content"><strong>' + escapeHtml(t('rxNoNearbyShopAlert')) + '</strong>' +
            '<div style="margin-top:0.4rem;"><button type="button" class="btn btn-secondary btn-pill btn-sm" id="btn-rx-change-location">Update Location</button></div>' +
          '</div>' +
        '</div>';
    } else if (st === 'rejected') {
      noticeHtml =
        '<div class="alert alert-danger" role="alert">' +
          '<svg class="icon icon-sm" aria-hidden="true"><use href="#i-alert"/></svg>' +
          '<div class="alert-content"><strong>' + escapeHtml(t('rxRejectedBanner')) + '</strong>' +
            (scan.rejection_reason ? '<div>Reason: ' + escapeHtml(scan.rejection_reason) + '</div>' : '') +
          '</div>' +
        '</div>';
    } else if (!isApproved) {
      // STRICT SAFETY GATE: zero medicine names/salts/AI drafts rendered before Admin Approval!
      noticeHtml =
        '<div class="rx-safety-gate-box" role="status">' +
          '<svg class="icon icon-md text-primary" aria-hidden="true"><use href="#i-shield-check"/></svg>' +
          '<div>' +
            '<strong>' + escapeHtml(t('rxSafetyGateTitle')) + '</strong>' +
            '<p style="font-size:var(--text-sm);margin-top:0.2rem;">' + escapeHtml(t('rxSafetyGateBody')) + '</p>' +
          '</div>' +
        '</div>';
    }

    statusBox.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">' +
        '<strong>Scan #' + escapeHtml(String(scan.id || '').slice(0, 8)) + ' · ' + escapeHtml(formatDateShort(scan.created_at)) + '</strong>' +
        '<span class="badge ' + escapeHtml(statusBadgeClass(st)) + '">' + escapeHtml(humanScanStatus(st)) + '</span>' +
      '</div>' +
      tlHtml +
      noticeHtml;

    if ($('btn-rx-retake-from-status')) {
      $('btn-rx-retake-from-status').addEventListener('click', () => goToRxStep(4));
    }
    if ($('btn-rx-change-location')) {
      $('btn-rx-change-location').addEventListener('click', () => goToRxStep(3));
    }

    // STRICTLY gate approved results section!
    if (!isApproved) {
      approvedSec.classList.add('hidden');
      return;
    }

    renderApprovedScanResults(scan);
  }

  function renderApprovedScanResults(scan) {
    const approvedSec = $('rx-approved-results-section');
    const medsList = $('rx-approved-meds-list');
    const readBadge = $('rx-approved-readability-badge');
    const metaEl = $('rx-approved-meta');
    const altWrap = $('rx-alternatives-wrap');
    const altGrid = $('rx-alternatives-grid');
    if (!approvedSec || !medsList) return;

    approvedSec.classList.remove('hidden');

    const readObj = scan.readability || {};
    const readCount = Number(readObj.readCount ?? scan.read_count ?? 0);
    const totalCount = Number(readObj.totalCount ?? scan.total_count ?? 0);
    const readPct = readObj.readabilityPct !== undefined && readObj.readabilityPct !== null
      ? Math.round(Number(readObj.readabilityPct))
      : (scan.readability_pct !== undefined && scan.readability_pct !== null
        ? Math.round(Number(scan.readability_pct))
        : (totalCount > 0 ? Math.round((readCount / totalCount) * 100) : 0));
    const readLabel = readObj.readabilityLabel || scan.readabilityLabel || (totalCount > 0 ? (readCount + ' of ' + totalCount + ' = ' + readPct + '%') : '');
    if (readBadge) {
      readBadge.textContent = readLabel
        ? t('rxReadabilityLabel') + ': ' + readLabel
        : 'Pharmacist Verified';
    }
    if (metaEl) {
      metaEl.textContent =
        'Approved ' + formatDateShort(scan.approved_at || scan.confirmed_at || scan.created_at) +
        (scan.approved_by ? ' · By: ' + scan.approved_by : '');
    }

    const rawVerified =
      Array.isArray(scan.verifiedMedicines) && scan.verifiedMedicines.length
        ? scan.verifiedMedicines
        : Array.isArray(scan.pharmacist_medicines) && scan.pharmacist_medicines.length
          ? scan.pharmacist_medicines
          : Array.isArray(scan.extracted_medicines)
            ? scan.extracted_medicines
            : [];

    medsList.innerHTML = rawVerified.length
      ? rawVerified
          .map((m) => {
            const mStatus = String(m.status || 'confirmed').toLowerCase();
            const isUnread = mStatus === 'unreadable';
            const isOos = mStatus === 'out_of_stock';
            const name = m.name || m.brandName || m.brand_name || (isUnread ? 'Unreadable line' : 'Medicine');
            const salt = m.salt || m.chemicalSalt || m.chemical_salt || m.genericSalt || '';
            const strength = m.strength || '';
            const form = m.form || '';
            const dosage = m.dosage || m.dosageFrequency || '';
            const duration = m.duration || '';
            const sched = m.schedule_class || m.scheduleClass || '';
            return (
              '<div class="rx-approved-card' + (isUnread ? ' is-unreadable' : '') + '">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">' +
                  '<strong>' + escapeHtml(name) + (strength ? ' ' + escapeHtml(strength) : '') + '</strong>' +
                  '<div style="display:flex;gap:0.35rem;flex-wrap:wrap;">' +
                    (isUnread ? '<span class="rx-unreadable-badge">' + escapeHtml(t('rxUnreadableBadge')) + '</span>' : '') +
                    (isOos ? '<span class="badge stock-badge-out">Out of Stock</span>' : (!isUnread ? '<span class="badge stock-badge-in">Verified</span>' : '')) +
                    (sched && sched !== 'OTC' ? '<span class="schedule-badge">' + escapeHtml('Schedule ' + sched) + '</span>' : '') +
                  '</div>' +
                '</div>' +
                (salt ? '<div class="text-muted" style="font-size:var(--text-xs);">Salt: ' + escapeHtml(salt) + (form ? ' · Form: ' + escapeHtml(form) : '') + '</div>' : '') +
                ((dosage || duration)
                  ? '<div class="form-hint">' + escapeHtml([dosage ? 'Dosage: ' + dosage : '', duration ? 'Duration: ' + duration : ''].filter(Boolean).join(' · ')) + '</div>'
                  : '') +
                (m.substituteNote ? '<div class="form-hint">Pharmacist note: ' + escapeHtml(m.substituteNote) + '</div>' : '') +
              '</div>'
            );
          })
          .join('')
      : '<p class="text-muted">No verified medicine lines attached.</p>';

    // Strict cheaper in-stock same-salt, same-strength, same-form alternatives
    const alts = Array.isArray(scan.alternatives) ? scan.alternatives : [];
    if (altWrap && altGrid) {
      altWrap.classList.toggle('hidden', alts.length === 0);
      altGrid.innerHTML = alts
        .map((alt, idx) => {
          const altId = scan.id + ':' + idx;
          const acked = Boolean(pState.scanner.altAcks[altId]);
          const altPrice = Number(alt.store_price ?? alt.price ?? alt.janAushadhiRate ?? 0);
          const origPrice = Number(alt.original_price ?? alt.originalPrice ?? alt.brandedMrp ?? 0);
          const savings = origPrice > altPrice ? origPrice - altPrice : Number(alt.savings || 0);
          const altName = alt.medicine_name || alt.brand_name || alt.name || 'Generic Equivalent';
          const note = alt.doctorConsultNote || t('rxAltsConsultNote');
          return (
            '<div class="rx-alt-card">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;">' +
                '<strong>' + escapeHtml(altName) + '</strong>' +
                '<span class="badge badge-success">Pharmacist Approved</span>' +
              '</div>' +
              '<div class="text-muted" style="font-size:var(--text-xs);">' +
                escapeHtml([alt.salt_normalized || alt.salt, alt.strength_normalized || alt.strength, alt.form_normalized || alt.form].filter(Boolean).join(' · ')) +
              '</div>' +
              '<div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;">' +
                (origPrice > 0 ? '<span class="price-mrp">' + escapeHtml(formatMoney(origPrice)) + '</span>' : '') +
                '<span class="price-pmbjp">' + escapeHtml(formatMoney(altPrice)) + '</span>' +
                (savings > 0 ? '<span class="price-save">Save ' + escapeHtml(formatMoney(savings)) + '</span>' : '') +
                '<span class="badge stock-badge-in">In Stock</span>' +
              '</div>' +
              '<label class="rx-alt-ack-label">' +
                '<input type="checkbox" data-alt-ack="' + escapeHtml(altId) + '"' + (acked ? ' checked' : '') + '>' +
                '<span>' + escapeHtml(note) + '</span>' +
              '</label>' +
              '<button type="button" class="btn btn-primary btn-pill btn-sm" data-alt-add-idx="' + idx + '"' + (acked ? '' : ' disabled') + '>Add Substitute to COD Cart</button>' +
            '</div>'
          );
        })
        .join('');

      altGrid.querySelectorAll('[data-alt-ack]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const aid = cb.getAttribute('data-alt-ack');
          pState.scanner.altAcks[aid] = cb.checked;
          const idx = Number(aid.split(':').pop());
          const addBtn = altGrid.querySelector('[data-alt-add-idx="' + idx + '"]');
          if (addBtn) addBtn.disabled = !cb.checked;
        });
      });

      altGrid.querySelectorAll('[data-alt-add-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-alt-add-idx'));
          const alt = alts[idx];
          if (!alt) return;
          addMedicineToCart({
            catalogId: alt.catalogId || null,
            drugCode: alt.drug_code || alt.drugCode || undefined,
            name: alt.medicine_name || alt.brand_name || alt.name || 'Generic Equivalent',
            salt: alt.salt_normalized || alt.salt || '',
            unitPrice: Number(alt.store_price ?? alt.price ?? 20),
            rxRequired: alt.schedule_class && alt.schedule_class !== 'OTC',
            scheduleClass: alt.schedule_class || 'H',
            isSubstitute: true,
            pharmacistApproved: alt.pharmacistApproved !== false,
            doctorConsultAcknowledged: true
          }, false);
          pState.orders.selectedScanId = scan.id;
          if (scan.assigned_store_id) pState.orders.selectedStoreId = scan.assigned_store_id;
          renderOrdersRxLinkBox();
        });
      });
    }

    const orderBtn = $('btn-order-approved-rx');
    if (orderBtn) {
      orderBtn.onclick = () => {
        rawVerified
          .filter((m) => String(m.status || 'confirmed').toLowerCase() === 'confirmed')
          .forEach((m) => {
            addMedicineToCart({
              catalogId: m.catalogId || m.drug_code || null,
              name: m.name || m.brandName || m.brand_name || m.salt,
              salt: m.salt || m.chemicalSalt || '',
              unitPrice: Number(m.store_price ?? m.janAushadhiRate ?? 25),
              rxRequired: m.schedule_class && m.schedule_class !== 'OTC',
              scheduleClass: m.schedule_class || 'H'
            }, true);
          });
        pState.orders.selectedScanId = scan.id;
        if (scan.assigned_store_id) pState.orders.selectedStoreId = scan.assigned_store_id;
        renderOrdersRxLinkBox();
        navigateTo('orders');
        switchOrdersTab('medicine');
        showToast('Approved medicines added to your COD cart.', 'success');
      };
    }
  }

  /* ------------------------------------------------------------------------
   * 4. Notifications Bell & Panel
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
        const isApprovedNotif =
          (n.type === 'prescription_approved' || n.type === 'prescription_confirmed') &&
          n.metadata &&
          n.metadata.scanId;
        return (
          '<div class="notif-item' + unreadCls + '">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">' +
                '<strong>' + escapeHtml(n.title) + '</strong>' +
                (!n.is_read ? '<span class="badge badge-terracotta">' + escapeHtml(t('notifNewBadge')) + '</span>' : '') +
              '</div>' +
              '<p class="text-muted" style="font-size:var(--text-sm);margin-top:2px;">' + escapeHtml(n.message) + '</p>' +
              '<div class="form-hint">' + escapeHtml(formatDateShort(n.created_at)) + '</div>' +
              (isApprovedNotif
                ? '<div style="margin-top:0.45rem;"><button type="button" class="btn btn-terracotta btn-pill btn-sm" data-notif-open-scan="' + escapeHtml(n.metadata.scanId) + '">View Approved Rx</button></div>'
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

    listEl.querySelectorAll('[data-notif-open-scan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pState.scanner.selectedScanId = btn.getAttribute('data-notif-open-scan');
        navigateTo('scanner');
        goToRxStep(5);
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 5. Interactive Symptom Triage & Partner Doctor Consultation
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
          pState.triage.context[btn.getAttribute('data-triage-q')] = btn.getAttribute('data-triage-val');
          renderTriageState();
        });
      });
    }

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
        '<div class="card-muted" style="grid-column:1 / -1;font-size:var(--text-sm);">' +
          '<strong>' + escapeHtml(t('triageNoDoctors')) + '</strong>' +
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
          scanId: pState.scanner.selectedScanId || undefined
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
   * 6. Home Medicine Ordering (Rx-Gated) & Pathology Checkups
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
        drug_code: item.drugCode || item.drug_code || undefined,
        name: item.name,
        salt: item.salt || '',
        qty: 1,
        unitPrice: Number(item.unitPrice || 20),
        rxRequired: Boolean(item.rxRequired),
        scheduleClass: item.scheduleClass || '',
        isSubstitute: Boolean(item.isSubstitute),
        pharmacistApproved: Boolean(item.pharmacistApproved),
        doctorConsultAcknowledged: Boolean(item.doctorConsultAcknowledged)
      });
    }
    renderOrderCart();
    renderOrdersRxLinkBox();
    if (!silentToast) {
      showToast(item.name + ' ' + t('ordersAddedCartToast'), 'success');
    }
  }

  function renderOrdersRxLinkBox() {
    const box = $('orders-rx-link-box');
    const msg = $('orders-rx-gate-msg');
    const sel = $('orders-approved-scan-select');
    const subWrap = $('orders-sub-ack-wrap');
    if (!box || !msg || !sel) return;

    const approved = pState.scanner.myScans.filter((s) => isApprovedScanStatus(s.status));
    if (approved.length && !approved.some((s) => s.id === pState.orders.selectedScanId)) {
      pState.orders.selectedScanId = approved[0].id;
    }

    if (approved.length) {
      box.classList.remove('is-warning');
      msg.textContent = 'Linked Approved Rx: #' + String(pState.orders.selectedScanId || approved[0].id).slice(0, 8) + ' (eligible for Rx / Schedule H/H1/X checkout).';
      sel.classList.remove('hidden');
      sel.innerHTML = approved
        .map((s) => '<option value="' + escapeHtml(s.id) + '"' + (s.id === pState.orders.selectedScanId ? ' selected' : '') + '>#' + escapeHtml(String(s.id).slice(0, 8)) + ' — Approved ' + escapeHtml(formatDateShort(s.approved_at || s.confirmed_at || s.created_at)) + '</option>')
        .join('');
      sel.onchange = () => {
        pState.orders.selectedScanId = sel.value;
        renderOrdersRxLinkBox();
      };
    } else {
      box.classList.add('is-warning');
      msg.textContent = t('ordersRxGateNeedApproved');
      sel.classList.add('hidden');
    }

    const hasSub = pState.orders.cart.some((c) => c.isSubstitute);
    if (subWrap) subWrap.classList.toggle('hidden', !hasSub);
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
              (item.isSubstitute ? ' <span class="badge badge-warn">Substitute</span>' : '') +
              (item.rxRequired ? ' <span class="schedule-badge">Rx</span>' : '') +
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
        renderOrdersRxLinkBox();
      });
    });
    listEl.querySelectorAll('[data-cart-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pState.orders.cart[Number(btn.getAttribute('data-cart-inc'))].qty += 1;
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

    const hasSub = pState.orders.cart.some((c) => c.isSubstitute);
    const subAcked = $('orders-sub-ack-checkbox') ? $('orders-sub-ack-checkbox').checked : false;
    if (hasSub && !subAcked) {
      showToast(t('ordersSubAckWarn'), 'warn');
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
          scanId: pState.orders.selectedScanId || undefined,
          doctorConsultAcknowledged: hasSub ? subAcked : undefined,
          items: pState.orders.cart,
          deliveryAddress,
          pincode,
          paymentMethod: 'cod_order_request'
        }
      });
      pState.orders.cart = [];
      renderOrderCart();
      renderOrdersRxLinkBox();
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
   * 7. Pharmacist Store Desk (Account + Legacy Key, Inventory, Editor)
   * ------------------------------------------------------------------------ */
  function switchStoreAuthTab(tab) {
    pState.store.authTab = tab;
    if ($('store-login-tab-account')) {
      $('store-login-tab-account').classList.toggle('active', tab === 'account');
      $('store-login-tab-account').setAttribute('aria-selected', String(tab === 'account'));
    }
    if ($('store-login-tab-key')) {
      $('store-login-tab-key').classList.toggle('active', tab === 'key');
      $('store-login-tab-key').setAttribute('aria-selected', String(tab === 'key'));
    }
    if ($('store-account-login-form')) $('store-account-login-form').classList.toggle('hidden', tab !== 'account');
    if ($('store-login-form')) $('store-login-form').classList.toggle('hidden', tab !== 'key');
  }

  function switchStoreSubTab(subTab) {
    pState.store.subTab = subTab;
    if ($('store-subtab-queue')) {
      $('store-subtab-queue').classList.toggle('active', subTab === 'queue');
      $('store-subtab-queue').setAttribute('aria-selected', String(subTab === 'queue'));
    }
    if ($('store-subtab-inventory')) {
      $('store-subtab-inventory').classList.toggle('active', subTab === 'inventory');
      $('store-subtab-inventory').setAttribute('aria-selected', String(subTab === 'inventory'));
    }
    if ($('store-workspace-queue')) $('store-workspace-queue').classList.toggle('hidden', subTab !== 'queue');
    if ($('store-workspace-inventory')) $('store-workspace-inventory').classList.toggle('hidden', subTab !== 'inventory');
    if (subTab === 'inventory') loadStoreInventory();
  }

  async function checkStoreSession() {
    try {
      const res = await apiJson('/api/store?action=session', { method: 'GET' });
      pState.store.authenticated = Boolean(res.authenticated);
      pState.store.storeId = res.storeId || '';
    } catch (_) {
      pState.store.authenticated = false;
    }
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
      await Promise.all([loadStoreQueue(), loadStoreInventory()]);
    }
  }

  function renderStoreVisibility() {
    const authed = pState.store.authenticated;
    if ($('store-unlock-panel')) $('store-unlock-panel').classList.toggle('hidden', authed);
    if ($('store-desk-panel')) $('store-desk-panel').classList.toggle('hidden', !authed);
    if ($('btn-store-lock')) $('btn-store-lock').classList.toggle('hidden', !authed);
  }

  async function handleStoreAccountLogin(ev) {
    ev.preventDefault();
    const email = ($('store-email-input') ? $('store-email-input').value : '').trim().toLowerCase();
    const password = ($('store-password-input') ? $('store-password-input').value : '');
    if (!email || !password) {
      showToast('Enter pharmacist email and password.', 'warn');
      return;
    }
    try {
      const res = await apiJson('/api/store?action=login', {
        method: 'POST',
        body: { email, password }
      });
      pState.store.authenticated = Boolean(res.authenticated);
      pState.store.storeId = res.storeId || '';
      if ($('store-password-input')) $('store-password-input').value = '';
      renderStoreVisibility();
      await Promise.all([loadStoreQueue(), loadStoreInventory()]);
      showToast(t('storeUnlockedToast'), 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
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
      const res = await apiJson('/api/store?action=login', {
        method: 'POST',
        body: { accessKey, storeId: storeId || undefined }
      });
      pState.store.authenticated = Boolean(res.authenticated);
      pState.store.storeId = res.storeId || '';
      if ($('store-access-key-input')) $('store-access-key-input').value = '';
      renderStoreVisibility();
      await Promise.all([loadStoreQueue(), loadStoreInventory()]);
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
      const res = await apiJson('/api/store?action=queue', { method: 'GET' });
      pState.store.queue = Array.isArray(res.queue) ? res.queue : [];
      pState.store.awaitingApproval = Array.isArray(res.awaitingApproval) ? res.awaitingApproval : [];
      pState.store.confirmedHistory = Array.isArray(res.confirmedHistory) ? res.confirmedHistory : [];
      if (Array.isArray(res.stores)) pState.store.stores = res.stores;

      const allScans = [...pState.store.queue, ...pState.store.awaitingApproval, ...pState.store.confirmedHistory];
      if (!allScans.some((s) => s.id === pState.store.selectedScanId) && allScans.length) {
        selectStoreScan(allScans[0].id);
      } else {
        renderStoreDesk();
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadStoreInventory() {
    if (!pState.store.authenticated) return;
    try {
      const qs = pState.store.storeId ? '&storeId=' + encodeURIComponent(pState.store.storeId) : '';
      const res = await apiJson('/api/store?action=inventory' + qs, { method: 'GET' });
      pState.store.inventory = Array.isArray(res.inventory) ? res.inventory : [];
      renderStoreInventory();
    } catch (_) {
      pState.store.inventory = [];
      renderStoreInventory();
    }
  }

  function renderStoreInventory() {
    const box = $('store-inventory-list');
    if (!box) return;
    if (!pState.store.inventory.length) {
      box.innerHTML = '<p class="text-muted">' + escapeHtml(t('storeInventoryEmpty')) + '</p>';
      return;
    }

    box.innerHTML = pState.store.inventory
      .map((item, idx) => (
        '<div class="store-inventory-row" data-inv-idx="' + idx + '">' +
          '<div>' +
            '<strong>' + escapeHtml(item.medicine_name || item.brand_name || item.drug_code) + '</strong>' +
            '<div class="form-hint">' + escapeHtml([item.salt_normalized, item.strength_normalized, item.form_normalized, item.schedule_class].filter(Boolean).join(' · ')) + '</div>' +
          '</div>' +
          '<label class="admin-check-row" style="min-height:36px;">' +
            '<input type="checkbox" data-inv-instock="' + idx + '"' + (item.in_stock ? ' checked' : '') + '>' +
            '<span>In Stock</span>' +
          '</label>' +
          '<input type="number" min="0" class="form-input" data-inv-qty="' + idx + '" value="' + escapeHtml(item.stock_qty ?? 0) + '" aria-label="Stock quantity">' +
          '<input type="number" min="0" step="0.5" class="form-input" data-inv-price="' + idx + '" value="' + escapeHtml(item.store_price ?? item.mrp ?? 0) + '" aria-label="Store price">' +
          '<button type="button" class="btn btn-primary btn-pill btn-sm" data-inv-save="' + idx + '">' + escapeHtml(t('storeSaveInventoryBtn')) + '</button>' +
        '</div>'
      ))
      .join('');

    box.querySelectorAll('[data-inv-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-inv-save'));
        const item = pState.store.inventory[idx];
        if (!item) return;
        const inStockEl = box.querySelector('[data-inv-instock="' + idx + '"]');
        const qtyEl = box.querySelector('[data-inv-qty="' + idx + '"]');
        const priceEl = box.querySelector('[data-inv-price="' + idx + '"]');
        btn.disabled = true;
        try {
          await apiJson('/api/store?action=inventory', {
            method: 'POST',
            body: {
              id: item.id,
              store_id: item.store_id || pState.store.storeId || undefined,
              storeId: item.store_id || pState.store.storeId || undefined,
              drug_code: item.drug_code,
              in_stock: inStockEl ? inStockEl.checked : Boolean(item.in_stock),
              stock_qty: qtyEl ? Math.max(0, Number(qtyEl.value) || 0) : item.stock_qty,
              store_price: priceEl ? Math.max(0, Number(priceEl.value) || 0) : item.store_price
            }
          });
          showToast(t('storeInventorySavedToast'), 'success');
          await loadStoreInventory();
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function selectStoreScan(scanId) {
    pState.store.selectedScanId = scanId;
    pState.store.zoom = 1;
    pState.store.rotate = 0;
    const allScans = [...pState.store.queue, ...pState.store.awaitingApproval, ...pState.store.confirmedHistory];
    const scan = allScans.find((s) => s.id === scanId);
    if (scan) {
      const source =
        Array.isArray(scan.pharmacist_medicines) && scan.pharmacist_medicines.length
          ? scan.pharmacist_medicines
          : Array.isArray(scan.ai_raw_medicines) && scan.ai_raw_medicines.length
            ? scan.ai_raw_medicines
            : Array.isArray(scan.extracted_medicines)
              ? scan.extracted_medicines
              : [];
      pState.store.confirmRows = source.length
        ? source.map((m) => ({
            name: m.name || m.brandName || (m.catalogMatch && m.catalogMatch.brand_name) || '',
            salt: m.salt || m.genericSalt || (m.catalogMatch && m.catalogMatch.chemical_salt) || '',
            strength: m.strength || '',
            form: m.form || 'tablet',
            release_type: m.release_type || 'ir',
            dosage: m.dosage || m.dosageFrequency || '',
            duration: m.duration || '',
            schedule_class: m.schedule_class || 'H',
            status: String(m.status || 'confirmed').toLowerCase() === 'unreadable' ? 'unreadable' : (m.status || 'confirmed'),
            substituteApproved: Boolean(m.substituteApproved),
            substituteNote: m.substituteNote || m.doctorConsultNote || '',
            catalogId: (m.catalogMatch && m.catalogMatch.id) || m.catalogId || null
          }))
        : [{ name: '', salt: '', strength: '', form: 'tablet', release_type: 'ir', dosage: '', duration: '', schedule_class: 'H', status: 'confirmed', substituteApproved: false, substituteNote: '', catalogId: null }];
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
    const confirmed = pState.store.awaitingApproval.length + pState.store.confirmedHistory.length;
    const allScans = [...pState.store.queue, ...pState.store.awaitingApproval, ...pState.store.confirmedHistory];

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
          return '<button type="button" role="tab" class="pill-filter' + (active ? ' active' : '') + '" data-store-scan-id="' + escapeHtml(s.id) + '">' + escapeHtml((s.user_name || 'Rx') + ' · #' + s.id.slice(0, 8) + ' (' + humanScanStatus(s.status) + ')') + '</button>';
        })
        .join('');
      tabsEl.querySelectorAll('[data-store-scan-id]').forEach((btn) => {
        btn.addEventListener('click', () => selectStoreScan(btn.getAttribute('data-store-scan-id')));
      });
    }

    const active = allScans.find((s) => s.id === pState.store.selectedScanId);
    if (!active) return;

    if ($('store-viewer-title')) $('store-viewer-title').textContent = 'Rx #' + active.id.slice(0, 8);
    const badge = $('store-case-status-badge');
    if (badge) {
      badge.textContent = humanScanStatus(active.status);
      badge.className = 'badge ' + statusBadgeClass(active.status);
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
      const readTxt = active.readability && active.readability.readabilityLabel
        ? 'Readability: ' + active.readability.readabilityLabel
        : active.total_count
          ? 'Readability: ' + (active.read_count || 0) + ' of ' + active.total_count + ' = ' + Math.round(Number(active.readability_pct || 0)) + '%'
          : 'AI Confidence: ' + Math.round(Number(active.overall_confidence_pct || 0)) + '%';
      $('store-case-meta').textContent = (active.detected_condition || 'General') + ' · ' + readTxt;
    }

    const extEl = $('store-extracted-list');
    if (extEl) {
      const meds = Array.isArray(active.ai_raw_medicines) && active.ai_raw_medicines.length
        ? active.ai_raw_medicines
        : (Array.isArray(active.extracted_medicines) ? active.extracted_medicines : []);
      extEl.innerHTML = meds.length
        ? meds
            .map((m) => {
              const unread = String(m.status || '').toUpperCase() === 'UNREADABLE';
              const pct = Math.round(Number(m.confidencePct ?? m.confidence ?? 0));
              return (
                '<div class="rx-med-item">' +
                  '<div><strong>' + escapeHtml(m.name || m.brandName || m.rawText || 'Line') + '</strong>' +
                    (unread ? ' <span class="rx-unreadable-badge">UNREADABLE</span>' : '') +
                    '<div class="form-hint">' + escapeHtml([m.salt || m.genericSalt, m.strength, m.form, m.dosage || m.dosageFrequency].filter(Boolean).join(' · ')) + '</div>' +
                  '</div>' +
                  '<span class="conf-pct-pill ' + (pct >= 85 ? 'high' : pct >= 65 ? 'medium' : 'low') + '">' + escapeHtml(pct) + '%</span>' +
                '</div>'
              );
            })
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
        '<div class="store-med-editor-card">' +
          '<div class="store-med-editor-grid">' +
            '<input type="text" class="form-input" data-cm-field="name" data-cm-idx="' + idx + '" value="' + escapeHtml(row.name) + '" placeholder="Medicine name">' +
            '<input type="text" class="form-input" data-cm-field="salt" data-cm-idx="' + idx + '" value="' + escapeHtml(row.salt) + '" placeholder="Active salt">' +
          '</div>' +
          '<div class="store-med-editor-grid-3">' +
            '<input type="text" class="form-input" data-cm-field="strength" data-cm-idx="' + idx + '" value="' + escapeHtml(row.strength) + '" placeholder="Strength (e.g. 500mg)">' +
            '<input type="text" class="form-input" data-cm-field="form" data-cm-idx="' + idx + '" value="' + escapeHtml(row.form) + '" placeholder="Form (tablet)">' +
            '<select class="form-select" data-cm-field="status" data-cm-idx="' + idx + '" aria-label="Verification status">' +
              '<option value="confirmed"' + (row.status === 'confirmed' ? ' selected' : '') + '>confirmed</option>' +
              '<option value="unreadable"' + (row.status === 'unreadable' ? ' selected' : '') + '>unreadable</option>' +
              '<option value="out_of_stock"' + (row.status === 'out_of_stock' ? ' selected' : '') + '>out_of_stock</option>' +
            '</select>' +
          '</div>' +
          '<div class="store-med-editor-grid">' +
            '<input type="text" class="form-input" data-cm-field="dosage" data-cm-idx="' + idx + '" value="' + escapeHtml(row.dosage) + '" placeholder="Dosage (e.g. 1-0-1)">' +
            '<input type="text" class="form-input" data-cm-field="duration" data-cm-idx="' + idx + '" value="' + escapeHtml(row.duration) + '" placeholder="Duration (e.g. 5 days)">' +
          '</div>' +
          '<div class="store-med-editor-footer">' +
            '<label class="admin-check-row" style="min-height:32px;font-size:var(--text-xs);">' +
              '<input type="checkbox" data-cm-sub-ok="' + idx + '"' + (row.substituteApproved ? ' checked' : '') + '>' +
              '<span>Substitute approved</span>' +
            '</label>' +
            '<input type="text" class="form-input" style="max-width:260px;" data-cm-field="substituteNote" data-cm-idx="' + idx + '" value="' + escapeHtml(row.substituteNote) + '" placeholder="Substitute / doctor consult note">' +
            '<button type="button" class="btn btn-outline btn-sm" data-cm-del="' + idx + '">Remove</button>' +
          '</div>' +
        '</div>'
      ))
      .join('');

    box.querySelectorAll('[data-cm-field]').forEach((el) => {
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        const idx = Number(el.getAttribute('data-cm-idx'));
        const field = el.getAttribute('data-cm-field');
        if (pState.store.confirmRows[idx]) pState.store.confirmRows[idx][field] = el.value;
      });
    });
    box.querySelectorAll('[data-cm-sub-ok]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.getAttribute('data-cm-sub-ok'));
        if (pState.store.confirmRows[idx]) pState.store.confirmRows[idx].substituteApproved = cb.checked;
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
        name: String(r.name || '').trim(),
        brandName: String(r.name || '').trim(),
        salt: String(r.salt || '').trim(),
        chemicalSalt: String(r.salt || '').trim(),
        strength: String(r.strength || '').trim(),
        form: String(r.form || '').trim(),
        release_type: r.release_type || 'ir',
        dosage: String(r.dosage || '').trim(),
        duration: String(r.duration || '').trim(),
        schedule_class: r.schedule_class || 'H',
        status: r.status || 'confirmed',
        substituteApproved: Boolean(r.substituteApproved),
        doctorConsultNote: String(r.substituteNote || '').trim() || undefined,
        notes: String(r.substituteNote || '').trim(),
        catalogId: r.catalogId || undefined
      }))
      .filter((r) => r.name || r.salt || r.status === 'unreadable');

    if (!confirmedMedicines.length) {
      showToast(t('storeNeedConfirmMed'), 'warn');
      return;
    }

    const confirmedBy = ($('store-confirmed-by') ? $('store-confirmed-by').value : '').trim();
    const notes = ($('store-confirm-notes') ? $('store-confirm-notes').value : '').trim();
    const btn = $('btn-store-confirm-submit');
    if (btn) btn.disabled = true;

    try {
      await apiJson('/api/store?action=confirm', {
        method: 'POST',
        body: {
          scanId,
          storeId: pState.store.storeId || undefined,
          confirmedMedicines,
          pharmacistMedicines: confirmedMedicines,
          confirmedBy: confirmedBy || undefined,
          notes
        }
      });
      showToast('Sent to Admin for final approval. Nothing sent to patient yet.', 'success');
      await loadStoreQueue();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleStoreRequestRetake() {
    const scanId = pState.store.selectedScanId;
    if (!scanId) return;
    const notes = ($('store-confirm-notes') ? $('store-confirm-notes').value : '').trim() || 'Image too blurry for safe dispensing verification.';
    try {
      await apiJson('/api/store?action=confirm', {
        method: 'POST',
        body: { scanId, requestRetake: true, reason: notes }
      });
      showToast('Blurry retake request sent to Admin.', 'info');
      await loadStoreQueue();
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

    // DPDP privacy controls
    if ($('btn-dpdp-export')) $('btn-dpdp-export').addEventListener('click', handleDpdpExport);
    if ($('btn-dpdp-withdraw-all')) $('btn-dpdp-withdraw-all').addEventListener('click', () => handleWithdrawConsent(null));
    if ($('btn-dpdp-erase-open')) $('btn-dpdp-erase-open').addEventListener('click', openEraseModal);
    if ($('btn-close-dpdp-erase')) $('btn-close-dpdp-erase').addEventListener('click', closeEraseModal);
    if ($('btn-dpdp-erase-cancel')) $('btn-dpdp-erase-cancel').addEventListener('click', closeEraseModal);
    if ($('dpdp-erase-input')) {
      $('dpdp-erase-input').addEventListener('input', (ev) => {
        const ok = String(ev.target.value || '').trim().toUpperCase() === 'DELETE MY DATA';
        if ($('btn-dpdp-erase-confirm')) $('btn-dpdp-erase-confirm').disabled = !ok;
      });
    }
    if ($('btn-dpdp-erase-confirm')) $('btn-dpdp-erase-confirm').addEventListener('click', handleConfirmErase);

    // 5-Step Scanner events
    document.querySelectorAll('[data-rx-step-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = Number(btn.getAttribute('data-rx-step-btn'));
        if (step >= 2 && !state.user) {
          showToast(t('rxStepLoginTitle'), 'warn');
          openAuthModal();
          goToRxStep(1);
          return;
        }
        if ((step === 3 || step === 4) && !pState.privacy.allRequiredGranted) {
          showToast(t('rxConsentRequiredErr'), 'warn');
          goToRxStep(2);
          return;
        }
        const pinVal = ($('rx-pincode-input') ? $('rx-pincode-input').value : pState.scanner.pincode || '').replace(/\D/g, '').slice(0, 6);
        const hasLoc = (pState.scanner.lat !== null && pState.scanner.lng !== null) || /^\d{6}$/.test(pinVal);
        if (step === 4 && !hasLoc) {
          showToast('Please capture browser GPS or enter a valid 6-digit pincode.', 'warn');
          goToRxStep(3);
          return;
        }
        goToRxStep(step);
      });
    });
    if ($('btn-rx-next-consent')) $('btn-rx-next-consent').addEventListener('click', () => goToRxStep(2));
    if ($('btn-save-rx-consent')) $('btn-save-rx-consent').addEventListener('click', handleSaveRxConsent);
    if ($('btn-rx-use-gps')) $('btn-rx-use-gps').addEventListener('click', handleRxUseGps);
    if ($('rx-pincode-input')) {
      $('rx-pincode-input').addEventListener('input', (ev) => {
        const cleanPin = String(ev.target.value || '').replace(/\D/g, '').slice(0, 6);
        if (ev.target.value !== cleanPin) ev.target.value = cleanPin;
        if (cleanPin !== pState.scanner.pincode) {
          // Clear stale GPS coords when user explicitly types a different pincode
          pState.scanner.lat = null;
          pState.scanner.lng = null;
        }
        pState.scanner.pincode = cleanPin;
        renderScannerStepUI();
      });
    }
    if ($('btn-rx-continue-photo')) $('btn-rx-continue-photo').addEventListener('click', handleRxContinuePhoto);
    if ($('btn-load-fixture-clear')) {
      $('btn-load-fixture-clear').addEventListener('click', () => loadSyntheticFixture('synthetic-rx-clear.png', 'Synthetic Clear Fixture'));
    }
    if ($('btn-load-fixture-blurry')) {
      $('btn-load-fixture-blurry').addEventListener('click', () => loadSyntheticFixture('synthetic-rx-blurry.png', 'Synthetic Blurry Fixture'));
    }
    if ($('btn-rx-retake')) {
      $('btn-rx-retake').addEventListener('click', () => {
        state.uploadedFile = null;
        resetBlurPanel();
        if ($('rx-file-input')) {
          $('rx-file-input').value = '';
          $('rx-file-input').click();
        }
      });
    }
    if ($('btn-reset-scan')) $('btn-reset-scan').addEventListener('click', resetBlurPanel);
    if ($('btn-rx-refresh-scans')) $('btn-rx-refresh-scans').addEventListener('click', loadPatientScans);
    if ($('btn-submit-for-store')) $('btn-submit-for-store').addEventListener('click', handleSubmitScanForStore);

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
        if ($('triage-symptom-input')) $('triage-symptom-input').value = '';
        submitTriageTurn(btn.getAttribute('data-triage-quick'));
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

    // Orders & pathology
    document.querySelectorAll('[data-orders-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchOrdersTab(btn.getAttribute('data-orders-tab')));
    });
    if ($('btn-find-partners')) $('btn-find-partners').addEventListener('click', loadNearestPartners);
    if ($('orders-med-form')) $('orders-med-form').addEventListener('submit', handlePlaceMedicineOrder);
    if ($('orders-lab-form')) $('orders-lab-form').addEventListener('submit', handleBookPathologyOrder);
    if ($('btn-refresh-orders')) $('btn-refresh-orders').addEventListener('click', loadOrderHistory);

    // Store confirmation desk
    if ($('store-login-tab-account')) $('store-login-tab-account').addEventListener('click', () => switchStoreAuthTab('account'));
    if ($('store-login-tab-key')) $('store-login-tab-key').addEventListener('click', () => switchStoreAuthTab('key'));
    if ($('store-subtab-queue')) $('store-subtab-queue').addEventListener('click', () => switchStoreSubTab('queue'));
    if ($('store-subtab-inventory')) $('store-subtab-inventory').addEventListener('click', () => switchStoreSubTab('inventory'));
    if ($('store-account-login-form')) $('store-account-login-form').addEventListener('submit', handleStoreAccountLogin);
    if ($('store-login-form')) $('store-login-form').addEventListener('submit', handleStoreLogin);
    if ($('btn-store-lock')) $('btn-store-lock').addEventListener('click', handleStoreLock);
    if ($('btn-store-refresh-queue')) {
      $('btn-store-refresh-queue').addEventListener('click', () => Promise.all([loadStoreQueue(), loadStoreInventory()]));
    }
    if ($('btn-store-refresh-inventory')) $('btn-store-refresh-inventory').addEventListener('click', loadStoreInventory);
    if ($('btn-store-add-med')) {
      $('btn-store-add-med').addEventListener('click', () => {
        pState.store.confirmRows.push({ name: '', salt: '', strength: '', form: 'tablet', dosage: '', duration: '', status: 'confirmed', substituteApproved: false, substituteNote: '', catalogId: null });
        renderStoreConfirmRows();
      });
    }
    if ($('store-confirm-form')) $('store-confirm-form').addEventListener('submit', handleStoreConfirmSubmit);
    if ($('btn-store-request-retake')) $('btn-store-request-retake').addEventListener('click', handleStoreRequestRetake);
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
  }

  function initDates() {
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if ($('triage-consult-date') && !$('triage-consult-date').value) $('triage-consult-date').value = today;
    if ($('orders-lab-date') && !$('orders-lab-date').value) $('orders-lab-date').value = tomorrow;
  }

  window.ArogyaMitraPlatform = {
    init() {
      if (platformInitialized) return;
      platformInitialized = true;
      bindPlatformEvents();
      initDates();
      hydrateSession();
      loadPartnerDoctors();
      loadNearestPartners();
      renderOrderCart();
      renderOrdersRxLinkBox();
    },
    onRouteChange(route) {
      if (route === 'home') loadNotifications();
      if (route === 'about') {
        loadPrivacyStatus();
        if (state.user) loadUserConsents();
      }
      if (route === 'scanner') {
        loadPrivacyStatus();
        if (state.user) {
          loadUserConsents();
          loadPatientScans();
        }
        renderScannerStepUI();
      }
      if (route === 'triage') {
        loadPartnerDoctors();
        loadConsultations();
      }
      if (route === 'orders') {
        loadNearestPartners();
        loadOrderHistory();
        if (state.user) loadPatientScans();
        renderOrdersRxLinkBox();
      }
      if (route === 'store-confirm') checkStoreSession();
    },
    onLanguageChange() {
      renderNotifications();
      renderDpdpControls();
      renderRxConsentGate();
      renderScannerStepUI();
      renderPatientScans();
      renderTriageState();
      renderMyConsultations();
      renderPartnersForOrders();
      renderOrderCart();
      renderOrdersRxLinkBox();
      renderOrderHistory();
      if (pState.store.authenticated) {
        renderStoreDesk();
        renderStoreInventory();
      }
    },
    addMedicineToCart,
    runClientBlurCheck,
    handleScannerSubmit: handleSubmitScanForStore
  };

  // Fix deferred script boot race: if app.js already ran init() before platform.js
  // executed (document.readyState !== 'loading'), initialize idempotently and run
  // the route hook for direct deep-links (/#scanner, /#about, /#store-confirm, /#orders).
  if (document.readyState !== 'loading') {
    window.ArogyaMitraPlatform.init();
    if (App.state && App.state.route) {
      window.ArogyaMitraPlatform.onRouteChange(App.state.route);
    }
  }
})();
