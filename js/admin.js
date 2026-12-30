(function () {
  'use strict';

  const STORAGE_KEYS = {
    lang: 'arogyamitra_lang_v2',
    theme: 'arogyamitra_theme_v3'
  };

  const I18N = {
    en: {
      skipToContent: 'Skip to main content',
      consolePill: 'Admin Console',
      backToSite: 'Back to Main Site',
      signOut: 'Sign Out',
      secureBadge: 'Protected Operations Portal',
      unlockTitle: 'Company Admin Access',
      unlockDesc: 'Enter your Admin Access Key to manage users, prescription routing, partner tie-ups, orders, and consultations.',
      keyLabel: 'Admin Access Key',
      keyPlaceholder: 'Enter Admin Access Key...',
      keyHint: 'Authenticated via HttpOnly same-origin session cookie. Never stored in browser storage.',
      unlockBtn: 'Unlock Admin Console',
      unlocking: 'Verifying key...',
      liveStatus: 'Live Operations Session',
      dashboardTitle: 'Company Admin Dashboard',
      dashboardSub: 'Monitor verified users, inspect & route submitted prescriptions, manage medical stores, labs & doctors, and confirm COD orders & consultations.',
      refreshBtn: 'Refresh Data',
      kpiUsers: 'Registered Users',
      kpiRx: 'Prescriptions',
      kpiPending: 'Pending Routing',
      kpiStores: 'Medical Stores',
      kpiLabs: 'Pathology Labs',
      kpiDoctors: 'Doctors',
      kpiOrders: 'Orders',
      kpiConsults: 'Consultations',
      kpiVerifiedMeta: '{n} verified',
      kpiRoutedMeta: '{n} routed · {c} confirmed',
      kpiPendingMeta: 'Awaiting partner store',
      kpiAllClear: 'Queue all clear',
      kpiActiveMeta: '{n} active',
      kpiOrdersPlacedMeta: '{n} awaiting confirmation',
      kpiConsultsBookedMeta: '{n} booked',
      tabUsers: 'Users',
      tabRx: 'Prescriptions',
      tabPartners: 'Partners',
      tabOrders: 'Orders',
      tabConsults: 'Consultations',
      usersHeading: 'Registered Users',
      usersSub: 'Verified Gmail OTP accounts across ArogyaMitra.',
      usersSearchPh: 'Filter by name, phone, Gmail, or location...',
      thName: 'Name',
      thPhone: 'Phone',
      thEmail: 'Gmail',
      thLocation: 'Location',
      thVerified: 'Verified',
      thJoined: 'Joined',
      verifiedYes: 'Verified',
      verifiedPending: 'Pending',
      noUsers: 'No registered users match your view yet.',
      rxHeading: 'Prescription Scans & Store Routing',
      rxSub: 'Inspect original prescription images, extracted salts & confidence scores, then route to an active partner medical store.',
      filterAll: 'All',
      rxStatusPending: 'Pending Routing',
      rxStatusRouted: 'Routed',
      rxStatusConfirmed: 'Confirmed',
      noRx: 'No prescription scans found for this filter.',
      rxPreviewBtn: 'Inspect Original',
      rxImgUnavailable: 'Preview unavailable',
      rxNoMeds: 'No medicines automatically extracted — inspect original scan before routing.',
      rxConfLabel: 'Scanner Confidence',
      rxCondLabel: 'Condition',
      rxAssignedTo: 'Assigned Store',
      rxSelectStore: 'Select active medical store...',
      rxRouteBtn: 'Route to Store',
      rxRerouteBtn: 'Update Route',
      rxNoActiveStores: 'Add an active medical store in Partners first.',
      rxRoutedToast: 'Prescription routed to partner medical store.',
      addPartnerHeading: 'Add Partner Tie-up',
      addPartnerSub: 'Onboard a Jan Aushadhi medical store, NABL pathology lab, or licensed doctor.',
      partnerTypeLabel: 'Partner Type',
      optStore: 'Medical Store / Jan Aushadhi',
      optLab: 'Pathology Lab',
      optDoctor: 'Partner Doctor',
      partnerNameLabel: 'Partner Name *',
      partnerNamePh: 'Store / Lab / Doctor name',
      partnerCityLabel: 'City *',
      partnerCityPh: 'e.g., New Delhi',
      partnerAreaLabel: 'Area / Locality',
      partnerAreaPh: 'e.g., Lajpat Nagar II',
      partnerPinLabel: 'Pincode',
      partnerPinPh: 'e.g., 110024',
      partnerPhoneLabel: 'Phone Number',
      partnerPhonePh: 'e.g., +91-11-41203301',
      partnerLicenseLabel: 'License No.',
      partnerLicensePh: 'e.g., DL-20B-2025-1109',
      partnerTimingsLabel: 'Timings',
      partnerTimingsPh: '08:00 AM - 10:00 PM',
      partnerJanAushadhiFlag: 'Jan Aushadhi Partner',
      partnerAccredLabel: 'Accreditation',
      partnerAccredPh: 'NABL Accredited',
      partnerHomeCollectFlag: 'Home Sample Collection Available',
      partnerSpecialtyLabel: 'Specialty *',
      partnerSpecialtyPh: 'e.g., General Physician',
      partnerFeeLabel: 'Consultation Fee (₹)',
      partnerFeePh: '299',
      partnerRegLabel: 'Medical Reg. No.',
      partnerRegPh: 'e.g., DMC-48291',
      partnerQualLabel: 'Qualification',
      partnerQualPh: 'MBBS, MD',
      partnerSlotsLabel: 'Available Slots (comma-separated)',
      partnerSlotsPh: '10:00 AM, 04:00 PM, 07:00 PM',
      addPartnerBtn: 'Add Partner',
      groupStores: 'Medical Stores',
      groupLabs: 'Pathology Labs',
      groupDoctors: 'Doctors',
      statusActive: 'Active',
      statusInactive: 'Inactive',
      btnEnable: 'Enable',
      btnDisable: 'Disable',
      deleteBtn: 'Delete',
      noPartnersInGroup: 'No partners listed in this category.',
      partnerAddedToast: 'Partner tie-up created successfully.',
      partnerUpdatedToast: 'Partner status updated.',
      partnerDeletedToast: 'Partner removed from directory.',
      needNameCity: 'Partner name and city are required.',
      needSpecialty: 'Doctor specialty is required.',
      needValidFee: 'Enter a valid non-negative consultation fee.',
      confirmDeleteTitle: 'Remove Partner?',
      confirmDeleteDesc: 'Delete "{name}" from the ArogyaMitra partner directory? This action cannot be undone.',
      cancelBtn: 'Cancel',
      ordersHeading: 'COD Medicine & Home Pathology Orders',
      ordersSub: 'Confirm placed requests and track fulfillment status across stores and labs.',
      orderTypeMed: 'Medicine COD',
      orderTypeLab: 'Home Pathology',
      orderStatusPlaced: 'Placed',
      orderStatusConfirmed: 'Confirmed',
      btnConfirm: 'Confirm',
      noOrders: 'No orders found for this filter.',
      orderUpdatedToast: 'Order status updated to {status}.',
      consultsHeading: 'Doctor Consultations',
      consultsSub: 'Review booked tele/video consultations, triage urgency, and update completion status.',
      consultStatusBooked: 'Booked',
      consultStatusCompleted: 'Completed',
      consultStatusCancelled: 'Cancelled',
      noConsults: 'No doctor consultations found for this filter.',
      consultUpdatedToast: 'Consultation updated to {status}.',
      footerSecurityNote: 'Secured by server-verified HttpOnly session cookies',
      needKey: 'Please enter the Admin Access Key.',
      unlockedToast: 'Admin Console unlocked.',
      signedOutToast: 'Signed out of Admin Console.',
      sessionExpired: 'Admin session expired or unauthorized. Please sign in again.',
      syncedAt: 'Synced {time}',
      showKeyAria: 'Show access key',
      hideKeyAria: 'Hide access key',
      lbTitle: 'Prescription Scan {id}',
      lbMeta: 'Patient: {patient} · Confidence: {pct}%'
    },
    hi: {
      skipToContent: 'मुख्य सामग्री पर जाएं',
      consolePill: 'एडमिन कंसोल',
      backToSite: 'मुख्य साइट पर लौटें',
      signOut: 'लॉग आउट',
      secureBadge: 'सुरक्षित संचालन पोर्टल',
      unlockTitle: 'कंपनी एडमिन एक्सेस',
      unlockDesc: 'यूज़र्स, पर्ची रूटिंग, पार्टनर टाई-अप, ऑर्डर और डॉक्टर परामर्श प्रबंधित करने के लिए Admin Access Key दर्ज करें।',
      keyLabel: 'एडमिन एक्सेस की',
      keyPlaceholder: 'Admin Access Key दर्ज करें...',
      keyHint: 'HttpOnly सेम-ओरिजिन सेशन कुकी द्वारा सुरक्षित। ब्राउज़र स्टोरेज में कोई कुंजी सेव नहीं होती।',
      unlockBtn: 'एडमिन कंसोल खोलें',
      unlocking: 'सत्यापन हो रहा है...',
      liveStatus: 'लाइव संचालन सत्र',
      dashboardTitle: 'कंपनी एडमिन डैशबोर्ड',
      dashboardSub: 'सत्यापित यूज़र्स देखें, पर्चियों की जांच व रूटिंग करें, मेडिकल स्टोर, लैब व डॉक्टर जोड़ें, और COD ऑर्डर व परामर्श पुष्ट करें।',
      refreshBtn: 'डेटा रीफ्रेश करें',
      kpiUsers: 'पंजीकृत यूज़र्स',
      kpiRx: 'पर्चियां',
      kpiPending: 'रूटिंग शेष',
      kpiStores: 'मेडिकल स्टोर',
      kpiLabs: 'पैथोलॉजी लैब',
      kpiDoctors: 'डॉक्टर',
      kpiOrders: 'ऑर्डर',
      kpiConsults: 'परामर्श',
      kpiVerifiedMeta: '{n} सत्यापित',
      kpiRoutedMeta: '{n} रूट · {c} पुष्ट',
      kpiPendingMeta: 'पार्टनर स्टोर प्रतीक्षित',
      kpiAllClear: 'सभी कतार साफ़',
      kpiActiveMeta: '{n} सक्रिय',
      kpiOrdersPlacedMeta: '{n} पुष्टि प्रतीक्षित',
      kpiConsultsBookedMeta: '{n} बुक',
      tabUsers: 'यूज़र्स',
      tabRx: 'पर्चियां',
      tabPartners: 'पार्टनर्स',
      tabOrders: 'ऑर्डर',
      tabConsults: 'परामर्श',
      usersHeading: 'पंजीकृत यूज़र्स',
      usersSub: 'आरोग्यमित्र पर सत्यापित Gmail OTP खाते।',
      usersSearchPh: 'नाम, फ़ोन, Gmail या लोकेशन से खोजें...',
      thName: 'नाम',
      thPhone: 'फ़ोन',
      thEmail: 'Gmail',
      thLocation: 'लोकेशन',
      thVerified: 'सत्यापित',
      thJoined: 'जुड़ने की तिथि',
      verifiedYes: 'सत्यापित',
      verifiedPending: 'लंबित',
      noUsers: 'अभी इस फ़िल्टर में कोई पंजीकृत यूज़र नहीं है।',
      rxHeading: 'पर्ची स्कैन व स्टोर रूटिंग',
      rxSub: 'मूल पर्ची की तस्वीर, निकाले गए साल्ट और सटीकता % देखें, फिर सक्रिय पार्टनर मेडिकल स्टोर पर रूट करें।',
      filterAll: 'सभी',
      rxStatusPending: 'रूटिंग शेष',
      rxStatusRouted: 'रूट की गई',
      rxStatusConfirmed: 'पुष्ट',
      noRx: 'इस फ़िल्टर के लिए कोई पर्ची स्कैन नहीं मिला।',
      rxPreviewBtn: 'मूल पर्ची देखें',
      rxImgUnavailable: 'पूर्वावलोकन अनुपलब्ध',
      rxNoMeds: 'कोई दवा स्वचालित रूप से नहीं मिली — रूट करने से पहले मूल पर्ची देखें।',
      rxConfLabel: 'स्कैनर सटीकता',
      rxCondLabel: 'स्थिति',
      rxAssignedTo: 'आवंटित स्टोर',
      rxSelectStore: 'सक्रिय मेडिकल स्टोर चुनें...',
      rxRouteBtn: 'स्टोर पर रूट करें',
      rxRerouteBtn: 'रूट अपडेट करें',
      rxNoActiveStores: 'पहले पार्टनर्स टैब में सक्रिय मेडिकल स्टोर जोड़ें।',
      rxRoutedToast: 'पर्ची पार्टनर मेडिकल स्टोर पर रूट कर दी गई।',
      addPartnerHeading: 'पार्टनर टाई-अप जोड़ें',
      addPartnerSub: 'जन औषधि मेडिकल स्टोर, NABL पैथोलॉजी लैब या लाइसेंस प्राप्त डॉक्टर जोड़ें।',
      partnerTypeLabel: 'पार्टनर प्रकार',
      optStore: 'मेडिकल स्टोर / जन औषधि',
      optLab: 'पैथोलॉजी लैब',
      optDoctor: 'पार्टनर डॉक्टर',
      partnerNameLabel: 'पार्टनर नाम *',
      partnerNamePh: 'स्टोर / लैब / डॉक्टर का नाम',
      partnerCityLabel: 'शहर *',
      partnerCityPh: 'जैसे: नई दिल्ली',
      partnerAreaLabel: 'क्षेत्र / इलाका',
      partnerAreaPh: 'जैसे: लाजपत नगर II',
      partnerPinLabel: 'पिनकोड',
      partnerPinPh: 'जैसे: 110024',
      partnerPhoneLabel: 'फ़ोन नंबर',
      partnerPhonePh: 'जैसे: +91-11-41203301',
      partnerLicenseLabel: 'लाइसेंस नं.',
      partnerLicensePh: 'जैसे: DL-20B-2025-1109',
      partnerTimingsLabel: 'समय',
      partnerTimingsPh: '08:00 AM - 10:00 PM',
      partnerJanAushadhiFlag: 'जन औषधि पार्टनर',
      partnerAccredLabel: 'मान्यता (Accreditation)',
      partnerAccredPh: 'NABL Accredited',
      partnerHomeCollectFlag: 'होम सैंपल कलेक्शन उपलब्ध',
      partnerSpecialtyLabel: 'विशेषज्ञता *',
      partnerSpecialtyPh: 'जैसे: General Physician',
      partnerFeeLabel: 'परामर्श शुल्क (₹)',
      partnerFeePh: '299',
      partnerRegLabel: 'मेडिकल रजि. नं.',
      partnerRegPh: 'जैसे: DMC-48291',
      partnerQualLabel: 'योग्यता',
      partnerQualPh: 'MBBS, MD',
      partnerSlotsLabel: 'उपलब्ध स्लॉट (कॉमा से अलग)',
      partnerSlotsPh: '10:00 AM, 04:00 PM, 07:00 PM',
      addPartnerBtn: 'पार्टनर जोड़ें',
      groupStores: 'मेडिकल स्टोर',
      groupLabs: 'पैथोलॉजी लैब',
      groupDoctors: 'डॉक्टर',
      statusActive: 'सक्रिय',
      statusInactive: 'निष्क्रिय',
      btnEnable: 'सक्रिय करें',
      btnDisable: 'बंद करें',
      deleteBtn: 'हटाएं',
      noPartnersInGroup: 'इस श्रेणी में कोई पार्टनर उपलब्ध नहीं है।',
      partnerAddedToast: 'पार्टनर टाई-अप सफलतापूर्वक जोड़ा गया।',
      partnerUpdatedToast: 'पार्टनर स्थिति अपडेट की गई।',
      partnerDeletedToast: 'पार्टनर निर्देशिका से हटाया गया।',
      needNameCity: 'पार्टनर का नाम और शहर आवश्यक हैं।',
      needSpecialty: 'डॉक्टर की विशेषज्ञता आवश्यक है।',
      needValidFee: 'मान्य परामर्श शुल्क दर्ज करें (0 या अधिक)।',
      confirmDeleteTitle: 'पार्टनर हटाएं?',
      confirmDeleteDesc: 'क्या "{name}" को आरोग्यमित्र पार्टनर सूची से हटाना चाहते हैं? यह क्रिया वापस नहीं ली जा सकती।',
      cancelBtn: 'रद्द करें',
      ordersHeading: 'COD दवा और होम पैथोलॉजी ऑर्डर',
      ordersSub: 'नए ऑर्डर पुष्ट करें और स्टोर/लैब स्तर पर स्थिति अपडेट करें।',
      orderTypeMed: 'दवा COD',
      orderTypeLab: 'होम पैथोलॉजी',
      orderStatusPlaced: 'दर्ज',
      orderStatusConfirmed: 'पुष्ट',
      btnConfirm: 'पुष्ट करें',
      noOrders: 'इस फ़िल्टर के लिए कोई ऑर्डर नहीं मिला।',
      orderUpdatedToast: 'ऑर्डर स्थिति {status} पर अपडेट हुई।',
      consultsHeading: 'डॉक्टर परामर्श',
      consultsSub: 'बुक किए गए वीडियो/ऑडियो परामर्श और ट्राइएज प्राथमिकता देखें।',
      consultStatusBooked: 'बुक',
      consultStatusCompleted: 'पूर्ण',
      consultStatusCancelled: 'रद्द',
      noConsults: 'इस फ़िल्टर के लिए कोई परामर्श नहीं मिला।',
      consultUpdatedToast: 'परामर्श स्थिति {status} पर अपडेट हुई।',
      footerSecurityNote: 'सर्वर-सत्यापित HttpOnly सेशन कुकी द्वारा सुरक्षित',
      needKey: 'कृपया Admin Access Key दर्ज करें।',
      unlockedToast: 'एडमिन कंसोल अनलॉक हो गया।',
      signedOutToast: 'एडमिन कंसोल से लॉग आउट हो गया।',
      sessionExpired: 'एडमिन सत्र समाप्त या अनधिकृत है। कृपया पुनः लॉग इन करें।',
      syncedAt: 'अपडेट: {time}',
      showKeyAria: 'एक्सेस की दिखाएं',
      hideKeyAria: 'एक्सेस की छिपाएं',
      lbTitle: 'पर्ची स्कैन {id}',
      lbMeta: 'मरीज़: {patient} · सटीकता: {pct}%'
    }
  };

  const ORDER_STATUSES = ['placed', 'confirmed', 'in_progress', 'completed', 'cancelled'];
  const CONSULT_STATUSES = ['booked', 'completed', 'cancelled'];

  const state = {
    lang: 'en',
    theme: 'light',
    authenticated: false,
    activeTab: 'users',
    usersSearch: '',
    rxFilter: 'all',
    partnerFilter: 'all',
    orderFilter: 'all',
    consultFilter: 'all',
    lastSyncIso: '',
    users: [],
    prescriptions: [],
    stores: [],
    labs: [],
    doctors: [],
    orders: [],
    consultations: [],
    pendingDelete: null, // { type, id, name }
    lightboxZoom: 1
  };

  function $(id) {
    return document.getElementById(id);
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

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeImageUrl(rawUrl, scanId) {
    const fallback = scanId
      ? '/api/prescriptions?action=image&id=' + encodeURIComponent(String(scanId))
      : '';
    const candidate = String(rawUrl || '').trim();
    if (!candidate) return fallback;
    if (candidate.startsWith('/api/prescriptions?')) return candidate;
    try {
      const parsed = new URL(candidate, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin === window.location.origin
          ? parsed.pathname + parsed.search
          : parsed.href;
      }
    } catch (_) {
      /* fall through */
    }
    return fallback;
  }

  function t(key, vars) {
    const dict = I18N[state.lang] || I18N.en;
    let str = dict[key] !== undefined ? dict[key] : (I18N.en[key] !== undefined ? I18N.en[key] : key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach((k) => {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return str;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString(state.lang === 'hi' ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    } catch (_) {
      return String(iso);
    }
  }

  function formatTime(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString(state.lang === 'hi' ? 'hi-IN' : 'en-IN', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return '';
    }
  }

  function formatCurrency(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '—';
    return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function confClass(pct) {
    const n = Number(pct || 0);
    if (n >= 85) return 'high';
    if (n >= 65) return 'medium';
    return 'low';
  }

  function statusBadgeClass(status) {
    const s = String(status || '').toLowerCase();
    if (s === 'store_confirmed' || s === 'confirmed' || s === 'completed') return 'badge-success';
    if (s === 'pending_admin_routing' || s === 'placed' || s === 'in_progress') return 'badge-warn';
    if (s === 'cancelled' || s === 'urgent') return 'badge-danger';
    if (s === 'routed_to_store' || s === 'booked' || s === 'priority') return 'badge-primary';
    return 'badge-neutral';
  }

  function humanStatus(status) {
    return String(status || 'unknown')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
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
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-x"/></svg>';
    closeBtn.addEventListener('click', () => toast.remove());

    toast.appendChild(msgSpan);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    window.setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 4500);
  }

  function setBannerError(boxId, textId, msg) {
    const box = $(boxId);
    const txt = $(textId);
    if (!box || !txt) return;
    if (!msg) {
      box.classList.add('hidden');
      txt.textContent = '';
    } else {
      txt.textContent = String(msg);
      box.classList.remove('hidden');
    }
  }

  async function apiJson(url, options) {
    const opts = {
      credentials: 'same-origin',
      ...(options || {})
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

  /* ------------------------------------------------------------------------
   * Theme & Language (shared localStorage keys)
   * ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    safeStorageSet(STORAGE_KEYS.theme, state.theme);

    const iconUse = $('theme-icon-use');
    if (iconUse) iconUse.setAttribute('href', state.theme === 'dark' ? '#i-sun' : '#i-moon');

    const btn = $('btn-theme-toggle');
    if (btn) btn.setAttribute('aria-pressed', String(state.theme === 'dark'));

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', state.theme === 'dark' ? '#061114' : '#FAF7F1');
  }

  function applyLanguage(lang) {
    state.lang = lang === 'hi' ? 'hi' : 'en';
    document.documentElement.setAttribute('lang', state.lang);
    safeStorageSet(STORAGE_KEYS.lang, state.lang);

    document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
      const active = btn.getAttribute('data-lang') === state.lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const wordmark = $('admin-brand-wordmark');
    if (wordmark) {
      wordmark.innerHTML = state.lang === 'hi'
        ? '<span class="brand-arogya">आरोग्य</span><span class="brand-mitra">मित्र</span>'
        : '<span class="brand-arogya">Arogya</span><span class="brand-mitra">Mitra</span>';
    }

    document.title = state.lang === 'hi'
      ? 'आरोग्यमित्र — कंपनी एडमिन कंसोल'
      : 'ArogyaMitra — Company Admin Console';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });

    syncPartnerFormFields();
    if (state.authenticated) {
      renderAll();
    }
  }

  function syncPartnerFormFields() {
    const typeEl = $('admin-partner-type');
    if (!typeEl) return;
    const type = typeEl.value || 'medical_store';

    const lblArea = $('label-partner-area');
    const inpArea = $('admin-partner-area');
    const lblPin = $('label-partner-pin');
    const inpPin = $('admin-partner-pin');
    const lblPhone = $('label-partner-phone');
    const inpPhone = $('admin-partner-phone');
    const grpE1 = $('group-partner-extra1');
    const lblE1 = $('label-partner-extra1');
    const inpE1 = $('admin-partner-extra1');
    const grpE2 = $('group-partner-extra2');
    const lblE2 = $('label-partner-extra2');
    const inpE2 = $('admin-partner-extra2');
    const grpFlag = $('group-partner-flag');
    const lblFlag = $('label-partner-flag');

    if (type === 'doctor') {
      if (lblArea) lblArea.textContent = t('partnerSpecialtyLabel');
      if (inpArea) inpArea.setAttribute('placeholder', t('partnerSpecialtyPh'));
      if (lblPin) lblPin.textContent = t('partnerFeeLabel');
      if (inpPin) inpPin.setAttribute('placeholder', t('partnerFeePh'));
      if (lblPhone) lblPhone.textContent = t('partnerRegLabel');
      if (inpPhone) inpPhone.setAttribute('placeholder', t('partnerRegPh'));
      if (grpE1) grpE1.classList.remove('hidden');
      if (lblE1) lblE1.textContent = t('partnerQualLabel');
      if (inpE1) inpE1.setAttribute('placeholder', t('partnerQualPh'));
      if (grpE2) grpE2.classList.remove('hidden');
      if (lblE2) lblE2.textContent = t('partnerSlotsLabel');
      if (inpE2) inpE2.setAttribute('placeholder', t('partnerSlotsPh'));
      if (grpFlag) grpFlag.classList.add('hidden');
    } else if (type === 'pathology_lab') {
      if (lblArea) lblArea.textContent = t('partnerAreaLabel');
      if (inpArea) inpArea.setAttribute('placeholder', t('partnerAreaPh'));
      if (lblPin) lblPin.textContent = t('partnerPinLabel');
      if (inpPin) inpPin.setAttribute('placeholder', t('partnerPinPh'));
      if (lblPhone) lblPhone.textContent = t('partnerPhoneLabel');
      if (inpPhone) inpPhone.setAttribute('placeholder', t('partnerPhonePh'));
      if (grpE1) grpE1.classList.remove('hidden');
      if (lblE1) lblE1.textContent = t('partnerAccredLabel');
      if (inpE1) inpE1.setAttribute('placeholder', t('partnerAccredPh'));
      if (grpE2) grpE2.classList.add('hidden');
      if (grpFlag) grpFlag.classList.remove('hidden');
      if (lblFlag) lblFlag.textContent = t('partnerHomeCollectFlag');
    } else {
      if (lblArea) lblArea.textContent = t('partnerAreaLabel');
      if (inpArea) inpArea.setAttribute('placeholder', t('partnerAreaPh'));
      if (lblPin) lblPin.textContent = t('partnerPinLabel');
      if (inpPin) inpPin.setAttribute('placeholder', t('partnerPinPh'));
      if (lblPhone) lblPhone.textContent = t('partnerPhoneLabel');
      if (inpPhone) inpPhone.setAttribute('placeholder', t('partnerPhonePh'));
      if (grpE1) grpE1.classList.remove('hidden');
      if (lblE1) lblE1.textContent = t('partnerLicenseLabel');
      if (inpE1) inpE1.setAttribute('placeholder', t('partnerLicensePh'));
      if (grpE2) grpE2.classList.remove('hidden');
      if (lblE2) lblE2.textContent = t('partnerTimingsLabel');
      if (inpE2) inpE2.setAttribute('placeholder', t('partnerTimingsPh'));
      if (grpFlag) grpFlag.classList.remove('hidden');
      if (lblFlag) lblFlag.textContent = t('partnerJanAushadhiFlag');
    }
  }

  /* ------------------------------------------------------------------------
   * Auth & Session
   * ------------------------------------------------------------------------ */
  function renderAuthVisibility() {
    const authed = state.authenticated;
    if ($('admin-unlock-panel')) $('admin-unlock-panel').classList.toggle('hidden', authed);
    if ($('admin-desk-panel')) $('admin-desk-panel').classList.toggle('hidden', !authed);
    if ($('btn-header-logout')) $('btn-header-logout').classList.toggle('hidden', !authed);
  }

  async function checkSession() {
    try {
      const res = await apiJson('/api/admin?action=session', { method: 'GET' });
      state.authenticated = Boolean(res.authenticated);
    } catch (_) {
      state.authenticated = false;
    }
    renderAuthVisibility();
    if (state.authenticated) {
      await loadAdminData();
    }
  }

  async function handleLogin(ev) {
    ev.preventDefault();
    setBannerError('admin-login-error', 'admin-login-error-text', '');
    const keyInput = $('admin-access-key-input');
    const accessKey = (keyInput ? keyInput.value : '').trim();
    if (!accessKey) {
      setBannerError('admin-login-error', 'admin-login-error-text', t('needKey'));
      if (keyInput) keyInput.focus();
      return;
    }

    const btn = $('btn-admin-unlock');
    if (btn) btn.disabled = true;
    try {
      const res = await apiJson('/api/admin?action=login', {
        method: 'POST',
        body: { accessKey }
      });
      state.authenticated = Boolean(res.authenticated);
      if (keyInput) keyInput.value = '';
      renderAuthVisibility();
      if (state.authenticated) {
        showToast(t('unlockedToast'), 'success');
        await loadAdminData();
      }
    } catch (err) {
      setBannerError('admin-login-error', 'admin-login-error-text', err.message);
      showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleLogout() {
    try {
      await apiJson('/api/admin?action=logout', { method: 'POST' });
    } catch (_) {
      /* ignore */
    }
    state.authenticated = false;
    state.users = [];
    state.prescriptions = [];
    state.stores = [];
    state.labs = [];
    state.doctors = [];
    state.orders = [];
    state.consultations = [];
    setBannerError('admin-global-error', 'admin-global-error-text', '');
    renderAuthVisibility();
    showToast(t('signedOutToast'), 'info');
  }

  function handleUnauthorizedError(err) {
    if (err && err.status === 401) {
      state.authenticated = false;
      renderAuthVisibility();
      setBannerError('admin-login-error', 'admin-login-error-text', t('sessionExpired'));
      showToast(t('sessionExpired'), 'warn');
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------------
   * Data Loading
   * ------------------------------------------------------------------------ */
  async function loadAdminData() {
    if (!state.authenticated) return;
    setBannerError('admin-global-error', 'admin-global-error-text', '');
    const refreshBtn = $('btn-admin-refresh');
    if (refreshBtn) refreshBtn.disabled = true;

    try {
      const [uRes, rxRes, pRes, oRes] = await Promise.all([
        apiJson('/api/admin?action=users', { method: 'GET' }),
        apiJson('/api/admin?action=prescriptions', { method: 'GET' }),
        apiJson('/api/admin?action=partners&type=all', { method: 'GET' }),
        apiJson('/api/admin?action=orders', { method: 'GET' })
      ]);

      state.users = Array.isArray(uRes.users) ? uRes.users : [];
      state.prescriptions = Array.isArray(rxRes.prescriptions) ? rxRes.prescriptions : [];
      state.stores = Array.isArray(pRes.medical_stores)
        ? pRes.medical_stores
        : (Array.isArray(rxRes.stores) ? rxRes.stores : []);
      state.labs = Array.isArray(pRes.pathology_labs) ? pRes.pathology_labs : [];
      state.doctors = Array.isArray(pRes.doctors) ? pRes.doctors : [];
      state.orders = Array.isArray(oRes.orders) ? oRes.orders : [];
      state.consultations = Array.isArray(oRes.consultations) ? oRes.consultations : [];
      state.lastSyncIso = new Date().toISOString();

      renderAll();
    } catch (err) {
      if (!handleUnauthorizedError(err)) {
        setBannerError('admin-global-error', 'admin-global-error-text', err.message);
        showToast(err.message, 'error');
      }
    } finally {
      if (refreshBtn) refreshBtn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
   * Rendering
   * ------------------------------------------------------------------------ */
  function renderAll() {
    renderKpis();
    renderUsers();
    renderPrescriptions();
    renderPartners();
    renderOrders();
    renderConsultations();

    const syncEl = $('admin-last-sync');
    if (syncEl) {
      syncEl.textContent = state.lastSyncIso ? t('syncedAt', { time: formatTime(state.lastSyncIso) }) : '';
    }
  }

  function renderKpis() {
    const verifiedUsers = state.users.filter((u) => Boolean(u.email_verified)).length;
    const pendingRx = state.prescriptions.filter((r) => r.status === 'pending_admin_routing').length;
    const routedRx = state.prescriptions.filter((r) => r.status === 'routed_to_store').length;
    const confirmedRx = state.prescriptions.filter((r) => r.status === 'store_confirmed').length;
    const activeStores = state.stores.filter((s) => s.active !== false).length;
    const activeLabs = state.labs.filter((l) => l.active !== false).length;
    const activeDoctors = state.doctors.filter((d) => d.active !== false).length;
    const placedOrders = state.orders.filter((o) => o.status === 'placed').length;
    const bookedConsults = state.consultations.filter((c) => c.status === 'booked').length;

    if ($('kpi-users-val')) $('kpi-users-val').textContent = String(state.users.length);
    if ($('kpi-users-meta')) $('kpi-users-meta').textContent = t('kpiVerifiedMeta', { n: verifiedUsers });

    if ($('kpi-rx-val')) $('kpi-rx-val').textContent = String(state.prescriptions.length);
    if ($('kpi-rx-meta')) $('kpi-rx-meta').textContent = t('kpiRoutedMeta', { n: routedRx, c: confirmedRx });

    if ($('kpi-pending-val')) $('kpi-pending-val').textContent = String(pendingRx);
    if ($('kpi-pending-meta')) $('kpi-pending-meta').textContent = pendingRx > 0 ? t('kpiPendingMeta') : t('kpiAllClear');

    if ($('kpi-stores-val')) $('kpi-stores-val').textContent = String(state.stores.length);
    if ($('kpi-stores-meta')) $('kpi-stores-meta').textContent = t('kpiActiveMeta', { n: activeStores });

    if ($('kpi-labs-val')) $('kpi-labs-val').textContent = String(state.labs.length);
    if ($('kpi-labs-meta')) $('kpi-labs-meta').textContent = t('kpiActiveMeta', { n: activeLabs });

    if ($('kpi-doctors-val')) $('kpi-doctors-val').textContent = String(state.doctors.length);
    if ($('kpi-doctors-meta')) $('kpi-doctors-meta').textContent = t('kpiActiveMeta', { n: activeDoctors });

    if ($('kpi-orders-val')) $('kpi-orders-val').textContent = String(state.orders.length);
    if ($('kpi-orders-meta')) $('kpi-orders-meta').textContent = t('kpiOrdersPlacedMeta', { n: placedOrders });

    if ($('kpi-consults-val')) $('kpi-consults-val').textContent = String(state.consultations.length);
    if ($('kpi-consults-meta')) $('kpi-consults-meta').textContent = t('kpiConsultsBookedMeta', { n: bookedConsults });

    if ($('tab-count-users')) $('tab-count-users').textContent = String(state.users.length);
    if ($('tab-count-rx')) $('tab-count-rx').textContent = String(state.prescriptions.length);
    if ($('tab-count-partners')) $('tab-count-partners').textContent = String(state.stores.length + state.labs.length + state.doctors.length);
    if ($('tab-count-orders')) $('tab-count-orders').textContent = String(state.orders.length);
    if ($('tab-count-consults')) $('tab-count-consults').textContent = String(state.consultations.length);
  }

  function renderUsers() {
    const tbody = $('admin-users-body');
    if (!tbody) return;
    const q = state.usersSearch.trim().toLowerCase();
    const filtered = state.users.filter((u) => {
      if (!q) return true;
      const loc = String(u.location || u.city || '').toLowerCase();
      return (
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.phone || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        loc.includes(q)
      );
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-muted" style="text-align:center;padding:1.8rem 1rem;">' + escapeHtml(t('noUsers')) + '</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((u) => {
        const loc = String(u.location || u.city || '').trim();
        const verified = Boolean(u.email_verified);
        return (
          '<tr>' +
            '<td data-label="' + escapeHtml(t('thName')) + '"><strong>' + escapeHtml(u.full_name || '—') + '</strong></td>' +
            '<td data-label="' + escapeHtml(t('thPhone')) + '"><span class="admin-mono">' + escapeHtml(u.phone || '—') + '</span></td>' +
            '<td data-label="' + escapeHtml(t('thEmail')) + '">' + escapeHtml(u.email || '—') + '</td>' +
            '<td data-label="' + escapeHtml(t('thLocation')) + '">' + (loc ? escapeHtml(loc) : '<span class="text-soft">—</span>') + '</td>' +
            '<td data-label="' + escapeHtml(t('thVerified')) + '"><span class="badge ' + (verified ? 'badge-success' : 'badge-warn') + '">' + escapeHtml(verified ? t('verifiedYes') : t('verifiedPending')) + '</span></td>' +
            '<td data-label="' + escapeHtml(t('thJoined')) + '"><span class="admin-meta-line">' + escapeHtml(formatDate(u.created_at)) + '</span></td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function renderPrescriptions() {
    const listEl = $('admin-rx-list');
    if (!listEl) return;

    const filtered = state.prescriptions.filter((rx) => {
      if (state.rxFilter === 'all') return true;
      return rx.status === state.rxFilter;
    });

    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state"><p class="empty-state-text">' + escapeHtml(t('noRx')) + '</p></div>';
      return;
    }

    const activeStores = state.stores.filter((s) => s.active !== false);
    const storeById = new Map(state.stores.map((s) => [s.id, s]));

    listEl.innerHTML = filtered
      .map((rx) => {
        const imgSrc = safeImageUrl(rx.image_url, rx.id);
        const pct = Math.round(Number(rx.overall_confidence_pct || 0));
        const assignedStore = rx.assigned_store_id ? storeById.get(rx.assigned_store_id) : null;
        const meds = Array.isArray(rx.extracted_medicines) ? rx.extracted_medicines : [];
        const preds = Array.isArray(rx.condition_predictions) ? rx.condition_predictions : [];

        const medsHtml = meds.length
          ? meds
              .map((m) => {
                const brand = m.brandName || (m.catalogMatch && m.catalogMatch.brand_name) || m.rawText || 'Unknown';
                const salt = m.genericSalt || m.chemical_salt || m.salt || (m.catalogMatch && m.catalogMatch.chemical_salt) || '';
                const mPct = Math.round(Number(m.confidencePct || 0));
                const metaParts = [salt, m.strength || '', m.dosageFrequency || ''].filter(Boolean).join(' · ');
                return (
                  '<div class="admin-med-row">' +
                    '<div style="min-width:0;flex:1;">' +
                      '<strong>' + escapeHtml(brand) + '</strong>' +
                      (metaParts ? '<div class="admin-meta-line">' + escapeHtml(metaParts) + '</div>' : '') +
                    '</div>' +
                    '<span class="conf-pct-pill ' + escapeHtml(confClass(mPct)) + '">' + escapeHtml(mPct) + '%</span>' +
                  '</div>'
                );
              })
              .join('')
          : '<p class="text-muted" style="font-size:var(--text-sm);">' + escapeHtml(t('rxNoMeds')) + '</p>';

        const predsHtml = preds.length
          ? '<div class="admin-items-mini">' +
              preds.slice(0, 4).map((p) => {
                const label = typeof p === 'string' ? p : (p.condition || p.name || p.label || '');
                const prob = typeof p === 'object' && p && p.confidencePct !== undefined ? ' (' + Math.round(Number(p.confidencePct)) + '%)' : '';
                return label ? '<span class="admin-item-chip">' + escapeHtml(label + prob) + '</span>' : '';
              }).join('') +
            '</div>'
          : '';

        const storeOptions = activeStores.length
          ? '<option value="">' + escapeHtml(t('rxSelectStore')) + '</option>' +
            activeStores
              .map((s) => {
                const selected = rx.assigned_store_id === s.id ? ' selected' : '';
                const label = s.name + (s.pincode ? ' (' + s.pincode + ')' : (s.city ? ' (' + s.city + ')' : ''));
                return '<option value="' + escapeHtml(s.id) + '"' + selected + '>' + escapeHtml(label) + '</option>';
              })
              .join('')
          : '<option value="">' + escapeHtml(t('rxNoActiveStores')) + '</option>';

        return (
          '<article class="admin-rx-card">' +
            '<div class="admin-rx-media">' +
              '<button type="button" class="admin-rx-thumb-btn" data-lb-scan="' + escapeHtml(rx.id) + '" data-lb-src="' + escapeHtml(imgSrc) + '" data-lb-patient="' + escapeHtml(rx.user_name || rx.user_email || 'Patient') + '" data-lb-pct="' + escapeHtml(pct) + '">' +
                '<img src="' + escapeHtml(imgSrc) + '" alt="Prescription ' + escapeHtml(String(rx.id || '').slice(0, 8)) + '" loading="lazy" data-rx-preview="true">' +
              '</button>' +
              '<button type="button" class="btn btn-outline btn-pill btn-sm" data-lb-scan="' + escapeHtml(rx.id) + '" data-lb-src="' + escapeHtml(imgSrc) + '" data-lb-patient="' + escapeHtml(rx.user_name || rx.user_email || 'Patient') + '" data-lb-pct="' + escapeHtml(pct) + '">' +
                '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-eye"/></svg>' +
                '<span>' + escapeHtml(t('rxPreviewBtn')) + '</span>' +
              '</button>' +
            '</div>' +

            '<div class="admin-rx-content">' +
              '<div class="admin-rx-head">' +
                '<div>' +
                  '<div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">' +
                    '<strong class="admin-mono">Scan #' + escapeHtml(String(rx.id || '').slice(0, 8)) + '</strong>' +
                    '<span class="badge ' + escapeHtml(statusBadgeClass(rx.status)) + '">' + escapeHtml(humanStatus(rx.status)) + '</span>' +
                    '<span class="conf-pct-pill ' + escapeHtml(confClass(pct)) + '">' + escapeHtml(t('rxConfLabel')) + ': ' + escapeHtml(pct) + '%</span>' +
                  '</div>' +
                  '<div class="admin-meta-line" style="margin-top:0.25rem;">' +
                    '<strong>' + escapeHtml(rx.user_name || 'Patient') + '</strong> · ' +
                    escapeHtml(rx.user_email || '') +
                    (rx.user_phone ? ' · ' + escapeHtml(rx.user_phone) : '') +
                    ' · ' + escapeHtml(formatDate(rx.created_at)) +
                  '</div>' +
                  '<div class="admin-meta-line">' +
                    escapeHtml(t('rxCondLabel')) + ': <strong>' + escapeHtml(rx.detected_condition || '—') + '</strong>' +
                    (rx.ocr_mode ? ' · ' + escapeHtml(rx.ocr_mode) : '') +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="admin-meds-list">' + medsHtml + '</div>' +
              predsHtml +

              (assignedStore
                ? '<div class="admin-meta-line"><span class="badge badge-primary">' + escapeHtml(t('rxAssignedTo')) + ': ' + escapeHtml(assignedStore.name) + '</span>' +
                  (rx.routed_at ? ' · ' + escapeHtml(formatDate(rx.routed_at)) : '') + '</div>'
                : '') +

              '<div class="admin-route-bar">' +
                '<select class="form-select" data-route-select="' + escapeHtml(rx.id) + '" aria-label="' + escapeHtml(t('rxSelectStore')) + '"' + (activeStores.length ? '' : ' disabled') + '>' +
                  storeOptions +
                '</select>' +
                '<button type="button" class="btn btn-primary btn-pill btn-sm" data-route-btn="' + escapeHtml(rx.id) + '"' + (activeStores.length ? '' : ' disabled') + '>' +
                  escapeHtml(assignedStore ? t('rxRerouteBtn') : t('rxRouteBtn')) +
                '</button>' +
              '</div>' +
            '</div>' +
          '</article>'
        );
      })
      .join('');

    listEl.querySelectorAll('img[data-rx-preview]').forEach((img) => {
      img.addEventListener('error', () => {
        const fallback = document.createElement('div');
        fallback.className = 'admin-rx-thumb-fallback';
        fallback.innerHTML = '<svg class="icon icon-md" aria-hidden="true"><use href="#i-file-text"/></svg><span>' + escapeHtml(t('rxImgUnavailable')) + '</span>';
        if (img.parentNode) img.parentNode.replaceChild(fallback, img);
      });
    });

    listEl.querySelectorAll('[data-lb-scan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openLightbox(
          btn.getAttribute('data-lb-scan'),
          btn.getAttribute('data-lb-src'),
          btn.getAttribute('data-lb-patient'),
          btn.getAttribute('data-lb-pct')
        );
      });
    });

    listEl.querySelectorAll('[data-route-btn]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const scanId = btn.getAttribute('data-route-btn');
        const select = listEl.querySelector('[data-route-select="' + CSS.escape(scanId) + '"]');
        const storeId = select ? select.value : '';
        if (!storeId) {
          showToast(t('rxSelectStore'), 'warn');
          return;
        }
        btn.disabled = true;
        try {
          await apiJson('/api/admin?action=route-prescription', {
            method: 'POST',
            body: { scanId, storeId }
          });
          showToast(t('rxRoutedToast'), 'success');
          await loadAdminData();
        } catch (err) {
          if (!handleUnauthorizedError(err)) showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function renderPartners() {
    const container = $('admin-partners-container');
    if (!container) return;

    const groups = [
      { type: 'medical_store', title: t('groupStores'), rows: state.stores, icon: '#i-store' },
      { type: 'pathology_lab', title: t('groupLabs'), rows: state.labs, icon: '#i-flask' },
      { type: 'doctor', title: t('groupDoctors'), rows: state.doctors, icon: '#i-stethoscope' }
    ].filter((g) => state.partnerFilter === 'all' || state.partnerFilter === g.type);

    container.innerHTML = groups
      .map((g) => {
        const body = g.rows.length
          ? g.rows
              .map((r) => {
                const isActive = r.active !== false;
                let details = [];
                if (g.type === 'doctor') {
                  details = [r.specialty, r.qualification, r.city, r.registration_no, formatCurrency(r.consultation_fee)];
                } else if (g.type === 'pathology_lab') {
                  details = [r.area, r.city, r.pincode, r.phone, r.accreditation, r.home_collection !== false ? 'Home Collection' : ''];
                } else {
                  details = [r.area, r.city, r.pincode, r.phone, r.license_no, r.timings];
                }
                const detailLine = details.filter(Boolean).join(' · ');

                return (
                  '<div class="admin-record-row">' +
                    '<div class="admin-record-main">' +
                      '<div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">' +
                        '<strong>' + escapeHtml(r.name) + '</strong>' +
                        '<span class="badge ' + (isActive ? 'badge-success' : 'badge-warn') + '">' + escapeHtml(isActive ? t('statusActive') : t('statusInactive')) + '</span>' +
                        (g.type === 'medical_store' && r.is_jan_aushadhi !== false ? '<span class="badge badge-primary">Jan Aushadhi</span>' : '') +
                      '</div>' +
                      '<div class="admin-meta-line">' + escapeHtml(detailLine) + '</div>' +
                      (g.type === 'doctor' && Array.isArray(r.available_slots) && r.available_slots.length
                        ? '<div class="admin-items-mini">' + r.available_slots.map((sl) => '<span class="admin-item-chip">' + escapeHtml(sl) + '</span>').join('') + '</div>'
                        : '') +
                      (g.type === 'pathology_lab' && Array.isArray(r.packages) && r.packages.length
                        ? '<div class="admin-items-mini">' + r.packages.map((pk) => '<span class="admin-item-chip">' + escapeHtml(pk.name + ' · ' + formatCurrency(pk.price)) + '</span>').join('') + '</div>'
                        : '') +
                    '</div>' +
                    '<div class="admin-record-actions">' +
                      '<button type="button" class="btn btn-outline btn-pill btn-sm" data-p-toggle-type="' + escapeHtml(g.type) + '" data-p-toggle-id="' + escapeHtml(r.id) + '" data-p-next="' + String(!isActive) + '">' + escapeHtml(isActive ? t('btnDisable') : t('btnEnable')) + '</button>' +
                      '<button type="button" class="btn btn-danger btn-pill btn-sm" data-p-del-type="' + escapeHtml(g.type) + '" data-p-del-id="' + escapeHtml(r.id) + '" data-p-del-name="' + escapeHtml(r.name) + '">' +
                        '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-trash"/></svg>' +
                        '<span>' + escapeHtml(t('deleteBtn')) + '</span>' +
                      '</button>' +
                    '</div>' +
                  '</div>'
                );
              })
              .join('')
          : '<p class="text-muted" style="font-size:var(--text-sm);">' + escapeHtml(t('noPartnersInGroup')) + '</p>';

        return (
          '<div class="card">' +
            '<div class="card-header">' +
              '<h3 style="display:flex;align-items:center;gap:0.45rem;">' +
                '<svg class="icon icon-sm text-primary" aria-hidden="true"><use href="' + escapeHtml(g.icon) + '"/></svg>' +
                '<span>' + escapeHtml(g.title) + ' (' + g.rows.length + ')</span>' +
              '</h3>' +
            '</div>' +
            '<div class="card-body">' + body + '</div>' +
          '</div>'
        );
      })
      .join('');

    container.querySelectorAll('[data-p-toggle-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const type = btn.getAttribute('data-p-toggle-type');
        const id = btn.getAttribute('data-p-toggle-id');
        const active = btn.getAttribute('data-p-next') === 'true';
        btn.disabled = true;
        try {
          await apiJson('/api/admin?action=partners', {
            method: 'PATCH',
            body: { type, id, active }
          });
          showToast(t('partnerUpdatedToast'), 'success');
          await loadAdminData();
        } catch (err) {
          if (!handleUnauthorizedError(err)) showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });

    container.querySelectorAll('[data-p-del-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openDeleteConfirm(
          btn.getAttribute('data-p-del-type'),
          btn.getAttribute('data-p-del-id'),
          btn.getAttribute('data-p-del-name')
        );
      });
    });
  }

  function renderOrders() {
    const box = $('admin-orders-list');
    if (!box) return;

    const filtered = state.orders.filter((o) => {
      if (state.orderFilter === 'all') return true;
      if (state.orderFilter === 'medicine' || state.orderFilter === 'pathology') {
        return o.order_type === state.orderFilter;
      }
      return o.status === state.orderFilter;
    });

    if (!filtered.length) {
      box.innerHTML = '<div class="empty-state"><p class="empty-state-text">' + escapeHtml(t('noOrders')) + '</p></div>';
      return;
    }

    box.innerHTML = filtered
      .map((o) => {
        const items = Array.isArray(o.items) ? o.items : [];
        const itemsHtml = items.length
          ? '<div class="admin-items-mini">' +
              items.map((it) => {
                const name = it.name || it.brandName || it.chemicalSalt || 'Item';
                const qty = it.qty ? ' × ' + it.qty : '';
                return '<span class="admin-item-chip">' + escapeHtml(name + qty) + '</span>';
              }).join('') +
            '</div>'
          : '';
        const typeLabel = o.order_type === 'pathology' ? t('orderTypeLab') : t('orderTypeMed');
        const statusOpts = ORDER_STATUSES
          .map((st) => '<option value="' + escapeHtml(st) + '"' + (o.status === st ? ' selected' : '') + '>' + escapeHtml(humanStatus(st)) + '</option>')
          .join('');

        return (
          '<div class="admin-record-row">' +
            '<div class="admin-record-main">' +
              '<div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">' +
                '<span class="badge ' + (o.order_type === 'pathology' ? 'badge-terracotta' : 'badge-primary') + '">' + escapeHtml(typeLabel) + '</span>' +
                '<span class="badge ' + escapeHtml(statusBadgeClass(o.status)) + '">' + escapeHtml(humanStatus(o.status)) + '</span>' +
                '<strong class="admin-mono">' + escapeHtml(formatCurrency(o.total_amount)) + '</strong>' +
              '</div>' +
              '<div class="admin-meta-line">' +
                '<strong>' + escapeHtml(o.user_name || o.user_email || 'Patient') + '</strong>' +
                (o.user_phone ? ' · ' + escapeHtml(o.user_phone) : '') +
                ' → <strong>' + escapeHtml(o.partner_name || '—') + '</strong>' +
              '</div>' +
              '<div class="admin-meta-line">' +
                escapeHtml([o.delivery_address, o.pincode, o.scheduled_date, o.scheduled_slot].filter(Boolean).join(' · ')) +
                ' · ' + escapeHtml(formatDate(o.created_at)) +
              '</div>' +
              itemsHtml +
            '</div>' +
            '<div class="admin-record-actions">' +
              (o.status === 'placed'
                ? '<button type="button" class="btn btn-terracotta btn-pill btn-sm" data-order-confirm="' + escapeHtml(o.id) + '">' +
                    '<svg class="icon icon-xs" aria-hidden="true"><use href="#i-check"/></svg>' +
                    '<span>' + escapeHtml(t('btnConfirm')) + '</span>' +
                  '</button>'
                : '') +
              '<select class="form-select admin-status-select" data-order-status="' + escapeHtml(o.id) + '" aria-label="Order status">' +
                statusOpts +
              '</select>' +
            '</div>' +
          '</div>'
        );
      })
      .join('');

    box.querySelectorAll('[data-order-confirm]').forEach((btn) => {
      btn.addEventListener('click', () => updateOrderOrConsultStatus(btn.getAttribute('data-order-confirm'), 'confirmed', 'order', btn));
    });

    box.querySelectorAll('[data-order-status]').forEach((sel) => {
      sel.addEventListener('change', () => updateOrderOrConsultStatus(sel.getAttribute('data-order-status'), sel.value, 'order', sel));
    });
  }

  function renderConsultations() {
    const box = $('admin-consults-list');
    if (!box) return;

    const filtered = state.consultations.filter((c) => {
      if (state.consultFilter === 'all') return true;
      return c.status === state.consultFilter;
    });

    if (!filtered.length) {
      box.innerHTML = '<div class="empty-state"><p class="empty-state-text">' + escapeHtml(t('noConsults')) + '</p></div>';
      return;
    }

    box.innerHTML = filtered
      .map((c) => {
        const statusOpts = CONSULT_STATUSES
          .map((st) => '<option value="' + escapeHtml(st) + '"' + (c.status === st ? ' selected' : '') + '>' + escapeHtml(humanStatus(st)) + '</option>')
          .join('');

        return (
          '<div class="admin-record-row">' +
            '<div class="admin-record-main">' +
              '<div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">' +
                '<strong>' + escapeHtml(c.doctor_name || 'Doctor') + '</strong>' +
                (c.specialty ? '<span class="admin-meta-line">' + escapeHtml(c.specialty) + '</span>' : '') +
                '<span class="badge ' + escapeHtml(statusBadgeClass(c.status)) + '">' + escapeHtml(humanStatus(c.status)) + '</span>' +
                (c.triage_urgency ? '<span class="badge ' + escapeHtml(statusBadgeClass(c.triage_urgency)) + '">' + escapeHtml(humanStatus(c.triage_urgency)) + '</span>' : '') +
              '</div>' +
              '<div class="admin-meta-line">' +
                '<strong>' + escapeHtml(c.user_name || c.user_email || 'Patient') + '</strong>' +
                (c.user_phone ? ' · ' + escapeHtml(c.user_phone) : '') +
                ' · ' + escapeHtml(humanStatus(c.consultation_mode || 'video')) +
                ' · ' + escapeHtml(formatCurrency(c.fee)) +
              '</div>' +
              '<div class="admin-meta-line">' +
                escapeHtml([c.preferred_date, c.preferred_slot].filter(Boolean).join(' · ')) +
                (c.meeting_code ? ' · <code>' + escapeHtml(c.meeting_code) + '</code>' : '') +
              '</div>' +
              (c.symptom_summary ? '<div class="admin-meta-line" style="color:var(--text-muted);">' + escapeHtml(c.symptom_summary) + '</div>' : '') +
            '</div>' +
            '<div class="admin-record-actions">' +
              '<select class="form-select admin-status-select" data-consult-status="' + escapeHtml(c.id) + '" aria-label="Consultation status">' +
                statusOpts +
              '</select>' +
            '</div>' +
          '</div>'
        );
      })
      .join('');

    box.querySelectorAll('[data-consult-status]').forEach((sel) => {
      sel.addEventListener('change', () => updateOrderOrConsultStatus(sel.getAttribute('data-consult-status'), sel.value, 'consultation', sel));
    });
  }

  /* ------------------------------------------------------------------------
   * Mutations
   * ------------------------------------------------------------------------ */
  async function updateOrderOrConsultStatus(id, status, targetType, controlEl) {
    if (!id || !status) return;
    if (controlEl) controlEl.disabled = true;
    try {
      await apiJson('/api/admin?action=orders', {
        method: 'PATCH',
        body: { id, status, targetType }
      });
      const msgKey = targetType === 'consultation' ? 'consultUpdatedToast' : 'orderUpdatedToast';
      showToast(t(msgKey, { status: humanStatus(status) }), 'success');
      await loadAdminData();
    } catch (err) {
      if (!handleUnauthorizedError(err)) showToast(err.message, 'error');
    } finally {
      if (controlEl) controlEl.disabled = false;
    }
  }

  async function handleCreatePartner(ev) {
    ev.preventDefault();
    const type = $('admin-partner-type') ? $('admin-partner-type').value : 'medical_store';
    const name = ($('admin-partner-name') ? $('admin-partner-name').value : '').trim();
    const city = ($('admin-partner-city') ? $('admin-partner-city').value : '').trim();
    const areaOrSpec = ($('admin-partner-area') ? $('admin-partner-area').value : '').trim();
    const pinOrFee = ($('admin-partner-pin') ? $('admin-partner-pin').value : '').trim();
    const phoneOrReg = ($('admin-partner-phone') ? $('admin-partner-phone').value : '').trim();
    const extra1 = ($('admin-partner-extra1') ? $('admin-partner-extra1').value : '').trim();
    const extra2 = ($('admin-partner-extra2') ? $('admin-partner-extra2').value : '').trim();
    const flag = $('admin-partner-flag') ? Boolean($('admin-partner-flag').checked) : true;

    if (!name || !city) {
      showToast(t('needNameCity'), 'warn');
      return;
    }

    const payload = { type, name, city, active: true };
    if (type === 'doctor') {
      if (!areaOrSpec) {
        showToast(t('needSpecialty'), 'warn');
        return;
      }
      let fee = 299;
      if (pinOrFee !== '') {
        const parsed = Number(pinOrFee);
        if (!Number.isFinite(parsed) || parsed < 0) {
          showToast(t('needValidFee'), 'warn');
          return;
        }
        fee = parsed;
      }
      payload.specialty = areaOrSpec;
      payload.consultation_fee = fee;
      payload.registration_no = phoneOrReg;
      payload.qualification = extra1 || 'MBBS, MD';
      if (extra2) {
        payload.available_slots = extra2.split(',').map((s) => s.trim()).filter(Boolean);
      }
    } else if (type === 'pathology_lab') {
      payload.area = areaOrSpec;
      payload.pincode = pinOrFee;
      payload.phone = phoneOrReg;
      payload.accreditation = extra1 || 'NABL Accredited';
      payload.home_collection = flag;
      payload.packages = [
        { id: 'pkg-cbc', name: 'Complete Blood Count (CBC)', price: 250, turnaround: '6 hrs', fasting: false }
      ];
    } else {
      payload.area = areaOrSpec;
      payload.pincode = pinOrFee;
      payload.phone = phoneOrReg;
      payload.license_no = extra1;
      payload.timings = extra2 || '08:00 AM - 10:00 PM';
      payload.is_jan_aushadhi = flag;
    }

    const submitBtn = $('btn-admin-add-partner');
    if (submitBtn) submitBtn.disabled = true;
    try {
      await apiJson('/api/admin?action=partners', { method: 'POST', body: payload });
      showToast(t('partnerAddedToast'), 'success');
      if ($('admin-partner-form')) $('admin-partner-form').reset();
      if ($('admin-partner-type')) $('admin-partner-type').value = type;
      syncPartnerFormFields();
      await loadAdminData();
    } catch (err) {
      if (!handleUnauthorizedError(err)) showToast(err.message, 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
   * Modals (Lightbox & Delete Confirmation)
   * ------------------------------------------------------------------------ */
  function openLightbox(scanId, rawUrl, patient, pct) {
    const safeUrl = safeImageUrl(rawUrl, scanId);
    state.lightboxZoom = 1;
    const img = $('lightbox-img');
    const openLink = $('lb-open-raw');
    if (img) {
      img.src = safeUrl;
      img.style.transform = 'scale(1)';
    }
    if (openLink) openLink.href = safeUrl;
    if ($('lb-zoom-readout')) $('lb-zoom-readout').textContent = '100%';
    if ($('lightbox-title')) $('lightbox-title').textContent = t('lbTitle', { id: '#' + String(scanId || '').slice(0, 8) });
    if ($('lightbox-meta')) $('lightbox-meta').textContent = t('lbMeta', { patient: patient || 'Patient', pct: pct || 0 });
    if ($('admin-lightbox-modal')) $('admin-lightbox-modal').classList.remove('hidden');
  }

  function closeLightbox() {
    if ($('admin-lightbox-modal')) $('admin-lightbox-modal').classList.add('hidden');
    if ($('lightbox-img')) $('lightbox-img').src = '';
  }

  function openDeleteConfirm(type, id, name) {
    state.pendingDelete = { type, id, name };
    if ($('confirm-desc')) $('confirm-desc').textContent = t('confirmDeleteDesc', { name: name || id });
    if ($('admin-confirm-modal')) $('admin-confirm-modal').classList.remove('hidden');
  }

  function closeDeleteConfirm() {
    state.pendingDelete = null;
    if ($('admin-confirm-modal')) $('admin-confirm-modal').classList.add('hidden');
  }

  async function executeDeletePartner() {
    if (!state.pendingDelete) return;
    const { type, id } = state.pendingDelete;
    const btn = $('btn-confirm-ok');
    if (btn) btn.disabled = true;
    try {
      await apiJson(
        '/api/admin?action=partners&type=' + encodeURIComponent(type) + '&id=' + encodeURIComponent(id),
        { method: 'DELETE' }
      );
      closeDeleteConfirm();
      showToast(t('partnerDeletedToast'), 'info');
      await loadAdminData();
    } catch (err) {
      closeDeleteConfirm();
      if (!handleUnauthorizedError(err)) showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      const active = btn.getAttribute('data-admin-tab') === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    ['users', 'prescriptions', 'partners', 'orders', 'consultations'].forEach((name) => {
      const panel = $('admin-panel-' + name);
      if (panel) panel.classList.toggle('hidden', name !== tab);
    });
  }

  function bindEvents() {
    document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => applyLanguage(btn.getAttribute('data-lang')));
    });

    if ($('btn-theme-toggle')) {
      $('btn-theme-toggle').addEventListener('click', () => {
        applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      });
    }

    if ($('btn-toggle-key-vis')) {
      $('btn-toggle-key-vis').addEventListener('click', () => {
        const inp = $('admin-access-key-input');
        const icon = $('key-vis-icon');
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        $('btn-toggle-key-vis').setAttribute('aria-pressed', String(show));
        $('btn-toggle-key-vis').setAttribute('aria-label', show ? t('hideKeyAria') : t('showKeyAria'));
        if (icon) icon.setAttribute('href', show ? '#i-eye-off' : '#i-eye');
      });
    }

    if ($('admin-login-form')) $('admin-login-form').addEventListener('submit', handleLogin);
    if ($('btn-admin-lock')) $('btn-admin-lock').addEventListener('click', handleLogout);
    if ($('btn-header-logout')) $('btn-header-logout').addEventListener('click', handleLogout);
    if ($('btn-admin-refresh')) $('btn-admin-refresh').addEventListener('click', loadAdminData);

    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-admin-tab')));
    });

    if ($('admin-users-search')) {
      $('admin-users-search').addEventListener('input', (ev) => {
        state.usersSearch = ev.target.value || '';
        renderUsers();
      });
    }

    document.querySelectorAll('[data-rx-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.rxFilter = btn.getAttribute('data-rx-filter') || 'all';
        document.querySelectorAll('[data-rx-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderPrescriptions();
      });
    });

    document.querySelectorAll('[data-partner-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.partnerFilter = btn.getAttribute('data-partner-filter') || 'all';
        document.querySelectorAll('[data-partner-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderPartners();
      });
    });

    document.querySelectorAll('[data-order-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orderFilter = btn.getAttribute('data-order-filter') || 'all';
        document.querySelectorAll('[data-order-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderOrders();
      });
    });

    document.querySelectorAll('[data-consult-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.consultFilter = btn.getAttribute('data-consult-filter') || 'all';
        document.querySelectorAll('[data-consult-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderConsultations();
      });
    });

    if ($('admin-partner-type')) $('admin-partner-type').addEventListener('change', syncPartnerFormFields);
    if ($('admin-partner-form')) $('admin-partner-form').addEventListener('submit', handleCreatePartner);

    if ($('btn-lb-close')) $('btn-lb-close').addEventListener('click', closeLightbox);
    if ($('btn-lb-zoom-in')) {
      $('btn-lb-zoom-in').addEventListener('click', () => {
        state.lightboxZoom = Math.min(2.6, Number((state.lightboxZoom + 0.25).toFixed(2)));
        if ($('lightbox-img')) $('lightbox-img').style.transform = 'scale(' + state.lightboxZoom + ')';
        if ($('lb-zoom-readout')) $('lb-zoom-readout').textContent = Math.round(state.lightboxZoom * 100) + '%';
      });
    }
    if ($('btn-lb-zoom-out')) {
      $('btn-lb-zoom-out').addEventListener('click', () => {
        state.lightboxZoom = Math.max(0.75, Number((state.lightboxZoom - 0.25).toFixed(2)));
        if ($('lightbox-img')) $('lightbox-img').style.transform = 'scale(' + state.lightboxZoom + ')';
        if ($('lb-zoom-readout')) $('lb-zoom-readout').textContent = Math.round(state.lightboxZoom * 100) + '%';
      });
    }
    if ($('admin-lightbox-modal')) {
      $('admin-lightbox-modal').addEventListener('click', (ev) => {
        if (ev.target === $('admin-lightbox-modal')) closeLightbox();
      });
    }

    if ($('btn-confirm-cancel')) $('btn-confirm-cancel').addEventListener('click', closeDeleteConfirm);
    if ($('btn-confirm-ok')) $('btn-confirm-ok').addEventListener('click', executeDeletePartner);
    if ($('admin-confirm-modal')) {
      $('admin-confirm-modal').addEventListener('click', (ev) => {
        if (ev.target === $('admin-confirm-modal')) closeDeleteConfirm();
      });
    }

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        closeLightbox();
        closeDeleteConfirm();
      }
    });
  }

  function init() {
    const savedTheme = safeStorageGet(STORAGE_KEYS.theme);
    applyTheme(savedTheme === 'dark' ? 'dark' : 'light');

    const savedLang = safeStorageGet(STORAGE_KEYS.lang);
    applyLanguage(savedLang === 'hi' ? 'hi' : 'en');

    bindEvents();
    checkSession();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
