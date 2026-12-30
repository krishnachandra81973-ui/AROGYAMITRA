(function () {
  'use strict';

  const DATA = window.AROGYA_DATA || {};
  const I18N = window.AROGYA_I18N || {};

  const STORAGE_KEYS = {
    lang: 'arogyamitra_lang_v2',
    theme: 'arogyamitra_theme_v3'
  };
  const LEGACY_STORAGE_KEYS = [
    'dosemitra_user',
    'dosemitra_lang',
    'dosemitra_theme',
    'dosemitra_token',
    'arogyamitra_user',
    'arogyamitra_token',
    'arogyamitra_theme',
    'arogyamitra_theme_v2',
    'arogyamitra_lang'
  ];

  const VALID_ROUTES = [
    'landing',
    'home',
    'triage',
    'scanner',
    'store-confirm',
    'catalog',
    'orders',
    'work',
    'roadmap',
    'about'
  ];
  const MORE_ROUTES = new Set(['store-confirm', 'work', 'about']);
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
    23: { image: 'assets/hero-rx-1.svg', conf: 96, tabLabel: 'Januvia 100' },
    14: { image: 'assets/hero-rx-2.svg', conf: 94, tabLabel: 'Telma-H' },
    25: { image: 'assets/hero-rx-3.svg', conf: 93, tabLabel: 'Rosuvas 10' },
    26: { image: 'assets/hero-rx-4.svg', conf: 82, tabLabel: 'Augmentin' }
  };
  const SAMPLE_PREVIEW_MAP = {
    sample1: 'assets/hero-rx-1.svg',
    sample2: 'assets/hero-rx-2.svg',
    sample3: 'assets/hero-rx-4.svg',
    sample4: 'assets/hero-rx-2.svg',
    media_1791218841325: 'assets/hero-rx-3.svg',
    sample5: 'assets/hero-rx-3.svg'
  };
  const TICKER_MEDICINE_IDS = [23, 22, 14, 25, 26, 8, 11, 31, 40, 19];

  const state = {
    lang: 'en',
    theme: 'light',
    user: null,
    route: 'landing',
    heroShowcaseIdx: 0,
    scrollyActiveIdx: 0,
    selectedCategory: 'all',
    catalogQuery: '',
    selectedSampleId: null,
    uploadedFile: null, // { dataUrl, mimeType, name, size }
    currentScanResult: null,
    scanLoading: false,
    chatMessages: [],
    chatTriageContext: {},
    chatFollowUpQuestions: [],
    chatMode: 'checking',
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
      /* ignore */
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
    const base = t('chatRedFlagBanner');
    return selfHarm ? base + ' Tele-MANAS (24x7): 14416.' : base;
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
    if (mainIcon) mainIcon.setAttribute('href', iconHref);

    const toggleBtn = $('btn-theme-toggle');
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', String(state.theme === 'dark'));

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', state.theme === 'dark' ? '#061114' : '#FAF7F1');
  }

  function updateDynamicDatasetCounts() {
    const total = (DATA.MEDICINES_DATA || []).length || 90;
    const isEn = state.lang === 'en';
    const heroTrust = $('hero-trust-med-count');
    if (heroTrust) {
      heroTrust.textContent = isEn ? total + ' Govt Salt Medicines' : total + ' सरकारी साल्ट दवाएं';
    }
    const kpiMedCount = $('kpi-med-count');
    if (kpiMedCount) kpiMedCount.textContent = String(total);

    const impactCount = $('impact-med-count');
    if (impactCount) {
      impactCount.setAttribute('data-count-to', String(total));
      impactCount.textContent = String(total);
    }

    const kpiSamples = $('kpi-sample-count');
    if (kpiSamples) {
      kpiSamples.textContent = String(Object.keys(DATA.SAMPLES_DATA || {}).length || 5);
    }
  }

  function applyLanguage(lang) {
    const nextLang = lang === 'hi' ? 'hi' : 'en';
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
        ? '<span class="brand-arogya">आरोग्य</span><span class="brand-mitra">मित्र</span>'
        : '<span class="brand-arogya">Arogya</span><span class="brand-mitra">Mitra</span>';
    });

    updateDynamicDatasetCounts();
    renderAuthUI();
    renderLandingDynamic();
    renderScannerSamples();
    updateScannerStatusUI();
    if (state.currentScanResult) {
      renderScanResultsTable(state.currentScanResult);
    }
    renderCatalogPills();
    renderCatalogTable();
    renderRoadmap();
    syncChatLanguage();

    if (window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.onLanguageChange === 'function') {
      window.ArogyaMitraPlatform.onLanguageChange(nextLang);
    }
  }

  /* ------------------------------------------------------------------------
   * Routing
   * ------------------------------------------------------------------------ */
  function resolveRouteFromHash() {
    const raw = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
    if (raw === 'privacy' || raw === 'terms') {
      return { route: 'about', scrollTarget: raw };
    }
    if (raw === 'pharmacist') {
      return { route: 'store-confirm', scrollTarget: null };
    }
    if (raw === 'admin') {
      window.location.replace('/admin');
      return { route: 'landing', scrollTarget: null };
    }
    if (VALID_ROUTES.includes(raw)) {
      return { route: raw, scrollTarget: null };
    }
    return { route: 'landing', scrollTarget: null };
  }

  function navigateTo(route, updateHash) {
    if (route === 'admin') {
      window.location.assign('/admin');
      return;
    }
    const normalized = route === 'pharmacist' ? 'store-confirm' : route;
    const target = VALID_ROUTES.includes(normalized) ? normalized : 'landing';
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
    window.setTimeout(refreshRevealsForActivePage, 120);

    if (window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.onRouteChange === 'function') {
      window.ArogyaMitraPlatform.onRouteChange(target);
    }
  }

  /* ------------------------------------------------------------------------
   * 2D Scroll Motion Engine
   * ------------------------------------------------------------------------ */
  let revealObserver = null;
  let scrollRafId = 0;
  let revealDebounceTimer = 0;
  let savingsAnimRafId = 0;
  let rxSwitchTimer = 0;
  let lastHeroSavings = null;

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

  function scheduleDebouncedRevealCheck() {
    if (revealDebounceTimer) return;
    revealDebounceTimer = window.setTimeout(() => {
      revealDebounceTimer = 0;
      refreshRevealsForActivePage();
    }, 80);
  }

  function requestScrollUpdate() {
    if (!scrollRafId) {
      scrollRafId = window.requestAnimationFrame(updateScrollMetrics);
    }
    scheduleDebouncedRevealCheck();
  }

  function revealElement(el) {
    if (el) {
      el.classList.add('is-revealed');
      if (revealObserver) revealObserver.unobserve(el);
    }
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
    const revealThresholdY = vh * 1.15;
    nodes.forEach((el) => {
      if (el.classList.contains('is-revealed')) return;
      const rect = el.getBoundingClientRect();
      if (rect.top <= revealThresholdY) {
        revealElement(el);
      } else {
        revealObserver.observe(el);
      }
    });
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
        }
      });
    }, { threshold: 0.02, rootMargin: '0px 0px 140px 0px' });

    allNodes.forEach((el) => revealObserver.observe(el));
    updateScrollMetrics();
    refreshRevealsForActivePage();
    window.setTimeout(refreshRevealsForActivePage, 200);
  }

  function initFooterFabObserver() {
    const footer = document.querySelector('.site-footer');
    const fab = $('desktop-ai-fab');
    if (!footer || !fab) return;

    let fabRafId = 0;
    const syncFabOverlap = () => {
      fabRafId = 0;
      const rect = footer.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const visibleFooterPx = Math.max(0, Math.round(vh - rect.top));
      const overlapping = visibleFooterPx > 0;
      fab.classList.toggle('fab-above-footer', overlapping);
      if (overlapping) {
        const clampedLift = Math.min(visibleFooterPx + 16, Math.max(120, vh - 140));
        fab.style.setProperty('--fab-footer-lift', clampedLift + 'px');
      } else {
        fab.style.removeProperty('--fab-footer-lift');
      }
    };

    const requestFabSync = () => {
      if (!fabRafId) fabRafId = window.requestAnimationFrame(syncFabOverlap);
    };

    if (typeof window.IntersectionObserver === 'function') {
      const fabObserver = new window.IntersectionObserver(() => {
        requestFabSync();
      }, { threshold: [0, 0.05, 0.15, 0.5, 1] });
      fabObserver.observe(footer);
    }

    window.addEventListener('scroll', requestFabSync, { passive: true });
    window.addEventListener('resize', requestFabSync, { passive: true });
    syncFabOverlap();
  }

  /* ------------------------------------------------------------------------
   * Overlays, Drawers & Dropdowns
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

  function openAuthModal() {
    closeMobileDrawer(false);
    closeNavMore();
    closeSearchModal(false);
    rememberFocus();
    const modal = $('auth-modal');
    if (modal) {
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
    }
    syncBodyScrollLock();
    const focusEl = $('auth-full-name');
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
   * Auth UI Rendering (backed by server session via js/platform.js)
   * ------------------------------------------------------------------------ */
  function renderAuthUI() {
    const signedIn = Boolean(state.user && state.user.email);
    const displayName = signedIn ? (state.user.full_name || state.user.name || state.user.email) : t('dashDefaultName');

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
    if (headerUserName && signedIn) headerUserName.textContent = displayName;

    if (drawerLogin) drawerLogin.classList.toggle('hidden', signedIn);
    if (drawerRegister) drawerRegister.classList.toggle('hidden', signedIn);
    if (drawerUserCard) drawerUserCard.classList.toggle('hidden', !signedIn);
    if (drawerUserName && signedIn) {
      drawerUserName.textContent = displayName + ' · ' + t('dashBadgeSignedIn');
    }

    if (dashName) dashName.textContent = displayName;
    if (dashBadge) {
      dashBadge.textContent = signedIn ? t('dashBadgeSignedIn') : t('dashBadgeDemo');
      dashBadge.className = 'badge ' + (signedIn ? 'badge-success' : 'badge-neutral');
    }
  }

  function updateHeaderNotifBadge(unreadCount) {
    const count = Math.max(0, Number(unreadCount || 0));
    const headerBadge = $('header-notif-badge');
    const homeBadge = $('home-notif-unread-badge');
    if (headerBadge) {
      headerBadge.textContent = String(count);
      headerBadge.classList.toggle('hidden', count === 0);
    }
    if (homeBadge) {
      homeBadge.textContent = String(count);
      homeBadge.classList.toggle('hidden', count === 0);
    }
  }

  /* ------------------------------------------------------------------------
   * Landing Dynamic Views
   * ------------------------------------------------------------------------ */
  function getHeroShowcaseItems() {
    const items = DATA.LANDING_COMPARISON || [];
    return items.slice(0, 4).map((m) => {
      const meta = HERO_SHOWCASE_META[m.id] || {
        image: 'assets/hero-rx-1.svg',
        conf: 92,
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

  function animateSavingsNumber(el, targetVal) {
    if (!el) return;
    const target = Math.round(Number(targetVal) || 0);
    if (savingsAnimRafId) {
      window.cancelAnimationFrame(savingsAnimRafId);
      savingsAnimRafId = 0;
    }
    const startVal = Number.isFinite(lastHeroSavings) ? lastHeroSavings : target;
    lastHeroSavings = target;

    if (prefersReducedMotion() || startVal === target) {
      el.textContent = '₹' + target;
      return;
    }

    const duration = 380;
    const startTime = performance.now();
    const tick = (now) => {
      const tProg = Math.min(1, Math.max(0, (now - startTime) / duration));
      const eased = 1 - Math.pow(1 - tProg, 3);
      const current = Math.round(startVal + (target - startVal) * eased);
      el.textContent = '₹' + current;
      if (tProg < 1) {
        savingsAnimRafId = window.requestAnimationFrame(tick);
      } else {
        savingsAnimRafId = 0;
        el.textContent = '₹' + target;
      }
    };
    savingsAnimRafId = window.requestAnimationFrame(tick);
  }

  function applyHeroShowcaseContent(active) {
    const m = active.med;
    const isEn = state.lang === 'en';
    const pack = isEn ? m.pack_size_en : m.pack_size_hi;

    const img = $('rx-showcase-img');
    if (img) {
      img.src = active.image;
      img.alt = (isEn ? 'Sample prescription preview for ' : 'सैंपल पर्ची झलक: ') + m.brand_name;
    }

    const demoTag = $('rx-showcase-demo-tag');
    if (demoTag) {
      demoTag.textContent = m.source_registry || 'PMBJP / NLEM';
      demoTag.className = 'badge badge-primary';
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
    animateSavingsNumber(saveEl, m.savings_amount);

    const catBtn = $('rx-showcase-catalog-btn');
    if (catBtn) catBtn.textContent = isEn ? 'View in Catalog' : 'सूची में देखें';
  }

  function renderHeroShowcase(withTransition) {
    const items = getHeroShowcaseItems();
    if (!items.length) return;
    const idx = Math.max(0, Math.min(items.length - 1, state.heroShowcaseIdx));
    state.heroShowcaseIdx = idx;
    const active = items[idx];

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

    if (rxSwitchTimer) {
      window.clearTimeout(rxSwitchTimer);
      rxSwitchTimer = 0;
    }

    const targets = document.querySelectorAll('.rx-transition-target');
    if (!withTransition || prefersReducedMotion() || !targets.length) {
      targets.forEach((el) => el.classList.remove('is-switching'));
      applyHeroShowcaseContent(active);
      return;
    }

    targets.forEach((el) => el.classList.add('is-switching'));
    rxSwitchTimer = window.setTimeout(() => {
      rxSwitchTimer = 0;
      applyHeroShowcaseContent(active);
      targets.forEach((el) => el.classList.remove('is-switching'));
    }, 140);
  }

  function initHeroShowcase() {
    const tabs = document.querySelectorAll('.rx-demo-tab[data-rx-tab-idx]');
    if (!tabs.length) return;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const nextIdx = Number(tab.getAttribute('data-rx-tab-idx')) || 0;
        if (nextIdx === state.heroShowcaseIdx) return;
        state.heroShowcaseIdx = nextIdx;
        renderHeroShowcase(true);
      });
      tab.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const dir = ev.key === 'ArrowRight' ? 1 : -1;
          const total = tabs.length;
          state.heroShowcaseIdx = (state.heroShowcaseIdx + dir + total) % total;
          renderHeroShowcase(true);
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

    setText('hero-signin-prefix', isEn ? 'Verified patient access:' : 'सत्यापित मरीज़ प्रवेश:');
    setText('bento-rx-head-label', isEn ? 'Sample Rx · Salt Match · Store Verified' : 'सैंपल पर्ची · साल्ट मिलान · स्टोर सत्यापित');
    setText('bento-rx-head-badge', isEn ? '4 Lines Matched' : '4 लाइनें मिलान');
    setText('bento-rx-summary-label', isEn ? 'Readiness & Avg. Confidence' : 'तैयारी और औसत सटीकता');
    setText('bento-rx-chip-1', isEn ? '3 Salt Ready' : '3 साल्ट तैयार');
    setText('bento-rx-chip-2', isEn ? '1 Store Check' : '1 स्टोर जांच');
    setText('bento-rx-foot-label', isEn ? 'Licensed pharmacist + Admin approval required before patient release' : 'मरीज़ को दिखाने से पहले लाइसेंसी फार्मासिस्ट व एडमिन स्वीकृति अनिवार्य');

    setText('bento-mock-warn-sub', isEn ? 'Verify 1mg vs 2mg at partner medical store' : 'पार्टनर मेडिकल स्टोर से 1mg बनाम 2mg सत्यापित कराएं');
    setText('bento-bar-brand-label', isEn ? 'Januvia 100 (MRP)' : 'Januvia 100 (ब्रांडेड MRP)');
    setText('bento-bar-gen-label', isEn ? 'Sitagliptin 100mg (PMBJP)' : 'Sitagliptin 100mg (जन औषधि)');
    setText('bento-chk-1', isEn ? 'Original Rx image inspected by store' : 'मेडिकल स्टोर द्वारा मूल पर्ची की जांच');
    setText('bento-chk-2', isEn ? '100% exact medicine & salt confirmed' : '100% सटीक दवा व सक्रिय साल्ट की पुष्टि');
    setText('bento-chk-3', isEn ? 'Patient notified + scanner accuracy trained' : 'मरीज़ को सूचना व स्कैनर सटीकता अपडेट');

    setText('scrolly-sign-1-title', isEn ? 'Admin Gate' : 'एडमिन गेट');
    setText('scrolly-sign-1-pill', isEn ? 'Routed' : 'रूटेड');
    setText('scrolly-sign-2-title', isEn ? 'Pharmacist Check' : 'फार्मासिस्ट जांच');
    setText('scrolly-sign-2-pill', isEn ? '100% Verified' : '100% सत्यापित');
    setText('scrolly-sign-3-title', isEn ? 'Patient Release' : 'मरीज़ रिलीज़');
    setText('scrolly-sign-3-pill', isEn ? 'COD Ready' : 'COD तैयार');
    setText('scrolly-sign-1', isEn ? 'Admin routes Rx to partner store' : 'एडमिन द्वारा पार्टनर स्टोर को रूटिंग');
    setText('scrolly-sign-2', isEn ? 'Store confirms 100% medicine & salt' : 'स्टोर द्वारा 100% दवा व साल्ट पुष्टि');
    setText('scrolly-sign-3', isEn ? 'Patient notification & scanner feedback saved' : 'मरीज़ को सूचना व फीडबैक सुरक्षित');
    setText('scrolly-cap-0', isEn ? '112 Emergency Guardrail + Partner Doctor Booking' : '112 आपात सुरक्षा + पार्टनर डॉक्टर बुकिंग');
    setText('scrolly-cap-1', isEn ? 'PMBJP / NLEM-2022 / CDSCO matching with numeric % confidence' : 'PMBJP / NLEM-2022 / CDSCO मिलान व (%) सटीकता स्कोर');
    setText('scrolly-cap-2', isEn ? '100% verified prescriptions appear in patient notifications' : '100% पुष्ट पर्चियां मरीज़ की सूचनाओं में दिखती हैं');
    setText('scrolly-cap-3', isEn ? 'Cash-on-Delivery checkout for medicines & home lab tests' : 'दवा व होम लैब टेस्ट के लिए कैश ऑन डिलीवरी (COD)');

    setText('rx-perk-1', isEn ? 'Private cloud storage & DPDP Act 2023 consent log' : 'निजी क्लाउड स्टोरेज व DPDP अधिनियम 2023 सहमति लॉग');
    setText('rx-perk-2', isEn ? 'Licensed pharmacist & Admin final approval gate' : 'लाइसेंसी फार्मासिस्ट व एडमिन अंतिम स्वीकृति गेट');
    setText('rx-perk-3', isEn ? 'Live verification alerts & Jan Aushadhi COD ordering' : 'लाइव सत्यापन सूचना व जन औषधि COD ऑर्डरिंग');
    setText('rx-sample-eyebrow', isEn ? 'Read-Only Sample Output Preview' : 'रीड-ओनली सैंपल आउटपुट प्रीव्यू');
    setText('rx-sample-lock-label', isEn ? 'Admin Final Approval Required' : 'एडमिन अंतिम स्वीकृति अनिवार्य');
    setText('rx-sample-title', isEn ? 'Verified & Admin-Approved Scan Output' : 'सत्यापित व एडमिन-स्वीकृत स्कैन आउटपुट');
    setText('rx-sample-sub', isEn ? 'Illustrative sample preview showing exact line-by-line safety gating — no fake submission possible.' : 'सुरक्षा गेटिंग दिखाने हेतु केवल उदाहरण प्रीव्यू — बिना साइन-इन कोई सबमिशन नहीं।');
    setText('rx-sample-read-label', isEn ? 'Readability Check' : 'पठनीयता जांच');
    setText('rx-sample-read-score', isEn ? '4 of 5 = 80%' : '5 में से 4 = 80%');
    setText('rx-sample-alt-1', isEn ? 'Jan Aushadhi same-salt:' : 'जन औषधि समान साल्ट:');
    setText('rx-sample-alt-2', isEn ? 'Jan Aushadhi same-salt:' : 'जन औषधि समान साल्ट:');
    setText('rx-sample-unread-title', isEn ? 'Line 3 · Unclear Handwriting' : 'लाइन 3 · अस्पष्ट लिखावट');
    setText('rx-sample-unread-note', isEn ? 'Flagged for doctor check or retake — never guessed' : 'डॉक्टर जांच या रीटेक हेतु चिह्नित — कोई अनुमान नहीं');
    setText('rx-sample-foot-text', isEn ? 'Read-only preview · Real prescriptions release only after licensed Pharmacist + Admin sign-off.' : 'रीड-ओनली प्रीव्यू · असली पर्चियां केवल फार्मासिस्ट + एडमिन स्वीकृति के बाद खुलती हैं।');

    setText('impact-sub-1', isEn ? '9 therapeutic categories' : '9 प्रमुख उपचार श्रेणियां');
    setText('impact-sub-2', isEn ? 'PMBJP / NLEM-2022 benchmark' : 'PMBJP / NLEM-2022 मानक');
    setText('impact-sub-3', isEn ? 'Partner medical-store verification' : 'पार्टनर मेडिकल स्टोर सत्यापन');
  }

  function initSpotlightCards() {
    if (prefersReducedMotion()) return;
    const isTouchOnly = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
    if (isTouchOnly) return;

    const SELECTOR = '.lux-sheen, .lux-sheen-bg, .spotlight-card, .bento-card, .scrolly-step, .pricing-card, .impact-card';
    document.addEventListener('pointermove', (ev) => {
      if (ev.pointerType === 'touch') return;
      const target = ev.target && ev.target.closest ? ev.target.closest(SELECTOR) : null;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      target.style.setProperty('--mx', x.toFixed(1) + 'px');
      target.style.setProperty('--my', y.toFixed(1) + 'px');
    }, { passive: true });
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
      const duration = 900;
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
   * Upgraded Prescription Scanner (/api/scan + Govt Salt Dataset + Submit)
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
        const thumbSrc = SAMPLE_PREVIEW_MAP[s.id] || s.image;
        return (
          '<button type="button" class="sample-card' + (selected ? ' selected' : '') + '" data-sample-id="' + escapeHtml(s.id) + '" aria-pressed="' + String(selected) + '">' +
            '<img class="sample-thumb" src="' + escapeHtml(thumbSrc) + '" alt="' + escapeHtml(label) + '" loading="lazy">' +
            '<span class="sample-card-title">' + escapeHtml(label) + '</span>' +
            '<span class="sample-card-meta">' +
              '<span class="badge badge-primary">' + escapeHtml(t('demoSamplePill')) + '</span>' +
              '<span>' + escapeHtml(countText) + '</span>' +
            '</span>' +
          '</button>'
        );
      })
      .join('');

    grid.querySelectorAll('.sample-card[data-sample-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectAndScanSample(btn.getAttribute('data-sample-id'));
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
      } else if (state.currentScanResult) {
        key = 'previewStatusLiveDone';
        bClass = 'badge-success';
      } else if (state.uploadedFile) {
        key = 'previewStatusCustom';
        bClass = 'badge-primary';
      } else if (state.selectedSampleId) {
        key = 'previewStatusSample';
        bClass = 'badge-primary';
      }
    }

    if (statusText) statusText.textContent = t(key);
    if (previewBadge) {
      previewBadge.textContent = t(key);
      previewBadge.className = 'badge ' + bClass;
    }
    if (modeBadge) {
      const isLive = Boolean(state.currentScanResult && state.currentScanResult.ocrSource === 'gemini-vision');
      modeBadge.textContent = isLive ? t('scanModeLive') : t('scanModeDemo');
      modeBadge.className = 'badge ' + (isLive ? 'badge-success' : 'badge-primary');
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

  async function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('read_failed'));
      reader.readAsDataURL(blob);
    });
  }

  async function selectAndScanSample(sampleId) {
    const samplesObj = DATA.SAMPLES_DATA || {};
    const sample = samplesObj[sampleId];
    if (!sample) return;

    stopSpeech();
    state.selectedSampleId = sampleId;
    const fileInput = $('rx-file-input');
    if (fileInput) fileInput.value = '';

    hideScanUnconfigured();
    renderScannerSamples();
    setPreviewImage(SAMPLE_PREVIEW_MAP[sampleId] || sample.image, state.lang === 'en' ? sample.label_en : sample.label_hi);

    // Load actual sample image bytes for blur check & consent-gated submission
    try {
      const imgResp = await fetch(sample.image);
      if (imgResp.ok) {
        const blob = await imgResp.blob();
        const dataUrl = await blobToDataUrl(blob);
        state.uploadedFile = {
          dataUrl,
          mimeType: sample.mimeType || blob.type || 'image/jpeg',
          name: sampleId + '.jpg',
          size: blob.size
        };
        updateScannerStatusUI('previewStatusSample', 'badge-primary');
        if (window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.runClientBlurCheck === 'function') {
          window.ArogyaMitraPlatform.runClientBlurCheck(dataUrl);
        }
      }
    } catch (_) {
      /* ignore */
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

  function confidenceBadgeHtml(conf, confPct) {
    const pct = Number.isFinite(Number(confPct)) ? Math.round(Number(confPct)) : (conf === 'high' ? 92 : conf === 'medium' ? 76 : 55);
    const level = pct >= 85 ? 'high' : pct >= 65 ? 'medium' : 'low';
    const label = level === 'high' ? t('confHigh') : level === 'medium' ? t('confMedium') : t('confLow');
    return '<span class="conf-pct-pill ' + level + '">' + escapeHtml(pct) + '% · ' + escapeHtml(label) + '</span>';
  }

  function renderScanResultsTable(resultObj) {
    const section = $('scan-results-section');
    const tbody = $('scan-results-body');
    const metaEl = $('scan-results-meta');
    const badgeEl = $('scan-results-mode-badge');
    const overallConfBadge = $('scan-overall-conf-badge');
    const detectedCondEl = $('scan-detected-condition');
    const warnText = $('scan-results-warning-text');
    const missingNote = $('scan-partial-price-note');
    const printMeta = $('print-slip-meta');
    const predSection = $('scan-predictions-section');
    const predGrid = $('scan-predictions-grid');
    if (!section || !tbody) return;

    section.classList.remove('hidden');

    if (metaEl) {
      const parts = [];
      if (resultObj.doctor) parts.push(t('scanDoctorLabel') + ': ' + resultObj.doctor);
      if (resultObj.ocrSource) parts.push(resultObj.ocrSource);
      metaEl.textContent = parts.join(' • ');
    }
    if (printMeta) {
      printMeta.textContent = (metaEl ? metaEl.textContent : '') + ' • ' + new Date().toLocaleDateString(state.lang === 'en' ? 'en-IN' : 'hi-IN');
    }

    const overallPct = Number.isFinite(Number(resultObj.overallConfidencePct))
      ? Math.round(Number(resultObj.overallConfidencePct))
      : 0;
    if (overallConfBadge) {
      const lvl = overallPct >= 85 ? 'high' : overallPct >= 65 ? 'medium' : 'low';
      overallConfBadge.className = 'conf-pct-pill ' + lvl;
      overallConfBadge.textContent = t('scanConfidenceOverall') + ': ' + overallPct + '%';
    }

    if (badgeEl) {
      badgeEl.textContent = resultObj.feedbackBoosted ? 'Feedback Boosted' : (resultObj.ocrSource || t('scanModeDemo'));
      badgeEl.className = 'badge ' + (resultObj.feedbackBoosted ? 'badge-success' : 'badge-primary');
    }

    if (detectedCondEl) {
      detectedCondEl.textContent = resultObj.detectedCondition
        ? t('scanDetectedCondLabel') + ': ' + resultObj.detectedCondition
        : t('scanResultsTitle');
    }

    if (warnText) warnText.textContent = resultObj.warning || t('scanLiveWarning');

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
        if (it.feedbackBoosted) dosageParts.push('<br><span class="badge badge-success">Store Feedback Matched</span>');
        const dosageHtml = dosageParts.join('') || '—';

        const regTag = it.sourceRegistry
          ? ' <span class="badge badge-neutral">' + escapeHtml(it.sourceRegistry) + '</span>'
          : '';

        return (
          '<tr>' +
            '<td data-label="' + escapeHtml(t('thResBrand')) + '"><strong>' + escapeHtml(it.brand || '—') + '</strong>' + regTag + '</td>' +
            '<td data-label="' + escapeHtml(t('thResSalt')) + '">' + escapeHtml(it.salt || '—') + '</td>' +
            '<td data-label="' + escapeHtml(t('thResGeneric')) + '">' + escapeHtml(it.generic || '—') + '</td>' +
            '<td data-label="' + escapeHtml(t('thResPack')) + '">' + (it.pack ? '<span class="unit-badge">' + escapeHtml(it.pack) + '</span>' : '—') + '</td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thResMrp')) + '">' + (Number.isFinite(Number(it.mrp)) ? '<span class="price-mrp">' + escapeHtml(formatMoney(it.mrp)) + '</span>' : '—') + '</td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thResJan')) + '">' + (Number.isFinite(Number(it.janRate)) ? '<span class="price-pmbjp">' + escapeHtml(formatMoney(it.janRate)) + '</span>' : '—') + '</td>' +
            '<td class="col-num" data-label="' + escapeHtml(t('thResSavings')) + '">' + (Number.isFinite(Number(it.savingsPct)) ? '<span class="price-save">' + escapeHtml(it.savingsPct) + '%</span>' : '—') + '</td>' +
            '<td data-label="' + escapeHtml(t('thResConfidence')) + '">' + confidenceBadgeHtml(it.confidence, it.confidencePct) + '</td>' +
            '<td data-label="' + escapeHtml(t('thResDosage')) + '">' + dosageHtml + '</td>' +
          '</tr>'
        );
      })
      .join('');

    const preds = Array.isArray(resultObj.conditionPredictions) ? resultObj.conditionPredictions : [];
    if (predSection && predGrid) {
      predSection.classList.toggle('hidden', preds.length === 0);
      predGrid.innerHTML = preds
        .map((p, idx) => (
          '<div class="prediction-card">' +
            '<div class="card-header" style="margin-bottom: 0;">' +
              '<strong>' + escapeHtml(p.brand_name) + '</strong>' +
              '<span class="conf-pct-pill high">' + escapeHtml(Math.round(Number(p.matchScorePct || 80))) + '%</span>' +
            '</div>' +
            '<div class="text-muted" style="font-size: var(--text-xs);">' + escapeHtml(p.chemical_salt) + '</div>' +
            '<div class="catalog-meta-row">' +
              '<span class="badge badge-primary">' + escapeHtml(p.source_registry || 'PMBJP') + '</span>' +
              '<span class="price-pmbjp">' + escapeHtml(formatMoney(p.jan_aushadhi_rate)) + '</span>' +
              '<span class="price-mrp">' + escapeHtml(formatMoney(p.branded_mrp)) + '</span>' +
            '</div>' +
            (p.reason ? '<div class="form-hint">' + escapeHtml(p.reason) + '</div>' : '') +
            '<button type="button" class="btn btn-secondary btn-pill btn-sm" data-pred-add-idx="' + idx + '">' + escapeHtml(t('btnAddToOrder')) + '</button>' +
          '</div>'
        ))
        .join('');

      predGrid.querySelectorAll('[data-pred-add-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = preds[Number(btn.getAttribute('data-pred-add-idx'))];
          if (item && window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.addMedicineToCart === 'function') {
            window.ArogyaMitraPlatform.addMedicineToCart({
              catalogId: item.id,
              name: item.brand_name,
              salt: item.chemical_salt,
              unitPrice: item.jan_aushadhi_rate
            });
          }
        });
      });
    }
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
      if (window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.runClientBlurCheck === 'function') {
        window.ArogyaMitraPlatform.runClientBlurCheck(dataUrl);
      }
    };
    reader.onerror = () => {
      showToast(t('toastInvalidFileType'), 'error');
    };
    reader.readAsDataURL(file);
  }

  async function runApiScan(opts) {
    // Safety gate: never call raw AI OCR directly in client without authenticated
    // consent-gated prescription submission flow handled by platform.js.
    if (window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.handleScannerSubmit === 'function') {
      await window.ArogyaMitraPlatform.handleScannerSubmit(opts);
      return;
    }
    showScanUnconfigured(t('rxSafetyGateBody'));
  }

  function buildFallbackSampleScan() {
    showScanUnconfigured(t('rxSafetyGateBody'));
  }

  async function handleStartScan() {
    if (state.scanLoading) return;
    if (state.uploadedFile) {
      await runApiScan({
        imageBase64: state.uploadedFile.dataUrl,
        mimeType: state.uploadedFile.mimeType,
        sampleId: state.selectedSampleId || undefined
      });
      return;
    }
    if (state.selectedSampleId) {
      await selectAndScanSample(state.selectedSampleId);
      return;
    }
    showToast(t('toastNeedImage'), 'warn');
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
    lines.push('');
    (state.currentScanResult.items || []).forEach((it, idx) => {
      const priceText = Number.isFinite(Number(it.mrp)) && Number.isFinite(Number(it.janRate))
        ? ' | MRP ' + formatMoney(it.mrp) + ' -> Jan Aushadhi ' + formatMoney(it.janRate)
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
   * Govt Medicine Catalog (90 canonical items + Add to COD Order)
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
        m.pmbjp_code,
        m.source_registry,
        m.brand_name,
        (m.aliases || []).join(' '),
        m.chemical_salt,
        m.generic_salt_name,
        m.generic_salt_name_hi,
        m.category,
        m.therapeutic_class,
        (m.indications || []).join(' '),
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
        const regBadge = m.source_registry
          ? '<span class="badge badge-primary">' + escapeHtml(m.source_registry) + '</span>'
          : '';

        return (
          '<tr>' +
            '<td data-label="' + escapeHtml(t('thMedBrand')) + '">' +
              '<div class="catalog-brand-cell">' +
                '<strong>' + escapeHtml(m.brand_name) + '</strong>' +
                '<div class="catalog-meta-row"><code class="catalog-code">' + escapeHtml(m.pmbjp_code || m.catalog_code) + '</code> ' + regBadge + ' ' + rxBadge + '</div>' +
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
                '<span class="price-save">-' + escapeHtml(m.savings_pct) + '%</span>' +
                '<div class="cta-band-actions" style="justify-content:flex-end;">' +
                  '<button type="button" class="btn btn-terracotta btn-pill btn-sm" data-order-med-id="' + escapeHtml(m.id) + '">' + escapeHtml(t('btnAddToOrder')) + '</button>' +
                  '<button type="button" class="ask-doctor-chip" data-ask-med-id="' + escapeHtml(m.id) + '">' +
                    '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-message-circle"/></svg>' +
                    escapeHtml(t('btnAskAboutMed')) +
                  '</button>' +
                '</div>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      })
      .join('');

    tbody.querySelectorAll('[data-order-med-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-order-med-id'));
        const med = typeof DATA.getMedicineById === 'function' ? DATA.getMedicineById(id) : null;
        if (!med) return;
        if (window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.addMedicineToCart === 'function') {
          window.ArogyaMitraPlatform.addMedicineToCart({
            catalogId: med.id,
            name: med.brand_name,
            salt: med.chemical_salt,
            unitPrice: med.jan_aushadhi_rate,
            rxRequired: Boolean(med.rx_required),
            scheduleClass: med.rx_required ? 'H' : 'OTC'
          });
        }
      });
    });

    tbody.querySelectorAll('[data-ask-med-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-ask-med-id'));
        const med = typeof DATA.getMedicineById === 'function' ? DATA.getMedicineById(id) : null;
        if (!med) return;
        const prompt = state.lang === 'en'
          ? 'What are precautions, active salt details, and the Jan Aushadhi rate for ' + med.brand_name + ' (' + med.chemical_salt + ')?'
          : med.brand_name + ' (' + med.chemical_salt + ') के बारे में सावधानियां और जन औषधि दर बताएं।';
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
   * Roadmap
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
        { kind: 'route', target: 'triage', title: t('searchQuickTriage'), meta: t('dashTile1Desc') },
        { kind: 'route', target: 'scanner', title: t('searchQuickScanner'), meta: t('dashTile2Desc') },
        { kind: 'route', target: 'orders', title: t('searchQuickOrders'), meta: t('dashTile3Desc') },
        { kind: 'route', target: 'catalog', title: t('searchQuickCatalog'), meta: t('dashTile4Desc') }
      );
    } else {
      if (hint) hint.textContent = '';
      const pageHits = [
        { target: 'home', title: t('navHome'), meta: t('dashSubtitle') },
        { target: 'triage', title: t('navTriage'), meta: t('triageTitle') },
        { target: 'scanner', title: t('navScanner'), meta: t('scanTitle') },
        { target: 'catalog', title: t('navCatalog'), meta: t('catTitle') },
        { target: 'orders', title: t('navOrders'), meta: t('ordersTitle') },
        { target: 'store-confirm', title: t('navStoreConfirm'), meta: t('pharmaTitle') },
        { target: 'work', title: t('navHowItWorks'), meta: t('workTitle') },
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
        if ((label + ' ' + s.label_en + ' ' + s.label_hi + ' sample rx').toLowerCase().includes(q)) {
          results.push({ kind: 'sample', sampleId: s.id, title: label, meta: t('demoSamplePill') });
        }
      });

      (DATA.MEDICINES_DATA || []).forEach((m) => {
        const hay = (m.brand_name + ' ' + m.chemical_salt + ' ' + (m.aliases || []).join(' ') + ' ' + m.catalog_code + ' ' + (m.pmbjp_code || '')).toLowerCase();
        if (hay.includes(q)) {
          results.push({
            kind: 'med',
            brand: m.brand_name,
            title: m.brand_name + ' (' + (m.pmbjp_code || m.catalog_code) + ')',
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
          selectAndScanSample(item.sampleId);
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
   * Interactive Symptom Triage & Medicine Chat Drawer (/api/chat)
   * ------------------------------------------------------------------------ */
  function setChatModeBadge(mode) {
    state.chatMode = mode;
    const badge = $('chat-mode-badge');
    if (!badge) return;
    if (mode === 'live' || mode === 'triage-engine') {
      badge.textContent = t('chatBadgeLive');
      badge.className = 'chat-status-text is-live';
    } else {
      badge.textContent = t('chatBadgeChecking');
      badge.className = 'chat-status-text';
    }
  }

  function autoResizeChatInput(el) {
    if (!el) return;
    el.style.height = 'auto';
    const next = Math.min(Math.max(el.scrollHeight, 54), 132);
    el.style.height = next + 'px';
    el.style.overflowY = el.scrollHeight > 132 ? 'auto' : 'hidden';
  }

  function resetChat() {
    state.chatMessages = [{ role: 'model', text: t('chatGreeting'), isGreeting: true }];
    state.chatTriageContext = {};
    state.chatFollowUpQuestions = [];
    setChatModeBadge('checking');
    renderChatMessages();
    renderChatFollowUps();
  }

  function syncChatLanguage() {
    setChatModeBadge(state.chatMode);
    if (state.chatMessages.length === 1 && state.chatMessages[0].isGreeting) {
      state.chatMessages[0].text = t('chatGreeting');
      renderChatMessages();
    }
  }

  function renderChatFollowUps() {
    const box = $('chat-followups');
    if (!box) return;
    const questions = Array.isArray(state.chatFollowUpQuestions) ? state.chatFollowUpQuestions : [];
    if (!questions.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    const nextQ = questions.find((q) => !state.chatTriageContext[q.id]) || questions[0];
    if (!nextQ) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML =
      '<div style="width:100%;font-size:var(--text-xs);font-weight:700;color:var(--primary-text);">' + escapeHtml(nextQ.label) + '</div>' +
      (nextQ.options || [])
        .map((opt) => '<button type="button" class="chat-preset-btn" data-fu-qid="' + escapeHtml(nextQ.id) + '" data-fu-val="' + escapeHtml(opt) + '">' + escapeHtml(opt) + '</button>')
        .join('');

    box.querySelectorAll('[data-fu-val]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.getAttribute('data-fu-qid');
        const val = btn.getAttribute('data-fu-val');
        if (qid && val) {
          state.chatTriageContext[qid] = val;
        }
        sendChatMessage(val);
      });
    });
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
        const consultCta = msg.consultationRecommended
          ? '<div style="margin-top:0.6rem;"><button type="button" class="btn btn-terracotta btn-pill btn-sm" data-chat-book-doc="1">' + escapeHtml(t('heroCtaTriage')) + '</button></div>'
          : '';
        return (
          '<div class="' + cls + '">' +
            flagHtml +
            '<div class="chat-bubble">' + formatSafeChatText(msg.text) + consultCta + '</div>' +
          '</div>'
        );
      })
      .join('');

    const typingHtml = state.chatLoading
      ? '<div class="chat-typing"><span class="spinner spinner-sm" aria-hidden="true"></span><span>' + escapeHtml(t('chatTyping')) + '</span></div>'
      : '';

    body.innerHTML = html + typingHtml;
    body.scrollTop = body.scrollHeight;

    body.querySelectorAll('[data-chat-book-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeChatDrawer(false);
        navigateTo('triage');
      });
    });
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
      }
      const saltWord = String(m.chemical_salt || '').toLowerCase().split(/[\s(+]/)[0];
      if (saltWord.length >= 5 && q.includes(saltWord)) return m;
    }
    return null;
  }

  function buildOfflineFallbackReply(query) {
    const med = matchLocalMedicine(query);
    if (med) {
      if (state.lang === 'en') {
        return (
          '**' + med.brand_name + '** (' + med.chemical_salt + ')\n' +
          'Generic alternative: ' + med.generic_salt_name + '\n' +
          'Pack: ' + med.pack_size_en + '\n' +
          'MRP: ' + formatMoney(med.branded_mrp) + ' | Jan Aushadhi: ' + formatMoney(med.jan_aushadhi_rate) + ' (-' + med.savings_pct + '%)\n' +
          'Precautions: ' + med.precautions_en
        );
      }
      return (
        '**' + med.brand_name + '** (' + med.chemical_salt + ')\n' +
        'जेनेरिक विकल्प: ' + med.generic_salt_name_hi + '\n' +
        'पैक साइज: ' + med.pack_size_hi + '\n' +
        'MRP: ' + formatMoney(med.branded_mrp) + ' | जन औषधि: ' + formatMoney(med.jan_aushadhi_rate) + ' (-' + med.savings_pct + '%)\n' +
        'सावधानियां: ' + med.precautions_hi
      );
    }
    return t('chatError');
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
    if (input) {
      input.value = '';
      autoResizeChatInput(input);
    }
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
          triageContext: state.chatTriageContext,
          lang: state.lang
        })
      });

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data || typeof data.reply !== 'string') {
        throw new Error('chat_unavailable');
      }

      if (data.triageContext && typeof data.triageContext === 'object') {
        state.chatTriageContext = { ...state.chatTriageContext, ...data.triageContext };
      }
      state.chatFollowUpQuestions = Array.isArray(data.followUpQuestions) ? data.followUpQuestions : [];

      setChatModeBadge(data.mode || 'triage-engine');
      state.chatMessages.push({
        role: 'model',
        text: data.reply,
        redFlag: Boolean(data.redFlag),
        redFlagNotice: data.redFlagNotice || '',
        consultationRecommended: Boolean(data.guidance && data.guidance.consultationRecommended)
      });
    } catch (_) {
      const localFlag = detectLocalRedFlag(text);
      const reply = buildOfflineFallbackReply(text);
      state.chatFollowUpQuestions = [];
      state.chatMessages.push({
        role: 'model',
        text: reply,
        redFlag: localFlag.redFlag,
        redFlagNotice: localFlag.redFlag ? buildLocalRedFlagNotice(localFlag.selfHarm) : '',
        isError: !localFlag.redFlag
      });
    } finally {
      state.chatLoading = false;
      if (sendBtn) sendBtn.disabled = false;
      renderChatMessages();
      renderChatFollowUps();
    }
  }

  /* ------------------------------------------------------------------------
   * Event Binding & Initialization
   * ------------------------------------------------------------------------ */
  function bindEvents() {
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
        openAuthModal();
        return;
      }
      const chatTrigger = ev.target.closest('[data-open-chat]');
      if (chatTrigger) {
        ev.preventDefault();
        openChatDrawer();
      }
    });

    window.addEventListener('hashchange', () => {
      const res = resolveRouteFromHash();
      navigateTo(res.route, false);
      if (res.scrollTarget) {
        const el = $(res.scrollTarget);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    });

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

    document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => applyLanguage(btn.getAttribute('data-lang')));
    });

    const themeBtn = $('btn-theme-toggle');
    if (themeBtn) themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));

    if ($('btn-header-login')) $('btn-header-login').addEventListener('click', openAuthModal);
    if ($('btn-header-notifications')) {
      $('btn-header-notifications').addEventListener('click', () => navigateTo('home'));
    }

    if ($('btn-hamburger')) $('btn-hamburger').addEventListener('click', openMobileDrawer);
    if ($('btn-close-drawer')) $('btn-close-drawer').addEventListener('click', () => closeMobileDrawer(true));
    if ($('mobile-drawer-overlay')) $('mobile-drawer-overlay').addEventListener('click', () => closeMobileDrawer(true));

    if ($('btn-close-auth')) $('btn-close-auth').addEventListener('click', () => closeAuthModal(true));
    if ($('auth-modal')) {
      $('auth-modal').addEventListener('click', (ev) => {
        if (ev.target === $('auth-modal')) closeAuthModal(true);
      });
    }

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

    if ($('btn-close-chat')) $('btn-close-chat').addEventListener('click', () => closeChatDrawer(true));
    if ($('chat-drawer-overlay')) $('chat-drawer-overlay').addEventListener('click', () => closeChatDrawer(true));
    if ($('btn-chat-new')) {
      $('btn-chat-new').addEventListener('click', () => {
        resetChat();
        showToast(t('toastChatCleared'), 'info');
      });
    } else if ($('btn-chat-clear')) {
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
      $('chat-input').addEventListener('input', (ev) => autoResizeChatInput(ev.target));
      $('chat-input').addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          sendChatMessage($('chat-input').value);
        }
      });
    }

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
        selectAndScanSample(state.selectedSampleId || 'sample1');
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

    if ($('catalog-search-input')) {
      $('catalog-search-input').addEventListener('input', (ev) => {
        state.catalogQuery = ev.target.value;
        renderCatalogTable();
      });
    }
    if ($('btn-reset-catalog')) $('btn-reset-catalog').addEventListener('click', resetCatalogFilters);
    if ($('btn-reset-catalog-empty')) $('btn-reset-catalog-empty').addEventListener('click', resetCatalogFilters);

    document.addEventListener('keydown', (ev) => {
      const key = String(ev.key || '').toLowerCase();
      if (ev.key === 'Escape') {
        closeAllOverlays();
      } else if ((ev.ctrlKey || ev.metaKey) && key === 'k') {
        ev.preventDefault();
        openSearchModal();
      } else if (((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && key === 'u') || (ev.metaKey && ev.altKey && key === 'u')) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    }, true);

    window.addEventListener('resize', () => {
      if (window.innerWidth > 960) {
        closeMobileDrawer(false);
      } else {
        closeNavMore();
      }
    });
  }

  function cleanupLegacyStorage() {
    LEGACY_STORAGE_KEYS.forEach((key) => {
      safeStorageRemove(key);
    });
  }

  let deferredInstallPrompt = null;

  function initPwa() {
    if (typeof window === 'undefined') return;
    const proto = window.location && window.location.protocol;
    if ((proto === 'http:' || proto === 'https:') && 'serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
          /* graceful no-op if SW registration fails */
        });
      });
    }

    const banner = $('pwa-install-banner');
    const installBtn = $('btn-pwa-install');
    const dismissBtn = $('btn-pwa-dismiss');

    window.addEventListener('beforeinstallprompt', (ev) => {
      ev.preventDefault();
      deferredInstallPrompt = ev;
      if (banner) banner.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      if (banner) banner.classList.add('hidden');
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        try {
          await deferredInstallPrompt.userChoice;
        } catch (_) {
          /* ignore */
        }
        deferredInstallPrompt = null;
        if (banner) banner.classList.add('hidden');
      });
    }

    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        if (banner) banner.classList.add('hidden');
      });
    }
  }

  function init() {
    // Clear legacy/stale user, token, language & theme keys from older versions
    cleanupLegacyStorage();
    initPwa();

    const savedTheme = safeStorageGet(STORAGE_KEYS.theme);
    const savedLang = safeStorageGet(STORAGE_KEYS.lang);

    applyTheme(savedTheme === 'dark' ? 'dark' : 'light');
    resetChat();
    bindEvents();
    applyLanguage(savedLang === 'hi' ? 'hi' : 'en');
    initHeroShowcase();
    initSpotlightCards();
    initScrollytelling();
    initCountUps();
    initScrollTransitions();
    initFooterFabObserver();

    if (window.ArogyaMitraPlatform && typeof window.ArogyaMitraPlatform.init === 'function') {
      window.ArogyaMitraPlatform.init();
    }

    const initial = resolveRouteFromHash();
    navigateTo(initial.route, false);
    if (initial.scrollTarget) {
      const el = $(initial.scrollTarget);
      if (el) el.scrollIntoView({ behavior: 'auto' });
    }
  }

  window.ArogyaMitraApp = {
    state,
    t,
    escapeHtml,
    formatMoney,
    formatSafeChatText,
    showToast,
    navigateTo,
    openAuthModal,
    closeAuthModal,
    openChatDrawer,
    closeMobileDrawer,
    renderAuthUI,
    updateHeaderNotifBadge,
    selectAndScanSample
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
