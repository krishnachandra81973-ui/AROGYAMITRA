(function () {
  'use strict';

  const DATA = window.AROGYA_DATA || {};
  const I18N = window.AROGYA_I18N || {};

  const STORAGE_KEYS = {
    lang: 'arogyamitra_lang_v2',
    theme: 'arogyamitra_theme',
    user: 'arogyamitra_user'
  };

  const VALID_ROUTES = ['landing', 'home', 'scanner', 'pharmacist', 'catalog', 'work', 'roadmap', 'about'];
  const MORE_ROUTES = new Set(['work', 'roadmap', 'about']);
  const ALLOWED_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
  const MAX_CHAT_LENGTH = 1500;
  const MAX_CHAT_HISTORY = 10;

  const EMERGENCY_TERMS = [
    'chest pain', 'chest tightness', 'pressure in chest', 'heart attack',
    'breathing difficulty', 'difficulty breathing', 'trouble breathing',
    'cannot breathe', "can't breathe", 'shortness of breath', 'unconscious',
    'passed out', 'severe bleeding', 'heavy bleeding', 'stroke', 'paralysis',
    'seizure', 'anaphylaxis', 'throat swelling', 'poison', 'overdose',
    'सीने में दर्द', 'छाती में दर्द', 'दिल का दौरा', 'सांस नहीं', 'साँस नहीं',
    'सांस लेने में तकलीफ', 'सांस फूल', 'दम घुट', 'बेहोश', 'खून बह रहा',
    'रक्तस्राव', 'लकवा', 'स्ट्रोक', 'दौरा', 'जहर', 'ज़हर', 'ओवरडोज',
    'sine me dard', 'seene me dard', 'sans nahi', 'saans nahi', 'behosh'
  ];

  const SELF_HARM_TERMS = [
    'suicide', 'suicidal', 'self-harm', 'self harm', 'kill myself',
    'end my life', 'want to die', 'आत्महत्या', 'खुदकुशी', 'खुद को नुकसान', 'मरने का मन'
  ];

  const HERO_SHOWCASE_META = {
    23: { image: 'assets/demo-rx-1.svg', conf: 96, tabLabel: 'Januvia 100' },
    14: { image: 'assets/demo-rx-2.svg', conf: 94, tabLabel: 'Telma-H' },
    25: { image: 'assets/demo-rx-4.svg', conf: 92, tabLabel: 'Rosuvas 10' },
    26: { image: 'assets/demo-rx-3.svg', conf: 78, tabLabel: 'Augmentin' }
  };
  const TICKER_MEDICINE_IDS = [23, 22, 14, 25, 26, 8, 11, 31, 40, 19];

  const state = {
    lang: 'en',
    theme: 'light',
    user: null,
    route: 'landing',
    authMode: 'login',
    heroShowcaseIdx: 0,
    scrollyActiveIdx: 0,
    selectedCategory: 'all',
    catalogQuery: '',
    selectedSampleId: null,
    uploadedFile: null, // { dataUrl, mimeType, name, size }
    currentScanResult: null, // { source: 'demo'|'live', sampleId?, title, meta, warning, items, totals, hasMissingPrices }
    scanLoading: false,
    pharmacistCaseId: null,
    pharmacistCasesState: {},
    pharmaZoom: 1,
    pharmaRotate: 0,
    chatMessages: [], // { role: 'user'|'model', text, redFlag?, redFlagNotice?, isError?, isGreeting? }
    chatMode: 'checking', // 'checking'|'live'|'demo'
    chatLoading: false,
    lastFocusEl: null,
    speechActive: false
  };

  /* ------------------------------------------------------------------------
   * Helpers
   * ------------------------------------------------------------------------ */
  function t(key, vars) {
    if (typeof I18N.t === 'function') {
      return I18N.t(key, state.lang, vars);
    }
    return key;
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(num) {
    const val = Number(num);
    if (!Number.isFinite(val)) return '—';
    return '₹' + val.toFixed(2);
  }

  function formatSafeChatText(raw) {
    const safe = escapeHtml(raw);
    return safe
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
  }

  function getCategoryLabel(catId, short) {
    const cats = DATA.CATEGORIES || [];
    const found = cats.find((c) => c.id === catId);
    if (!found) return catId || '';
    if (short) return state.lang === 'en' ? (found.short_en || found.label_en) : (found.short_hi || found.label_hi);
    return state.lang === 'en' ? found.label_en : found.label_hi;
  }

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch (_) {
      /* ignore quota/private mode */
    }
  }

  function safeStorageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (_) {
      /* ignore */
    }
  }

  function $(id) {
    return document.getElementById(id);
  }

  function detectLocalRedFlag(text) {
    const norm = String(text || '').toLowerCase();
    const selfHarm = SELF_HARM_TERMS.some((term) => norm.includes(term));
    const emergency = EMERGENCY_TERMS.some((term) => norm.includes(term));
    return { redFlag: selfHarm || emergency, selfHarm };
  }

  function buildLocalRedFlagNotice(selfHarm) {
    if (state.lang === 'en') {
      const base = t('chatRedFlagBanner');
      return selfHarm ? base + ' Tele-MANAS (free, 24x7): 14416.' : base;
    }
    const baseHi = t('chatRedFlagBanner');
    return selfHarm ? baseHi + ' मानसिक सहायता (Tele-MANAS 24x7): 14416।' : baseHi;
  }

  function showToast(message, type) {
    const container = $('toast-container');
    if (!container) return;
    const kind = type || 'info';
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + kind;
    toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');

    const msgSpan = document.createElement('span');
    msgSpan.className = 'toast-message';
    msgSpan.textContent = String(message || '');

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', t('closeModalAria'));
    closeBtn.innerHTML = '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-x"/></svg>';
    closeBtn.addEventListener('click', () => toast.remove());

    toast.appendChild(msgSpan);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    window.setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 4500);
  }

  /* ------------------------------------------------------------------------
   * Theme & Language
   * ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    safeStorageSet(STORAGE_KEYS.theme, state.theme);

    const iconHref = state.theme === 'dark' ? '#i-sun' : '#i-moon';
    const mainIcon = $('theme-icon-use');
    const drawerIcon = $('drawer-theme-icon-use');
    if (mainIcon) mainIcon.setAttribute('href', iconHref);
    if (drawerIcon) drawerIcon.setAttribute('href', iconHref);

    const toggleBtn = $('btn-theme-toggle');
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', String(state.theme === 'dark'));

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', state.theme === 'dark' ? '#071316' : '#0D5D6C');
  }

  function applyLanguage(lang) {
    const nextLang = lang === 'en' ? 'en' : 'hi';
    state.lang = nextLang;
    if (typeof I18N.applyTranslations === 'function') {
      I18N.applyTranslations(nextLang);
    } else {
      document.documentElement.setAttribute('lang', nextLang);
      safeStorageSet(STORAGE_KEYS.lang, nextLang);
    }

    document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
      const active = btn.getAttribute('data-lang') === nextLang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('[data-brand-wordmark="true"]').forEach((el) => {
      el.innerHTML = nextLang === 'hi'
        ? '<span class="brand-arogya">आरोग्य</span><span class="brand-mitra">मित्र</span><span class="brand-ai">AI</span>'
        : '<span class="brand-arogya">Arogya</span><span class="brand-mitra">Mitra</span><span class="brand-ai">AI</span>';
    });

    renderAuthUI();
    renderLandingDynamic();
    renderScannerSamples();
    updateScannerStatusUI();
    if (state.currentScanResult) {
      if (state.currentScanResult.source === 'demo' && state.currentScanResult.sampleId) {
        buildAndRenderDemoSampleResult(state.currentScanResult.sampleId, true);
      } else {
        renderScanResultsTable(state.currentScanResult);
      }
    }
    renderPharmacistDesk();
    renderCatalogPills();
    renderCatalogTable();
    renderRoadmap();
    syncChatLanguage();
    updateAuthModalTexts();
  }

  /* ------------------------------------------------------------------------
   * Routing
   * ------------------------------------------------------------------------ */
  function resolveRouteFromHash() {
    const raw = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
    if (raw === 'privacy' || raw === 'terms') {
      return { route: 'about', scrollTarget: raw };
    }
    if (VALID_ROUTES.includes(raw)) {
      return { route: raw, scrollTarget: null };
    }
    return { route: 'landing', scrollTarget: null };
  }

  function navigateTo(route, updateHash) {
    const target = VALID_ROUTES.includes(route) ? route : 'landing';
    state.route = target;

    document.querySelectorAll('.portal-page').forEach((sec) => {
      sec.classList.toggle('active', sec.id === 'page-' + target);
    });

    document.querySelectorAll('.nav-link[data-route]').forEach((link) => {
      const active = link.getAttribute('data-route') === target;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    document.querySelectorAll('.nav-more-item[data-route]').forEach((link) => {
      const active = link.getAttribute('data-route') === target;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    const moreBtn = $('nav-more-btn');
    if (moreBtn) moreBtn.classList.toggle('active', MORE_ROUTES.has(target));

    document.querySelectorAll('.mobile-drawer-link[data-route]').forEach((link) => {
      const active = link.getAttribute('data-route') === target;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    document.querySelectorAll('.bottom-nav-item[data-route]').forEach((link) => {
      const active = link.getAttribute('data-route') === target;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    closeNavMore();
    closeMobileDrawer(false);

    if (updateHash !== false && window.location.hash !== '#' + target) {
      window.location.hash = '#' + target;
    }

    if (target !== 'scanner') stopSpeech();
    window.scrollTo({ top: 0, behavior: 'auto' });
    refreshRevealsForActivePage();
  }

  /* ------------------------------------------------------------------------
   * 2D Scroll Motion Engine (progress bar, orb parallax, IntersectionObserver)
   * ------------------------------------------------------------------------ */
  let revealObserver = null;
  let scrollRafId = 0;

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function updateScrollMetrics() {
    scrollRafId = 0;
    const root = document.documentElement;
    const scrollTop = window.scrollY || window.pageYOffset || 0;
    const maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
    root.style.setProperty('--scroll-progress', progress.toFixed(4));
    const clampedY = Math.min(600, Math.max(0, scrollTop));
    root.style.setProperty('--scroll-y', clampedY.toFixed(1));
  }

  function requestScrollUpdate() {
    if (!scrollRafId) {
      scrollRafId = window.requestAnimationFrame(updateScrollMetrics);
    }
  }

  function revealElement(el) {
    if (el) el.classList.add('is-revealed');
  }

  function refreshRevealsForActivePage() {
    const activePage = document.querySelector('.portal-page.active');
    if (!activePage) return;
    const nodes = activePage.querySelectorAll('[data-reveal]');
    if (!nodes.length) return;

    if (!revealObserver || prefersReducedMotion()) {
      nodes.forEach(revealElement);
      requestScrollUpdate();
      return;
    }

    const vh = window.innerHeight || 800;
    nodes.forEach((el) => {
      if (el.classList.contains('is-revealed')) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.96 && rect.bottom > 0) {
        revealElement(el);
      } else {
        revealObserver.observe(el);
      }
    });
    requestScrollUpdate();
  }

  function initScrollTransitions() {
    document.documentElement.classList.add('js-reveal');
    window.addEventListener('scroll', requestScrollUpdate, { passive: true });
    window.addEventListener('resize', requestScrollUpdate, { passive: true });

    const allNodes = document.querySelectorAll('[data-reveal]');
    if (prefersReducedMotion() || typeof window.IntersectionObserver !== 'function') {
      allNodes.forEach(revealElement);
      updateScrollMetrics();
      return;
    }

    revealObserver = new window.IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealElement(entry.target);
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' });

    allNodes.forEach((el) => revealObserver.observe(el));
    updateScrollMetrics();
    refreshRevealsForActivePage();
  }

  /* ------------------------------------------------------------------------
   * Overlays, Drawers, Dropdown & Scroll Lock
   * ------------------------------------------------------------------------ */
  function syncBodyScrollLock() {
    const anyOpen = Boolean(
      ($('auth-modal') && $('auth-modal').classList.contains('active')) ||
      ($('global-search-modal') && $('global-search-modal').classList.contains('active')) ||
      ($('mobile-drawer') && $('mobile-drawer').classList.contains('open')) ||
      ($('chat-drawer') && $('chat-drawer').classList.contains('open'))
    );
    document.body.classList.toggle('no-scroll', anyOpen);
  }

  function rememberFocus() {
    state.lastFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  function restoreFocus() {
    if (state.lastFocusEl && typeof state.lastFocusEl.focus === 'function' && document.contains(state.lastFocusEl)) {
      state.lastFocusEl.focus();
    }
    state.lastFocusEl = null;
  }

  function openNavMore() {
    const menu = $('nav-more-menu');
    const btn = $('nav-more-btn');
    if (!menu || !btn) return;
    menu.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
  }

  function closeNavMore() {
    const menu = $('nav-more-menu');
    const btn = $('nav-more-btn');
    if (!menu || !btn) return;
    menu.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  }

  function openMobileDrawer() {
    closeNavMore();
    closeChatDrawer(false);
    rememberFocus();
    const drawer = $('mobile-drawer');
    const overlay = $('mobile-drawer-overlay');
    const btn = $('btn-hamburger');
    if (drawer) {
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
    }
    if (overlay) {
      overlay.classList.add('open');
      overlay.setAttribute('aria-hidden', 'false');
    }
    if (btn) btn.setAttribute('aria-expanded', 'true');
    syncBodyScrollLock();
    const closeBtn = $('btn-close-drawer');
    if (closeBtn) closeBtn.focus();
  }

  function closeMobileDrawer(shouldRestoreFocus) {
    const drawer = $('mobile-drawer');
    const overlay = $('mobile-drawer-overlay');
    const btn = $('btn-hamburger');
    const wasOpen = Boolean(drawer && drawer.classList.contains('open'));
    if (drawer) {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
    }
    if (overlay) {
      overlay.classList.remove('open');
      overlay.setAttribute('aria-hidden', 'true');
    }
    if (btn) btn.setAttribute('aria-expanded', 'false');
    syncBodyScrollLock();
    if (wasOpen && shouldRestoreFocus !== false) restoreFocus();
  }

  function openAuthModal(mode) {
    closeMobileDrawer(false);
    closeNavMore();
    closeSearchModal(false);
    rememberFocus();
    setAuthMode(mode === 'register' ? 'register' : 'login');
    clearAuthErrors();
    const modal = $('auth-modal');
    if (modal) {
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
    }
    syncBodyScrollLock();
    const focusEl = mode === 'register' ? $('auth-full-name') : $('auth-identifier');
    if (focusEl) window.setTimeout(() => focusEl.focus(), 40);
  }

  function closeAuthModal(shouldRestoreFocus) {
    const modal = $('auth-modal');
    const wasOpen = Boolean(modal && modal.classList.contains('active'));
    if (modal) {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
    }
    syncBodyScrollLock();
    if (wasOpen && shouldRestoreFocus !== false) restoreFocus();
  }

  function openSearchModal() {
    closeMobileDrawer(false);
    closeNavMore();
    closeAuthModal(false);
    rememberFocus();
    const modal = $('global-search-modal');
    if (modal) {
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
    }
    syncBodyScrollLock();
    renderGlobalSearchResults($('global-search-input') ? $('global-search-input').value : '');
    const input = $('global-search-input');
    if (input) window.setTimeout(() => input.focus(), 40);
  }

  function closeSearchModal(shouldRestoreFocus) {
    const modal = $('global-search-modal');
    const wasOpen = Boolean(modal && modal.classList.contains('active'));
    if (modal) {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
    }
    syncBodyScrollLock();
    if (wasOpen && shouldRestoreFocus !== false) restoreFocus();
  }

  function openChatDrawer(prefillQuery) {
    closeMobileDrawer(false);
    closeNavMore();
    closeAuthModal(false);
    closeSearchModal(false);
    rememberFocus();
    const drawer = $('chat-drawer');
    const overlay = $('chat-drawer-overlay');
    if (drawer) {
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
    }
    if (overlay) {
      overlay.classList.add('open');
      overlay.setAttribute('aria-hidden', 'false');
    }
    syncBodyScrollLock();
    const input = $('chat-input');
    if (typeof prefillQuery === 'string' && prefillQuery.trim() && input) {
      input.value = prefillQuery.trim();
    }
    if (input) window.setTimeout(() => input.focus(), 40);
  }

  function closeChatDrawer(shouldRestoreFocus) {
    const drawer = $('chat-drawer');
    const overlay = $('chat-drawer-overlay');
    const wasOpen = Boolean(drawer && drawer.classList.contains('open'));
    if (drawer) {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
    }
    if (overlay) {
      overlay.classList.remove('open');
      overlay.setAttribute('aria-hidden', 'true');
    }
    syncBodyScrollLock();
    if (wasOpen && shouldRestoreFocus !== false) restoreFocus();
  }

  function closeAllOverlays() {
    closeNavMore();
    closeMobileDrawer(true);
    closeAuthModal(true);
    closeSearchModal(true);
    closeChatDrawer(true);
  }

  /* ------------------------------------------------------------------------
   * Auth (Local Demo Profile — DPDP consent required on Register)
   * ------------------------------------------------------------------------ */
  function loadSavedUser() {
    const raw = safeStorageGet(STORAGE_KEYS.user);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.name === 'string' && parsed.name.trim().length >= 2) {
        return {
          name: parsed.name.trim().slice(0, 60),
          city: typeof parsed.city === 'string' ? parsed.city.trim().slice(0, 60) : '',
          mode: 'demo'
        };
      }
    } catch (_) {
      /* ignore corrupt storage */
    }
    return null;
  }

  function updateAuthModalTexts() {
    const isReg = state.authMode === 'register';
    const title = $('auth-modal-title');
    const submit = $('auth-submit-btn');
    if (title) title.textContent = isReg ? t('authTitleRegister') : t('authTitleLogin');
    if (submit) submit.textContent = isReg ? t('btnSubmitRegister') : t('btnSubmitLogin');
  }

  function setAuthMode(mode) {
    state.authMode = mode === 'register' ? 'register' : 'login';
    const isReg = state.authMode === 'register';
    const loginTab = $('auth-tab-login');
    const regTab = $('auth-tab-register');
    const loginFields = $('auth-login-fields');
    const regFields = $('auth-register-fields');

    if (loginTab) {
      loginTab.classList.toggle('active', !isReg);
      loginTab.setAttribute('aria-selected', String(!isReg));
    }
    if (regTab) {
      regTab.classList.toggle('active', isReg);
      regTab.setAttribute('aria-selected', String(isReg));
    }
    if (loginFields) loginFields.classList.toggle('hidden', isReg);
    if (regFields) regFields.classList.toggle('hidden', !isReg);
    updateAuthModalTexts();
    clearAuthErrors();
  }

  function clearAuthErrors() {
    ['auth-identifier-err', 'auth-name-err', 'auth-consent-err'].forEach((id) => {
      const el = $(id);
      if (el) el.textContent = '';
    });
    ['auth-identifier', 'auth-full-name'].forEach((id) => {
      const el = $(id);
      if (el) el.removeAttribute('aria-invalid');
    });
  }

  function handleAuthSubmit(ev) {
    ev.preventDefault();
    clearAuthErrors();

    if (state.authMode === 'register') {
      const nameInput = $('auth-full-name');
      const cityInput = $('auth-city');
      const consentInput = $('auth-consent');
      const nameVal = nameInput ? nameInput.value.trim() : '';
      const cityVal = cityInput ? cityInput.value.trim() : '';
      let valid = true;

      if (nameVal.length < 2) {
        if ($('auth-name-err')) $('auth-name-err').textContent = t('authErrName');
        if (nameInput) nameInput.setAttribute('aria-invalid', 'true');
        valid = false;
      }
      if (!consentInput || !consentInput.checked) {
        if ($('auth-consent-err')) $('auth-consent-err').textContent = t('authErrConsent');
        valid = false;
      }
      if (!valid) return;

      state.user = { name: nameVal.slice(0, 60), city: cityVal.slice(0, 60), mode: 'demo' };
    } else {
      const idInput = $('auth-identifier');
      const idVal = idInput ? idInput.value.trim() : '';
      if (idVal.length < 2) {
        if ($('auth-identifier-err')) $('auth-identifier-err').textContent = t('authErrName');
        if (idInput) idInput.setAttribute('aria-invalid', 'true');
        return;
      }
      state.user = { name: idVal.slice(0, 60), city: '', mode: 'demo' };
    }

    safeStorageSet(STORAGE_KEYS.user, JSON.stringify(state.user));
    renderAuthUI();
    closeAuthModal(false);
    showToast(t('toastLoggedIn'), 'success');
    navigateTo('home');
  }

  function handleLogout() {
    state.user = null;
    safeStorageRemove(STORAGE_KEYS.user);
    renderAuthUI();
    closeMobileDrawer(false);
    showToast(t('toastLoggedOut'), 'info');
  }

  function renderAuthUI() {
    const signedIn = Boolean(state.user);
    const headerLogin = $('btn-header-login');
    const headerChip = $('header-user-chip');
    const headerUserName = $('header-user-name');
    const headerLogout = $('btn-header-logout');
    const drawerLogin = $('btn-drawer-login');
    const drawerRegister = $('btn-drawer-register');
    const drawerUserCard = $('drawer-user-card');
    const drawerUserName = $('drawer-user-name');
    const dashName = $('dashboard-user-name');
    const dashBadge = $('dashboard-mode-badge');

    if (headerLogin) headerLogin.classList.toggle('hidden', signedIn);
    if (headerChip) headerChip.classList.toggle('hidden', !signedIn);
    if (headerLogout) headerLogout.classList.toggle('hidden', !signedIn);
    if (headerUserName && signedIn) headerUserName.textContent = state.user.name;

    if (drawerLogin) drawerLogin.classList.toggle('hidden', signedIn);
    if (drawerRegister) drawerRegister.classList.toggle('hidden', signedIn);
    if (drawerUserCard) drawerUserCard.classList.toggle('hidden', !signedIn);
    if (drawerUserName && signedIn) {
      drawerUserName.textContent = state.user.name + ' · ' + t('dashBadgeSignedIn');
    }

    if (dashName) dashName.textContent = signedIn ? state.user.name : t('dashDefaultName');
    if (dashBadge) {
      dashBadge.textContent = signedIn ? t('dashBadgeSignedIn') : t('dashBadgeDemo');
      dashBadge.className = 'badge ' + (signedIn ? 'badge-primary' : 'badge-demo');
    }
  }

  /* ------------------------------------------------------------------------
   * Landing Dynamic Views (v3 Editorial Showcase, Marquee, Bento, Scrolly, Table)
   * ------------------------------------------------------------------------ */
  function getHeroShowcaseItems() {
    const items = DATA.LANDING_COMPARISON || [];
    return items.slice(0, 4).map((m) => {
      const meta = HERO_SHOWCASE_META[m.id] || {
        image: 'assets/demo-rx-1.svg',
        conf: 90,
        tabLabel: m.brand_name
      };
      return {
        med: m,
        image: meta.image,
        conf: meta.conf,
        tabLabel: meta.tabLabel
      };
    });
  }

  function renderHeroShowcase() {
    const items = getHeroShowcaseItems();
    if (!items.length) return;
    const idx = Math.max(0, Math.min(items.length - 1, state.heroShowcaseIdx));
    state.heroShowcaseIdx = idx;
    const active = items[idx];
    const m = active.med;
    const isEn = state.lang === 'en';
    const pack = isEn ? m.pack_size_en : m.pack_size_hi;

    document.querySelectorAll('.rx-demo-tab[data-rx-tab-idx]').forEach((tab) => {
      const tabIdx = Number(tab.getAttribute('data-rx-tab-idx'));
      const entry = items[tabIdx];
      if (entry) {
        tab.textContent = entry.tabLabel;
        tab.setAttribute('title', entry.med.brand_name);
      }
      const isSelected = tabIdx === idx;
      tab.classList.toggle('active', isSelected);
      tab.setAttribute('aria-selected', String(isSelected));
    });

    const img = $('rx-showcase-img');
    if (img) {
      img.src = active.image;
      img.alt = (isEn ? 'Illustrative demo prescription preview for ' : 'उदाहरणार्थ डेमो पर्ची झलक: ') + m.brand_name;
    }

    const demoTag = $('rx-showcase-demo-tag');
    if (demoTag) {
      demoTag.textContent = isEn ? 'Demo preview' : 'डेमो झलक';
      demoTag.className = 'badge ' + (active.conf < 85 ? 'badge-warn' : 'badge-demo');
    }

    const saltEl = $('rx-showcase-salt');
    if (saltEl) saltEl.textContent = m.chemical_salt;

    const metaEl = $('rx-showcase-meta');
    if (metaEl) metaEl.textContent = m.brand_name + ' · ' + pack;

    const confBar = $('rx-showcase-conf-bar');
    if (confBar) confBar.setAttribute('aria-valuenow', String(active.conf));

    const confFill = $('rx-showcase-conf-fill');
    if (confFill) confFill.style.setProperty('--conf-pct', active.conf + '%');

    const confVal = $('rx-showcase-conf-val');
    if (confVal) confVal.textContent = active.conf + '%';

    const mrpEl = $('rx-showcase-mrp');
    if (mrpEl) mrpEl.textContent = formatMoney(m.branded_mrp);

    const pmbjpEl = $('rx-showcase-pmbjp');
    if (pmbjpEl) pmbjpEl.textContent = formatMoney(m.jan_aushadhi_rate);

    const pctEl = $('rx-showcase-pct');
    if (pctEl) pctEl.textContent = '-' + m.savings_pct + '%';

    const saveEl = $('rx-showcase-save');
    if (saveEl) saveEl.textContent = '₹' + Math.round(m.savings_amount);

    const catBtn = $('rx-showcase-catalog-btn');
    if (catBtn) catBtn.textContent = isEn ? 'View in Catalog' : 'सूची में देखें';
  }

  function initHeroShowcase() {
    const tabs = document.querySelectorAll('.rx-demo-tab[data-rx-tab-idx]');
    if (!tabs.length) return;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        state.heroShowcaseIdx = Number(tab.getAttribute('data-rx-tab-idx')) || 0;
        renderHeroShowcase();
      });
      tab.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const dir = ev.key === 'ArrowRight' ? 1 : -1;
          const total = tabs.length;
          state.heroShowcaseIdx = (state.heroShowcaseIdx + dir + total) % total;
          renderHeroShowcase();
          const nextTab = document.querySelector('.rx-demo-tab[data-rx-tab-idx="' + state.heroShowcaseIdx + '"]');
          if (nextTab) nextTab.focus();
        }
      });
    });

    const catBtn = $('rx-showcase-catalog-btn');
    if (catBtn) {
      catBtn.addEventListener('click', () => {
        const items = getHeroShowcaseItems();
        const active = items[state.heroShowcaseIdx];
        if (!active) return;
        state.selectedCategory = 'all';
        state.catalogQuery = active.med.brand_name;
        const input = $('catalog-search-input');
        if (input) input.value = active.med.brand_name;
        renderCatalogPills();
        renderCatalogTable();
        navigateTo('catalog');
      });
    }

    renderHeroShowcase();
  }

  function renderTickerMarquee() {
    const track = $('ticker-track');
    if (!track) return;
    const allMeds = DATA.MEDICINES_DATA || [];
    const selected = TICKER_MEDICINE_IDS
      .map((id) => allMeds.find((m) => m.id === id))
      .filter(Boolean);
    const list = selected.length ? selected : allMeds.slice(0, 10);

    const buildGroup = (isDuplicate) =>
      list
        .map((m) => {
          const shortSalt = String(m.chemical_salt || '').replace(/\s*\([^)]*\)/g, '').split('+')[0].trim();
          const hiddenAttr = isDuplicate ? ' aria-hidden="true"' : '';
          return (
            '<div class="ticker-item"' + hiddenAttr + '>' +
              '<span class="ticker-brand">' + escapeHtml(m.brand_name) + '</span>' +
              '<span class="ticker-salt">' + escapeHtml(shortSalt) + '</span>' +
              '<span class="ticker-prices"><s>' + escapeHtml(formatMoney(m.branded_mrp)) + '</s> ' + escapeHtml(formatMoney(m.jan_aushadhi_rate)) + '</span>' +
              '<span class="ticker-diff">-' + escapeHtml(m.savings_pct) + '%</span>' +
            '</div>'
          );
        })
        .join('');

    track.innerHTML = buildGroup(false) + buildGroup(true);
  }

  function renderEditorialVisualLabels() {
    const isEn = state.lang === 'en';
    const setText = (id, text) => {
      const el = $(id);
      if (el) el.textContent = text;
    };

    setText('bento-mock-high', t('confHigh'));
    setText('bento-mock-low', t('confLow'));
    setText('bento-mock-med', t('confMedium'));
    setText('bento-mock-warn-sub', isEn ? 'Verify 1mg vs 2mg with pharmacist' : 'फार्मासिस्ट से 1mg बनाम 2mg जांचें');
    setText('bento-bar-brand-label', isEn ? 'Januvia 100 (MRP)' : 'Januvia 100 (ब्रांडेड MRP)');
    setText('bento-bar-gen-label', isEn ? 'Sitagliptin 100mg (Ref)' : 'Sitagliptin 100mg (संदर्भ)');
    setText('bento-chk-1', isEn ? 'Original Rx strength matched' : 'मूल पर्ची पर स्ट्रेंथ का मिलान');
    setText('bento-chk-2', isEn ? 'Allergy history re-confirmed' : 'एलर्जी इतिहास की पुनः पुष्टि');
    setText('bento-chk-3', isEn ? 'Pack size & active salt verified' : 'पैक साइज व सक्रिय साल्ट सत्यापित');

    setText('scrolly-low-hint', isEn ? '1mg vs 2mg ambiguous' : '1mg बनाम 2mg अस्पष्ट');
    setText('scrolly-redflag-pill', isEn ? '112 emergency guard active' : '112 आपातकालीन सुरक्षा सक्रिय');
    setText('scrolly-sign-1', isEn ? 'Pharmacist checklist confirmed' : 'फार्मासिस्ट चेकलिस्ट सत्यापित');
    setText('scrolly-sign-2', isEn ? 'Bilingual audio guide ready' : 'द्विभाषी ऑडियो गाइड तैयार');
    setText('scrolly-sign-3', isEn ? 'WhatsApp summary & print slip' : 'WhatsApp सारांश एवं प्रिंट स्लिप');
    setText('scrolly-cap-0', isEn ? 'JPEG / PNG / WebP · Max 4 MB · Magic-byte checked' : 'JPEG / PNG / WebP · अधिकतम 4 MB · सुरक्षित जांच');
    setText('scrolly-cap-1', isEn ? 'No fake OCR when GEMINI_API_KEY is unconfigured' : 'API कुंजी न होने पर कोई नकली OCR परिणाम नहीं');
    setText('scrolly-cap-2', isEn ? '42 active-salt reference entries · Verify MRP at Kendra' : '42 साल्ट संदर्भ प्रविष्टियां · केंद्र पर MRP जांचें');
    setText('scrolly-cap-3', isEn ? 'Final dispensing rests with a licensed pharmacist' : 'अंतिम पुष्टि पंजीकृत फार्मासिस्ट द्वारा अनिवार्य');

    setText('impact-sub-1', isEn ? '9 therapeutic categories' : '9 प्रमुख उपचार श्रेणियां');
    setText('impact-sub-2', isEn ? 'Januvia 100 · Featured benchmark' : 'Januvia 100 · प्रमुख उदाहरण');
    setText('impact-sub-3', isEn ? 'Januvia 100 · 10 Tablets / Strip' : 'Januvia 100 · 10 गोलियां / स्ट्रिप');
  }

  function initSpotlightCards() {
    if (prefersReducedMotion()) return;
    const isTouchOnly = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
    if (isTouchOnly) return;

    document.querySelectorAll('.spotlight-card').forEach((card) => {
      card.addEventListener('pointermove', (ev) => {
        if (ev.pointerType === 'touch') return;
        const rect = card.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        card.style.setProperty('--mx', x.toFixed(1) + 'px');
        card.style.setProperty('--my', y.toFixed(1) + 'px');
      }, { passive: true });
    });
  }

  function setActiveScrollyStep(index) {
    const steps = document.querySelectorAll('.scrolly-step[data-scrolly-step]');
    const visuals = document.querySelectorAll('.scrolly-visual[data-scrolly-visual]');
    const tabs = document.querySelectorAll('.scrolly-mobile-tab[data-scrolly-tab]');
    if (!steps.length) return;

    const idx = Math.max(0, Math.min(steps.length - 1, Number(index) || 0));
    state.scrollyActiveIdx = idx;

    steps.forEach((step) => {
      step.classList.toggle('is-active', Number(step.getAttribute('data-scrolly-step')) === idx);
    });
    visuals.forEach((panel) => {
      panel.classList.toggle('is-active', Number(panel.getAttribute('data-scrolly-visual')) === idx);
    });
    tabs.forEach((tab) => {
      const active = Number(tab.getAttribute('data-scrolly-tab')) === idx;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
  }

  function initScrollytelling() {
    const steps = document.querySelectorAll('.scrolly-step[data-scrolly-step]');
    const tabs = document.querySelectorAll('.scrolly-mobile-tab[data-scrolly-tab]');
    if (!steps.length) return;

    steps.forEach((step) => {
      const idx = Number(step.getAttribute('data-scrolly-step')) || 0;
      step.addEventListener('click', () => setActiveScrollyStep(idx));
      step.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          setActiveScrollyStep(idx);
        }
      });
    });

    tabs.forEach((tab) => {
      const idx = Number(tab.getAttribute('data-scrolly-tab')) || 0;
      tab.addEventListener('click', () => setActiveScrollyStep(idx));
    });

    setActiveScrollyStep(state.scrollyActiveIdx);

    if (typeof window.IntersectionObserver !== 'function') return;
    const observer = new window.IntersectionObserver((entries) => {
      let bestEntry = null;
      entries.forEach((entry) => {
        if (entry.isIntersecting && (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio)) {
          bestEntry = entry;
        }
      });
      if (bestEntry) {
        const nextIdx = Number(bestEntry.target.getAttribute('data-scrolly-step'));
        if (Number.isFinite(nextIdx)) setActiveScrollyStep(nextIdx);
      }
    }, { threshold: [0.35, 0.6], rootMargin: '-18% 0px -38% 0px' });

    steps.forEach((step) => observer.observe(step));
  }

  function initCountUps() {
    const nodes = document.querySelectorAll('[data-count-to]');
    if (!nodes.length) return;

    const formatCount = (el, val) => {
      const prefix = el.getAttribute('data-count-prefix') || '';
      const suffix = el.getAttribute('data-count-suffix') || '';
      return prefix + String(Math.round(val)) + suffix;
    };

    const finishInstant = (el) => {
      const target = Number(el.getAttribute('data-count-to')) || 0;
      el.textContent = formatCount(el, target);
      el.dataset.counted = 'true';
    };

    if (prefersReducedMotion() || typeof window.IntersectionObserver !== 'function') {
      nodes.forEach(finishInstant);
      return;
    }

    const animateEl = (el) => {
      if (el.dataset.counted === 'true') return;
      el.dataset.counted = 'true';
      const target = Number(el.getAttribute('data-count-to')) || 0;
      const duration = 1050;
      const startTime = performance.now();

      const step = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, Math.max(0, elapsed / duration));
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = formatCount(el, target * eased);
        if (progress < 1) {
          window.requestAnimationFrame(step);
        } else {
          el.textContent = formatCount(el, target);
        }
      };
      window.requestAnimationFrame(step);
    };

    const countObserver = new window.IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateEl(entry.target);
          countObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.35 });

    nodes.forEach((el) => countObserver.observe(el));
  }

  function renderLandingDynamic() {
    renderHeroShowcase();
    renderTickerMarquee();
    renderEditorialVisualLabels();

    const items = DATA.LANDING_COMPARISON || [];
    const previewList = $('landing-savings-preview-list');
    if (previewList) {
      previewList.innerHTML = items
        .map((m) => {
          const pack = state.lang === 'en' ? m.pack_size_en : m.pack_size_hi;
          return (
            '<a href="#catalog" class="savings-preview-row" data-route="catalog" style="text-decoration:none;color:inherit;">' +
              '<div>' +
                '<div class="savings-preview-med">' + escapeHtml(m.brand_name) + '</div>' +
                '<div class="savings-preview-salt">' + escapeHtml(m.chemical_salt) + ' · ' + escapeHtml(pack) + '</div>' +
              '</div>' +
              '<div class="savings-preview-prices">' +
                '<span class="price-mrp">' + escapeHtml(formatMoney(m.branded_mrp)) + '</span>' +
                '<span class="price-pmbjp">' + escapeHtml(formatMoney(m.jan_aushadhi_rate)) + '</span>' +
                '<span class="price-save">-' + escapeHtml(m.savings_pct) + '%</span>' +
              '</div>' +
            '</a>'
          );
        })
        .join('');
    }

    const tbody = $('landing-comparison-body');
    if (tbody) {
      tbody.innerHTML = items
        .map((m) => {
          const genericName = state.lang === 'en' ? m.generic_salt_name : m.generic_salt_name_hi;
          const pack = state.lang === 'en' ? m.pack_size_en : m.pack_size_hi;
          return (
            '<tr>' +
              '<td data-label="' + escapeHtml(t('thCategory')) + '"><span class="cat-pill">' + escapeHtml(getCategoryLabel(m.category, true)) + '</span></td>' +
              '<td data-label="' + escapeHtml(t('thBrandedMed')) + '"><strong>' + escapeHtml(m.brand_name) + '</strong><br><span class="unit-badge">' + escapeHtml(pack) + '</span></td>' +
              '<td data-label="' + escapeHtml(t('thActiveSalt')) + '">' + escapeHtml(m.chemical_salt) + '</td>' +
              '<td data-label="' + escapeHtml(t('thGenericOpt')) + '">' + escapeHtml(genericName) + '</td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thBrandedRate')) + '"><span class="price-mrp">' + escapeHtml(formatMoney(m.branded_mrp)) + '</span></td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thGenericRate')) + '"><span class="price-pmbjp">' + escapeHtml(formatMoney(m.jan_aushadhi_rate)) + '</span></td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thDirectSavings')) + '"><span class="price-save">' + escapeHtml(formatMoney(m.savings_amount)) + ' (' + escapeHtml(m.savings_pct) + '%)</span></td>' +
            '</tr>'
          );
        })
        .join('');
    }
  }

  /* ------------------------------------------------------------------------
   * Prescription Scanner (Demo Samples + Live /api/scan)
   * ------------------------------------------------------------------------ */
  function renderScannerSamples() {
    const grid = $('scanner-sample-grid');
    if (!grid) return;
    const samplesObj = DATA.SAMPLES_DATA || {};
    const keys = Object.keys(samplesObj);

    grid.innerHTML = keys
      .map((key) => {
        const s = samplesObj[key];
        const selected = state.selectedSampleId === s.id;
        const label = state.lang === 'en' ? s.label_en : s.label_hi;
        const countText = (s.medicines || []).length + ' Rx';
        return (
          '<button type="button" class="sample-card' + (selected ? ' selected' : '') + '" data-sample-id="' + escapeHtml(s.id) + '" aria-pressed="' + String(selected) + '">' +
            '<img class="sample-thumb" src="' + escapeHtml(s.image) + '" alt="' + escapeHtml(label) + '" loading="lazy">' +
            '<span class="sample-card-title">' + escapeHtml(label) + '</span>' +
            '<span class="sample-card-meta">' +
              '<span class="badge badge-demo">' + escapeHtml(t('demoSamplePill')) + '</span>' +
              '<span>' + escapeHtml(countText) + '</span>' +
            '</span>' +
          '</button>'
        );
      })
      .join('');

    grid.querySelectorAll('.sample-card[data-sample-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectDemoSample(btn.getAttribute('data-sample-id'));
      });
    });
  }

  function updateScannerStatusUI(customKey, badgeClass) {
    const statusText = $('scan-status-text');
    const previewBadge = $('scan-preview-badge');
    const modeBadge = $('scanner-mode-badge');
    const spinner = $('scan-spinner');

    if (spinner) spinner.classList.toggle('hidden', !state.scanLoading);

    let key = customKey || 'previewStatusReady';
    let bClass = badgeClass || 'badge-neutral';

    if (!customKey) {
      if (state.scanLoading) {
        key = 'previewStatusScanning';
        bClass = 'badge-primary';
      } else if (state.currentScanResult && state.currentScanResult.source === 'live') {
        key = 'previewStatusLiveDone';
        bClass = 'badge-success';
      } else if (state.uploadedFile) {
        key = 'previewStatusCustom';
        bClass = 'badge-primary';
      } else if (state.selectedSampleId) {
        key = 'previewStatusSample';
        bClass = 'badge-demo';
      }
    }

    if (statusText) statusText.textContent = t(key);
    if (previewBadge) {
      previewBadge.textContent = t(key);
      previewBadge.className = 'badge ' + bClass;
    }
    if (modeBadge) {
      const isLive = Boolean(state.currentScanResult && state.currentScanResult.source === 'live');
      modeBadge.textContent = isLive ? t('scanModeLive') : t('scanModeDemo');
      modeBadge.className = 'badge ' + (isLive ? 'badge-success' : 'badge-demo');
    }
  }

  function setPreviewImage(src, altText) {
    const img = $('scan-preview-img');
    const empty = $('scan-preview-empty');
    if (!img || !empty) return;
    if (src) {
      img.src = src;
      img.alt = altText || 'Prescription preview';
      img.classList.remove('hidden');
      empty.classList.add('hidden');
    } else {
      img.removeAttribute('src');
      img.classList.add('hidden');
      empty.classList.remove('hidden');
    }
  }

  function hideScanUnconfigured() {
    const alertBox = $('scan-unconfigured-alert');
    if (alertBox) alertBox.classList.add('hidden');
  }

  function showScanUnconfigured(serverMsg) {
    const results = $('scan-results-section');
    const alertBox = $('scan-unconfigured-alert');
    const msgEl = $('scan-unconfigured-msg');
    if (results) results.classList.add('hidden');
    state.currentScanResult = null;
    if (msgEl) msgEl.textContent = serverMsg || t('scanUnconfiguredBody');
    if (alertBox) alertBox.classList.remove('hidden');
    updateScannerStatusUI('previewStatusNotConfigured', 'badge-warn');
  }

  function selectDemoSample(sampleId) {
    const samplesObj = DATA.SAMPLES_DATA || {};
    const sample = samplesObj[sampleId];
    if (!sample) return;

    stopSpeech();
    state.selectedSampleId = sampleId;
    state.uploadedFile = null;
    const fileInput = $('rx-file-input');
    if (fileInput) fileInput.value = '';

    hideScanUnconfigured();
    renderScannerSamples();
    setPreviewImage(sample.image, state.lang === 'en' ? sample.label_en : sample.label_hi);
    buildAndRenderDemoSampleResult(sampleId, false);
    updateScannerStatusUI('previewStatusSample', 'badge-demo');
  }

  function buildAndRenderDemoSampleResult(sampleId, silentScroll) {
    const sample = (DATA.SAMPLES_DATA || {})[sampleId];
    if (!sample) return;

    const items = (sample.medicines || []).map((m) => ({
      brand: m.brand,
      salt: m.salt,
      generic: state.lang === 'en' ? m.pmbjp : (m.pmbjp_hi || m.pmbjp),
      pack: state.lang === 'en' ? m.pack_size_en : m.pack_size_hi,
      mrp: m.mrp,
      janRate: m.generic,
      savingsPct: m.savings_pct,
      confidence: m.confidence || 'medium',
      dosage: state.lang === 'en' ? (m.dosage_en || m.dosage) : (m.dosage_hi || m.dosage),
      note: state.lang === 'en' ? m.note_en : m.note_hi
    }));

    const resultObj = {
      source: 'demo',
      sampleId: sample.id,
      patient: state.lang === 'en' ? sample.patient_en : sample.patient_hi,
      doctor: state.lang === 'en' ? sample.doctor_en : sample.doctor_hi,
      warning: t('scanDemoWarning'),
      items,
      totals: sample.totals || computeTotalsFromItems(items),
      hasMissingPrices: false
    };
    state.currentScanResult = resultObj;
    renderScanResultsTable(resultObj);

    if (!silentScroll) {
      const sec = $('scan-results-section');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function computeTotalsFromItems(items) {
    let brandedTotal = 0;
    let genericTotal = 0;
    let pricedCount = 0;
    items.forEach((it) => {
      if (Number.isFinite(Number(it.mrp)) && Number.isFinite(Number(it.janRate))) {
        brandedTotal += Number(it.mrp);
        genericTotal += Number(it.janRate);
        pricedCount += 1;
      }
    });
    const netSavings = Number((brandedTotal - genericTotal).toFixed(2));
    const savingsPct = brandedTotal > 0 ? Math.round((netSavings / brandedTotal) * 100) : 0;
    return {
      brandedTotal: Number(brandedTotal.toFixed(2)),
      genericTotal: Number(genericTotal.toFixed(2)),
      netSavings,
      savingsPct,
      pricedCount
    };
  }

  function confidenceBadgeHtml(conf) {
    const c = String(conf || 'low').toLowerCase();
    if (c === 'high') return '<span class="badge badge-success">' + escapeHtml(t('confHigh')) + '</span>';
    if (c === 'medium') return '<span class="badge badge-warn">' + escapeHtml(t('confMedium')) + '</span>';
    return '<span class="badge badge-danger">' + escapeHtml(t('confLow')) + '</span>';
  }

  function renderScanResultsTable(resultObj) {
    const section = $('scan-results-section');
    const tbody = $('scan-results-body');
    const metaEl = $('scan-results-meta');
    const badgeEl = $('scan-results-mode-badge');
    const warnText = $('scan-results-warning-text');
    const missingNote = $('scan-partial-price-note');
    const printMeta = $('print-slip-meta');
    if (!section || !tbody) return;

    section.classList.remove('hidden');

    if (metaEl) {
      const parts = [];
      if (resultObj.patient) parts.push(t('scanPatientLabel') + ': ' + resultObj.patient);
      if (resultObj.doctor) parts.push(t('scanDoctorLabel') + ': ' + resultObj.doctor);
      metaEl.textContent = parts.join(' • ');
    }
    if (printMeta) {
      printMeta.textContent = (metaEl ? metaEl.textContent : '') + ' • ' + new Date().toLocaleDateString(state.lang === 'en' ? 'en-IN' : 'hi-IN');
    }
    if (badgeEl) {
      const isLive = resultObj.source === 'live';
      badgeEl.textContent = isLive ? t('previewStatusLiveDone') : t('demoSamplePill');
      badgeEl.className = 'badge ' + (isLive ? 'badge-success' : 'badge-demo');
    }
    if (warnText) warnText.textContent = resultObj.warning || t('scanDemoWarning');

    const totals = resultObj.totals || { brandedTotal: 0, genericTotal: 0, netSavings: 0, savingsPct: 0 };
    if ($('scan-total-mrp')) $('scan-total-mrp').textContent = formatMoney(totals.brandedTotal);
    if ($('scan-total-generic')) $('scan-total-generic').textContent = formatMoney(totals.genericTotal);
    if ($('scan-total-savings')) $('scan-total-savings').textContent = formatMoney(totals.netSavings);
    if ($('scan-total-pct')) $('scan-total-pct').textContent = String(totals.savingsPct || 0) + '%';

    if (missingNote) missingNote.classList.toggle('hidden', !resultObj.hasMissingPrices);

    tbody.innerHTML = (resultObj.items || [])
      .map((it) => {
        const dosageParts = [];
        if (it.dosage) dosageParts.push(escapeHtml(it.dosage));
        if (it.note) dosageParts.push('<br><span class="text-warn">' + escapeHtml(it.note) + '</span>');
        const dosageHtml = dosageParts.join('') || '—';

        return (
          '<tr>' +
            '<td data-label="' + escapeHtml(t('thResBrand')) + '"><strong>' + escapeHtml(it.brand || '—') + '</strong></td>' +
            '<td data-label="' + escapeHtml(t('thResSalt')) + '">' + escapeHtml(it.salt || '—') + '</td>' +
            '<td data-label="' + escapeHtml(t('thResGeneric')) + '">' + escapeHtml(it.generic || '—') + '</td>' +
            '<td data-label="' + escapeHtml(t('thResPack')) + '">' + (it.pack ? '<span class="unit-badge">' + escapeHtml(it.pack) + '</span>' : '—') + '</td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thResMrp')) + '">' + (Number.isFinite(Number(it.mrp)) ? '<span class="price-mrp">' + escapeHtml(formatMoney(it.mrp)) + '</span>' : '—') + '</td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thResJan')) + '">' + (Number.isFinite(Number(it.janRate)) ? '<span class="price-pmbjp">' + escapeHtml(formatMoney(it.janRate)) + '</span>' : '—') + '</td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thResSavings')) + '">' + (Number.isFinite(Number(it.savingsPct)) ? '<span class="price-save">' + escapeHtml(it.savingsPct) + '%</span>' : '—') + '</td>' +
            '<td data-label="' + escapeHtml(t('thResConfidence')) + '">' + confidenceBadgeHtml(it.confidence) + '</td>' +
            '<td data-label="' + escapeHtml(t('thResDosage')) + '">' + dosageHtml + '</td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function handleRxFileSelection(file) {
    if (!file) return;
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
      showToast(t('toastInvalidFileType'), 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast(t('toastFileTooLarge'), 'error');
      return;
    }

    stopSpeech();
    hideScanUnconfigured();
    const resultsSec = $('scan-results-section');
    if (resultsSec) resultsSec.classList.add('hidden');
    state.currentScanResult = null;
    state.selectedSampleId = null;
    renderScannerSamples();

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      state.uploadedFile = { dataUrl, mimeType: file.type, name: file.name, size: file.size };
      setPreviewImage(dataUrl, file.name);
      updateScannerStatusUI('previewStatusCustom', 'badge-primary');
    };
    reader.onerror = () => {
      showToast(t('toastInvalidFileType'), 'error');
    };
    reader.readAsDataURL(file);
  }

  async function handleStartScan() {
    if (state.scanLoading) return;

    if (!state.uploadedFile) {
      if (state.selectedSampleId) {
        buildAndRenderDemoSampleResult(state.selectedSampleId, false);
        updateScannerStatusUI('previewStatusSample', 'badge-demo');
        return;
      }
      showToast(t('toastNeedImage'), 'warn');
      return;
    }

    stopSpeech();
    hideScanUnconfigured();
    state.scanLoading = true;
    const scanBtn = $('btn-start-scan');
    if (scanBtn) scanBtn.disabled = true;
    updateScannerStatusUI('previewStatusScanning', 'badge-primary');

    try {
      const resp = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: state.uploadedFile.dataUrl,
          mimeType: state.uploadedFile.mimeType,
          lang: state.lang
        })
      });

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) {
        showScanUnconfigured(null);
        return;
      }

      if (data.mode === 'live' && data.configured === true && data.prescription) {
        const rx = data.prescription;
        const rawMeds = Array.isArray(rx.medicines) ? rx.medicines : [];
        let missingPrices = false;

        const items = rawMeds.map((m) => {
          const match = m.catalogMatch || null;
          if (!match) missingPrices = true;
          return {
            brand: m.brandName || (match ? match.brand_name : ''),
            salt: m.genericSalt || (match ? match.chemical_salt : ''),
            generic: match
              ? (state.lang === 'en' ? match.generic_salt_name : (match.generic_salt_name_hi || match.generic_salt_name))
              : '',
            pack: match ? (state.lang === 'en' ? match.pack_size_en : match.pack_size_hi) : (m.form || ''),
            mrp: match ? match.branded_mrp : NaN,
            janRate: match ? match.jan_aushadhi_rate : NaN,
            savingsPct: match ? match.savings_pct : NaN,
            confidence: m.confidence || 'low',
            dosage: m.dosageFrequency || '',
            note: m.uncertaintyNote || ''
          };
        });

        const liveResult = {
          source: 'live',
          patient: '',
          doctor: [rx.doctorName, rx.prescriptionDate].filter(Boolean).join(' • '),
          warning: [rx.safetyReminder || t('scanLiveWarning'), rx.overallUncertainty].filter(Boolean).join(' — '),
          items,
          totals: computeTotalsFromItems(items),
          hasMissingPrices: missingPrices || items.length === 0
        };
        state.currentScanResult = liveResult;
        renderScanResultsTable(liveResult);
        updateScannerStatusUI('previewStatusLiveDone', 'badge-success');
        const sec = $('scan-results-section');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        showScanUnconfigured(data.message || null);
      }
    } catch (_) {
      showScanUnconfigured(null);
    } finally {
      state.scanLoading = false;
      if (scanBtn) scanBtn.disabled = false;
    }
  }

  function handleResetScan() {
    stopSpeech();
    state.selectedSampleId = null;
    state.uploadedFile = null;
    state.currentScanResult = null;
    const fileInput = $('rx-file-input');
    if (fileInput) fileInput.value = '';
    setPreviewImage('', '');
    hideScanUnconfigured();
    const sec = $('scan-results-section');
    if (sec) sec.classList.add('hidden');
    renderScannerSamples();
    updateScannerStatusUI('previewStatusReady', 'badge-neutral');
  }

  function speakDosage() {
    if (!state.currentScanResult || !(state.currentScanResult.items || []).length) return;
    if (typeof window.speechSynthesis === 'undefined') {
      showToast(t('toastVoiceUnsupported'), 'warn');
      return;
    }

    stopSpeech();
    const items = state.currentScanResult.items;
    const segments = [t('voiceIntro')];
    items.forEach((it) => {
      const name = it.brand || it.salt || '';
      const alt = it.generic || it.salt || '';
      const dose = it.dosage || '';
      if (state.lang === 'en') {
        segments.push(name + (alt ? ', generic salt ' + alt : '') + (dose ? '. Dosage noted: ' + dose : '') + '.');
      } else {
        segments.push(name + (alt ? ', समान जेनेरिक साल्ट ' + alt : '') + (dose ? '। खुराक टिप्पणी: ' + dose : '') + '।');
      }
    });
    segments.push(t('voiceOutro'));

    const utter = new SpeechSynthesisUtterance(segments.join(' '));
    utter.lang = state.lang === 'en' ? 'en-IN' : 'hi-IN';
    utter.rate = 0.94;
    utter.onend = () => setSpeechButtons(false);
    utter.onerror = () => setSpeechButtons(false);
    setSpeechButtons(true);
    window.speechSynthesis.speak(utter);
  }

  function stopSpeech() {
    if (typeof window.speechSynthesis !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        /* ignore */
      }
    }
    setSpeechButtons(false);
  }

  function setSpeechButtons(active) {
    state.speechActive = Boolean(active);
    const playBtn = $('btn-voice-play');
    const stopBtn = $('btn-voice-stop');
    if (playBtn) playBtn.classList.toggle('hidden', active);
    if (stopBtn) stopBtn.classList.toggle('hidden', !active);
  }

  function shareOnWhatsApp() {
    if (!state.currentScanResult) return;
    const lines = [t('whatsappTitle')];
    if (state.currentScanResult.source === 'demo') {
      lines.push('[' + t('demoSamplePill') + ']');
    }
    lines.push('');
    (state.currentScanResult.items || []).forEach((it, idx) => {
      const priceText = Number.isFinite(Number(it.mrp)) && Number.isFinite(Number(it.janRate))
        ? ' | MRP ' + formatMoney(it.mrp) + ' -> Ref ' + formatMoney(it.janRate)
        : '';
      lines.push((idx + 1) + '. ' + (it.brand || it.salt) + (it.salt ? ' (' + it.salt + ')' : '') + priceText);
    });
    if (state.currentScanResult.totals && state.currentScanResult.totals.brandedTotal > 0) {
      lines.push('');
      lines.push(t('receiptNet') + ' ' + formatMoney(state.currentScanResult.totals.netSavings) + ' (' + state.currentScanResult.totals.savingsPct + '%)');
    }
    lines.push('');
    lines.push(t('whatsappFooter'));
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      lines.push(window.location.origin);
    }

    const url = 'https://wa.me/?text=' + encodeURIComponent(lines.join('\n'));
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  /* ------------------------------------------------------------------------
   * Pharmacist Review Desk (Unchecked safety checklist gates Approve)
   * ------------------------------------------------------------------------ */
  function initPharmacistState() {
    const cases = DATA.PHARMACIST_DEMO_CASES || [];
    state.pharmacistCasesState = {};
    cases.forEach((c) => {
      state.pharmacistCasesState[c.id] = {
        status: 'pending',
        checklist: (c.checklist || []).map(() => false),
        note: '',
        clearerRequested: false
      };
    });
    state.pharmacistCaseId = cases.length ? cases[0].id : null;
  }

  function applyPharmacistTransform() {
    const img = $('pharma-viewer-img');
    const readout = $('pharma-zoom-readout');
    if (img) {
      img.style.transform = 'scale(' + state.pharmaZoom.toFixed(1) + ') rotate(' + state.pharmaRotate + 'deg)';
    }
    if (readout) readout.textContent = Math.round(state.pharmaZoom * 100) + '%';
  }

  function renderPharmacistDesk() {
    const cases = DATA.PHARMACIST_DEMO_CASES || [];
    if (!cases.length) return;
    if (!state.pharmacistCaseId || !state.pharmacistCasesState[state.pharmacistCaseId]) {
      state.pharmacistCaseId = cases[0].id;
    }

    let pending = 0;
    let approved = 0;
    let flagged = 0;
    cases.forEach((c) => {
      const st = state.pharmacistCasesState[c.id];
      if (st.status === 'approved') approved += 1;
      else if (st.status === 'flagged') flagged += 1;
      else pending += 1;
    });

    if ($('pharma-kpi-pending')) $('pharma-kpi-pending').textContent = String(pending);
    if ($('pharma-kpi-approved')) $('pharma-kpi-approved').textContent = String(approved);
    if ($('pharma-kpi-flagged')) $('pharma-kpi-flagged').textContent = String(flagged);
    if ($('pharma-kpi-total')) $('pharma-kpi-total').textContent = String(cases.length);

    const tabs = $('pharma-case-tabs');
    if (tabs) {
      tabs.innerHTML = cases
        .map((c) => {
          const active = c.id === state.pharmacistCaseId;
          const st = state.pharmacistCasesState[c.id];
          const label = c.id + ' · ' + (state.lang === 'en' ? c.patientAge : c.patientAge_hi);
          const statusTag = st.status === 'approved' ? t('pharmaStatusApproved') : st.status === 'flagged' ? t('pharmaStatusFlagged') : t('pharmaStatusPending');
          return (
            '<button type="button" role="tab" aria-selected="' + String(active) + '" class="pill-filter' + (active ? ' active' : '') + '" data-case-id="' + escapeHtml(c.id) + '">' +
              escapeHtml(label) + ' (' + escapeHtml(statusTag) + ')' +
            '</button>'
          );
        })
        .join('');

      tabs.querySelectorAll('[data-case-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.pharmacistCaseId = btn.getAttribute('data-case-id');
          state.pharmaZoom = 1;
          state.pharmaRotate = 0;
          renderPharmacistDesk();
        });
      });
    }

    const activeCase = cases.find((c) => c.id === state.pharmacistCaseId) || cases[0];
    const cState = state.pharmacistCasesState[activeCase.id];
    const flaggedIds = new Set(activeCase.flaggedItemIds || []);

    if ($('pharma-viewer-title')) $('pharma-viewer-title').textContent = activeCase.id;
    const statusBadge = $('pharma-case-status-badge');
    if (statusBadge) {
      if (cState.status === 'approved') {
        statusBadge.textContent = t('pharmaStatusApproved');
        statusBadge.className = 'badge badge-success';
      } else if (cState.status === 'flagged') {
        statusBadge.textContent = t('pharmaStatusFlagged');
        statusBadge.className = 'badge badge-danger';
      } else {
        statusBadge.textContent = t('pharmaStatusPending');
        statusBadge.className = 'badge badge-warn';
      }
    }

    const img = $('pharma-viewer-img');
    if (img) {
      img.src = activeCase.image;
      img.alt = state.lang === 'en' ? activeCase.patientLabel_en : activeCase.patientLabel_hi;
    }
    applyPharmacistTransform();

    if ($('pharma-case-patient')) {
      $('pharma-case-patient').textContent = state.lang === 'en' ? activeCase.patientLabel_en : activeCase.patientLabel_hi;
    }
    if ($('pharma-allergy-note')) {
      $('pharma-allergy-note').textContent = state.lang === 'en' ? activeCase.allergyNote_en : activeCase.allergyNote_hi;
    }

    const medList = $('pharma-med-list');
    let hasLowConf = false;
    if (medList) {
      medList.innerHTML = (activeCase.items || [])
        .map((it) => {
          const isFlagged = flaggedIds.has(it.medicineId) || it.confidence === 'low';
          if (isFlagged) hasLowConf = true;
          const note = state.lang === 'en' ? it.note_en : it.note_hi;
          const dose = state.lang === 'en' ? it.dosage_en : it.dosage_hi;
          return (
            '<div class="rx-med-item' + (isFlagged ? ' rx-med-item-warn' : '') + '">' +
              '<div>' +
                '<strong>' + escapeHtml(it.brand) + '</strong>' +
                '<div class="form-hint">' + escapeHtml(it.salt) + ' · ' + escapeHtml(dose) + '</div>' +
                (note ? '<div class="form-hint text-warn">' + escapeHtml(note) + '</div>' : '') +
              '</div>' +
              '<div>' + confidenceBadgeHtml(it.confidence) + '</div>' +
            '</div>'
          );
        })
        .join('');
    }
    if ($('pharma-lowconf-banner')) {
      $('pharma-lowconf-banner').classList.toggle('hidden', !hasLowConf);
    }

    const checklistEl = $('pharma-checklist');
    if (checklistEl) {
      checklistEl.innerHTML = (activeCase.checklist || [])
        .map((item, idx) => {
          const checked = Boolean(cState.checklist[idx]);
          const txt = state.lang === 'en' ? item.text_en : item.text_hi;
          return (
            '<label class="checklist-item" for="' + escapeHtml(item.id) + '">' +
              '<input type="checkbox" id="' + escapeHtml(item.id) + '" data-chk-idx="' + idx + '"' + (checked ? ' checked' : '') + '>' +
              '<span>' + escapeHtml(txt) + '</span>' +
            '</label>'
          );
        })
        .join('');

      checklistEl.querySelectorAll('input[data-chk-idx]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const i = Number(cb.getAttribute('data-chk-idx'));
          cState.checklist[i] = cb.checked;
          updatePharmaApproveButton();
        });
      });
    }

    const notesEl = $('pharma-notes');
    if (notesEl) notesEl.value = cState.note || '';

    updatePharmaApproveButton();
  }

  function updatePharmaApproveButton() {
    const btn = $('btn-pharma-approve');
    const cState = state.pharmacistCasesState[state.pharmacistCaseId];
    if (!btn || !cState) return;
    const allChecked = cState.checklist.length > 0 && cState.checklist.every(Boolean);
    btn.disabled = !allChecked;
  }

  /* ------------------------------------------------------------------------
   * Generic Medicine Catalog (42 canonical items)
   * ------------------------------------------------------------------------ */
  function renderCatalogPills() {
    const container = $('catalog-pills');
    if (!container) return;
    const cats = DATA.CATEGORIES || [];
    container.innerHTML = cats
      .map((cat) => {
        const active = state.selectedCategory === cat.id;
        const label = state.lang === 'en' ? cat.label_en : cat.label_hi;
        return (
          '<button type="button" role="tab" aria-selected="' + String(active) + '" class="pill-filter' + (active ? ' active' : '') + '" data-cat-id="' + escapeHtml(cat.id) + '">' +
            escapeHtml(label) +
          '</button>'
        );
      })
      .join('');

    container.querySelectorAll('[data-cat-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCategory = btn.getAttribute('data-cat-id') || 'all';
        renderCatalogPills();
        renderCatalogTable();
      });
    });
  }

  function getFilteredMedicines() {
    const all = DATA.MEDICINES_DATA || [];
    const q = state.catalogQuery.trim().toLowerCase();
    return all.filter((m) => {
      if (state.selectedCategory !== 'all' && m.category !== state.selectedCategory) return false;
      if (!q) return true;
      const haystack = [
        m.catalog_code,
        m.brand_name,
        (m.aliases || []).join(' '),
        m.chemical_salt,
        m.generic_salt_name,
        m.generic_salt_name_hi,
        m.category,
        m.disease_purpose_en,
        m.disease_purpose_hi
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderCatalogTable() {
    const tbody = $('catalog-table-body');
    const emptyEl = $('catalog-empty');
    const countEl = $('catalog-count');
    if (!tbody) return;

    const list = getFilteredMedicines();
    if (countEl) countEl.textContent = list.length + ' ' + t('catCountLabel');
    if (emptyEl) emptyEl.classList.toggle('hidden', list.length > 0);
    const wrap = tbody.closest('.table-wrap');
    if (wrap) wrap.classList.toggle('hidden', list.length === 0);

    tbody.innerHTML = list
      .map((m) => {
        const genericName = state.lang === 'en' ? m.generic_salt_name : m.generic_salt_name_hi;
        const pack = state.lang === 'en' ? m.pack_size_en : m.pack_size_hi;
        const rxBadge = m.rx_required
          ? '<span class="badge badge-warn">' + escapeHtml(t('badgeRx')) + '</span>'
          : '<span class="badge badge-success">' + escapeHtml(t('badgeOtc')) + '</span>';

        return (
          '<tr>' +
            '<td data-label="' + escapeHtml(t('thMedBrand')) + '">' +
              '<div class="catalog-brand-cell">' +
                '<strong>' + escapeHtml(m.brand_name) + '</strong>' +
                '<div class="catalog-meta-row"><code class="catalog-code">' + escapeHtml(m.catalog_code) + '</code> ' + rxBadge + '</div>' +
              '</div>' +
            '</td>' +
            '<td data-label="' + escapeHtml(t('thGenericName')) + '">' +
              '<div>' + escapeHtml(genericName) + '</div>' +
              '<div class="form-hint">' + escapeHtml(m.chemical_salt) + '</div>' +
            '</td>' +
            '<td data-label="' + escapeHtml(t('thCatCol')) + '"><span class="badge badge-neutral">' + escapeHtml(getCategoryLabel(m.category, true)) + '</span></td>' +
            '<td data-label="' + escapeHtml(t('thPackSize')) + '"><span class="unit-badge">' + escapeHtml(pack) + '</span></td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thBrandedMrp')) + '"><span class="price-mrp">' + escapeHtml(formatMoney(m.branded_mrp)) + '</span></td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thJanPrice')) + '"><span class="price-pmbjp">' + escapeHtml(formatMoney(m.jan_aushadhi_rate)) + '</span></td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thSavingsCol')) + '">' +
              '<div class="catalog-action-cell">' +
                '<span class="price-save">' + escapeHtml(m.savings_pct) + '%</span>' +
                '<button type="button" class="ask-doctor-chip" data-ask-med-id="' + escapeHtml(m.id) + '">' +
                  '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-message-circle"/></svg>' +
                  escapeHtml(t('btnAskAboutMed')) +
                '</button>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      })
      .join('');

    tbody.querySelectorAll('[data-ask-med-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-ask-med-id'));
        const med = typeof DATA.getMedicineById === 'function' ? DATA.getMedicineById(id) : null;
        if (!med) return;
        const prompt = state.lang === 'en'
          ? 'What are general precautions, active salt details, and the indicative Jan Aushadhi reference price for ' + med.brand_name + ' (' + med.chemical_salt + ')?'
          : med.brand_name + ' (' + med.chemical_salt + ') के बारे में सामान्य सावधानियां और जन औषधि संदर्भ मूल्य बताएं।';
        openChatDrawer(prompt);
      });
    });
  }

  function resetCatalogFilters() {
    state.selectedCategory = 'all';
    state.catalogQuery = '';
    const input = $('catalog-search-input');
    if (input) input.value = '';
    renderCatalogPills();
    renderCatalogTable();
  }

  /* ------------------------------------------------------------------------
   * Roadmap (Illustrative 5-year table)
   * ------------------------------------------------------------------------ */
  function renderRoadmap() {
    const rd = DATA.ROADMAP_DATA || {};
    const rows = rd.rows || [];
    const summaryEl = $('roadmap-summary-kpis');
    if (summaryEl && rows.length >= 2) {
      const y1 = rows[0];
      const y5 = rows[rows.length - 1];
      const cards = [
        { label: y1.year + ' · ' + t('thFamilies'), val: y1.families },
        { label: y1.year + ' · ' + t('thRevenue'), val: state.lang === 'en' ? y1.revenue_en : y1.revenue_hi },
        { label: y5.year + ' · ' + t('thFamilies'), val: y5.families },
        { label: y5.year + ' · ' + t('thCitizenSavings'), val: state.lang === 'en' ? y5.estSavings_en : y5.estSavings_hi }
      ];
      summaryEl.innerHTML = cards
        .map((c) => '<div class="kpi-card"><span class="kpi-label">' + escapeHtml(c.label) + '</span><span class="kpi-value num">' + escapeHtml(c.val) + '</span></div>')
        .join('');
    }

    const tbody = $('roadmap-table-body');
    if (tbody) {
      tbody.innerHTML = rows
        .map((r) => {
          const phase = state.lang === 'en' ? r.phase_en : r.phase_hi;
          const savings = state.lang === 'en' ? r.estSavings_en : r.estSavings_hi;
          const rev = state.lang === 'en' ? r.revenue_en : r.revenue_hi;
          const focus = state.lang === 'en' ? r.focus_en : r.focus_hi;
          return (
            '<tr>' +
              '<td data-label="' + escapeHtml(t('thYear')) + '"><strong>' + escapeHtml(r.year) + '</strong><br><span class="text-soft">' + escapeHtml(phase) + '</span></td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thFamilies')) + '">' + escapeHtml(r.families) + '</td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thScans')) + '">' + escapeHtml(r.scans) + '</td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thKendras')) + '">' + escapeHtml(r.kendras) + '</td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thCitizenSavings')) + '">' + escapeHtml(savings) + '</td>' +
              '<td class="col-num" data-label="' + escapeHtml(t('thRevenue')) + '">' + escapeHtml(rev) + '</td>' +
              '<td data-label="' + escapeHtml(t('thFocus')) + '">' + escapeHtml(focus) + '</td>' +
            '</tr>'
          );
        })
        .join('');
    }

    const footnote = $('roadmap-footnote');
    if (footnote && rd.footnote_en && rd.footnote_hi) {
      footnote.textContent = state.lang === 'en' ? rd.footnote_en : rd.footnote_hi;
    }
  }

  /* ------------------------------------------------------------------------
   * Global Search Modal (Ctrl+K)
   * ------------------------------------------------------------------------ */
  function renderGlobalSearchResults(query) {
    const container = $('global-search-results');
    const hint = $('global-search-hint');
    if (!container) return;

    const q = String(query || '').trim().toLowerCase();
    const results = [];

    if (!q) {
      if (hint) hint.textContent = t('searchPrompt');
      results.push(
        { kind: 'route', target: 'scanner', title: t('searchQuickScanner'), meta: t('dashTile1Desc') },
        { kind: 'route', target: 'catalog', title: t('searchQuickCatalog'), meta: t('dashTile2Desc') },
        { kind: 'route', target: 'pharmacist', title: t('dashTile3Title'), meta: t('dashTile3Desc') },
        { kind: 'route', target: 'about', title: t('searchQuickSafety'), meta: t('aboutDpdpTitle') }
      );
    } else {
      if (hint) hint.textContent = '';
      const pageHits = [
        { target: 'home', title: t('navHome'), meta: t('dashSubtitle') },
        { target: 'scanner', title: t('navScanner'), meta: t('scanTitle') },
        { target: 'catalog', title: t('navCatalog'), meta: t('catTitle') },
        { target: 'pharmacist', title: t('navPharmacist'), meta: t('pharmaTitle') },
        { target: 'work', title: t('navHowItWorks'), meta: t('workTitle') },
        { target: 'roadmap', title: t('navRoadmap'), meta: t('roadTitle') },
        { target: 'about', title: t('navAbout'), meta: t('aboutTitle') }
      ];
      pageHits.forEach((p) => {
        if ((p.title + ' ' + p.meta + ' ' + p.target).toLowerCase().includes(q)) {
          results.push({ kind: 'route', target: p.target, title: p.title, meta: p.meta });
        }
      });

      const samples = DATA.SAMPLES_DATA || {};
      Object.keys(samples).forEach((id) => {
        const s = samples[id];
        const label = state.lang === 'en' ? s.label_en : s.label_hi;
        if ((label + ' ' + s.label_en + ' ' + s.label_hi + ' sample demo').toLowerCase().includes(q)) {
          results.push({ kind: 'sample', sampleId: s.id, title: label, meta: t('demoSamplePill') });
        }
      });

      (DATA.MEDICINES_DATA || []).forEach((m) => {
        const hay = (m.brand_name + ' ' + m.chemical_salt + ' ' + (m.aliases || []).join(' ') + ' ' + m.catalog_code).toLowerCase();
        if (hay.includes(q)) {
          results.push({
            kind: 'med',
            brand: m.brand_name,
            title: m.brand_name + ' (' + m.catalog_code + ')',
            meta: m.chemical_salt + ' • ' + formatMoney(m.branded_mrp) + ' -> ' + formatMoney(m.jan_aushadhi_rate)
          });
        }
      });
    }

    if (!results.length) {
      container.innerHTML = '<p class="text-muted">' + escapeHtml(t('searchNoResults')) + '</p>';
      return;
    }

    container.innerHTML = results
      .slice(0, 12)
      .map((r, i) => (
        '<button type="button" class="search-result-item" data-res-idx="' + i + '">' +
          '<span class="search-result-main">' +
            '<span class="search-result-title">' + escapeHtml(r.title) + '</span>' +
            '<span class="search-result-meta">' + escapeHtml(r.meta) + '</span>' +
          '</span>' +
          '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-chevron-right"/></svg>' +
        '</button>'
      ))
      .join('');

    container.querySelectorAll('[data-res-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = results[Number(btn.getAttribute('data-res-idx'))];
        closeSearchModal(false);
        if (item.kind === 'route') {
          navigateTo(item.target);
        } else if (item.kind === 'sample') {
          navigateTo('scanner');
          selectDemoSample(item.sampleId);
        } else if (item.kind === 'med') {
          state.selectedCategory = 'all';
          state.catalogQuery = item.brand;
          const input = $('catalog-search-input');
          if (input) input.value = item.brand;
          renderCatalogPills();
          renderCatalogTable();
          navigateTo('catalog');
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
   * AI Health Assistant Chat (/api/chat + safe local fallback)
   * ------------------------------------------------------------------------ */
  function setChatModeBadge(mode) {
    state.chatMode = mode;
    const badge = $('chat-mode-badge');
    if (!badge) return;
    if (mode === 'live') {
      badge.textContent = t('chatBadgeLive');
      badge.className = 'badge badge-success';
    } else if (mode === 'demo') {
      badge.textContent = t('chatBadgeDemo');
      badge.className = 'badge badge-demo';
    } else {
      badge.textContent = t('chatBadgeChecking');
      badge.className = 'badge badge-neutral';
    }
  }

  function resetChat() {
    state.chatMessages = [{ role: 'model', text: t('chatGreeting'), isGreeting: true }];
    setChatModeBadge('checking');
    renderChatMessages();
  }

  function syncChatLanguage() {
    setChatModeBadge(state.chatMode);
    if (state.chatMessages.length === 1 && state.chatMessages[0].isGreeting) {
      state.chatMessages[0].text = t('chatGreeting');
      renderChatMessages();
    }
  }

  function renderChatMessages() {
    const body = $('chat-body');
    if (!body) return;
    const html = state.chatMessages
      .map((msg) => {
        if (msg.role === 'user') {
          return '<div class="chat-msg chat-msg-user"><div class="chat-bubble">' + escapeHtml(msg.text).replace(/\n/g, '<br>') + '</div></div>';
        }
        const cls = 'chat-msg chat-msg-ai' + (msg.isError ? ' chat-msg-error' : '');
        const flagHtml = msg.redFlag
          ? '<div class="chat-redflag" role="alert">' +
              escapeHtml(msg.redFlagNotice || t('chatRedFlagBanner')) +
              ' <a href="tel:112" class="text-danger"><strong>112</strong></a>' +
            '</div>'
          : '';
        return (
          '<div class="' + cls + '">' +
            flagHtml +
            '<div class="chat-bubble">' + formatSafeChatText(msg.text) + '</div>' +
          '</div>'
        );
      })
      .join('');

    const typingHtml = state.chatLoading
      ? '<div class="chat-typing"><span class="spinner spinner-sm" aria-hidden="true"></span><span>' + escapeHtml(t('chatTyping')) + '</span></div>'
      : '';

    body.innerHTML = html + typingHtml;
    body.scrollTop = body.scrollHeight;
  }

  function matchLocalMedicine(query) {
    const q = String(query || '').toLowerCase();
    const list = DATA.MEDICINES_DATA || [];
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      const tokens = [m.brand_name, ...(m.aliases || [])];
      for (let j = 0; j < tokens.length; j += 1) {
        const tok = String(tokens[j] || '').toLowerCase().trim();
        if (!tok) continue;
        const firstWord = tok.split(/\s+/)[0];
        if (tok.length >= 4 && q.includes(tok)) return m;
        if (firstWord.length >= 4 && q.includes(firstWord)) return m;
        if (firstWord.length === 3) {
          const re = new RegExp('\\b' + firstWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
          if (re.test(q)) return m;
        }
      }
      const saltWord = String(m.chemical_salt || '').toLowerCase().split(/[\s(+]/)[0];
      if (saltWord.length >= 5 && q.includes(saltWord)) return m;
    }
    return null;
  }

  function buildOfflineFallbackReply(query) {
    const q = String(query || '').toLowerCase();
    if (q.includes('kendra') || q.includes('store') || q.includes('केंद्र') || q.includes('गोरखपुर') || q.includes('gorakhpur')) {
      const info = DATA.KENDRA_INFO || {};
      const areas = (info.areas || []).map((a) => '- ' + (state.lang === 'en' ? a.en : a.hi)).join('\n');
      return (state.lang === 'en'
        ? (info.verifyNote_en || '') + '\n\n' + (info.city_en || '') + ':\n' + areas
        : (info.verifyNote_hi || '') + '\n\n' + (info.city_hi || '') + ':\n' + areas);
    }

    const med = matchLocalMedicine(query);
    if (med) {
      if (state.lang === 'en') {
        return (
          '**' + med.brand_name + '** (' + med.chemical_salt + ')\n' +
          'Generic alternative: ' + med.generic_salt_name + '\n' +
          'Pack: ' + med.pack_size_en + '\n' +
          'Indicative MRP: ' + formatMoney(med.branded_mrp) + ' | Jan Aushadhi ref: ' + formatMoney(med.jan_aushadhi_rate) + ' (~' + med.savings_pct + '% difference)\n' +
          'Precautions: ' + med.precautions_en + '\n\n' +
          'Consult a registered doctor or pharmacist before switching medicines.'
        );
      }
      return (
        '**' + med.brand_name + '** (' + med.chemical_salt + ')\n' +
        'समान जेनेरिक विकल्प: ' + med.generic_salt_name_hi + '\n' +
        'पैक साइज: ' + med.pack_size_hi + '\n' +
        'ब्रांडेड MRP: ' + formatMoney(med.branded_mrp) + ' | जन औषधि संदर्भ: ' + formatMoney(med.jan_aushadhi_rate) + ' (~' + med.savings_pct + '% अंतर)\n' +
        'सावधानियां: ' + med.precautions_hi + '\n\n' +
        'दवा बदलने से पहले अपने डॉक्टर या फार्मासिस्ट से सलाह अवश्य लें।'
      );
    }

    return state.lang === 'en'
      ? 'I am currently showing local reference catalog help (Demo Fallback). Mention a medicine or active salt (e.g., Paracetamol 650, Metformin 500, Telma-H) to check indicative rates and precautions. Always consult a doctor or pharmacist before changing medicines.'
      : 'अभी स्थानीय संदर्भ सूची से उत्तर दिखाया जा रहा है (डेमो फ़ॉलबैक)। संदर्भ दर व सावधानी जानने के लिए दवा या साल्ट का नाम लिखें (जैसे: Paracetamol 650, Metformin 500, Telma-H)। दवा बदलने से पहले डॉक्टर या फार्मासिस्ट से अवश्य पूछें।';
  }

  async function sendChatMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text || state.chatLoading) return;
    if (text.length > MAX_CHAT_LENGTH) {
      showToast(t('chatTooLong'), 'warn');
      return;
    }

    const priorHistory = state.chatMessages
      .filter((m) => !m.isGreeting && !m.isError)
      .slice(-MAX_CHAT_HISTORY)
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }));

    state.chatMessages.push({ role: 'user', text });
    state.chatLoading = true;
    const input = $('chat-input');
    if (input) input.value = '';
    const sendBtn = $('btn-chat-send');
    if (sendBtn) sendBtn.disabled = true;
    renderChatMessages();

    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: priorHistory,
          lang: state.lang
        })
      });

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data || typeof data.reply !== 'string') {
        throw new Error('chat_unavailable');
      }

      setChatModeBadge(data.mode === 'live' ? 'live' : 'demo');
      state.chatMessages.push({
        role: 'model',
        text: data.reply,
        redFlag: Boolean(data.redFlag),
        redFlagNotice: data.redFlagNotice || ''
      });
    } catch (_) {
      const localFlag = detectLocalRedFlag(text);
      const reply = buildOfflineFallbackReply(text);
      setChatModeBadge('demo');
      state.chatMessages.push({
        role: 'model',
        text: reply,
        redFlag: localFlag.redFlag,
        redFlagNotice: localFlag.redFlag ? buildLocalRedFlagNotice(localFlag.selfHarm) : ''
      });
      showToast(t('toastChatOfflineFallback'), 'info');
    } finally {
      state.chatLoading = false;
      if (sendBtn) sendBtn.disabled = false;
      renderChatMessages();
    }
  }

  /* ------------------------------------------------------------------------
   * Event Binding & Initialization
   * ------------------------------------------------------------------------ */
  function bindEvents() {
    // Route links (header, footer, tiles, drawer, bottom nav)
    document.addEventListener('click', (ev) => {
      const routeEl = ev.target.closest('[data-route]');
      if (routeEl) {
        ev.preventDefault();
        navigateTo(routeEl.getAttribute('data-route'));
        return;
      }
      const authTrigger = ev.target.closest('[data-open-auth]');
      if (authTrigger) {
        ev.preventDefault();
        openAuthModal(authTrigger.getAttribute('data-open-auth'));
        return;
      }
      const chatTrigger = ev.target.closest('[data-open-chat]');
      if (chatTrigger) {
        ev.preventDefault();
        openChatDrawer();
      }
    });

    // Hash navigation
    window.addEventListener('hashchange', () => {
      const res = resolveRouteFromHash();
      navigateTo(res.route, false);
      if (res.scrollTarget) {
        const el = $(res.scrollTarget);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    });

    // More dropdown
    const moreBtn = $('nav-more-btn');
    if (moreBtn) {
      moreBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const menu = $('nav-more-menu');
        if (menu && menu.classList.contains('open')) closeNavMore();
        else openNavMore();
      });
    }
    document.addEventListener('click', (ev) => {
      const moreWrap = ev.target.closest('.nav-more');
      if (!moreWrap) closeNavMore();
    });

    // Language toggles
    document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => applyLanguage(btn.getAttribute('data-lang')));
    });

    // Theme toggles
    const themeBtn = $('btn-theme-toggle');
    const drawerThemeBtn = $('btn-drawer-theme');
    if (themeBtn) themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
    if (drawerThemeBtn) drawerThemeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));

    // Header auth buttons
    if ($('btn-header-login')) $('btn-header-login').addEventListener('click', () => openAuthModal('login'));
    if ($('btn-header-logout')) $('btn-header-logout').addEventListener('click', handleLogout);
    if ($('btn-drawer-logout')) $('btn-drawer-logout').addEventListener('click', handleLogout);

    // Mobile drawer controls
    if ($('btn-hamburger')) $('btn-hamburger').addEventListener('click', openMobileDrawer);
    if ($('btn-close-drawer')) $('btn-close-drawer').addEventListener('click', () => closeMobileDrawer(true));
    if ($('mobile-drawer-overlay')) $('mobile-drawer-overlay').addEventListener('click', () => closeMobileDrawer(true));

    // Auth modal controls
    if ($('btn-close-auth')) $('btn-close-auth').addEventListener('click', () => closeAuthModal(true));
    if ($('auth-modal')) {
      $('auth-modal').addEventListener('click', (ev) => {
        if (ev.target === $('auth-modal')) closeAuthModal(true);
      });
    }
    document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
      tab.addEventListener('click', () => setAuthMode(tab.getAttribute('data-auth-tab')));
    });
    if ($('auth-form')) $('auth-form').addEventListener('submit', handleAuthSubmit);

    // Global Search modal controls
    if ($('btn-open-search')) $('btn-open-search').addEventListener('click', openSearchModal);
    if ($('btn-close-search')) $('btn-close-search').addEventListener('click', () => closeSearchModal(true));
    if ($('global-search-modal')) {
      $('global-search-modal').addEventListener('click', (ev) => {
        if (ev.target === $('global-search-modal')) closeSearchModal(true);
      });
    }
    if ($('global-search-input')) {
      $('global-search-input').addEventListener('input', (ev) => renderGlobalSearchResults(ev.target.value));
    }

    // Chat drawer controls
    if ($('btn-close-chat')) $('btn-close-chat').addEventListener('click', () => closeChatDrawer(true));
    if ($('chat-drawer-overlay')) $('chat-drawer-overlay').addEventListener('click', () => closeChatDrawer(true));
    if ($('btn-chat-clear')) {
      $('btn-chat-clear').addEventListener('click', () => {
        resetChat();
        showToast(t('toastChatCleared'), 'info');
      });
    }
    document.querySelectorAll('.chat-preset-btn[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = btn.getAttribute('data-preset');
        sendChatMessage(t('chatPreset' + idx + 'Query'));
      });
    });
    if ($('chat-form')) {
      $('chat-form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        sendChatMessage($('chat-input') ? $('chat-input').value : '');
      });
    }
    if ($('chat-input')) {
      $('chat-input').addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          sendChatMessage($('chat-input').value);
        }
      });
    }

    // Scanner dropzone & actions
    const dropzone = $('scan-dropzone');
    const fileInput = $('rx-file-input');
    if (dropzone && fileInput) {
      dropzone.addEventListener('click', () => fileInput.click());
      dropzone.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          fileInput.click();
        }
      });
      dropzone.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
      dropzone.addEventListener('drop', (ev) => {
        ev.preventDefault();
        dropzone.classList.remove('dragover');
        if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
          handleRxFileSelection(ev.dataTransfer.files[0]);
        }
      });
      fileInput.addEventListener('change', (ev) => {
        if (ev.target.files && ev.target.files[0]) {
          handleRxFileSelection(ev.target.files[0]);
        }
      });
    }
    if ($('btn-start-scan')) $('btn-start-scan').addEventListener('click', handleStartScan);
    if ($('btn-show-sample-result')) {
      $('btn-show-sample-result').addEventListener('click', () => {
        if (state.selectedSampleId) buildAndRenderDemoSampleResult(state.selectedSampleId, false);
        else selectDemoSample('sample1');
      });
    }
    if ($('btn-reset-scan')) $('btn-reset-scan').addEventListener('click', handleResetScan);
    if ($('btn-voice-play')) $('btn-voice-play').addEventListener('click', speakDosage);
    if ($('btn-voice-stop')) $('btn-voice-stop').addEventListener('click', stopSpeech);
    if ($('btn-whatsapp-share')) $('btn-whatsapp-share').addEventListener('click', shareOnWhatsApp);
    if ($('btn-print-slip')) {
      $('btn-print-slip').addEventListener('click', () => {
        if (!state.currentScanResult) return;
        window.print();
      });
    }

    // Pharmacist desk controls
    if ($('btn-rx-zoom-in')) {
      $('btn-rx-zoom-in').addEventListener('click', () => {
        state.pharmaZoom = Math.min(2.4, Number((state.pharmaZoom + 0.2).toFixed(1)));
        applyPharmacistTransform();
      });
    }
    if ($('btn-rx-zoom-out')) {
      $('btn-rx-zoom-out').addEventListener('click', () => {
        state.pharmaZoom = Math.max(0.8, Number((state.pharmaZoom - 0.2).toFixed(1)));
        applyPharmacistTransform();
      });
    }
    if ($('btn-rx-rotate')) {
      $('btn-rx-rotate').addEventListener('click', () => {
        state.pharmaRotate = (state.pharmaRotate + 90) % 360;
        applyPharmacistTransform();
      });
    }
    if ($('btn-rx-reset-view')) {
      $('btn-rx-reset-view').addEventListener('click', () => {
        state.pharmaZoom = 1;
        state.pharmaRotate = 0;
        applyPharmacistTransform();
      });
    }
    if ($('pharma-notes')) {
      $('pharma-notes').addEventListener('input', (ev) => {
        const st = state.pharmacistCasesState[state.pharmacistCaseId];
        if (st) st.note = ev.target.value;
      });
    }
    if ($('btn-pharma-approve')) {
      $('btn-pharma-approve').addEventListener('click', () => {
        const st = state.pharmacistCasesState[state.pharmacistCaseId];
        if (!st) return;
        if (!st.checklist.every(Boolean)) {
          showToast(t('toastPharmaApproveNeedCheck'), 'warn');
          return;
        }
        st.status = 'approved';
        renderPharmacistDesk();
        showToast(t('toastPharmaApproved'), 'success');
      });
    }
    if ($('btn-pharma-flag')) {
      $('btn-pharma-flag').addEventListener('click', () => {
        const st = state.pharmacistCasesState[state.pharmacistCaseId];
        if (!st) return;
        st.status = 'flagged';
        renderPharmacistDesk();
        showToast(t('toastPharmaFlagged'), 'warn');
      });
    }
    if ($('btn-pharma-clearer')) {
      $('btn-pharma-clearer').addEventListener('click', () => {
        const st = state.pharmacistCasesState[state.pharmacistCaseId];
        if (!st) return;
        st.clearerRequested = true;
        st.status = 'flagged';
        renderPharmacistDesk();
        showToast(t('toastPharmaClearer'), 'info');
      });
    }
    if ($('btn-pharma-reset')) {
      $('btn-pharma-reset').addEventListener('click', () => {
        const st = state.pharmacistCasesState[state.pharmacistCaseId];
        if (!st) return;
        st.status = 'pending';
        st.checklist = st.checklist.map(() => false);
        st.note = '';
        st.clearerRequested = false;
        renderPharmacistDesk();
        showToast(t('toastResetDone'), 'info');
      });
    }

    // Catalog search & resets
    if ($('catalog-search-input')) {
      $('catalog-search-input').addEventListener('input', (ev) => {
        state.catalogQuery = ev.target.value;
        renderCatalogTable();
      });
    }
    if ($('btn-reset-catalog')) $('btn-reset-catalog').addEventListener('click', resetCatalogFilters);
    if ($('btn-reset-catalog-empty')) $('btn-reset-catalog-empty').addEventListener('click', resetCatalogFilters);

    // Keyboard shortcuts: Escape & Ctrl/Cmd+K
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        closeAllOverlays();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        openSearchModal();
      }
    });

    // Resize listener: auto-close mobile drawer & nav-more menu across 960px
    window.addEventListener('resize', () => {
      if (window.innerWidth > 960) {
        closeMobileDrawer(false);
      } else {
        closeNavMore();
      }
    });
  }

  function init() {
    const savedTheme = safeStorageGet(STORAGE_KEYS.theme);
    const savedLang = safeStorageGet(STORAGE_KEYS.lang);
    state.user = loadSavedUser();
    initPharmacistState();

    applyTheme(savedTheme === 'dark' ? 'dark' : 'light');
    resetChat();
    bindEvents();
    applyLanguage(savedLang === 'hi' ? 'hi' : 'en');
    initHeroShowcase();
    initSpotlightCards();
    initScrollytelling();
    initCountUps();
    initScrollTransitions();

    const initial = resolveRouteFromHash();
    navigateTo(initial.route, false);
    if (initial.scrollTarget) {
      const el = $(initial.scrollTarget);
      if (el) el.scrollIntoView({ behavior: 'auto' });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
