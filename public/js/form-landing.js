(function initFormLanding() {
  'use strict';

  const root = document.getElementById('flRoot');
  const accountEl = document.getElementById('flAccount');
  const bgImg = document.getElementById('flBgImg');
  const slug = decodeURIComponent((location.pathname.split('/f/')[1] || '').split('/')[0] || '').trim().toLowerCase();
  const params = new URLSearchParams(location.search);
  const isPreviewReq = params.get('preview') === '1';
  const STORE_KEY = `ee-form-${slug}`;

  // ---------- helpers ----------
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const $ = (sel, el = root) => el.querySelector(sel);
  const $$ = (sel, el = root) => [...el.querySelectorAll(sel)];
  const uuid = () => (window.crypto?.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (crypto.getRandomValues(new Uint8Array(1))[0] % 16);
      return (c === 'x' ? r : ((r & 0x3) | 0x8)).toString(16);
    }));
  const todayIso = (plusDays = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + plusDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const addDays = (iso, n) => {
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const isEn = () => !!(window.EEI18N && window.EEI18N.getLang && window.EEI18N.getLang() === 'en');
  const dateFmts = {};
  const dateFmtFor = (loc) => {
    if (dateFmts[loc] === undefined) {
      try { dateFmts[loc] = new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'long' }); } catch { dateFmts[loc] = null; }
    }
    return dateFmts[loc];
  };
  const fmtDate = (iso) => {
    if (!iso) return '';
    const f = dateFmtFor(isEn() ? 'en-GB' : 'ar-EG-u-nu-latn');
    try { return f ? f.format(new Date(`${iso}T12:00:00`)) : iso; } catch { return iso; }
  };
  const money = (n) => `⁦$${Math.round(Number(n) || 0).toLocaleString('en-US')}⁩`;
  const daysLabel = (n) => isEn() ? (n === 1 ? '1 day' : n + ' days') : (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يوماً`);

  const I = {
    car: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M6 17v2M18 17v2M3 13l2-6a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 7l2 6v4H3z"/><circle cx="7.5" cy="13.5" r="1"/><circle cx="16.5" cy="13.5" r="1"/></svg>',
    cal: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    users: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.3-5.5 6.5-5.5s5.9 2.1 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.5 5.2"/></svg>',
    bag: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7M9 11v5M15 11v5M8 20v1.5M16 20v1.5"/></svg>',
    seat: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/></svg>',
    suitcase: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4h6v3"/></svg>',
    pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    plane: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 13.5 3 11l1.5-1.5 8 1L17 6c1-1 2.6-1.3 3.3-.6s.4 2.3-.6 3.3l-4.5 4.5 1 8L15 22.5l-2.5-7.5-3 3v2.5L8 22l-1-3-3-1 1.5-1.5H8z"/></svg>',
    bank: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg>',
    cash: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/></svg>',
    card: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6.5 15h4"/></svg>',
    check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/></svg>',
    shield: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    star: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
    upload: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
    next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5 8 12l7 7"/></svg>',
    prev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
    lock: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
    wa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.2A9.8 9.8 0 0 0 3.6 17l-1.3 4.8 4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20zm4.4-6c-.2-.1-1.4-.7-1.7-.8s-.4-.1-.5.1-.6.8-.8 1-.3.2-.5 0a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6a2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3z"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    google: '<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/></svg>'
  };

  // Directional arrows are drawn for RTL; swap them when the page is LTR (English).
  const ARROW_NEXT_RTL = I.next;
  const ARROW_PREV_RTL = I.prev;
  Object.defineProperty(I, 'next', { configurable: true, get: () => (isEn() ? ARROW_PREV_RTL : ARROW_NEXT_RTL) });
  Object.defineProperty(I, 'prev', { configurable: true, get: () => (isEn() ? ARROW_NEXT_RTL : ARROW_PREV_RTL) });

  const PAY_META = {
    bank_transfer: { title: 'تحويل بنكي', desc: 'تحويل مسبق لتأكيد الحجز فوراً', icon: I.bank },
    cash_on_arrival: { title: 'نقداً عند الوصول', desc: 'ادفع كاش للسائق عند الاستلام', icon: I.cash },
    card_on_arrival: { title: 'بطاقة عند الوصول', desc: 'ادفع بالبطاقة عبر جهاز السائق', icon: I.card }
  };

  function showState(title, msg, icon = I.info, extra = '') {
    root.innerHTML = `
      <section class="fl-state fl-card">
        <div class="fl-state-icon">${icon}</div>
        <h1>${esc(title)}</h1>
        <p>${esc(msg)}</p>
        ${extra}
      </section>`;
  }

  if (!slug || !/^[a-z0-9_-]{2,60}$/.test(slug)) {
    showState('الرابط غير صالح', 'تأكد من الرابط الذي وصلك أو تواصل مع فريق EIGHTY EIGHT.', I.info,
      '<a href="/" class="fl-btn fl-btn-primary">الصفحة الرئيسية</a>');
    return;
  }

  // ---------- state ----------
  let data = null;
  let form = null;
  let S = null;
  let cars = [];
  let customer = null;
  let districts = null;
  let STEPS = [];
  let state = null;
  let errorMsg = '';
  let errorField = '';
  let submitting = false;
  let uploadPct = -1;
  let lookupBusy = false;
  let galleryIdx = 0;

  // Progress is kept on this device for a few days so a customer can close the tab and come back.
  const STORE_TTL = 3 * 86400000;
  let resumed = false;
  let resumeDismissed = false;

  function persist() {
    try {
      const { ticketPreview, ...rest } = state;
      localStorage.setItem(STORE_KEY, JSON.stringify({ ...rest, savedAt: Date.now() }));
    } catch {}
  }

  const DONE_KEY = `${STORE_KEY}-done`;
  function doneIds() {
    try { const v = JSON.parse(localStorage.getItem(DONE_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
  }
  function isRequestDone(id) { return Boolean(id) && doneIds().includes(id); }
  function markRequestDone(id) {
    if (!id) return;
    try { localStorage.setItem(DONE_KEY, JSON.stringify([id, ...doneIds().filter((x) => x !== id)].slice(0, 20))); } catch {}
  }

  // A signed-in customer's contact details and last pickup address, remembered on this device
  // (keyed by account email) so the next booking only needs a glance instead of retyping.
  const PROFILE_KEY = 'ee-form-profile';
  let contactEdit = false;
  let welcomeBack = null; // last booking's choices, when they were reused to pre-set this one
  let welcomeDismissed = false;
  let lastMbarPrice = null;
  const RETURN_LEAD_H = 3; // pickup for the airport this many hours before take-off
  function readProfile(email) {
    const k = String(email || '').trim().toLowerCase();
    if (!k) return null;
    try { const all = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}'); return all && typeof all[k] === 'object' ? all[k] : null; } catch { return null; }
  }
  function saveProfile() {
    const k = String(customer?.email || '').trim().toLowerCase();
    if (!k) return;
    try {
      const all = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') || {};
      all[k] = {
        name: state.name.trim(), phone: state.phone,
        districtId: state.districtId, districtName: state.districtName,
        address: state.address.trim(), mapsLink: state.mapsLink.trim(),
        carId: state.carId, days: durationDays(), passengers: state.passengers, luggage: state.luggage,
        returnTransfer: Boolean(state.returnTransfer), savedAt: Date.now()
      };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(all));
    } catch {}
  }
  function contactComplete() {
    return state.name.trim().length >= 2 && /^\+?\d{7,15}$/.test(state.phone.replace(/[^\d+]/g, ''));
  }

  function clearSaved() {
    try { localStorage.removeItem(STORE_KEY); } catch {}
    try { sessionStorage.removeItem(STORE_KEY); } catch {}
  }

  function readSaved() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || sessionStorage.getItem(STORE_KEY) || '{}') || {}; } catch {}
    if (!saved || typeof saved !== 'object') return {};
    if (!saved.savedAt || Date.now() - Number(saved.savedAt) > STORE_TTL) {
      if (saved.savedAt) clearSaved();
      if (!saved.savedAt) return saved; // legacy sessionStorage copy (same tab) — still fresh
      return {};
    }
    delete saved.savedAt;
    return saved;
  }

  // ---------- phone with country code ----------
  const DIAL_CODES = [
    ['+966', 'السعودية', '🇸🇦'], ['+971', 'الإمارات', '🇦🇪'], ['+965', 'الكويت', '🇰🇼'], ['+974', 'قطر', '🇶🇦'],
    ['+973', 'البحرين', '🇧🇭'], ['+968', 'عُمان', '🇴🇲'], ['+20', 'مصر', '🇪🇬'], ['+962', 'الأردن', '🇯🇴'],
    ['+961', 'لبنان', '🇱🇧'], ['+964', 'العراق', '🇮🇶'], ['+212', 'المغرب', '🇲🇦'], ['+216', 'تونس', '🇹🇳'],
    ['+213', 'الجزائر', '🇩🇿'], ['+218', 'ليبيا', '🇱🇾'], ['+249', 'السودان', '🇸🇩'], ['+967', 'اليمن', '🇾🇪'],
    ['+90', 'تركيا', '🇹🇷'], ['+44', 'بريطانيا', '🇬🇧'], ['+1', 'أمريكا / كندا', '🇺🇸'], ['+49', 'ألمانيا', '🇩🇪'],
    ['+33', 'فرنسا', '🇫🇷'], ['+92', 'باكستان', '🇵🇰'], ['+91', 'الهند', '🇮🇳'], ['+60', 'ماليزيا', '🇲🇾'], ['+62', 'إندونيسيا', '🇮🇩']
  ];
  const DIAL_SORTED = DIAL_CODES.map((d) => d[0]).sort((a, b) => b.length - a.length);
  let phoneCc = '+966';

  function splitPhone(raw) {
    const v = String(raw || '').trim();
    const compact = v.replace(/[^\d+]/g, '');
    if (compact.startsWith('+')) {
      const cc = DIAL_SORTED.find((c) => compact.startsWith(c));
      if (cc) return { cc, local: compact.slice(cc.length) };
      return { cc: '', local: compact };
    }
    if (compact.startsWith('00')) return splitPhone(`+${compact.slice(2)}`);
    return { cc: phoneCc, local: v };
  }

  function joinPhone(cc, local) {
    const l = String(local || '').trim();
    if (!l) return '';
    if (/^(\+|00)/.test(l)) return l; // customer typed a full international number
    const digits = l.replace(/[^\d]/g, '').replace(/^0+/, '');
    return digits ? `${cc} ${digits}` : '';
  }

  function buildState() {
    const saved = readSaved();
    resumed = Number(saved.stepIdx) > 0;
    const minArr = todayIso(S.minLeadDays);
    const defCar = cars.find((c) => c.id === form.defaultCar || c.name === form.defaultCar);
    const prof = customer ? readProfile(customer.email) || {} : {};
    const base = {
      requestId: uuid(),
      stepIdx: 0,
      maxIdx: 0,
      carId: defCar?.id || '',
      cat: 'all',
      arrivalDate: minArr,
      arrivalTime: '',
      departureDate: addDays(minArr, 3),
      departureTime: '',
      passengers: 1,
      luggage: 1,
      name: prof.name || customer?.name || S.prefillName || '',
      phone: prof.phone || customer?.phone || S.prefillPhone || '',
      email: customer?.email || S.prefillEmail || '',
      districtId: prof.districtId || '',
      districtName: prof.districtName || '',
      address: prof.address || '',
      mapsLink: prof.mapsLink || '',
      notes: '',
      flightNumber: '',
      airline: '',
      airlineCode: '',
      terminal: '',
      flightArrivalTime: '',
      flightFound: false,
      flightInfo: null,
      landManual: false,
      arrivalTimeAuto: false,
      terminalManual: false,
      ticketFile: '',
      ticketName: '',
      ticketType: '',
      ticketPreview: '',
      includeAirport: false,
      returnTransfer: false,
      paymentMethod: form.paymentMethods.length === 1 ? form.paymentMethods[0] : '',
      acceptTerms: false
    };
    // A returning customer with nothing in progress starts from last time's choices.
    if (!Object.keys(saved).length && prof.savedAt) {
      const lastCar = !S.lockCar && cars.find((c) => c.id === prof.carId);
      if (lastCar) base.carId = lastCar.id;
      const d = Math.min(60, Math.max(1, Number(prof.days) || 0));
      if (prof.days) base.departureDate = addDays(minArr, d);
      if (prof.passengers) base.passengers = Number(prof.passengers);
      if (prof.luggage !== undefined) base.luggage = Number(prof.luggage);
      if (prof.returnTransfer) base.returnTransfer = true;
      welcomeBack = { car: lastCar?.name || '', days: prof.days ? d : 0 };
    }
    const merged = { ...base, ...saved };
    if (customer?.email) merged.email = customer.email;
    if (!cars.some((c) => c.id === merged.carId)) merged.carId = base.carId;
    if (S.lockCar) merged.carId = cars[0]?.id || '';
    if (merged.arrivalDate < minArr) merged.arrivalDate = minArr;
    if (merged.departureDate < merged.arrivalDate) merged.departureDate = addDays(merged.arrivalDate, 1);
    if (!form.paymentMethods.includes(merged.paymentMethod)) merged.paymentMethod = base.paymentMethod;
    merged.passengers = Math.min(Math.max(1, merged.passengers), S.maxPassengers);
    merged.luggage = Math.min(Math.max(0, merged.luggage), S.maxLuggage);
    merged.stepIdx = Math.min(merged.stepIdx, STEPS.length - 1);
    merged.maxIdx = Math.min(Math.max(merged.maxIdx, merged.stepIdx), STEPS.length - 1);
    if (typeof merged.requestId !== 'string' || merged.requestId.length < 8 || isRequestDone(merged.requestId)) merged.requestId = uuid();
    const sp = splitPhone(merged.phone);
    if (sp.cc) phoneCc = sp.cc;
    return merged;
  }

  function buildSteps() {
    const list = [];
    if (!S.lockCar) list.push({ key: 'car', label: 'السيارة', title: 'اختر سيارتك', sub: 'اختر المركبة المناسبة لرحلتك من أسطول EIGHTY EIGHT — جميعها مع سائق خاص.' });
    list.push({ key: 'dates', label: 'التواريخ', title: 'تاريخ الوصول والمغادرة', sub: 'حدد موعد وصولك إلى القاهرة وموعد المغادرة لنحسب مدة الخدمة.' });
    if (S.stepParty) list.push({ key: 'party', label: 'الأفراد والشنط', title: 'عدد الأشخاص والشنط', sub: 'لنجهّز لك سيارة بمساحة مريحة للجميع وللأمتعة.' });
    list.push({
      key: 'contact',
      label: S.stepAddress ? 'عنوان السكن' : 'بيانات التواصل',
      title: S.stepAddress ? 'عنوان السكن وبيانات التواصل' : 'بيانات التواصل',
      sub: S.stepAddress ? 'وين تسكن في القاهرة؟ وكيف نتواصل معك لتأكيد التفاصيل؟' : 'كيف نتواصل معك لتأكيد تفاصيل الحجز؟'
    });
    if (S.stepFlight) list.push({ key: 'flight', label: 'تذكرة الطيران', title: 'تفاصيل رحلة الطيران', sub: 'نتابع رحلتك ونكون بانتظارك لحظة الهبوط — حتى لو تأخرت الطائرة.' });
    list.push({ key: 'payment', label: 'طريقة الدفع', title: 'طريقة الدفع', sub: 'اختر الطريقة الأنسب لك — بدون أي رسوم إضافية.' });
    list.push({ key: 'review', label: 'ملخص الحجز', title: 'راجع حجزك قبل التأكيد', sub: 'تأكد من التفاصيل، ويمكنك تعديل أي قسم بضغطة.' });
    return list;
  }

  const selectedCar = () => cars.find((c) => c.id === state.carId) || null;
  const durationDays = () => {
    if (!state.arrivalDate || !state.departureDate) return 1;
    const diff = Math.round((new Date(`${state.departureDate}T12:00:00`) - new Date(`${state.arrivalDate}T12:00:00`)) / 86400000);
    return Math.max(1, Number.isFinite(diff) ? diff : 1);
  };
  const estimate = () => {
    const car = selectedCar();
    return S.showPrices && car && car.dailyRateUsd > 0 ? car.dailyRateUsd * durationDays() : 0;
  };
  const curStep = () => STEPS[state.stepIdx];
  // Airport drop on departure day: pickup RETURN_LEAD_H hours before take-off.
  const returnPickup = () => {
    const m = String(state.departureTime || '').match(/^(\d{2}):(\d{2})/);
    if (!m) return null;
    let mins = Number(m[1]) * 60 + Number(m[2]) - RETURN_LEAD_H * 60;
    const prevDay = mins < 0;
    if (prevDay) mins += 1440;
    const t = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    return { time: t, date: prevDay ? addDays(state.departureDate, -1) : state.departureDate, prevDay };
  };
  const returnLine = () => {
    if (!state.returnTransfer) return '';
    const p = returnPickup();
    return p ? `${fmtDate(p.date)} — الاستلام ${fmt12(p.time)} (الإقلاع ${fmt12(state.departureTime)})` : `${fmtDate(state.departureDate)} — الوقت يتحدد معك`;
  };

  // ---------- validation ----------
  function validate(key) {
    const s = state;
    if (key === 'car' && !selectedCar()) return ['اختر السيارة المناسبة للمتابعة.', 'car'];
    if (key === 'dates') {
      const minArr = todayIso(S.minLeadDays);
      if (!s.arrivalDate) return ['حدد تاريخ الوصول.', 'arrivalDate'];
      if (s.arrivalDate < minArr) return [S.minLeadDays > 0 ? `يجب أن يكون الحجز قبل ${S.minLeadDays} يوم على الأقل.` : 'تاريخ الوصول لا يمكن أن يكون في الماضي.', 'arrivalDate'];
      if (!s.departureDate) return ['حدد تاريخ المغادرة.', 'departureDate'];
      if (s.departureDate < s.arrivalDate) return ['تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول.', 'departureDate'];
      if (durationDays() > 60) return ['أقصى مدة للحجز 60 يوماً — تواصل معنا للمدد الأطول.', 'departureDate'];
    }
    if (key === 'contact') {
      if (s.name.trim().length < 2) return ['اكتب اسمك الكامل.', 'name'];
      const ph = s.phone.replace(/[^\d+]/g, '');
      if (!/^\+?\d{7,15}$/.test(ph)) return ['رقم الجوال غير صحيح — اكتبه مع رمز الدولة مثل +966.', 'phone'];
      if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.email)) return ['البريد الإلكتروني غير صحيح.', 'email'];
      if (S.emailRequired && !s.email) return ['البريد الإلكتروني مطلوب لإرسال تأكيد الحجز.', 'email'];
      if (S.stepAddress && S.addressRequired && s.address.trim().length < 4) return ['اكتب عنوان السكن أو اسم الفندق.', 'address'];
      if (s.mapsLink && !/^https:\/\/\S{5,}$/.test(s.mapsLink)) return ['رابط الموقع يجب أن يبدأ بـ https://', 'mapsLink'];
    }
    if (key === 'flight') {
      if (S.flightRequired && !s.flightNumber.trim()) return ['اكتب رقم رحلة الطيران.', 'flightNumber'];
      if (s.flightNumber && !/^[A-Z0-9]{2}\s?\d{1,5}[A-Z]?$/i.test(s.flightNumber.trim())) return ['رقم الرحلة غير صحيح — مثال: SV305 أو MS 652.', 'flightNumber'];
      if (S.ticketUploadRequired && !s.ticketFile) return ['ارفع صورة أو ملف تذكرة الطيران.', 'ticket'];
      if (uploadPct >= 0) return ['انتظر حتى يكتمل رفع التذكرة.', 'ticket'];
    }
    if (key === 'payment' && !form.paymentMethods.includes(s.paymentMethod)) return ['اختر طريقة الدفع.', 'payment'];
    if (key === 'review') {
      for (const st of STEPS) {
        if (st.key === 'review') continue;
        const r = validate(st.key);
        if (r) return [...r, st.key];
      }
      if (S.requireTerms && !s.acceptTerms) return ['يرجى الموافقة على الشروط وسياسة الإلغاء.', 'terms'];
    }
    return null;
  }

  function setError(msg, field) {
    errorMsg = msg || '';
    errorField = field || '';
    shakeErr = Boolean(errorMsg);
  }

  function goTo(idx, { force = false } = {}) {
    if (idx < 0 || idx >= STEPS.length) return;
    if (!force && idx > state.stepIdx) {
      for (let i = state.stepIdx; i < idx; i++) {
        const r = validate(STEPS[i].key);
        if (r) {
          state.stepIdx = i;
          setError(r[0], r[1]);
          render();
          return;
        }
      }
    }
    setError('');
    state.stepIdx = idx;
    state.maxIdx = Math.max(state.maxIdx, idx);
    persist();
    render();
    const top = document.querySelector('.fl-progress');
    if (top) window.scrollTo({ top: Math.max(0, top.getBoundingClientRect().top + window.scrollY - 80), behavior: 'smooth' });
  }

  function next() {
    const st = curStep();
    if (st.key === 'review') { submit(); return; }
    const r = validate(st.key);
    if (r) { setError(r[0], r[1]); render(); return; }
    goTo(state.stepIdx + 1, { force: true });
  }

  // ---------- account chip ----------
  function loginUrl() { return `/account?next=${encodeURIComponent(`/f/${slug}`)}`; }
  function googleUrl() { return `/api/customer/auth/google?next=${encodeURIComponent(`/f/${slug}`)}`; }

  function renderAccountChip() {
    if (S.loginMode === 'off') { accountEl.innerHTML = ''; return; }
    if (customer) {
      const initial = esc((customer.name || customer.email || '?').trim().charAt(0).toUpperCase());
      accountEl.innerHTML = `
        <a href="/account" class="fl-chip-user" title="${esc(customer.email)}">
          <span>${esc((customer.name || '').split(' ')[0] || 'حسابي')}</span>
          ${customer.avatarUrl ? `<img src="${esc(customer.avatarUrl)}" alt="" referrerpolicy="no-referrer">` : `<span class="fl-avatar-fallback">${initial}</span>`}
        </a>`;
    } else {
      accountEl.innerHTML = `<a href="${loginUrl()}" class="fl-link-btn">تسجيل الدخول</a>`;
    }
  }

  // ---------- render pieces ----------
  function heroHtml() {
    const car = selectedCar();
    const img = car?.image || cars[0]?.image || '/assets/fleet/mercedes-s500.jpg';
    if (state.stepIdx > 0) {
      // Past the first step the customer is focused on the form — keep the brand, drop the bulk.
      const carStep = STEPS.findIndex((s) => s.key === 'car');
      return `
      <section class="fl-hero-mini" aria-label="${esc(form.title)}">
        <div class="fl-hero-mini-img"><img src="${esc(img)}" alt=""></div>
        <div class="fl-hero-mini-text">
          <span class="fl-badge"><span class="dot"></span>${esc(form.badge || 'VIP BOOKING')}</span>
          <strong>${esc(form.title)}</strong>
          <small>${S.clientLabel ? `مُعدّ خصيصاً لـ ${esc(S.clientLabel)} · ` : ''}${esc(car?.name || 'سيارات فاخرة مع سائق')}${car && S.showPrices && car.dailyRateUsd > 0 ? ` · ${money(car.dailyRateUsd)} / يوم` : ''}</small>
        </div>
        ${carStep >= 0 ? `<button type="button" class="fl-btn fl-btn-ghost fl-btn-sm" data-jump="${carStep}">تغيير السيارة</button>` : ''}
      </section>`;
    }
    return `
      <section class="fl-hero">
        <div class="fl-hero-text">
          <span class="fl-badge"><span class="dot"></span>${esc(form.badge || 'VIP BOOKING')}</span>
          <h1>${esc(form.title)}</h1>
          ${form.subtitle ? `<p class="fl-hero-sub">${esc(form.subtitle)}</p>` : ''}
          ${S.clientLabel ? `<div class="fl-client">مُعدّ خصيصاً لـ <strong>${esc(S.clientLabel)}</strong></div>` : ''}
          ${form.heroNote ? `<div class="fl-hero-note">${I.star} ${esc(form.heroNote)}</div>` : ''}
          <div class="fl-trust">
            <span>${I.shield} سائق خاص محترف</span>
            <span>${I.clock} متابعة رحلتك لحظة بلحظة</span>
            <span>${I.check} تأكيد سريع عبر واتساب</span>
          </div>
        </div>
        <div class="fl-hero-visual">
          <img src="${esc(img)}" alt="${esc(car?.name || 'EIGHTY EIGHT')}" id="flHeroImg">
          <div class="cap">
            <div><small>${car ? 'سيارتك' : 'أسطول EIGHTY EIGHT'}</small><br><strong id="flHeroCar">${esc(car?.name || 'سيارات فاخرة مع سائق')}</strong></div>
            ${car && S.showPrices && car.dailyRateUsd > 0 ? `<small>${money(car.dailyRateUsd)} / يوم</small>` : ''}
          </div>
        </div>
      </section>`;
  }

  function progressHtml() {
    const total = STEPS.length;
    const idx = state.stepIdx;
    return `
      <nav class="fl-progress" aria-label="خطوات الحجز">
        <div class="fl-progress-mobile"><span>الخطوة ${idx + 1} من ${total}</span><strong>${esc(STEPS[idx].label)}</strong></div>
        <div class="fl-mprog"><i style="width:${Math.round(((idx + 1) / total) * 100)}%"></i></div>
        <ol class="fl-steps">
          ${STEPS.map((st, i) => `
            <li class="${i === idx ? 'active' : (i < idx || i < state.maxIdx) ? 'done' : ''}">
              <button type="button" data-jump="${i}" ${i > state.maxIdx ? 'disabled' : ''} aria-current="${i === idx ? 'step' : 'false'}">
                <span class="bar"><i></i></span>
                <span class="lbl"><span class="num">${i !== idx && (i < idx || i < state.maxIdx) ? '✓' : i + 1}</span>${esc(st.label)}</span>
              </button>
            </li>`).join('')}
        </ol>
      </nav>`;
  }

  function resumeHtml() {
    if (!resumed && welcomeBack && !welcomeDismissed && state.stepIdx === 0) {
      const first = esc((state.name || customer?.name || '').split(' ')[0]);
      const bits = [welcomeBack.car && esc(welcomeBack.car), welcomeBack.days && daysLabel(welcomeBack.days), 'بياناتك وعنوانك'].filter(Boolean);
      return `
      <div class="fl-resume fl-welcome" role="status">
        ${I.shield}
        <span><b>أهلاً${first ? ` ${first}` : ''}!</b> جهزنا لك نفس اختياراتك من حجزك اللي قبل: ${bits.join(' · ')}. غيّر اللي تبي وكمّل.</span>
        <button type="button" class="fl-resume-x" data-welcome-close aria-label="إخفاء">×</button>
      </div>`;
    }
    if (!resumed || resumeDismissed) return '';
    return `
      <div class="fl-resume" role="status">
        ${I.clock}
        <span><b>أهلاً بعودتك!</b> كملنا من آخر خطوة وصلت لها — بياناتك محفوظة على هذا الجهاز.</span>
        <button type="button" class="fl-resume-reset" data-resume-reset>ابدأ من جديد</button>
        <button type="button" class="fl-resume-x" data-resume-close aria-label="إخفاء">×</button>
      </div>`;
  }

  function errHtml() {
    return errorMsg ? `<div class="fl-error" role="alert">${I.info}<span>${esc(errorMsg)}</span></div>` : '';
  }

  function stepCar() {
    const cats = [];
    cars.forEach((c) => { if (c.category && !cats.some((x) => x.id === c.category)) cats.push({ id: c.category, label: c.categoryLabel || c.category }); });
    const list = state.cat === 'all' ? cars : cars.filter((c) => c.category === state.cat);
    const car = selectedCar();
    const gallery = car ? [car.image, ...(car.gallery || [])].filter(Boolean) : [];
    if (galleryIdx >= gallery.length) galleryIdx = 0;
    const spotlight = car ? `
        <div class="fl-car-detail fl-spotlight">
          <div>
            <div class="fl-gallery-main"><img src="${esc(gallery[galleryIdx] || car.image)}" alt="${esc(car.name)}"><span class="fl-spot-tag">${I.check} اختيارك</span></div>
            ${gallery.length > 1 ? `<div class="fl-thumbs">${gallery.map((g, i) => `<button type="button" class="${i === galleryIdx ? 'on' : ''}" data-gal="${i}" aria-label="صورة ${i + 1}"><img src="${esc(g)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
          </div>
          <div class="fl-spot-body">
            <h3>${esc(car.name)}</h3>
            ${car.description ? `<p>${esc(car.description)}</p>` : ''}
            <div class="fl-specs">
              <div class="fl-spec"><small>الفئة</small><b>${esc(car.categoryLabel || '—')}</b></div>
              <div class="fl-spec"><small>سنة الصنع</small><b>${esc(car.year || '—')}</b></div>
              <div class="fl-spec"><small>المقاعد</small><b>${car.seats} ركاب</b></div>
              <div class="fl-spec"><small>الأمتعة</small><b>${car.luggage} شنط</b></div>
            </div>
            ${S.showPrices && car.dailyRateUsd > 0 ? `<div class="fl-spot-price"><b>${money(car.dailyRateUsd)}</b><small>لليوم شامل السائق والوقود</small></div>` : ''}
          </div>
        </div>` : '';
    return `
      ${spotlight}
      ${cats.length > 1 ? `
        <div class="fl-filters" role="tablist">
          <button type="button" class="fl-pill ${state.cat === 'all' ? 'on' : ''}" data-cat="all">الكل (${cars.length})</button>
          ${cats.map((c) => `<button type="button" class="fl-pill ${state.cat === c.id ? 'on' : ''}" data-cat="${esc(c.id)}">${esc(c.label)}</button>`).join('')}
        </div>` : ''}
      <div class="fl-cars" data-count="${list.length}">
        ${list.map((c) => `
          <button type="button" class="fl-car ${c.id === state.carId ? 'on' : ''}" data-car="${esc(c.id)}" aria-pressed="${c.id === state.carId}">
            <div class="fl-car-img">
              <img src="${esc(c.image || '/assets/fleet/mercedes-s500.jpg')}" alt="${esc(c.name)}" loading="lazy">
              ${c.badge ? `<span class="fl-car-tag">${esc(c.badge)}</span>` : c.categoryLabel ? `<span class="fl-car-tag">${esc(c.categoryLabel)}</span>` : ''}
              <span class="fl-car-check">${I.check}</span>
            </div>
            <div class="fl-car-body">
              <strong>${esc(c.name)}${c.year ? ` <small style="color:var(--dim);font-weight:600;">${esc(c.year)}</small>` : ''}</strong>
              <div class="fl-car-meta"><span>${I.seat} ${c.seats} مقاعد</span><span>${I.suitcase} ${c.luggage} شنط</span></div>
              ${S.showPrices ? `<div class="fl-car-price">${c.dailyRateUsd > 0 ? `<b>${money(c.dailyRateUsd)}</b><small>لليوم شامل السائق</small>` : '<small>السعر حسب البرنامج</small>'}</div>` : ''}
            </div>
          </button>`).join('')}
      </div>`;
  }

  function retNoteHtml() {
    const p = returnPickup();
    return p
      ? `${I.car}<span>السائق يستلمك <b>${esc(fmt12(p.time))}</b>${p.prevDay ? ` يوم <b>${esc(fmtDate(p.date))}</b>` : ''} — قبل الإقلاع بـ ${RETURN_LEAD_H} ساعات.</span>`
      : `${I.car}<span>اكتب وقت الإقلاع فوق ونحسب لك وقت الاستلام، أو نتفق عليه معك لاحقاً.</span>`;
  }

  function stepDates() {
    const minArr = todayIso(S.minLeadDays);
    const days = durationDays();
    return `
      <div class="fl-dates">
        <div class="fl-date-box">
          <h4>${I.plane} الوصول إلى القاهرة</h4>
          <div class="fl-field"><label for="flArr">التاريخ</label><input type="date" id="flArr" class="fl-input ${errorField === 'arrivalDate' ? 'invalid' : ''}" dir="ltr" min="${minArr}" value="${esc(state.arrivalDate)}"></div>
          <div class="fl-field"><label for="flArrT">الوقت التقريبي <span class="opt">اختياري</span></label><input type="time" id="flArrT" class="fl-input" dir="ltr" value="${esc(state.arrivalTime)}"></div>
        </div>
        <div class="fl-date-mid"><b id="flDays">${days}</b><small>${days === 1 ? 'يوم' : days === 2 ? 'يومان' : days <= 10 ? 'أيام' : 'يوماً'}</small></div>
        <div class="fl-date-box">
          <h4>${I.cal} المغادرة</h4>
          <div class="fl-field"><label for="flDep">التاريخ</label><input type="date" id="flDep" class="fl-input ${errorField === 'departureDate' ? 'invalid' : ''}" dir="ltr" min="${esc(state.arrivalDate || minArr)}" value="${esc(state.departureDate)}"></div>
          <div class="fl-field"><label for="flDepT">${state.returnTransfer ? 'وقت إقلاع رحلتك' : 'الوقت التقريبي'} <span class="opt">اختياري</span></label><input type="time" id="flDepT" class="fl-input" dir="ltr" value="${esc(state.departureTime)}"></div>
          <label class="fl-toggle fl-ret">
            <span class="t"><strong>توصيل للمطار يوم المغادرة</strong><small>السائق يوصلك للمطار — اكتب وقت الإقلاع ونحدد لك وقت الاستلام</small></span>
            <span class="fl-switch"><input type="checkbox" id="flRet" ${state.returnTransfer ? 'checked' : ''}><span></span></span>
          </label>
          ${state.returnTransfer ? `<div class="fl-ret-note" id="flRetNote">${retNoteHtml()}</div>` : ''}
        </div>
      </div>
      <div class="fl-quick"><span>مدة سريعة:</span>${[3, 5, 7, 10, 14].map((n) => `<button type="button" class="fl-pill ${days === n ? 'on' : ''}" data-quick="${n}">${n} ${n <= 10 ? 'أيام' : 'يوماً'}</button>`).join('')}</div>
      ${state.arrivalDate && state.departureDate ? `<div class="fl-info">${I.info}<span>من <b>${esc(fmtDate(state.arrivalDate))}</b> إلى <b>${esc(fmtDate(state.departureDate))}</b>${estimate() > 0 ? ` — التقدير المبدئي <b>${money(estimate())}</b>` : ''}</span></div>` : ''}`;
  }

  function stepParty() {
    const car = selectedCar();
    const seatsOver = car && state.passengers > car.seats;
    const bagsOver = car && state.luggage > car.luggage;
    const fitting = (seatsOver || bagsOver) && !S.lockCar
      ? cars.filter((c) => c.seats >= state.passengers && c.luggage >= state.luggage && c.id !== state.carId).slice(0, 4)
      : [];
    const pct = (v, max) => Math.min(100, Math.round((v / Math.max(1, max)) * 100));
    return `
      <div class="fl-counters">
        <div class="fl-counter">
          <div class="fl-counter-ico">${I.users}</div>
          <div><h4>عدد الأشخاص</h4><small>البالغين والأطفال</small></div>
          <div class="fl-stepper">
            <button type="button" data-cnt="passengers:1" aria-label="زيادة" ${state.passengers >= S.maxPassengers ? 'disabled' : ''}>+</button>
            <output>${state.passengers}</output>
            <button type="button" data-cnt="passengers:-1" aria-label="إنقاص" ${state.passengers <= 1 ? 'disabled' : ''}>−</button>
          </div>
        </div>
        <div class="fl-counter">
          <div class="fl-counter-ico">${I.bag}</div>
          <div><h4>عدد الشنط</h4><small>الحقائب الكبيرة</small></div>
          <div class="fl-stepper">
            <button type="button" data-cnt="luggage:1" aria-label="زيادة" ${state.luggage >= S.maxLuggage ? 'disabled' : ''}>+</button>
            <output>${state.luggage}</output>
            <button type="button" data-cnt="luggage:-1" aria-label="إنقاص" ${state.luggage <= 0 ? 'disabled' : ''}>−</button>
          </div>
        </div>
      </div>
      ${car ? `
        <div class="fl-capacity">
          <div class="fl-label">سعة ${esc(car.name)}</div>
          <div class="fl-capacity-row"><span>المقاعد</span><div class="fl-meter"><i class="${seatsOver ? 'over' : ''}" style="width:${pct(state.passengers, car.seats)}%"></i></div><b dir="ltr">${state.passengers}/${car.seats}</b></div>
          <div class="fl-capacity-row"><span>الشنط</span><div class="fl-meter"><i class="${bagsOver ? 'over' : ''}" style="width:${pct(state.luggage, car.luggage)}%"></i></div><b dir="ltr">${state.luggage}/${car.luggage}</b></div>
        </div>` : ''}
      ${seatsOver || bagsOver ? `
        <div class="fl-warn">
          <span>العدد أكبر من سعة السيارة المختارة. يمكنك المتابعة وسنتواصل معك لترتيب الأنسب، أو اختر سيارة أكبر:</span>
          ${fitting.length ? `<div class="fl-suggest">${fitting.map((c) => `<button type="button" class="fl-btn fl-btn-ghost fl-btn-sm" data-swap="${esc(c.id)}">${esc(c.name)} · ${c.seats} مقاعد · ${c.luggage} شنط</button>`).join('')}</div>` : ''}
        </div>` : ''}`;
  }

  function accountBanner() {
    if (S.loginMode === 'off') return '';
    if (customer) {
      return `<div class="fl-acc-banner linked"><div class="who">${I.shield}<span>الحجز سيُربط بحسابك <b dir="ltr">${esc(customer.email)}</b> وتقدر تتابعه من صفحة حسابك.</span></div></div>`;
    }
    return `<div class="fl-acc-banner"><div class="who">${I.info}<span>عندك حساب؟ سجّل دخولك لربط الحجز بحسابك ومتابعته والمحادثة مع فريقنا.</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${data.auth?.googleEnabled ? `<a class="fl-btn fl-btn-google fl-btn-sm" href="${googleUrl()}">${I.google} Google</a>` : ''}
        <a class="fl-btn fl-btn-ghost fl-btn-sm" href="${loginUrl()}">تسجيل الدخول</a>
      </div></div>`;
  }

  function stepContact() {
    const inv = (f) => (errorField === f ? 'invalid' : '');
    const dList = districts?.length
      ? `<select id="flDistrict" class="fl-input"><option value="">اختر المنطقة…</option>${districts.map((d) => `<option value="${esc(d.id)}" ${d.id === state.districtId ? 'selected' : ''}>${esc(d.nameAr)}</option>`).join('')}<option value="other" ${state.districtId === 'other' ? 'selected' : ''}>منطقة أخرى</option></select>`
      : `<input id="flDistrictTxt" class="fl-input" placeholder="مثال: الزمالك، التجمع الخامس" value="${esc(state.districtName)}">`;
    // Signed in with a usable name and phone: show them as one card, fields only on request.
    if (['name', 'phone', 'email'].includes(errorField)) contactEdit = true; // once opened, stay open
    const compact = Boolean(customer) && !contactEdit && contactComplete();
    const initial = esc((state.name || customer?.email || '?').trim().charAt(0).toUpperCase());
    const meCard = compact ? `
      <div class="fl-me">
        ${customer.avatarUrl ? `<img class="fl-me-av" src="${esc(customer.avatarUrl)}" alt="" referrerpolicy="no-referrer">` : `<span class="fl-me-av">${initial}</span>`}
        <div class="fl-me-t">
          <strong>${esc(state.name)}</strong>
          <span><bdi dir="ltr">${esc((() => { const p = splitPhone(state.phone); return p.cc ? `${p.cc} ${p.local}` : state.phone; })())}</bdi>${state.email ? ` · <bdi dir="ltr">${esc(state.email)}</bdi>` : ''}</span>
          <em>${I.shield} من حسابك — الحجز بيرتبط فيه وتتابعه من صفحة حسابك</em>
        </div>
        <button type="button" class="fl-btn fl-btn-ghost fl-btn-sm" id="flMeEdit">تعديل</button>
      </div>` : '';
    return `
      ${compact ? meCard : accountBanner()}
      <div class="fl-grid">
        ${compact ? '' : `
        <div class="fl-field"><label for="flName">الاسم الكامل</label><input id="flName" class="fl-input ${inv('name')}" autocomplete="name" placeholder="الاسم كما في الجواز" value="${esc(state.name)}"></div>
        <div class="fl-field"><label for="flPhone">رقم الجوال / واتساب</label>
          ${(() => {
            const sp = splitPhone(state.phone);
            const cc = sp.cc || phoneCc;
            const known = DIAL_CODES.some((d) => d[0] === cc);
            return `<div class="fl-phone ${inv('phone')}" dir="ltr">
              <select id="flPhoneCc" class="fl-input" aria-label="رمز الدولة">
                ${!known && cc ? `<option value="${esc(cc)}" selected>${esc(cc)}</option>` : ''}
                ${DIAL_CODES.map(([c, n]) => `<option value="${c}" ${c === cc ? 'selected' : ''}>${c} ${esc(n)}</option>`).join('')}
              </select>
              <input id="flPhone" type="tel" inputmode="tel" dir="ltr" class="fl-input ${inv('phone')}" autocomplete="tel-national" placeholder="5x xxx xxxx" value="${esc(sp.cc ? sp.local : state.phone)}">
            </div>`;
          })()}
          <span class="fl-hint">نتواصل معك على هذا الرقم عبر واتساب لتأكيد الحجز.</span>
        </div>
        <div class="fl-field full"><label for="flEmail">البريد الإلكتروني ${S.emailRequired ? '' : '<span class="opt">اختياري — لاستلام التأكيد</span>'}</label><input id="flEmail" type="email" dir="ltr" class="fl-input ${inv('email')}" autocomplete="email" placeholder="name@example.com" value="${esc(state.email)}" ${customer?.email ? 'readonly' : ''}></div>`}
        ${S.stepAddress ? `
          <div class="fl-field"><label for="flDistrict">المنطقة في القاهرة <span class="opt">اختياري</span></label>${dList}</div>
          <div class="fl-field"><label for="flAddress">الفندق / العنوان ${S.addressRequired ? '' : '<span class="opt">اختياري</span>'}</label><input id="flAddress" class="fl-input ${inv('address')}" placeholder="مثال: فندق فورسيزونز نايل بلازا" value="${esc(state.address)}"></div>
          <div class="fl-field full"><label for="flMaps">رابط الموقع على الخريطة <span class="opt">اختياري</span></label><input id="flMaps" type="url" dir="ltr" class="fl-input ${inv('mapsLink')}" placeholder="https://maps.app.goo.gl/…" value="${esc(state.mapsLink)}"><span class="fl-hint">انسخ الرابط من Google Maps ليصل السائق بدقة.</span></div>
        ` : ''}
        <div class="fl-field full"><label for="flNotes">ملاحظات أو طلبات خاصة <span class="opt">اختياري</span></label><textarea id="flNotes" class="fl-input" rows="3" placeholder="كرسي طفل، مياه إضافية، برنامج زيارات…">${esc(state.notes)}</textarea></div>
      </div>`;
  }

  function stepFlight() {
    const inv = (f) => (errorField === f ? 'invalid' : '');
    const fileBlock = state.ticketFile ? `
      <div class="fl-file">
        ${state.ticketType === 'pdf' || !state.ticketPreview ? `<div class="pdf">${state.ticketType === 'pdf' ? 'PDF' : 'IMG'}</div>` : `<img src="${esc(state.ticketPreview)}" alt="">`}
        <div class="t"><strong>تم رفع التذكرة ✓</strong><span>${esc(state.ticketName || 'ticket')}</span></div>
        <button type="button" class="fl-btn fl-btn-ghost fl-btn-sm" id="flTicketDel">إزالة</button>
      </div>` : uploadPct >= 0 ? `
      <div class="fl-file"><div class="pdf">…</div><div class="t"><span>جارٍ رفع التذكرة… ${uploadPct}%</span><div class="fl-upbar"><i style="width:${uploadPct}%"></i></div></div></div>` : `
      <label class="fl-drop ${inv('ticket')}" id="flDrop">
        <input type="file" id="flTicket" accept="image/jpeg,image/png,image/webp,application/pdf">
        ${I.upload}
        <strong style="color:var(--text);">ارفع صورة التذكرة أو ملف PDF ${S.ticketUploadRequired ? '' : '<span class="opt" style="color:var(--dim);font-weight:600;">(اختياري)</span>'}</strong>
        <span>اسحب الملف هنا أو اضغط للاختيار — حتى 6MB</span>
      </label>`;
    return `
      <div class="fl-grid">
        <div class="fl-field full">
          <label for="flFlight">رقم الرحلة ${S.flightRequired ? '' : '<span class="opt">اختياري</span>'}</label>
          <div class="fl-input-wrap ${lookupBusy ? 'busy' : ''}" id="flFlightWrap">
            <input id="flFlight" dir="ltr" class="fl-input ${inv('flightNumber')}" placeholder="SV305" maxlength="10" autocomplete="off" style="text-transform:uppercase;" value="${esc(state.flightNumber)}">
            <button type="button" class="fl-btn fl-btn-ghost fl-btn-sm" id="flLookup" ${lookupBusy ? 'disabled' : ''}>${lookupBusy ? '<span class="fl-mini-spin"></span>' : 'تحقق'}</button>
            <span class="fl-scan" aria-hidden="true"></span>
          </div>
          <span class="fl-hint">اكتب رقم رحلتك ونجيب لك موعد الهبوط والصالة تلقائياً.</span>
        </div>
        ${flightCardHtml()}
        <div class="fl-field"><label for="flLand">وقت الهبوط المتوقع <span class="opt">اختياري</span></label><input id="flLand" type="time" dir="ltr" class="fl-input" value="${esc(state.flightArrivalTime || state.arrivalTime)}"></div>
        <div class="fl-field"><label for="flTerm">الصالة <span class="opt">اختياري</span></label><select id="flTerm" class="fl-input"><option value="">لا أعرف</option>${['Terminal 1', 'Terminal 2', 'Terminal 3', 'Seasonal Terminal'].map((t) => `<option ${state.terminal === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        ${S.allowTicketUpload ? `<div class="full" id="flTicketZone">${fileBlock}</div>` : ''}
        ${form.showAirportOption ? `
          <label class="fl-toggle full">
            <span class="t"><strong>استقبال VIP داخل المطار</strong><small>مندوب بانتظارك داخل الصالة ومساعدة في الجوازات والأمتعة</small></span>
            <span class="fl-switch"><input type="checkbox" id="flVip" ${state.includeAirport ? 'checked' : ''}><span></span></span>
          </label>` : ''}
      </div>
      ${!S.flightRequired ? '<div class="fl-hint">ما عندك التذكرة الحين؟ تقدر تكمل وترسلها لنا لاحقاً على واتساب.</div>' : ''}`;
  }

  function flightCardHtml() {
    if (!state.flightFound || !state.airline) return '';
    const f = state.flightInfo || {};
    const code = esc(state.flightNumber.toUpperCase().replace(/^([A-Z0-9]{2})\s*/, '$1 '));
    const route = f.verified && f.arrive24;
    const term = state.terminal ? state.terminal.replace(/^Terminal\s*/i, 'صالة ') : '';
    const dur = Number(f.durationMinutes) > 0 ? `${Math.floor(f.durationMinutes / 60)}س ${pad2(f.durationMinutes % 60)}د` : '';
    return `
      <div class="full fl-flight-card ${route ? 'ok' : ''}">
        <div class="fl-fc-head">
          <span class="fl-fc-logo">${state.airlineCode ? `<img src="/api/airline-logo/${esc(state.airlineCode)}" alt="" onerror="this.remove()">` : ''}${I.plane}</span>
          <div class="t"><strong>${esc(state.airline)}</strong><span dir="ltr">${code}${f.aircraft ? ` · ${esc(f.aircraft)}` : ''}</span></div>
          ${f.live ? '<span class="fl-fc-badge live"><i></i>في الجو الآن</span>' : f.verified ? `<span class="fl-fc-badge ok">${I.check} رحلة مؤكدة</span>` : ''}
        </div>
        ${route ? `
          <div class="fl-fc-route">
            <div class="pt"><b><bdi>${esc(fmt12(f.depart24) || '—')}</bdi></b><small>${esc(f.cityName || f.cityIata || '')} <bdi>${esc(f.cityIata || '')}</bdi></small></div>
            <div class="fl-fc-line"><span class="dash"></span><span class="fl-fc-plane">${I.plane}</span>${dur ? `<em>${esc(dur)}</em>` : ''}</div>
            <div class="pt end"><b><bdi>${esc(fmt12(f.arrive24))}</bdi></b><small>القاهرة <bdi>CAI</bdi></small></div>
          </div>
          <div class="fl-fc-note">${I.check}<span>ضبطنا وقت الهبوط${state.arrivalTimeAuto ? ' ووقت وصولك' : ''} تلقائياً حسب جدول الرحلة${term ? ` · ${esc(term)}` : ''}</span></div>`
        : `<div class="fl-fc-note muted">${I.info}<span>تعرفنا على شركة الطيران — حدد وقت الهبوط يدوياً، وفريقنا يتابع الرحلة.</span></div>`}
      </div>`;
  }

  function stepPayment() {
    const pm = state.paymentMethod;
    const note = pm === 'cash_on_arrival' ? S.cashNote : pm === 'card_on_arrival' ? S.cardNote : '';
    return `
      <div class="fl-pays" role="radiogroup">
        ${form.paymentMethods.map((k) => {
          const m = PAY_META[k];
          return `<button type="button" role="radio" aria-checked="${pm === k}" class="fl-pay ${pm === k ? 'on' : ''}" data-pay="${k}">
            <span class="radio"></span><span class="fl-pay-ico">${m.icon}</span><strong>${m.title}</strong><small>${m.desc}</small></button>`;
        }).join('')}
      </div>
      ${pm === 'bank_transfer' ? `
        <div class="fl-bank">
          <div class="fl-label">${I.bank} بيانات التحويل</div>
          ${S.bankDetails ? `<pre>${esc(S.bankDetails)}</pre>` : '<span style="color:var(--muted);font-size:13.5px;">سنرسل لك بيانات الحساب البنكي على واتساب بعد إرسال الطلب.</span>'}
          <span class="fl-hint">احتفظ بإيصال التحويل وأرسله لنا بعد تأكيد الحجز.</span>
        </div>` : ''}
      ${note ? `<div class="fl-info">${I.info}<span>${esc(note)}</span></div>` : ''}`;
  }

  function reviewSection(key, title, icon, rows) {
    const idx = STEPS.findIndex((s) => s.key === key);
    return `
      <div class="fl-review-sec">
        <header><h4>${icon} ${esc(title)}</h4>${idx >= 0 ? `<button type="button" data-jump="${idx}">${I.edit} تعديل</button>` : ''}</header>
        ${rows.filter(Boolean).map(([k, v, ltr]) => `<div class="fl-kv"><span>${esc(k)}</span><b ${ltr ? 'dir="ltr"' : ''}>${v ? esc(v) : '<span style="color:var(--dim);">—</span>'}</b></div>`).join('')}
      </div>`;
  }

  function stepReview() {
    const car = selectedCar();
    const days = durationDays();
    const secs = [
      reviewSection('car', 'السيارة', I.car, [['السيارة', car?.name], ['السعة', car ? `${car.seats} مقاعد · ${car.luggage} شنط` : '']]),
      reviewSection('dates', 'التواريخ', I.cal, [
        ['الوصول', `${fmtDate(state.arrivalDate)}${state.arrivalTime ? ` — ${state.arrivalTime}` : ''}`],
        ['المغادرة', `${fmtDate(state.departureDate)}${state.departureTime ? ` — ${state.departureTime}` : ''}`],
        ['المدة', daysLabel(days)],
        state.returnTransfer ? ['التوصيل للمطار', returnLine()] : null
      ]),
      S.stepParty ? reviewSection('party', 'الأفراد والشنط', I.users.replace(/26/g, '18'), [['الأشخاص', String(state.passengers)], ['الشنط', String(state.luggage)]]) : '',
      reviewSection('contact', S.stepAddress ? 'السكن والتواصل' : 'التواصل', I.pin, [
        ['الاسم', state.name],
        ['الجوال', state.phone, true],
        state.email ? ['البريد', state.email, true] : null,
        S.stepAddress ? ['المنطقة', state.districtName] : null,
        S.stepAddress ? ['العنوان', state.address] : null,
        state.notes ? ['ملاحظات', state.notes] : null
      ]),
      S.stepFlight ? reviewSection('flight', 'الطيران', I.plane, [
        ['رقم الرحلة', state.flightNumber.toUpperCase() || 'سأرسلها لاحقاً', Boolean(state.flightNumber)],
        state.airline ? ['شركة الطيران', state.airline] : null,
        state.flightInfo?.verified && state.flightInfo.cityIata ? ['قادم من', state.flightInfo.cityName ? `${state.flightInfo.cityName} · ${state.flightInfo.cityIata}` : state.flightInfo.cityIata] : null,
        state.flightArrivalTime ? ['وقت الهبوط', state.flightArrivalTime, true] : null,
        S.allowTicketUpload ? ['التذكرة', state.ticketFile ? 'مرفوعة ✓' : 'غير مرفوعة'] : null,
        form.showAirportOption ? ['استقبال VIP', state.includeAirport ? 'نعم' : 'لا'] : null
      ]) : '',
      reviewSection('payment', 'الدفع', I.card, [['الطريقة', PAY_META[state.paymentMethod]?.title], estimate() > 0 ? ['التقدير المبدئي', `${money(estimate())} (${daysLabel(days)})`] : null])
    ].filter(Boolean);
    // Two balanced columns: an odd last card spans the full width instead of hanging alone.
    if (secs.length % 2) secs[secs.length - 1] = secs[secs.length - 1].replace('class="fl-review-sec"', 'class="fl-review-sec span"');
    const est = estimate();
    return `
      <div class="fl-review">
        ${secs.join('')}
      </div>
      ${est > 0 ? `
        <div class="fl-review-total">
          <span><small>التقدير المبدئي</small><b>${daysLabel(days)} × ${money(car.dailyRateUsd)}</b></span>
          <strong>${money(est)}</strong>
        </div>` : ''}
      ${S.requireTerms ? `
        <label class="fl-check ${errorField === 'terms' ? 'invalid' : ''}">
          <input type="checkbox" id="flTerms" ${state.acceptTerms ? 'checked' : ''}>
          <span>أوافق على شروط الخدمة و<a href="/refund-policy" target="_blank" rel="noopener">سياسة الإلغاء والاسترجاع</a>.</span>
        </label>` : ''}
      ${est > 0 ? '<div class="fl-hint">السعر تقديري ويتم تأكيده نهائياً من فريق العمليات قبل موعد الخدمة.</div>' : ''}`;
  }

  function summaryHtml() {
    const car = selectedCar();
    const days = durationDays();
    const est = estimate();
    const row = (k, v) => `<div class="fl-sum-row"><span>${k}</span><b class="${v ? '' : 'empty'}">${v ? esc(v) : 'لم يحدد'}</b></div>`;
    return `
      <div class="fl-card fl-sum">
        <div class="fl-sum-img">${car?.image ? `<img src="${esc(car.image)}" alt="${esc(car.name)}">` : `<div class="ph"><span class="ph-ico">${I.car}</span><b>اختر سيارتك</b><small>تظهر هنا تفاصيل حجزك أول بأول</small></div>`}</div>
        <div class="fl-sum-body">
          <h3><span>ملخص حجزك</span><span style="color:var(--acc);font-size:13px;">${esc(car?.name || '')}</span></h3>
          ${row('الوصول', state.arrivalDate ? fmtDate(state.arrivalDate) : '')}
          ${row('المغادرة', state.departureDate ? fmtDate(state.departureDate) : '')}
          ${row('المدة', daysLabel(days))}
          ${state.returnTransfer ? row('التوصيل للمطار', (() => { const p = returnPickup(); return p ? `${fmt12(p.time)}${p.prevDay ? ' (اليوم اللي قبل)' : ''}` : 'يوم المغادرة'; })()) : ''}
          ${S.stepParty ? row('الأشخاص / الشنط', `${state.passengers} أشخاص · ${state.luggage} شنط`) : ''}
          ${S.stepAddress ? row('السكن', [state.districtName, state.address].filter(Boolean).join(' — ')) : ''}
          ${S.stepFlight ? row('الرحلة', state.flightNumber.toUpperCase()) : ''}
          ${row('الدفع', PAY_META[state.paymentMethod]?.title || '')}
        </div>
        ${est > 0 ? `<div class="fl-total"><span>التقدير المبدئي<small>${daysLabel(days)} × ${money(car.dailyRateUsd)}</small></span><b>${money(est)}</b></div>` : ''}
      </div>
      ${S.whatsapp ? `<div class="fl-card fl-help">${I.wa}<span>عندك سؤال؟</span><a class="fl-btn fl-btn-wa fl-btn-sm" target="_blank" rel="noopener" href="https://wa.me/${esc(S.whatsapp.replace(/\D/g, ''))}?text=${encodeURIComponent(`مرحباً، عندي استفسار عن الحجز عبر رابط: ${form.title}`)}">واتساب</a></div>` : ''}`;
  }

  function navLabel() {
    const st = curStep();
    if (st.key === 'review') return submitting ? 'جارٍ الإرسال…' : 'تأكيد الحجز';
    const nxt = STEPS[state.stepIdx + 1];
    return nxt?.key === 'review' ? 'مراجعة الحجز' : 'التالي';
  }

  function mbarHtml() {
    const est = estimate();
    const car = selectedCar();
    const days = durationDays();
    // Always show a price when prices are on: the total once a priced car is chosen, otherwise the lowest day rate.
    const rates = S.showPrices ? cars.map((c) => Number(c.dailyRateUsd) || 0).filter((n) => n > 0) : [];
    const priceHtml = est > 0
      ? `<b class="fl-mprice">${money(est)}<small>${car.dailyRateUsd > 0 ? ` · ${money(car.dailyRateUsd)}/يوم` : ''}</small></b>`
      : !car && rates.length ? `<b class="fl-mprice"><small>تبدأ من </small>${money(Math.min(...rates))}<small>/يوم</small></b>` : '';
    const bump = est > 0 && lastMbarPrice !== null && lastMbarPrice !== est;
    lastMbarPrice = est;
    return `
      <div class="fl-mbar" id="flMbar">
        ${state.stepIdx > 0 ? `<button type="button" class="fl-btn fl-btn-ghost" data-prev aria-label="السابق" style="padding:0 14px;">${I.prev}</button>` : ''}
        <div class="sum ${bump ? 'bump' : ''}">${priceHtml}<em>${esc(car?.name || 'اختر سيارتك')} · ${daysLabel(days)}${state.returnTransfer ? ' · مع التوصيل للمطار' : ''}</em></div>
        <button type="button" class="fl-btn fl-btn-primary" data-next ${submitting ? 'disabled' : ''}>${navLabel()} ${curStep().key === 'review' ? '' : I.next}</button>
      </div>`;
  }

  // Images fade in once decoded instead of popping in as black boxes.
  function fadeImages(scope) {
    scope?.querySelectorAll('.fl-car-img img, .fl-sum-img img, .fl-gallery-main img, .fl-hero-visual img, .fl-hero-mini-img img').forEach((img) => {
      if (img.complete && img.naturalWidth) { img.classList.add('ld'); return; }
      img.addEventListener('load', () => img.classList.add('ld'), { once: true });
      img.addEventListener('error', () => img.classList.add('ld', 'err'), { once: true });
    });
  }

  function refreshSummary() {
    const aside = document.getElementById('flAside');
    if (aside) { aside.innerHTML = summaryHtml(); fadeImages(aside); }
    const mbar = document.getElementById('flMbar');
    if (mbar) {
      mbar.outerHTML = mbarHtml();
      bindNav(document.getElementById('flMbar'));
    }
  }

  function updateBg() {
    const car = selectedCar();
    const img = car?.image || cars[0]?.image;
    if (img && bgImg) {
      bgImg.style.backgroundImage = `url("${img.replace(/"/g, '')}")`;
      bgImg.classList.add('on');
    }
  }

  // ---------- custom controls (progressive enhancement over native inputs) ----------
  // The native <input type=date|time> / <select> stays in the DOM as the value holder, so the
  // existing listeners, validation and persistence keep working; a styled button + popover drive it.
  const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW_AR = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  const DOW_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const langList = (ar, en) => new Proxy([], { get: (t, k) => (isEn() ? en : ar)[k] });
  const AR_MONTHS = langList(MONTHS_AR, MONTHS_EN);
  const AR_DOW = langList(DOW_AR, DOW_EN);
  const CHEV = '<svg class="fl-pick-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  const SEARCH = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmt12 = (hhmm) => {
    const m = String(hhmm || '').match(/^(\d{2}):(\d{2})/);
    if (!m) return '';
    const h = Number(m[1]);
    return `${pad2(h % 12 || 12)}:${m[2]} ${h < 12 ? (isEn() ? 'AM' : 'ص') : (isEn() ? 'PM' : 'م')}`;
  };
  const isSheet = () => window.matchMedia('(max-width: 600px)').matches;
  let pop = null;

  function closePop(focusBack = false) {
    if (!pop) return;
    const p = pop;
    pop = null;
    document.removeEventListener('pointerdown', p.onDoc, true);
    document.removeEventListener('keydown', p.onKey, true);
    window.removeEventListener('resize', p.place);
    window.removeEventListener('scroll', p.onScroll, true);
    p.anchor?.setAttribute('aria-expanded', 'false');
    p.anchor?.classList.remove('open');
    p.el.classList.remove('in');
    p.el.classList.add('out');
    p.backdrop?.classList.remove('in');
    document.documentElement.classList.remove('fl-lock');
    setTimeout(() => { p.el.remove(); p.backdrop?.remove(); }, 220);
    if (focusBack && p.anchor?.isConnected) p.anchor.focus({ preventScroll: true });
  }

  function openPop(anchor, html, { cls = '', minWidth = 0 } = {}) {
    closePop();
    const sheet = isSheet();
    const el = document.createElement('div');
    el.className = `fl-pop ${sheet ? 'sheet' : 'float'} ${cls}`;
    el.dir = 'rtl';
    el.setAttribute('role', 'dialog');
    el.innerHTML = `${sheet ? '<div class="fl-pop-grip" aria-hidden="true"></div>' : ''}${html}`;
    let backdrop = null;
    if (sheet) {
      backdrop = document.createElement('div');
      backdrop.className = 'fl-pop-backdrop';
      document.body.appendChild(backdrop);
      document.documentElement.classList.add('fl-lock');
    } else if (minWidth) {
      el.style.minWidth = `${Math.min(minWidth, window.innerWidth - 16)}px`;
    }
    document.body.appendChild(el);
    const place = () => {
      if (sheet || !anchor.isConnected) return;
      const r = anchor.getBoundingClientRect();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
      const below = r.bottom + 8;
      const up = below + h > window.innerHeight - 8 && r.top - h - 8 > 8;
      el.classList.toggle('up', up);
      el.style.left = `${left}px`;
      el.style.top = `${up ? r.top - h - 8 : below}px`;
    };
    const onDoc = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) closePop(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(true); } };
    const onScroll = (e) => { if (!el.contains(e.target)) place(); };
    pop = { el, anchor, backdrop, place, onDoc, onKey, onScroll };
    place();
    document.addEventListener('pointerdown', onDoc, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    anchor.setAttribute('aria-expanded', 'true');
    anchor.classList.add('open');
    requestAnimationFrame(() => { el.classList.add('in'); backdrop?.classList.add('in'); });
    return el;
  }

  // Set the native control's value and fire the events the step's listeners already expect.
  function commitNative(native, value, btnId) {
    native.value = value;
    native.dispatchEvent(new Event('input', { bubbles: true }));
    native.dispatchEvent(new Event('change', { bubbles: true }));
    const again = btnId && document.getElementById(btnId);
    if (again && document.activeElement !== again && !pop) again.focus({ preventScroll: true });
  }

  function pickLabel(native, kind) {
    const v = native.value;
    if (kind === 'date') return `<span class="fl-pick-ico">${I.cal}</span><span class="fl-pick-txt ${v ? '' : 'ph'}">${v ? esc(fmtDate(v)) : 'اختر التاريخ'}</span>${CHEV}`;
    if (kind === 'time') return `<span class="fl-pick-ico">${I.clock}</span><span class="fl-pick-txt ${v ? '' : 'ph'}">${v ? `<bdi>${esc(fmt12(v))}</bdi>` : 'اختر الوقت'}</span>${CHEV}`;
    const opt = native.options[native.selectedIndex];
    const txt = opt ? opt.textContent.trim() : '';
    return `<span class="fl-pick-txt ${native.value ? '' : 'ph'}">${esc(txt)}</span>${CHEV}`;
  }

  function enhanceControls(scope) {
    scope.querySelectorAll('input.fl-input[type="date"], input.fl-input[type="time"], select.fl-input').forEach((native) => {
      if (native.dataset.enhanced) return;
      native.dataset.enhanced = '1';
      const kind = native.tagName === 'SELECT' ? 'select' : native.type;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `fl-input fl-pick fl-pick-${kind}${native.classList.contains('invalid') ? ' invalid' : ''}`;
      btn.id = `${native.id || `fl${Math.random().toString(36).slice(2, 8)}`}__ui`;
      btn.setAttribute('aria-haspopup', kind === 'select' ? 'listbox' : 'dialog');
      btn.setAttribute('aria-expanded', 'false');
      const lab = native.id ? scope.querySelector(`label[for="${native.id}"]`) : null;
      if (lab) lab.htmlFor = btn.id;
      else if (native.getAttribute('aria-label')) btn.setAttribute('aria-label', native.getAttribute('aria-label'));
      const paint = () => { btn.innerHTML = pickLabel(native, kind); btn.classList.toggle('empty', !native.value); };
      paint();
      native.addEventListener('change', paint);
      native.classList.add('fl-native');
      native.tabIndex = -1;
      native.setAttribute('aria-hidden', 'true');
      native.after(btn);
      btn.addEventListener('click', () => {
        if (pop && pop.anchor === btn) { closePop(); return; }
        if (kind === 'date') openCalendar(native, btn);
        else if (kind === 'time') openClock(native, btn);
        else openList(native, btn);
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' && !pop) { e.preventDefault(); btn.click(); }
      });
    });
  }

  function openCalendar(native, btn) {
    const min = native.min || '';
    const maxIso = addDays(todayIso(0), 540);
    const isDep = native.id === 'flDep';
    let view = (native.value || min || todayIso(0)).slice(0, 7);
    let focusIso = native.value || min || todayIso(0);
    const el = openPop(btn, `
      <div class="fl-cal">
        <div class="fl-cal-head">
          <button type="button" class="fl-cal-nav" data-nav="-1" aria-label="الشهر السابق">${I.prev}</button>
          <strong class="fl-cal-title" aria-live="polite"></strong>
          <button type="button" class="fl-cal-nav" data-nav="1" aria-label="الشهر التالي">${I.next}</button>
        </div>
        <div class="fl-cal-dow">${AR_DOW.map((d) => `<span>${d}</span>`).join('')}</div>
        <div class="fl-cal-grid" role="grid"></div>
        <div class="fl-cal-foot"></div>
      </div>`, { cls: 'fl-pop-cal' });
    const grid = el.querySelector('.fl-cal-grid');
    const title = el.querySelector('.fl-cal-title');
    const foot = el.querySelector('.fl-cal-foot');
    const footText = (iso) => {
      if (!iso) return '<span>اختر اليوم</span>';
      if (isDep && state.arrivalDate) {
        const n = Math.max(1, Math.round((new Date(`${iso}T12:00:00`) - new Date(`${state.arrivalDate}T12:00:00`)) / 86400000));
        return `<span>${esc(fmtDate(iso))}</span><b>${esc(daysLabel(n))}</b>`;
      }
      return `<span>${esc(fmtDate(iso))}</span><b>${isDep ? 'المغادرة' : 'الوصول'}</b>`;
    };
    const draw = (dir = 0) => {
      const [y, m] = view.split('-').map(Number);
      const startDow = new Date(y, m - 1, 1).getDay();
      const daysIn = new Date(y, m, 0).getDate();
      const today = todayIso(0);
      const a = state.arrivalDate;
      const b = state.departureDate;
      let cells = '';
      for (let i = 0; i < startDow; i++) cells += '<span class="pad"></span>';
      for (let d = 1; d <= daysIn; d++) {
        const iso = `${y}-${pad2(m)}-${pad2(d)}`;
        const off = (min && iso < min) || iso > maxIso;
        const cls = [
          iso === native.value ? 'sel' : '',
          iso === today ? 'today' : '',
          a && b && iso > a && iso < b ? 'in' : '',
          a && iso === a ? 'r-start' : '',
          b && iso === b ? 'r-end' : ''
        ].filter(Boolean).join(' ');
        cells += `<button type="button" class="${cls}" data-d="${iso}" ${off ? 'disabled' : ''} tabindex="${iso === focusIso ? 0 : -1}" aria-label="${esc(fmtDate(iso))}" aria-pressed="${iso === native.value}">${d}</button>`;
      }
      title.textContent = `${AR_MONTHS[m - 1]} ${y}`;
      grid.innerHTML = cells;
      grid.classList.remove('slide-n', 'slide-p');
      if (dir) { void grid.offsetWidth; grid.classList.add(dir > 0 ? 'slide-n' : 'slide-p'); }
      el.querySelector('[data-nav="-1"]').disabled = Boolean(min) && view <= min.slice(0, 7);
      el.querySelector('[data-nav="1"]').disabled = view >= maxIso.slice(0, 7);
      foot.innerHTML = footText(native.value);
      pop?.place();
    };
    const shift = (n) => {
      const [y, m] = view.split('-').map(Number);
      const d = new Date(y, m - 1 + n, 1);
      view = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
      draw(n);
    };
    const preview = (iso) => {
      if (!isDep || !state.arrivalDate) return;
      grid.querySelectorAll('button[data-d]').forEach((x) => {
        const d = x.dataset.d;
        x.classList.toggle('pv', Boolean(iso) && d > state.arrivalDate && d < iso);
        x.classList.toggle('pv-end', Boolean(iso) && d === iso);
      });
      foot.innerHTML = footText(iso || native.value);
    };
    el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => shift(Number(b.dataset.nav))));
    grid.addEventListener('click', (e) => {
      const day = e.target.closest('button[data-d]');
      if (!day || day.disabled) return;
      const iso = day.dataset.d;
      const id = btn.id;
      closePop();
      commitNative(native, iso, id);
      // Natural flow: after the arrival day, go straight to choosing the departure day.
      if (native.id === 'flArr') setTimeout(() => document.getElementById('flDep__ui')?.click(), 160);
    });
    grid.addEventListener('pointerover', (e) => { const d = e.target.closest('button[data-d]:not(:disabled)'); if (d) preview(d.dataset.d); });
    grid.addEventListener('pointerleave', () => preview(''));
    grid.addEventListener('keydown', (e) => {
      const map = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -7, ArrowDown: 7 };
      let target = null;
      if (map[e.key] != null) target = addDays(focusIso, map[e.key]);
      else if (e.key === 'PageDown' || e.key === 'PageUp') {
        const d = new Date(`${focusIso}T12:00:00`);
        d.setMonth(d.getMonth() + (e.key === 'PageDown' ? 1 : -1));
        target = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      }
      if (!target) return;
      e.preventDefault();
      if ((min && target < min) || target > maxIso) return;
      const dir = target.slice(0, 7) > view ? 1 : target.slice(0, 7) < view ? -1 : 0;
      focusIso = target;
      if (dir) { view = target.slice(0, 7); draw(dir); }
      grid.querySelectorAll('button[data-d]').forEach((x) => { x.tabIndex = x.dataset.d === focusIso ? 0 : -1; });
      grid.querySelector(`button[data-d="${focusIso}"]`)?.focus();
      preview(focusIso);
    });
    draw();
    if (!isSheet()) grid.querySelector('button[tabindex="0"]')?.focus({ preventScroll: true });
  }

  function openClock(native, btn) {
    let [h, mi] = (native.value || '').split(':').map((x) => (x === undefined || x === '' ? null : Number(x)));
    if (!Number.isFinite(h)) { h = null; mi = null; }
    const hourBtn = (H) => `<button type="button" data-h="${H}">${H % 12 || 12}</button>`;
    const el = openPop(btn, `
      <div class="fl-clock">
        <div class="fl-clock-read"><b dir="ltr"></b><span></span></div>
        <div class="fl-clock-sec"><small>صباحاً</small><div class="fl-clock-grid">${[...Array(12)].map((_, i) => hourBtn(i)).join('')}</div></div>
        <div class="fl-clock-sec"><small>مساءً</small><div class="fl-clock-grid">${[...Array(12)].map((_, i) => hourBtn(i + 12)).join('')}</div></div>
        <div class="fl-clock-sec"><small>الدقائق</small><div class="fl-clock-grid mins">${[...Array(12)].map((_, i) => `<button type="button" data-m="${i * 5}">${pad2(i * 5)}</button>`).join('')}</div></div>
        <div class="fl-clock-foot"><button type="button" class="fl-btn fl-btn-ghost fl-btn-sm" data-clear>مسح</button><button type="button" class="fl-btn fl-btn-primary fl-btn-sm" data-done>تم</button></div>
      </div>`, { cls: 'fl-pop-clock' });
    const paint = () => {
      el.querySelector('.fl-clock-read b').textContent = h == null ? '--:--' : `${pad2(h % 12 || 12)}:${pad2(mi ?? 0)}`;
      el.querySelector('.fl-clock-read span').textContent = h == null ? '' : h < 12 ? 'صباحاً' : 'مساءً';
      el.querySelectorAll('[data-h]').forEach((b) => b.classList.toggle('on', Number(b.dataset.h) === h));
      el.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', mi != null && Number(b.dataset.m) === mi - (mi % 5)));
    };
    const commit = () => { if (h != null) commitNative(native, `${pad2(h)}:${pad2(mi ?? 0)}`); };
    el.addEventListener('click', (e) => {
      const hb = e.target.closest('[data-h]');
      const mb = e.target.closest('[data-m]');
      if (hb) { h = Number(hb.dataset.h); if (mi == null) mi = 0; commit(); paint(); return; }
      if (mb) {
        mi = Number(mb.dataset.m);
        if (h == null) h = 12;
        commit();
        paint();
        const id = btn.id;
        setTimeout(() => { closePop(); document.getElementById(id)?.focus({ preventScroll: true }); }, 140);
        return;
      }
      if (e.target.closest('[data-clear]')) { const id = btn.id; closePop(); commitNative(native, '', id); return; }
      if (e.target.closest('[data-done]')) { commit(); closePop(true); }
    });
    paint();
    if (!isSheet()) (el.querySelector('[data-h].on') || el.querySelector('[data-h]'))?.focus({ preventScroll: true });
  }

  function openList(native, btn) {
    const opts = [...native.options].map((o) => ({ v: o.value, t: o.textContent.trim() }));
    const searchable = opts.length > 8;
    const el = openPop(btn, `
      ${searchable ? `<label class="fl-pop-search">${SEARCH}<input type="search" placeholder="ابحث…" aria-label="بحث" autocomplete="off"></label>` : ''}
      <ul class="fl-pop-list" role="listbox"></ul>`, { cls: 'fl-pop-menu', minWidth: Math.max(btn.offsetWidth, 230) });
    const ul = el.querySelector('ul');
    const q = el.querySelector('input');
    let act = -1;
    const items = () => [...ul.querySelectorAll('li[data-v]')];
    const setAct = (i) => {
      const list = items();
      if (!list.length) return;
      act = (i + list.length) % list.length;
      list.forEach((li, k) => li.classList.toggle('act', k === act));
      list[act].scrollIntoView({ block: 'nearest' });
    };
    const draw = () => {
      const term = (q?.value || '').trim().toLowerCase();
      const list = opts.filter((o) => !term || o.t.toLowerCase().includes(term) || o.v.toLowerCase().includes(term));
      ul.innerHTML = list.length
        ? list.map((o) => {
          const dial = o.t.match(/^(\+\d{1,4})\s+(.+)$/); // "+20 مصر" → name + isolated LTR code
          const label = dial ? `<span>${esc(dial[2])}</span><bdi dir="ltr" class="code">${esc(dial[1])}</bdi>` : `<span>${esc(o.t)}</span>`;
          return `<li role="option" data-v="${esc(o.v)}" aria-selected="${o.v === native.value}" class="${o.v === native.value ? 'sel' : ''}">${label}${o.v === native.value ? I.check : ''}</li>`;
        }).join('')
        : '<li class="empty">لا توجد نتائج</li>';
      act = items().findIndex((li) => li.classList.contains('sel'));
      if (term) setAct(0);
      pop?.place();
    };
    const pick = (v) => { const id = btn.id; closePop(); commitNative(native, v, id); };
    ul.addEventListener('click', (e) => { const li = e.target.closest('li[data-v]'); if (li) pick(li.dataset.v); });
    q?.addEventListener('input', draw);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setAct(act + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(act - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); const li = items()[act]; if (li) pick(li.dataset.v); }
    });
    draw();
    ul.querySelector('li.sel')?.scrollIntoView({ block: 'center' });
    if (q && !isSheet()) q.focus({ preventScroll: true });
    else if (!q) { el.tabIndex = -1; el.focus({ preventScroll: true }); }
  }

  function renderKeepFocus() {
    const a = document.activeElement;
    const id = a && root.contains(a) ? a.id : '';
    let s = null;
    let e = null;
    try { s = a.selectionStart; e = a.selectionEnd; } catch {}
    render();
    const el = id && document.getElementById(id);
    if (el) {
      el.focus({ preventScroll: true });
      try { if (s != null) el.setSelectionRange(s, e); } catch {}
    }
  }

  // ---------- main render ----------
  const pageT0 = performance.now();
  let lastStepRendered = -1;
  let animCar = false;
  let animPay = false;
  let shakeErr = false;
  let bumpKey = '';

  function render() {
    closePop();
    const stepChanged = lastStepRendered !== state.stepIdx;
    const firstRender = lastStepRendered === -1;
    const forward = state.stepIdx >= lastStepRendered;
    const prevStep = lastStepRendered;
    lastStepRendered = state.stepIdx;
    const prevMeters = [...root.querySelectorAll('.fl-meter i')].map((i) => i.style.width);
    const prevMprog = root.querySelector('.fl-mprog i')?.style.width || '';
    const st = curStep();
    const body = { car: stepCar, dates: stepDates, party: stepParty, contact: stepContact, flight: stepFlight, payment: stepPayment, review: stepReview }[st.key]();
    root.innerHTML = `
      ${data.preview ? `<div class="fl-preview-flag">معاينة الإدارة${data.unavailableReason ? ` — ${esc(data.unavailableReason)}` : ''}</div>` : ''}
      ${heroHtml()}
      ${progressHtml()}
      <div class="fl-layout">
        <section class="fl-card fl-panel ${stepChanged ? (firstRender ? 'enter-up' : forward ? 'enter-fwd' : 'enter-back') : ''}" aria-labelledby="flStepTitle">
          <header class="fl-panel-head">
            <span class="fl-eyebrow">الخطوة ${state.stepIdx + 1} من ${STEPS.length}</span>
            <h2 id="flStepTitle">${esc(st.title)}</h2>
            <p>${esc(st.sub)}</p>
          </header>
          ${resumeHtml()}
          ${errHtml()}
          ${body}
          <div class="fl-nav">
            ${state.stepIdx > 0 ? `<button type="button" class="fl-btn fl-btn-ghost" data-prev>${I.prev} السابق</button>` : '<span></span>'}
            <button type="button" class="fl-btn fl-btn-primary" data-next ${submitting ? 'disabled' : ''}>${navLabel()} ${st.key === 'review' ? '' : I.next}</button>
          </div>
        </section>
        <aside class="fl-aside" id="flAside">${summaryHtml()}</aside>
      </div>
      ${mbarHtml()}`;
    bind();
    updateBg();
    fadeImages(root);
    enhanceControls(root);
    runRenderMotion({ stepChanged, firstRender, forward, prevStep, prevMeters, prevMprog });
    if (errorField) {
      const el = root.querySelector('.invalid, .fl-error');
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30);
    }
  }

  // The whole step is rebuilt on every change, so entrance effects are opted into explicitly:
  // they run when something actually changed, never on an unrelated click.
  function runRenderMotion({ stepChanged, firstRender, forward, prevStep, prevMeters, prevMprog }) {
    const hero = root.querySelector('.fl-hero-visual img');
    if (hero) hero.style.animationDelay = `-${(((performance.now() - pageT0) / 1000) % 36).toFixed(2)}s`;
    if (stepChanged && (firstRender || prevStep === 0)) root.querySelector('.fl-hero-mini')?.classList.add('enter');
    if (stepChanged && forward && !firstRender) root.querySelector('.fl-progress')?.classList.add('advance');
    if (shakeErr) { root.querySelector('.fl-error')?.classList.add('shake'); shakeErr = false; }
    if (animCar) {
      root.querySelector('.fl-spotlight')?.classList.add('enter');
      root.querySelector('.fl-car.on')?.classList.add('just');
      animCar = false;
    }
    if (animPay) { root.querySelector('.fl-pay.on')?.classList.add('just'); animPay = false; }
    if (bumpKey) {
      root.querySelector(`[data-cnt^="${bumpKey}:"]`)?.closest('.fl-stepper')?.querySelector('output')?.classList.add('bump');
      bumpKey = '';
    }
    // Bars glide from their previous width instead of jumping.
    const glide = (bar, from) => {
      if (!bar || !from || from === bar.style.width) return;
      const to = bar.style.width;
      bar.style.transition = 'none';
      bar.style.width = from;
      void bar.offsetWidth;
      bar.style.transition = '';
      bar.style.width = to;
    };
    if (!stepChanged) root.querySelectorAll('.fl-meter i').forEach((bar, k) => glide(bar, prevMeters[k]));
    glide(root.querySelector('.fl-mprog i'), prevMprog);
  }

  function bindNav(scope) {
    scope?.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', next));
    scope?.querySelectorAll('[data-prev]').forEach((b) => b.addEventListener('click', () => goTo(state.stepIdx - 1)));
  }

  function bindInput(id, key, { upper = false, live = true } = {}) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      if (upper) el.value = el.value.toUpperCase();
      state[key] = el.value;
      if (errorField) { el.classList.remove('invalid'); }
      persist();
      if (live) refreshSummary();
    });
  }

  function bind() {
    bindNav(root);
    $$('[data-jump]').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.jump))));
    const st = curStep().key;

    root.querySelector('[data-resume-close]')?.addEventListener('click', () => {
      resumeDismissed = true;
      root.querySelector('.fl-resume')?.remove();
    });
    root.querySelector('[data-welcome-close]')?.addEventListener('click', () => {
      welcomeDismissed = true;
      root.querySelector('.fl-welcome')?.remove();
    });
    root.querySelector('[data-resume-reset]')?.addEventListener('click', () => {
      clearSaved();
      resumed = false;
      galleryIdx = 0;
      setError('');
      state = buildState();
      resumed = false;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Enter in a single-line field moves to the next step (never submits from the review step by accident).
    root.querySelectorAll('.fl-panel input:not([type="checkbox"]):not([type="file"]):not([type="radio"])').forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing || st === 'review') return;
        if (inp.id === 'flFlight') return; // Enter there runs the flight lookup
        e.preventDefault();
        inp.blur();
        next();
      });
    });

    if (st === 'car') {
      $$('[data-cat]').forEach((b) => b.addEventListener('click', () => { state.cat = b.dataset.cat; persist(); render(); }));
      $$('[data-car]').forEach((b) => b.addEventListener('click', () => {
        const changed = state.carId !== b.dataset.car;
        state.carId = b.dataset.car;
        galleryIdx = 0;
        setError('');
        animCar = changed;
        // Re-render without losing the customer's place in the list: anchor on the clicked card.
        const before = b.getBoundingClientRect().top;
        persist();
        render();
        const same = root.querySelector(`[data-car="${CSS.escape(state.carId)}"]`);
        if (changed && same) window.scrollBy({ top: same.getBoundingClientRect().top - before });
      }));
      $$('[data-gal]').forEach((b) => b.addEventListener('click', () => {
        galleryIdx = Number(b.dataset.gal);
        const car = selectedCar();
        const gallery = [car.image, ...(car.gallery || [])].filter(Boolean);
        const main = $('.fl-gallery-main img');
        if (main) main.src = gallery[galleryIdx];
        $$('[data-gal]').forEach((x) => x.classList.toggle('on', x === b));
      }));
    }

    if (st === 'dates') {
      const onDate = () => {
        const keepDays = durationDays(); // moving the arrival keeps the trip length the customer chose
        state.arrivalDate = $('#flArr').value;
        state.departureDate = $('#flDep').value;
        if (state.arrivalDate && state.departureDate && state.departureDate <= state.arrivalDate) {
          state.departureDate = addDays(state.arrivalDate, Math.max(1, keepDays));
        }
        setError('');
        persist();
        render();
      };
      $('#flArr')?.addEventListener('change', onDate);
      $('#flDep')?.addEventListener('change', onDate);
      bindInput('flArrT', 'arrivalTime', { live: false });
      $('#flArrT')?.addEventListener('change', () => { state.arrivalTimeAuto = false; persist(); });
      bindInput('flDepT', 'departureTime', { live: false });
      $('#flDepT')?.addEventListener('change', () => {
        const n = document.getElementById('flRetNote');
        if (n) n.innerHTML = retNoteHtml();
        refreshSummary();
      });
      $('#flRet')?.addEventListener('change', (e) => {
        state.returnTransfer = e.target.checked;
        persist();
        render();
      });
      $$('[data-quick]').forEach((b) => b.addEventListener('click', () => {
        if (!state.arrivalDate) state.arrivalDate = todayIso(S.minLeadDays);
        state.departureDate = addDays(state.arrivalDate, Number(b.dataset.quick));
        persist();
        render();
      }));
    }

    if (st === 'party') {
      $$('[data-cnt]').forEach((b) => b.addEventListener('click', () => {
        const [k, d] = b.dataset.cnt.split(':');
        const max = k === 'passengers' ? S.maxPassengers : S.maxLuggage;
        const min = k === 'passengers' ? 1 : 0;
        state[k] = Math.max(min, Math.min(max, state[k] + Number(d)));
        bumpKey = k;
        persist();
        render();
      }));
      $$('[data-swap]').forEach((b) => b.addEventListener('click', () => { state.carId = b.dataset.swap; persist(); render(); }));
    }

    if (st === 'contact') {
      $('#flMeEdit')?.addEventListener('click', () => {
        contactEdit = true;
        render();
        document.getElementById('flName')?.focus();
      });
      bindInput('flName', 'name');
      const phoneEl = document.getElementById('flPhone');
      const ccEl = document.getElementById('flPhoneCc');
      const syncPhone = () => {
        if (!phoneEl || !ccEl) return;
        // Pasting a full number (+9665…) re-selects the matching country code.
        const typed = phoneEl.value.trim();
        if (/^(\+|00)/.test(typed)) {
          const sp = splitPhone(typed);
          if (sp.cc && [...ccEl.options].some((o) => o.value === sp.cc)) {
            ccEl.value = sp.cc;
            phoneEl.value = sp.local;
          }
        }
        phoneCc = ccEl.value;
        state.phone = joinPhone(ccEl.value, phoneEl.value);
        phoneEl.classList.remove('invalid');
        phoneEl.closest('.fl-phone')?.classList.remove('invalid');
        persist();
      };
      phoneEl?.addEventListener('input', syncPhone);
      ccEl?.addEventListener('change', () => { syncPhone(); phoneEl?.focus(); });
      if (!customer?.email) bindInput('flEmail', 'email', { live: false });
      bindInput('flAddress', 'address');
      bindInput('flMaps', 'mapsLink', { live: false });
      bindInput('flNotes', 'notes', { live: false });
      bindInput('flDistrictTxt', 'districtName');
      $('#flDistrict')?.addEventListener('change', (e) => {
        state.districtId = e.target.value;
        const d = districts?.find((x) => x.id === state.districtId);
        state.districtName = d ? d.nameAr : state.districtId === 'other' ? 'أخرى' : '';
        persist();
        refreshSummary();
      });
      if (!districts) loadDistricts();
    }

    if (st === 'flight') {
      bindInput('flFlight', 'flightNumber', { upper: true });
      $('#flFlight')?.addEventListener('input', () => {
        clearTimeout(flightTimer);
        if (state.flightFound || state.flightInfo) {
          Object.assign(state, { flightFound: false, airline: '', airlineCode: '', flightInfo: null });
          persist();
          renderKeepFocus();
        }
        const c = state.flightNumber.replace(/\s+/g, '');
        if (FLIGHT_RE.test(c)) flightTimer = setTimeout(() => lookupFlight({ auto: true }), 700);
      });
      $('#flFlight')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(flightTimer); lookupFlight(); } });
      $('#flLookup')?.addEventListener('click', () => { clearTimeout(flightTimer); lookupFlight(); });
      bindInput('flLand', 'flightArrivalTime', { live: false });
      $('#flLand')?.addEventListener('change', () => { state.landManual = Boolean(state.flightArrivalTime); persist(); });
      $('#flTerm')?.addEventListener('change', (e) => { state.terminal = e.target.value; state.terminalManual = Boolean(e.target.value); persist(); });
      $('#flVip')?.addEventListener('change', (e) => { state.includeAirport = e.target.checked; persist(); });
      const fileInput = $('#flTicket');
      fileInput?.addEventListener('change', () => fileInput.files?.[0] && uploadTicket(fileInput.files[0]));
      const drop = $('#flDrop');
      if (drop) {
        ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('drag'); }));
        ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('drag'); }));
        drop.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) uploadTicket(f); });
      }
      $('#flTicketDel')?.addEventListener('click', () => {
        Object.assign(state, { ticketFile: '', ticketName: '', ticketType: '', ticketPreview: '' });
        persist();
        render();
      });
    }

    if (st === 'payment') {
      $$('[data-pay]').forEach((b) => b.addEventListener('click', () => {
        animPay = state.paymentMethod !== b.dataset.pay;
        state.paymentMethod = b.dataset.pay;
        setError('');
        persist();
        render();
      }));
    }

    if (st === 'review') {
      $('#flTerms')?.addEventListener('change', (e) => { state.acceptTerms = e.target.checked; persist(); });
    }
  }

  // ---------- async actions ----------
  async function loadDistricts() {
    try {
      const r = await fetch('/api/cairo-districts');
      const j = await r.json();
      districts = (j.districts || []).map((d) => ({ id: d.id, nameAr: d.nameAr })).filter((d) => d.id && d.nameAr)
        .sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar'));
    } catch { districts = []; }
    if (curStep().key === 'contact' && districts.length) {
      const wrap = $('#flDistrictTxt')?.parentElement;
      if (wrap) render();
    }
  }

  const FLIGHT_RE = /^([A-Z]{2}|[A-Z]\d|\d[A-Z])\d{1,5}[A-Z]?$/;
  let flightTimer = 0;
  let lookupSeq = 0;

  function setLookupBusy(on) {
    lookupBusy = on;
    const wrap = document.getElementById('flFlightWrap');
    const b = document.getElementById('flLookup');
    wrap?.classList.toggle('busy', on);
    if (b) { b.disabled = on; b.innerHTML = on ? '<span class="fl-mini-spin"></span>' : 'تحقق'; }
  }

  async function lookupFlight({ auto = false } = {}) {
    const code = state.flightNumber.trim().toUpperCase();
    if (code.replace(/\s+/g, '').length < 3) return;
    const seq = ++lookupSeq;
    // Stay in place while it checks — no full re-render, so typing and focus are never interrupted.
    setLookupBusy(true);
    let j = null;
    try {
      const r = await fetch(`/api/flights/lookup?code=${encodeURIComponent(code)}`);
      j = await r.json();
    } catch {
      j = { error: true };
    }
    if (seq !== lookupSeq || state.flightNumber.trim().toUpperCase() !== code) return; // superseded
    setLookupBusy(false);
    if (j?.found && j.flight) {
      const f = j.flight;
      const verified = /schedule|curated/.test(j.source || '');
      state.flightFound = true;
      state.airline = f.airline || f.airlineEn || '';
      state.airlineCode = String(f.airlineCode || code.slice(0, 2)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
      state.flightInfo = {
        verified,
        source: j.source || '',
        cityIata: j.cityIata || '',
        cityName: j.cityName || '',
        depart24: verified ? f.depart24 || '' : '',
        arrive24: verified ? f.arrive24 || '' : '',
        durationMinutes: verified ? Number(f.durationMinutes) || 0 : 0,
        aircraft: f.aircraft && !/طائرة دولية/.test(f.aircraft) ? String(f.aircraft).slice(0, 40) : '',
        live: Boolean(j.live?.airborne)
      };
      if (verified && f.arrive24) {
        if (!state.landManual) state.flightArrivalTime = f.arrive24;
        if (!state.arrivalTime || state.arrivalTimeAuto) { state.arrivalTime = f.arrive24; state.arrivalTimeAuto = true; }
      }
      const t = String(f.terminal || '').match(/\d/);
      if (verified && t && !state.terminalManual) state.terminal = `Terminal ${t[0]}`;
      setError('');
    } else if (!auto) {
      state.flightFound = false;
      state.flightInfo = null;
      setError(j?.error ? 'تعذر التحقق من الرحلة الآن، يمكنك المتابعة.' : 'لم نتعرف على رقم الرحلة — تأكد منه، أو تابع وسنراجعه يدوياً.', j?.error ? '' : 'flightNumber');
    }
    persist();
    renderKeepFocus();
    refreshSummary();
  }

  function compressImage(file) {
    return new Promise((resolve) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900 * 1024) return resolve(file);
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => resolve(b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file), 'image/jpeg', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  async function uploadTicket(rawFile) {
    const okTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!okTypes.includes(rawFile.type)) { setError('صيغة غير مدعومة — ارفع صورة JPG/PNG أو ملف PDF.', 'ticket'); render(); return; }
    const file = await compressImage(rawFile);
    if (file.size > 6 * 1024 * 1024) { setError('حجم الملف أكبر من 6MB.', 'ticket'); render(); return; }
    setError('');
    uploadPct = 0;
    render();
    const preview = file.type.startsWith('image/') ? await new Promise((res) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result || ''));
      fr.onerror = () => res('');
      fr.readAsDataURL(file);
    }) : '';
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/forms/${encodeURIComponent(slug)}/upload`);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      uploadPct = Math.round((e.loaded / e.total) * 100);
      const bar = $('.fl-upbar i');
      if (bar) bar.style.width = `${uploadPct}%`;
    };
    xhr.onload = () => {
      uploadPct = -1;
      let j = {};
      try { j = JSON.parse(xhr.responseText || '{}'); } catch {}
      if (xhr.status === 200 && j.fileId) {
        Object.assign(state, { ticketFile: j.fileId, ticketName: rawFile.name.slice(0, 60), ticketType: j.type, ticketPreview: preview.length < 3_000_000 ? preview : '' });
        persist();
      } else {
        setError(j.error || 'تعذر رفع الملف، حاول مرة أخرى.', 'ticket');
      }
      render();
    };
    xhr.onerror = () => { uploadPct = -1; setError('انقطع الاتصال أثناء الرفع، حاول مرة أخرى.', 'ticket'); render(); };
    xhr.send(file);
  }

  async function submit() {
    if (submitting) return;
    const r = validate('review');
    if (r) {
      const stepKey = r[2];
      const idx = stepKey ? STEPS.findIndex((s) => s.key === stepKey) : -1;
      if (idx >= 0 && idx !== state.stepIdx) state.stepIdx = idx;
      setError(r[0], r[1]);
      render();
      return;
    }
    // Another tab of the same link may already have submitted with this id — never reuse it.
    if (isRequestDone(state.requestId)) { state.requestId = uuid(); persist(); }
    submitting = true;
    setError('');
    render();
    const car = selectedCar();
    try {
      const res = await fetch(`/api/forms/${encodeURIComponent(slug)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: state.requestId,
          carId: car?.id,
          arrivalDate: state.arrivalDate,
          arrivalTime: state.arrivalTime,
          departureDate: state.departureDate,
          departureTime: state.departureTime,
          passengers: state.passengers,
          luggage: state.luggage,
          name: state.name.trim(),
          phone: state.phone.replace(/[^\d+]/g, ''),
          email: state.email.trim(),
          districtId: state.districtId,
          districtName: state.districtName,
          address: state.address.trim(),
          mapsLink: state.mapsLink.trim(),
          // The return drop rides in the notes so the team sees it without a server change.
          notes: [state.returnTransfer ? `🚗 توصيل للمطار يوم المغادرة: ${returnLine()}` : '', state.notes.trim()].filter(Boolean).join('\n'),
          flightNumber: state.flightNumber.trim(),
          airline: state.airline,
          terminal: state.terminal,
          flightArrivalTime: state.flightArrivalTime,
          ticketFile: state.ticketFile,
          includeAirport: state.includeAirport,
          paymentMethod: state.paymentMethod,
          acceptTerms: Boolean(state.acceptTerms) || !S.requireTerms
        })
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 401 && j.requireAuth) {
        submitting = false;
        customer = null;
        persist();
        renderGate('انتهت جلسة الدخول — سجّل دخولك مرة أخرى لإكمال الحجز، وستبقى بياناتك محفوظة.');
        return;
      }
      if (!res.ok || !j.ok) {
        const map = { car: 'car', dates: 'dates', address: 'contact', flight: 'flight', payment: 'payment' };
        const idx = j.step ? STEPS.findIndex((s) => s.key === map[j.step]) : -1;
        if (idx >= 0) state.stepIdx = idx;
        throw new Error(j.error || 'تعذر إرسال الطلب، حاول مرة أخرى.');
      }
      markRequestDone(state.requestId);
      const trk = { contents: [{ content_id: String(car?.id || 'booking'), content_type: 'product', content_name: String(car?.name || 'VIP booking') }], currency: 'USD' };
      window.eeTrack?.('SubmitForm', trk);
      window.eeTrack?.('PlaceAnOrder', trk);
      saveProfile();
      clearSaved();
      resumed = false;
      submitting = false;
      renderSuccess(j.booking, j.next || {});
    } catch (err) {
      submitting = false;
      setError(err.message || 'تعذر إرسال الطلب.', '');
      render();
    }
  }

  // ---------- gate & success ----------
  function renderGate(msg = '') {
    document.getElementById('flMbar')?.remove();
    root.innerHTML = `
      ${heroHtml()}
      <section class="fl-card fl-gate">
        <div class="fl-state-icon">${I.lock}</div>
        <h2>سجّل دخولك لإكمال الحجز</h2>
        <p>${esc(msg || 'هذا الرابط مخصص لعملاء EIGHTY EIGHT المسجلين. سجّل دخولك أو أنشئ حساباً خلال ثوانٍ، وسيُربط حجزك بحسابك لتتابعه بسهولة.')}</p>
        ${data.auth?.googleEnabled ? `<a class="fl-btn fl-btn-google" href="${googleUrl()}">${I.google} المتابعة عبر Google</a>` : ''}
        <a class="fl-btn fl-btn-primary" href="${loginUrl()}">تسجيل الدخول بالبريد الإلكتروني</a>
        ${data.auth?.registrationEnabled !== false ? `<a class="fl-btn fl-btn-ghost" href="${loginUrl()}">إنشاء حساب جديد</a>` : ''}
      </section>`;
    updateBg();
  }

  // Calendar file built in the browser: the airport pickup, and the drop-off when booked.
  function calendarEvents(b, snap) {
    const ev = [];
    const loc = 'مطار القاهرة الدولي';
    const arrT = snap.flightArrivalTime || b.arrivalTime || snap.arrivalTime || '';
    ev.push({
      title: `EIGHTY EIGHT — استقبال من المطار${b.flightNumber ? ` (${b.flightNumber})` : ''}`,
      date: b.arrivalDate, time: arrT, mins: 90, loc,
      desc: `رقم الطلب #${b.shortId} · ${b.carName}${snap.terminal ? ` · ${snap.terminal}` : ''}`
    });
    if (snap.returnTransfer) {
      const p = returnPickup(); // state still holds the submitted booking here
      ev.push({ title: 'EIGHTY EIGHT — توصيل للمطار', date: p?.date || b.departureDate, time: p?.time || '', mins: 90, loc, desc: `رقم الطلب #${b.shortId}` });
    }
    return ev.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''));
  }

  function icsFile(events) {
    const esc2 = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EIGHTY EIGHT//Booking//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VTIMEZONE', 'TZID:Africa/Cairo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0200', 'TZNAME:EET', 'END:STANDARD', 'END:VTIMEZONE'];
    events.forEach((e, i) => {
      const d = e.date.replace(/-/g, '');
      lines.push('BEGIN:VEVENT', `UID:${d}-${i}-${Math.random().toString(36).slice(2)}@eightyeight`, `DTSTAMP:${stamp}`);
      if (e.time) {
        const [h, m] = e.time.split(':').map(Number);
        const end = h * 60 + m + e.mins;
        const endDate = end >= 1440 ? addDays(e.date, 1).replace(/-/g, '') : d;
        const endT = `${String(Math.floor((end % 1440) / 60)).padStart(2, '0')}${String(end % 60).padStart(2, '0')}00`;
        lines.push(`DTSTART;TZID=Africa/Cairo:${d}T${e.time.replace(':', '')}00`, `DTEND;TZID=Africa/Cairo:${endDate}T${endT}`);
        lines.push('BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', `DESCRIPTION:${esc2(e.title)}`, 'END:VALARM');
      } else {
        lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(e.date, 1).replace(/-/g, '')}`);
      }
      lines.push(`SUMMARY:${esc2(e.title)}`, `LOCATION:${esc2(e.loc)}`, `DESCRIPTION:${esc2(e.desc)}`, 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function googleCalUrl(e) {
    const d = e.date.replace(/-/g, '');
    let dates;
    if (e.time) {
      const [h, m] = e.time.split(':').map(Number);
      const end = h * 60 + m + e.mins;
      const endDate = end >= 1440 ? addDays(e.date, 1).replace(/-/g, '') : d;
      dates = `${d}T${e.time.replace(':', '')}00/${endDate}T${String(Math.floor((end % 1440) / 60)).padStart(2, '0')}${String(end % 60).padStart(2, '0')}00`;
    } else {
      dates = `${d}/${addDays(e.date, 1).replace(/-/g, '')}`;
    }
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.title)}&dates=${dates}&ctz=Africa/Cairo&location=${encodeURIComponent(e.loc)}&details=${encodeURIComponent(e.desc)}`;
  }

  function renderSuccess(b, nextInfo) {
    document.getElementById('flMbar')?.remove();
    const snap = { ...state };
    const events = calendarEvents(b, snap);
    const shareText = [
      `✈️ حجزنا مع EIGHTY EIGHT في القاهرة`,
      `الوصول: ${fmtDate(b.arrivalDate)}${b.flightNumber ? ` · رحلة ${b.flightNumber}` : ''}${snap.flightArrivalTime ? ` · الهبوط ${fmt12(snap.flightArrivalTime)}` : ''}`,
      `السيارة: ${b.carName} مع سائق خاص`,
      `المغادرة: ${fmtDate(b.departureDate)}${snap.returnTransfer ? ' · مع توصيل للمطار' : ''}`,
      `رقم الطلب: #${b.shortId}`
    ].join('\n');
    const wa = S.whatsapp || nextInfo.whatsapp;
    const waText = `مرحباً EIGHTY EIGHT، أرسلت طلب حجز رقم ${b.shortId} باسم ${b.name}.`;
    const rows = [
      ['السيارة', b.carName],
      ['الوصول', `${fmtDate(b.arrivalDate)}${b.arrivalTime ? ` — ${b.arrivalTime}` : ''}`],
      ['المغادرة', `${fmtDate(b.departureDate)}${b.departureTime ? ` — ${b.departureTime}` : ''}`],
      ['المدة', daysLabel(b.daysCount)],
      S.stepParty ? ['الأشخاص / الشنط', `${b.passengers} أشخاص · ${b.luggage} شنط`] : null,
      S.stepAddress && (b.address || b.district) ? ['السكن', [b.district, b.address].filter(Boolean).join(' — ')] : null,
      b.flightNumber ? ['الرحلة', `${b.flightNumber}${b.airline ? ` · ${b.airline}` : ''}`] : null,
      b.ticketUploaded ? ['التذكرة', 'مرفوعة ✓'] : null,
      b.includeAirport ? ['استقبال VIP', 'نعم'] : null,
      snap.returnTransfer ? ['التوصيل للمطار', returnLine()] : null,
      ['الدفع', b.paymentLabel],
      b.priceUsd > 0 ? ['التقدير المبدئي', money(b.priceUsd)] : null
    ].filter(Boolean);
    root.innerHTML = `
      <section class="fl-success">
        <div class="fl-card fl-success-head">
          <div class="fl-check-anim"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
          <h1>تم استلام طلب حجزك بنجاح</h1>
          <div class="fl-ref">رقم الطلب <b dir="ltr">#${esc(b.shortId)}</b></div>
          <p style="margin:0;color:var(--muted);">${esc(nextInfo.successMessage || 'وصل طلبك لفريق العمليات الآن، وبنتواصل معك خلال وقت قصير لتأكيد كل التفاصيل.')}</p>
        </div>
        ${nextInfo.bankDetails ? `
          <div class="fl-card fl-panel" style="gap:12px;">
            <div class="fl-label" style="color:var(--acc);">${I.bank} بيانات التحويل البنكي</div>
            <div class="fl-bank"><pre id="flBankTxt">${esc(nextInfo.bankDetails)}</pre></div>
            <div><button type="button" class="fl-btn fl-btn-ghost fl-btn-sm" id="flCopyBank">نسخ البيانات</button></div>
          </div>` : ''}
        <div class="fl-card fl-panel" style="gap:10px;">
          <div class="fl-label">ملخص الحجز</div>
          ${rows.map(([k, v]) => `<div class="fl-kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}
        </div>
        <div class="fl-card fl-panel" style="gap:12px;">
          <div class="fl-label">الخطوات القادمة</div>
          <ol class="fl-next-steps">
            <li>فريقنا يراجع طلبك ويتواصل معك على <bdi dir="ltr">${esc(b.phone)}</bdi> لتأكيد الحجز.</li>
            ${b.paymentMethod === 'bank_transfer' ? '<li>حوّل المبلغ بعد التأكيد وأرسل لنا صورة الإيصال.</li>' : '<li>الدفع يكون عند الوصول — بدون أي دفعات مسبقة.</li>'}
            <li>قبل موعدك بيوم نرسل لك اسم السائق ورقمه وتفاصيل السيارة.</li>
          </ol>
        </div>
        <div class="fl-card fl-panel fl-share" style="gap:12px;">
          <div class="fl-label">${I.cal} لا يفوتك الموعد</div>
          <div class="fl-share-row">
            ${events.length ? `<button type="button" class="fl-btn fl-btn-primary" id="flIcs">${I.cal} أضف للتقويم</button>
            <a class="fl-btn fl-btn-ghost" target="_blank" rel="noopener" href="${esc(googleCalUrl(events[0]))}">Google Calendar</a>` : ''}
            <a class="fl-btn fl-btn-wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText)}">${I.wa} شارك مع المرافقين</a>
          </div>
          <span class="fl-hint">${events.length > 1 ? 'التقويم فيه موعدين: الاستقبال من المطار والتوصيل له، مع تنبيه قبل كل موعد بـ 3 ساعات.' : 'يضيف موعد الاستقبال في تقويم جوالك مع تنبيه قبلها بـ 3 ساعات.'}</span>
        </div>
        <div class="fl-actions">
          ${wa ? `<a class="fl-btn fl-btn-wa" target="_blank" rel="noopener" href="https://wa.me/${esc(wa.replace(/\D/g, ''))}?text=${encodeURIComponent(waText)}">${I.wa} تواصل عبر واتساب</a>` : ''}
          ${b.linkedToAccount ? '<a class="fl-btn fl-btn-primary" href="/account">متابعة الحجز من حسابي</a>' : ''}
          <button type="button" class="fl-btn fl-btn-ghost" id="flPrint">حفظ / طباعة</button>
          <a class="fl-btn fl-btn-ghost" href="/">الصفحة الرئيسية</a>
        </div>
      </section>`;
    document.getElementById('flPrint')?.addEventListener('click', () => window.print());
    document.getElementById('flIcs')?.addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([icsFile(events)], { type: 'text/calendar;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `eightyeight-${b.shortId}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    });
    document.getElementById('flCopyBank')?.addEventListener('click', (e) => {
      navigator.clipboard?.writeText(nextInfo.bankDetails).then(() => { e.target.textContent = 'تم النسخ ✓'; }).catch(() => {});
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- boot ----------
  async function boot() {
    const viewedKey = `ee-form-viewed-${slug}`;
    let alreadyViewed = false;
    try { alreadyViewed = sessionStorage.getItem(viewedKey) === '1'; } catch {}
    let res;
    try {
      res = await fetch(`/api/forms/${encodeURIComponent(slug)}?${isPreviewReq ? 'preview=1' : alreadyViewed ? 'count=0' : ''}`, { cache: 'no-store' });
      data = await res.json();
    } catch {
      showState('تعذر الاتصال', 'تحقق من اتصالك بالإنترنت ثم أعد تحميل الصفحة.', I.info,
        '<button type="button" class="fl-btn fl-btn-primary" onclick="location.reload()">إعادة المحاولة</button>');
      return;
    }
    if (!res.ok || !data.ok) {
      showState(res.status === 410 ? 'الرابط غير متاح' : 'الرابط غير موجود', data.error || 'هذا الرابط غير متاح حالياً.', I.info,
        '<div class="fl-actions"><a href="/booking" class="fl-btn fl-btn-primary">احجز من الموقع</a><a href="/" class="fl-btn fl-btn-ghost">الرئيسية</a></div>');
      return;
    }
    try { sessionStorage.setItem(viewedKey, '1'); } catch {}
    form = data.form;
    S = form.settings;
    cars = Array.isArray(data.cars) ? data.cars : [];
    customer = data.customer || null;
    document.title = `${form.title} | EIGHTY EIGHT`;
    if (/^#[0-9a-f]{6}$/i.test(form.accentColor || '') && form.accentColor.toLowerCase() !== '#eebc45') {
      const hex = form.accentColor;
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
      document.documentElement.style.setProperty('--acc', hex);
      document.documentElement.style.setProperty('--acc-2', hex);
      document.documentElement.style.setProperty('--acc-soft', `rgba(${rgb},.12)`);
      document.documentElement.style.setProperty('--acc-line', `rgba(${rgb},.38)`);
    }
    if (!cars.length) {
      showState('لا توجد سيارات متاحة', 'السيارات المخصصة لهذا الرابط غير متاحة حالياً. تواصل معنا وسنرتب لك البديل.', I.car);
      return;
    }
    STEPS = buildSteps();
    state = buildState();
    renderAccountChip();
    if (S.loginMode === 'required' && !customer) {
      persist();
      renderGate();
      return;
    }
    render();
  }

  boot();

  document.addEventListener('ee:lang-change', () => {
    try { if (state && lastStepRendered !== -1 && root.querySelector('.fl-panel')) { renderAccountChip(); render(); } } catch (e) { /* keep page usable */ }
  });
})();
