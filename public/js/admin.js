(function () {
  const state = {
    user: null,
    roles: [],
    driverRanks: [],
    drivers: [],
    activeTab: 'overview',
    bookings: [],
    fleet: [],
    locations: []
  };

  const contentEl = document.getElementById('admContent');
  const titleEl = document.getElementById('pageTitle');
  const sidebarEl = document.getElementById('admSidebar');
  const modalBackdrop = document.getElementById('admModalBackdrop');
  const modalTitle = document.getElementById('admModalTitle');
  const modalBody = document.getElementById('admModalBody');
  const toastEl = document.getElementById('admToast');

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hasPerm(perm) {
    if (!perm) return true;
    const perms = state.user?.permissions || [];
    return perms.includes('*') || perms.includes(perm);
  }

  function showToast(msg, type = 'success') {
    if (window.AdmUI?.alert) {
      window.AdmUI.alert({ message: msg, type });
      return;
    }
    if (toastEl) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
    }
  }

  function openModal(title, html) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modalBackdrop.classList.add('open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    window.AdmUI?.enhanceControls(modalBody);
  }

  function closeModal() {
    modalBody.closest('.adm-modal')?.classList.remove('frm-modal-wide');
    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    modalBody.innerHTML = '';
  }

  // ===== Password control box (staff + customers). Passwords are one-way hashed: they can be replaced, never read. =====
  function pwToolsHtml({ hasPassword, changedAt, customer, canManage }) {
    const state = hasPassword === false ? '<b style="color:#f59e0b;">بدون كلمة مرور (دخول بالرمز / Google)</b>' : '<b style="color:#34d399;">معيّنة</b>';
    return `
      <div class="pw-box" style="margin-top:14px;padding:12px;border:1px solid rgba(238,188,69,.24);border-radius:4px;background:rgba(238,188,69,.04);">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
          <strong style="font-size:13px;color:var(--gold);">كلمة المرور</strong>
          <span style="font-size:12px;color:var(--muted);">الحالة: ${state} · آخر تغيير: ${esc(changedAt ? fmtDate(changedAt) : 'غير مسجّل')}</span>
        </div>
        <small style="display:block;color:var(--muted);margin-bottom:10px;">كلمات المرور محفوظة مشفّرة باتجاه واحد، ما أحد يقدر يشوفها حتى الإدارة. تقدر تعيّن كلمة جديدة أو تولّد مؤقتة.</small>
        ${canManage ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <input type="text" class="adm-input pw-new" dir="ltr" placeholder="كلمة مرور جديدة" autocomplete="off" style="flex:1;min-width:160px;">
            <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-pw="set">تعيين</button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pw="generate">توليد مؤقتة</button>
            ${customer ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pw="send-reset">إرسال رمز استعادة للبريد</button><button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-pw="remove">إزالة كلمة المرور</button>' : ''}
          </div>
          <label style="display:flex;gap:6px;align-items:center;margin-top:8px;font-size:12px;color:var(--muted);"><input type="checkbox" class="pw-keep"> إبقاء الأجهزة المسجّلة (بدون طرد)</label>
          <div class="pw-out" hidden style="margin-top:10px;padding:10px;border:1px dashed var(--gold);border-radius:4px;display:flex;gap:8px;align-items:center;justify-content:space-between;">
            <span style="font-size:12px;">كلمة المرور المؤقتة (تظهر مرة وحدة): <b class="pw-val" dir="ltr" style="font-size:15px;letter-spacing:1px;user-select:all;"></b></span>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm pw-copy">نسخ</button>
          </div>` : ''}
      </div>`;
  }
  function bindPwTools(root, base, { onDone } = {}) {
    const box = root?.querySelector('.pw-box');
    if (!box) return;
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pw]');
      if (!b) {
        if (e.target.closest('.pw-copy')) { navigator.clipboard?.writeText(box.querySelector('.pw-val').textContent); showToast('تم نسخ كلمة المرور'); }
        return;
      }
      const action = b.dataset.pw;
      const input = box.querySelector('.pw-new');
      const body = { action, keepSessions: box.querySelector('.pw-keep')?.checked === true };
      if (action === 'set') {
        body.password = input.value;
        if (!body.password) { showToast('اكتب كلمة المرور الجديدة', 'error'); return; }
      }
      const texts = {
        generate: ['توليد كلمة مرور مؤقتة', 'تُستبدل كلمة المرور الحالية بكلمة مؤقتة تظهر لك مرة وحدة.'],
        remove: ['إزالة كلمة المرور', 'يقدر العميل يدخل بالرمز أو Google فقط، وتنفصل أجهزته.'],
        'send-reset': ['إرسال رمز استعادة', 'يوصل العميل رمز على بريده يختار فيه كلمة جديدة.'],
        set: ['تعيين كلمة المرور', 'تُستبدل كلمة المرور الحالية بالجديدة.']
      }[action];
      if (!(await window.AdmUI.confirm({ title: texts[0], message: texts[1], confirmText: 'تأكيد', cancelText: 'إلغاء', danger: action === 'remove' }))) return;
      try {
        const r = await api(base, { method: 'POST', body: JSON.stringify(body) });
        if (r.password) {
          box.querySelector('.pw-val').textContent = r.password;
          box.querySelector('.pw-out').hidden = false;
          box.querySelector('.pw-out').style.display = 'flex';
        }
        if (action === 'set') input.value = '';
        showToast(action === 'send-reset' ? 'تم إرسال الرمز للعميل' : action === 'remove' ? 'تمت إزالة كلمة المرور' : 'تم تحديث كلمة المرور');
        onDone?.(action);
      } catch (err) { showToast(err.message || 'تعذّر التنفيذ', 'error'); }
    });
  }

  document.getElementById('admModalClose').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.getElementById('admOpenMenu').addEventListener('click', () => sidebarEl.classList.add('open'));
  document.getElementById('admCloseMenu').addEventListener('click', () => sidebarEl.classList.remove('open'));

  // Any failed action that the calling code did not catch still reaches the user as an
  // error alert, instead of a button that silently does nothing.
  window.addEventListener('unhandledrejection', (e) => {
    const msg = e.reason?.message || '';
    if (msg === 'Unauthorized') { e.preventDefault(); return; }
    e.preventDefault();
    showToast(msg && !/^(Failed to fetch|NetworkError|Load failed)/i.test(msg) ? msg : 'تعذّر الاتصال بالخادم — تحقق من الإنترنت وحاول مرة أخرى.', 'error');
  });

  function redirectToLogin() {
    if (redirectToLogin.done) return;
    redirectToLogin.done = true;
    const back = `/admin${location.hash || ''}`;
    window.location.replace(`/account?next=${encodeURIComponent(back)}`);
  }

  async function api(url, opts = {}) {
    const method = String(opts.method || 'GET').toUpperCase();
    // Lock the button that triggered a write until it finishes — no double submits.
    const trigger = method !== 'GET' && document.activeElement instanceof HTMLButtonElement && !document.activeElement.disabled
      ? document.activeElement
      : null;
    if (trigger) { trigger.disabled = true; trigger.setAttribute('aria-busy', 'true'); }
    try {
      let res;
      try {
        res = await fetch(url, {
          ...opts,
          headers: {
            'Content-Type': 'application/json',
            ...(opts.headers || {})
          }
        });
      } catch {
        throw new Error('تعذّر الاتصال بالخادم — تحقق من الإنترنت وحاول مرة أخرى.');
      }
      if (res.status === 401) {
        redirectToLogin();
        throw new Error('Unauthorized');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || (res.status === 403 ? 'ليس لديك صلاحية لتنفيذ هذا الإجراء.' : 'حدث خطأ غير متوقع'));
      return data;
    } finally {
      if (trigger) { trigger.disabled = false; trigger.removeAttribute('aria-busy'); }
    }
  }

  function csvCell(v) {
    let s = String(v ?? '');
    // Neutralise spreadsheet formula injection (=, +, -, @, tab, CR at the start of a cell).
    // Plain numbers such as "+966501234567" or "-5" stay untouched.
    if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s().]+$/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  }

  const STATUS_LABELS = {
    pending: 'قيد المراجعة',
    contacted: 'تم التواصل',
    confirmed: 'مؤكد',
    completed: 'مكتمل',
    cancelled: 'ملغى'
  };

  function statusBadge(st) {
    const s = STATUS_LABELS[st] ? st : 'pending';
    return `<span class="badge badge-${esc(s)}">${esc(STATUS_LABELS[s])}</span>`;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return iso;
    }
  }

  // ===== Tab Renderers =====
  function renderCountryFlag(code) {
    const normalized = String(code || '').trim().toLowerCase();
    const c = normalized === 'uk' ? 'gb' : normalized;
    if (!/^[a-z]{2}$/.test(c) || c === 'xx') return '';
    return `<img class="adm-rank-flag" src="/assets/admin-flags/${c}.png" width="20" height="14" alt="" onerror="this.remove()">`;
  }

  const COUNTRY_COORDS = {
    EG: [30.04, 31.23], SA: [24.71, 46.68], AE: [24.45, 54.37], KW: [29.37, 47.98], QA: [25.29, 51.53],
    BH: [26.07, 50.55], OM: [23.59, 58.38], JO: [31.95, 35.91], LB: [33.89, 35.50], IQ: [33.31, 44.36],
    SY: [33.51, 36.29], PS: [31.77, 35.21], YE: [15.37, 44.19], MA: [33.97, -6.85], TN: [36.81, 10.18],
    DZ: [36.75, 3.06], LY: [32.89, 13.19], SD: [15.50, 32.56], TR: [39.93, 32.86], GB: [51.51, -0.13],
    FR: [48.86, 2.35], DE: [52.52, 13.40], IT: [41.90, 12.50], ES: [40.42, -3.70], NL: [52.37, 4.90],
    BE: [50.85, 4.35], CH: [46.95, 7.45], AT: [48.21, 16.37], SE: [59.33, 18.07], NO: [59.91, 10.75],
    DK: [55.68, 12.57], GR: [37.98, 23.73], CY: [35.19, 33.38], RU: [55.75, 37.62], UA: [50.45, 30.52],
    US: [38.90, -77.04], CA: [45.42, -75.70], MX: [19.43, -99.13], BR: [-15.79, -47.88], AR: [-34.60, -58.38],
    IN: [28.61, 77.21], PK: [33.68, 73.05], CN: [39.90, 116.41], JP: [35.68, 139.69], KR: [37.57, 126.98],
    MY: [3.14, 101.69], ID: [-6.21, 106.85], SG: [1.35, 103.82], TH: [13.76, 100.50], AU: [-35.28, 149.13],
    ZA: [-25.75, 28.19], NG: [9.08, 7.40], KE: [-1.29, 36.82]
  };

  let admLeafletMap = null;
  function renderWorldMapSvg() {
    return `
      <div class="adm-world-map-wrap" id="admWorldMapWrap">
        <div class="adm-world-float-tip" id="admWorldFloatTip"></div>
        <div id="admWorldLeaflet" role="region" aria-label="خريطة الزوار العالمية التفاعلية"></div>
      </div>
    `;
  }

  function wireWorldMapTooltips(worldCountries) {
    const el = document.getElementById('admWorldLeaflet');
    if (!el || typeof L === 'undefined') return;
    if (admLeafletMap) {
      try { admLeafletMap.remove(); } catch {}
      admLeafletMap = null;
    }
    const map = L.map(el, {
      center: [26, 22],
      zoom: 2,
      minZoom: 2,
      maxZoom: 7,
      worldCopyJump: true,
      scrollWheelZoom: true
    });
    admLeafletMap = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'ee-obsidian-tiles',
      attribution: '© OpenStreetMap'
    }).addTo(map);

    const ISO3_TO_2 = {
      EGY:'EG',SAU:'SA',ARE:'AE',KWT:'KW',QAT:'QA',BHR:'BH',OMN:'OM',JOR:'JO',LBN:'LB',IRQ:'IQ',
      SYR:'SY',PSE:'PS',YEM:'YE',SDN:'SD',LBY:'LY',TUN:'TN',DZA:'DZ',MAR:'MA',TUR:'TR',GBR:'GB',
      USA:'US',CAN:'CA',DEU:'DE',FRA:'FR',ITA:'IT',ESP:'ES',NLD:'NL',BEL:'BE',CHE:'CH',AUT:'AT',
      SWE:'SE',NOR:'NO',DNK:'DK',RUS:'RU',UKR:'UA',POL:'PL',GRC:'GR',IND:'IN',PAK:'PK',CHN:'CN',
      JPN:'JP',KOR:'KR',IDN:'ID',MYS:'MY',THA:'TH',SGP:'SG',AUS:'AU',BRA:'BR',ARG:'AR',MEX:'MX',
      ZAF:'ZA',NGA:'NG',ETH:'ET',KEN:'KE',PHL:'PH',VNM:'VN',BGD:'BD',IRN:'IR',PRT:'PT',IRL:'IE'
    };
    const byCode = new Map();
    const list = Array.isArray(worldCountries) ? worldCountries : [];
    const maxVal = Math.max(1, ...list.map((c) => Number(c.visitEntries || c.visits || 0)));
    list.forEach((c) => byCode.set(String(c.countryCode || '').toUpperCase(), c));

    const wrapEl = document.getElementById('admWorldMapWrap');
    const floatTip = document.getElementById('admWorldFloatTip');
    function showWorldTip(html, ev) {
      if (!floatTip || !wrapEl) return;
      floatTip.innerHTML = html;
      floatTip.classList.add('show');
      const pt = ev?.containerPoint || (ev?.latlng ? map.latLngToContainerPoint(ev.latlng) : null);
      if (pt) {
        const w = wrapEl.clientWidth || 600;
        const tipW = floatTip.offsetWidth || 180;
        const tipH = floatTip.offsetHeight || 95;
        const left = Math.max(8, Math.min(w - tipW - 8, pt.x - tipW / 2));
        const top = pt.y - tipH - 14 < 8 ? pt.y + 18 : pt.y - tipH - 14;
        floatTip.style.left = `${Math.round(left)}px`;
        floatTip.style.top = `${Math.round(top)}px`;
      }
    }
    function hideWorldTip() {
      floatTip?.classList.remove('show');
    }

    fetch('/assets/world-countries.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((geo) => {
        if (!geo || admLeafletMap !== map) return;
        L.geoJSON(geo, {
          style: (feat) => {
            const iso2 = ISO3_TO_2[String(feat.id || '').toUpperCase()] || '';
            const hit = iso2 ? byCode.get(iso2) : null;
            const entries = Number(hit?.visitEntries || hit?.visits || 0);
            const ratio = entries > 0 ? Math.max(0.2, Math.min(0.65, 0.2 + (entries / maxVal) * 0.45)) : 0.04;
            return {
              color: entries > 0 ? '#eebc45' : 'rgba(238,188,69,0.28)',
              weight: entries > 0 ? 1.8 : 0.85,
              opacity: entries > 0 ? 0.95 : 0.55,
              fillColor: entries > 0 ? '#eebc45' : '#1b1b1b',
              fillOpacity: ratio
            };
          },
          onEachFeature: (feat, layer) => {
            const iso2 = ISO3_TO_2[String(feat.id || '').toUpperCase()] || '';
            const hit = iso2 ? byCode.get(iso2) : null;
            const cName = hit?.countryName || feat.properties?.name || feat.id;
            const entries = Number(hit?.visitEntries || hit?.visits || 0);
            const uniq = Number(hit?.uniqueVisitors || 0);
            const views = Number(hit?.visits || 0);
            const tipHtml = `
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:4px;">
                ${iso2 ? renderCountryFlag(iso2) : ''}<strong style="color:#fff;">${esc(cName)}</strong>
              </div>
              <div style="color:#eebc45;font-weight:800;">مرات الزيارة: ${esc(entries)}</div>
              <div style="color:#38bdf8;font-weight:700;">الزوار الفريدون: ${esc(uniq)}</div>
              <div style="color:#a1a7b3;font-size:11px;">مشاهدات الصفحات: ${esc(views)}</div>
            `;
            layer.on('mouseover', (ev) => {
              layer.setStyle({ weight: 2.2, color: '#ffd36a', fillOpacity: entries > 0 ? 0.58 : 0.2 });
              showWorldTip(tipHtml, ev);
            });
            layer.on('mousemove', (ev) => showWorldTip(tipHtml, ev));
            layer.on('mouseout', () => {
              const ratio = entries > 0 ? Math.max(0.2, Math.min(0.65, 0.2 + (entries / maxVal) * 0.45)) : 0.04;
              layer.setStyle({
                color: entries > 0 ? '#eebc45' : 'rgba(238,188,69,0.28)',
                weight: entries > 0 ? 1.8 : 0.85,
                fillOpacity: ratio
              });
              hideWorldTip();
            });
          }
        }).addTo(map);
      })
      .catch(() => {});

    list.forEach((c) => {
      const code = String(c.countryCode || '').toUpperCase();
      const coords = COUNTRY_COORDS[code] || (code === 'XX' || code === 'LOCAL' ? [30.04, 31.23] : null);
      if (!coords) return;
      const entries = Number(c.visitEntries || c.visits || 0);
      const uniq = Number(c.uniqueVisitors || 0);
      const views = Number(c.visits || 0);
      const radius = Math.max(4, Math.min(8, 4 + (entries / maxVal) * 4));

      L.circleMarker(coords, {
        radius: radius * 1.7,
        color: '#eebc45',
        weight: 1,
        opacity: 0.4,
        fillColor: '#eebc45',
        fillOpacity: 0.16
      }).addTo(map);

      const dot = L.circleMarker(coords, {
        radius,
        color: '#070707',
        weight: 1.5,
        fillColor: '#eebc45',
        fillOpacity: 0.96
      }).addTo(map);

      const tipHtml = `
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:4px;">
          ${renderCountryFlag(code)}<strong style="color:#fff;">${esc(c.countryName || code)}</strong>
        </div>
        <div style="color:#eebc45;font-weight:800;">مرات الزيارة: ${esc(entries)}</div>
        <div style="color:#38bdf8;font-weight:700;">الزوار الفريدون: ${esc(uniq)}</div>
        <div style="color:#a1a7b3;font-size:11px;">مشاهدات الصفحات: ${esc(views)}</div>
      `;
      dot.on('mouseover', (ev) => showWorldTip(tipHtml, ev));
      dot.on('mousemove', (ev) => showWorldTip(tipHtml, ev));
      dot.on('mouseout', hideWorldTip);
    });
    if ('ResizeObserver' in window) {
      const resize = new ResizeObserver(() => map.invalidateSize({ pan: false, debounceMoveend: true }));
      resize.observe(el);
      map.once('unload', () => resize.disconnect());
    }
    requestAnimationFrame(() => {
      if (admLeafletMap === map && el.isConnected) map.invalidateSize({ pan: false });
    });
  }

  function wireChartTooltips() {
    const wrap = document.getElementById('admDualChartWrap');
    const tip = document.getElementById('admChartTooltip');
    if (!wrap || !tip) return;
    wrap.querySelectorAll('.adm-chart-dot').forEach((dot) => {
      const show = () => {
        const vw = Number(dot.dataset.views || 0);
        const en = Math.max(1, Number(dot.dataset.entries || 0));
        const ppv = (vw / en).toFixed(1);
        tip.innerHTML = `
          <div style="font-weight:800;color:#fff;margin-bottom:4px;">${esc(dot.dataset.day)}</div>
          <div style="color:#34d399;font-weight:700;">مشاهدات الصفحات: ${esc(dot.dataset.views)}</div>
          <div style="color:#eebc45;font-weight:800;">مرات الزيارة: ${esc(dot.dataset.entries)}</div>
          <div style="color:#38bdf8;font-weight:700;">الزوار الفريدون: ${esc(dot.dataset.uniq)}</div>
          <div style="color:#9ca3af;font-size:11px;margin-top:3px;border-top:1px solid rgba(255,255,255,.08);padding-top:3px;">متوسط الصفحات/زيارة: ${esc(ppv)}</div>
        `;
        const rect = wrap.getBoundingClientRect();
        const point = dot.getBoundingClientRect();
        tip.style.left = `${Math.max(4, Math.min(rect.width - 175, point.left - rect.left))}px`;
        tip.style.top = `${Math.max(4, point.top - rect.top - 92)}px`;
        tip.classList.add('show');
      };
      dot.addEventListener('pointerenter', show);
      dot.addEventListener('focus', show);
      dot.addEventListener('mouseleave', () => tip.classList.remove('show'));
      dot.addEventListener('blur', () => tip.classList.remove('show'));
    });
  }

  // ===== Marketing: 14-day traffic chart (bars = page views, gold line = visits, dashed = unique visitors) =====
  const MK_DAY_FMT = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'short', timeZone: 'UTC' });
  const MK_DAY_LONG = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const mkDate = (iso) => new Date(`${iso}T12:00:00Z`);

  function mkNiceScale(maxVal) {
    const target = Math.max(4, maxVal);
    const raw = target / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
    return { step, max: step * 4 };
  }

  function renderTrafficChart(trend) {
    const rows = Array.isArray(trend) ? trend : [];
    if (!rows.length) return '<div class="mk-empty">لا توجد بيانات كافية للرسم البياني بعد.</div>';
    const sum = (k) => rows.reduce((n, r) => n + Number(r[k] || 0), 0);
    const views = rows.map((r) => Number(r.pageViews ?? r.visits ?? 0));
    const peakIdx = views.indexOf(Math.max(...views));
    const chips = `
      <div class="mk-chips">
        <div class="mk-chip"><i style="background:#34d399"></i><span>مشاهدات الصفحات</span><b>${sum('pageViews')}</b></div>
        <div class="mk-chip"><i style="background:#eebc45"></i><span>مرات الزيارة</span><b>${sum('visitEntries')}</b></div>
        <div class="mk-chip"><i style="background:#38bdf8"></i><span>الزوار الفريدون (مجموع الأيام)</span><b>${sum('uniqueVisitors')}</b></div>
        ${Math.max(...views) > 0 ? `<div class="mk-chip is-peak"><span>أعلى يوم</span><b>${esc(MK_DAY_LONG.format(mkDate(rows[peakIdx].day)))}</b><small>${views[peakIdx]} مشاهدة</small></div>` : ''}
      </div>`;
    return `${chips}<div class="mk-chart" id="mkChart"><div class="mk-tip" id="mkTip" role="status"></div><div class="mk-chart-svg" id="mkChartSvg"></div></div>`;
  }

  function mountTrafficChart(trend) {
    const host = document.getElementById('mkChartSvg');
    if (!host) return;
    const rows = Array.isArray(trend) ? trend : [];
    const tip = document.getElementById('mkTip');
    const draw = () => {
      if (!host.isConnected) return;
      const W = Math.max(260, Math.floor(host.clientWidth || 320));
      const narrow = W < 520;
      const H = narrow ? 230 : 270;
      const padL = narrow ? 30 : 38;
      const padR = 8;
      const padT = 14;
      const padB = 44;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const val = (r) => Number(r.pageViews ?? r.visits ?? 0);
      const anyData = rows.some((r) => val(r) || r.visitEntries || r.uniqueVisitors);
      const { step, max } = mkNiceScale(Math.max(0, ...rows.map((r) => Math.max(val(r), Number(r.visitEntries || 0), Number(r.uniqueVisitors || 0)))));
      const n = rows.length;
      const colW = plotW / n;
      const cx = (i) => padL + colW * (i + 0.5);
      const y = (v) => padT + plotH - (v / max) * plotH;
      const bw = Math.max(6, Math.min(26, colW * 0.56));
      const line = (key) => rows.map((r, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)},${y(Number(r[key] || 0)).toFixed(1)}`).join(' ');
      const eLine = line('visitEntries');
      const area = `${eLine} L${cx(n - 1).toFixed(1)},${y(0)} L${cx(0).toFixed(1)},${y(0)} Z`;
      const showEvery = colW >= 34 ? 1 : 2;
      const ticks = [0, 1, 2, 3, 4].map((k) => k * step);
      host.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="حركة الموقع آخر ${n} يوماً: مشاهدات الصفحات ومرات الزيارة والزوار الفريدون">
          <defs><linearGradient id="mkGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eebc45" stop-opacity=".26"/><stop offset="1" stop-color="#eebc45" stop-opacity="0"/></linearGradient></defs>
          ${ticks.map((tv) => `<line x1="${padL}" x2="${W - padR}" y1="${y(tv)}" y2="${y(tv)}" stroke="rgba(255,255,255,${tv ? '.07' : '.18'})" ${tv ? 'stroke-dasharray="3 5"' : ''}/><text x="${padL - 6}" y="${y(tv) + 3.5}" text-anchor="end" fill="#7b8190" font-size="10.5">${tv}</text>`).join('')}
          ${rows.map((r, i) => {
            const v = val(r);
            const h = Math.max(v ? 3 : 0, y(0) - y(v));
            return `<rect class="mk-bar${r.isToday ? ' is-today' : ''}" x="${(cx(i) - bw / 2).toFixed(1)}" y="${(y(0) - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="#34d399" fill-opacity="${r.isToday ? '.55' : '.3'}"/>`;
          }).join('')}
          <path d="${area}" fill="url(#mkGold)"/>
          <path d="${eLine}" fill="none" stroke="#eebc45" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="${line('uniqueVisitors')}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round"/>
          ${rows.map((r, i) => `<circle cx="${cx(i).toFixed(1)}" cy="${y(Number(r.visitEntries || 0)).toFixed(1)}" r="${r.isToday ? 4.5 : 3}" fill="#0c0c0c" stroke="#eebc45" stroke-width="2"/>`).join('')}
          ${rows.map((r, i) => {
            if ((n - 1 - i) % showEvery) return '';
            const d = mkDate(r.day);
            const wk = r.isToday ? 'اليوم' : MK_DAY_FMT.format(d);
            return `<text x="${cx(i).toFixed(1)}" y="${H - 24}" text-anchor="middle" fill="${r.isToday ? '#eebc45' : '#9aa1ae'}" font-size="${narrow ? 10.5 : 11.5}" font-weight="${r.isToday ? 800 : 600}">${esc(wk)}</text><text x="${cx(i).toFixed(1)}" y="${H - 9}" text-anchor="middle" fill="#6f7685" font-size="${narrow ? 10 : 11}">${d.getUTCDate()}</text>`;
          }).join('')}
          <line id="mkGuide" x1="0" x2="0" y1="${padT}" y2="${y(0)}" stroke="rgba(255,255,255,.28)" stroke-dasharray="3 3" visibility="hidden"/>
          ${rows.map((r, i) => `<rect class="mk-hit" data-i="${i}" x="${(padL + colW * i).toFixed(1)}" y="${padT}" width="${colW.toFixed(1)}" height="${plotH}" fill="transparent" tabindex="0" aria-label="${esc(MK_DAY_LONG.format(mkDate(r.day)))}: ${val(r)} مشاهدة، ${Number(r.visitEntries || 0)} زيارة، ${Number(r.uniqueVisitors || 0)} زائر فريد"/>`).join('')}
          ${anyData ? '' : `<text x="${W / 2}" y="${padT + plotH / 2}" text-anchor="middle" fill="#8e95a3" font-size="13">ما في زيارات مسجلة في هذي الفترة</text>`}
        </svg>`;
      const guide = host.querySelector('#mkGuide');
      const hide = () => { tip.classList.remove('show'); guide.setAttribute('visibility', 'hidden'); };
      const show = (i) => {
        const r = rows[i];
        const v = val(r);
        const vis = Number(r.visitEntries || 0);
        tip.innerHTML = `
          <strong>${esc(MK_DAY_LONG.format(mkDate(r.day)))}${r.isToday ? ' · اليوم' : ''}</strong>
          <div><i style="background:#34d399"></i>مشاهدات الصفحات<b>${v}</b></div>
          <div><i style="background:#eebc45"></i>مرات الزيارة<b>${vis}</b></div>
          <div><i style="background:#38bdf8"></i>الزوار الفريدون<b>${Number(r.uniqueVisitors || 0)}</b></div>
          <small>${vis ? `${(v / vis).toFixed(1)} صفحة لكل زيارة` : 'ما في زيارات هذا اليوم'}</small>`;
        tip.classList.add('show');
        const tw = tip.offsetWidth || 170;
        const left = Math.max(4, Math.min(W - tw - 4, cx(i) - tw / 2));
        tip.style.left = `${left}px`;
        tip.style.top = `${Math.max(2, y(Math.max(v, vis)) - tip.offsetHeight - 12)}px`;
        guide.setAttribute('x1', cx(i)); guide.setAttribute('x2', cx(i)); guide.setAttribute('visibility', 'visible');
      };
      host.querySelectorAll('.mk-hit').forEach((el) => {
        const i = Number(el.dataset.i);
        el.addEventListener('pointerenter', () => show(i));
        el.addEventListener('pointerdown', () => show(i)); // a tap on a phone
        el.addEventListener('focus', () => show(i));
        el.addEventListener('blur', hide);
      });
      host.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
    };
    draw();
    // Redraw at the real width on resize / rotate, and stop once the page has been replaced.
    let lastW = host.clientWidth;
    const ro = new ResizeObserver(() => {
      if (!host.isConnected) { ro.disconnect(); return; }
      if (Math.abs(host.clientWidth - lastW) > 2) { lastW = host.clientWidth; draw(); }
    });
    ro.observe(host);
  }

  function renderDonutSvg(segments, centerValue, centerLabel) {
    const sum = segments.reduce((s, x) => s + x.value, 0);
    const total = Math.max(1, sum);
    const r = 46;
    const c = 2 * Math.PI * r;
    let offset = 0;
    const arcs = segments.map((s) => {
      const len = (s.value / total) * c;
      const el = `<circle cx="64" cy="64" r="${r}" fill="none" stroke="${s.color}" stroke-width="11" stroke-dasharray="${len.toFixed(1)} ${(c - len).toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 64 64)"/>`;
      offset += len;
      return el;
    }).join('');
    return `
      <div class="adm-donut-wrap">
        <div class="adm-donut-ring">
          <svg width="128" height="128" viewBox="0 0 128 128">
            <circle cx="64" cy="64" r="${r}" fill="none" stroke="#161616" stroke-width="11"/>
            <circle cx="64" cy="64" r="35" fill="none" stroke="rgba(238,188,69,.12)" stroke-width="1"/>
            ${arcs}
            <text x="64" y="61" text-anchor="middle" fill="#eebc45" font-size="22" font-weight="800">${esc(centerValue)}</text>
            <text x="64" y="79" text-anchor="middle" fill="#9ca3af" font-size="10.5" font-weight="700">${esc(centerLabel)}</text>
          </svg>
        </div>
        <div class="adm-donut-grid">
          ${segments.map((s) => {
            const pct = sum > 0 ? Math.round((s.value / total) * 100) : 0;
            return `
            <div class="adm-donut-stat" style="border-inline-start-color:${s.color};">
              <div class="adm-donut-stat-top">
                <span class="adm-donut-stat-lbl">${esc(s.label)}</span>
                <span class="adm-donut-stat-pct">${pct}%</span>
              </div>
              <div class="adm-donut-stat-val">${esc(s.value)}</div>
              <div class="adm-donut-bar"><i style="width:${pct}%;background:${s.color};"></i></div>
            </div>
          `;
          }).join('')}
        </div>
      </div>
    `;
  }

  async function renderOverview() {
    const [data, analytics, refundsRes, supportRes] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/analytics').catch(() => null),
      isTabAvailable('refunds') ? api('/api/admin/refunds').catch(() => null) : null,
      isTabAvailable('support') ? api('/api/admin/support/threads').catch(() => null) : null
    ]);
    const b = data.bookings || {};
    const t = analytics?.totals || {};
    const pendingRefunds = (refundsRes?.refunds || []).filter((r) => r.status === 'pending').length;
    const openThreads = (supportRes?.threads || []).filter((x) => x.status === 'open').length;
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'صباح الخير' : 'مساء الخير';
    const firstName = String(state.user?.name || '').trim().split(/\s+/)[0] || '';
    const todayLabel = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const canManageBookings = hasPerm('bookings.manage');
    const attention = [
      hasPerm('bookings.view') && { key: 'pending', label: 'حجوزات بانتظار المراجعة', value: Number(b.pending || 0), tone: 'warn', hint: 'راجعها وتواصل مع العملاء', tab: 'bookings', filter: 'pending', urgent: true },
      hasPerm('bookings.view') && { key: 'contacted', label: 'تم التواصل — بانتظار التأكيد', value: Number(b.contacted || 0), tone: 'info', hint: 'أكّد الحجز بعد الاتفاق', tab: 'bookings', filter: 'contacted', urgent: true },
      refundsRes && { key: 'refunds', label: 'طلبات استرجاع جديدة', value: pendingRefunds, tone: 'danger', hint: 'راجع الطلب وقرّر', tab: 'refunds', urgent: true },
      supportRes && { key: 'support', label: 'محادثات دعم مفتوحة', value: openThreads, tone: 'ok', hint: 'رد على العملاء والسائقين', tab: 'support', urgent: true }
    ].filter(Boolean);
    const needsAction = attention.filter((a) => a.urgent).reduce((s, a) => s + a.value, 0);

    contentEl.innerHTML = `
      <section class="ov-hero">
        <div class="ov-hero-text">
          <span class="ov-hero-date">${esc(todayLabel)}</span>
          <h2>${esc(greet)}${firstName ? `، ${esc(firstName)}` : ''}</h2>
          <p>${needsAction ? `لديك <strong>${esc(needsAction)}</strong> ${needsAction === 1 ? 'مهمة تحتاج' : 'مهام تحتاج'} متابعة اليوم.` : 'كل شيء تحت السيطرة — لا يوجد ما يحتاج متابعة عاجلة.'}</p>
        </div>
        <div class="ov-hero-actions">
          ${canManageBookings ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-ov-action="new-booking">+ حجز يدوي</button>' : ''}
          ${canManageBookings && isTabAvailable('forms') ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-ov-action="new-form">رابط حجز جديد</button>' : ''}
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-ov-action="palette">بحث سريع <kbd>Ctrl K</kbd></button>
        </div>
      </section>

      ${attention.length ? `
      <div class="ov-attn" data-n="${attention.length}">
        ${attention.map((a) => `
          <button type="button" class="ov-attn-card ov-tone-${a.tone}${a.value ? '' : ' is-zero'}" data-ov-go="${esc(a.tab)}" data-ov-filter="${esc(a.filter || '')}">
            <span class="ov-attn-val">${esc(a.value)}</span>
            <span class="ov-attn-meta"><strong>${esc(a.label)}</strong><small>${esc(a.hint)}</small></span>
            <span class="ov-attn-go" aria-hidden="true">‹</span>
          </button>
        `).join('')}
      </div>` : ''}

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">إجمالي الحجوزات</div><div class="kpi-val">${esc(b.total || 0)}</div><div class="kpi-sub">قيد المراجعة: ${esc(b.pending || 0)} | مؤكد: ${esc(b.confirmed || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">حجوزات مكتملة</div><div class="kpi-val">${esc(b.completed || 0)}</div><div class="kpi-sub">ملغاة: ${esc(b.cancelled || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">زوار اليوم</div><div class="kpi-val">${esc(t.todayUnique || 0)}</div><div class="kpi-sub">مرات الزيارة اليوم: ${esc(t.todayVisitEntries || 0)}</div></div>
        <button type="button" class="kpi-card kpi-card-link" id="jumpAnalyticsBtn"${isTabAvailable('analytics') ? '' : ' hidden'}><div class="kpi-label">الإحصائيات الكاملة</div><div class="kpi-val" style="font-size:18px;">الزوار والدول ‹</div><div class="kpi-sub">الرسوم والخريطة في قسم التسويق</div></button>
      </div>

      <div class="adm-analytics-grid ov-split" style="margin-bottom:18px;">
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>توزيع حالات الحجوزات</h2></div>
          ${renderDonutSvg([
            { label: 'قيد المراجعة', value: Number(b.pending || 0), color: '#fbbf24' },
            { label: 'تم التواصل', value: Number(b.contacted || 0), color: '#38bdf8' },
            { label: 'مؤكد', value: Number(b.confirmed || 0), color: '#34d399' },
            { label: 'مكتمل', value: Number(b.completed || 0), color: '#a78bfa' },
            { label: 'ملغى', value: Number(b.cancelled || 0), color: '#f87171' }
          ], b.total || 0, 'إجمالي الحجوزات')}
        </div>

      <div class="adm-panel" style="margin-bottom:0;">
        <div class="adm-panel-head">
          <h2>أحدث طلبات الحجز</h2>
          ${isTabAvailable('bookings') ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-ov-go="bookings" data-ov-filter="">كل الحجوزات</button>' : ''}
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل</th><th>الجوال</th><th>السيارة</th><th>الحالة</th><th>التاريخ</th></tr></thead>
            <tbody>
              ${(data.recentBookings || []).length ? data.recentBookings.map((r) => `
                <tr class="adm-row-link" ${isTabAvailable('bookings') ? `data-ov-booking="${esc(r.id)}" tabindex="0" title="فتح الحجز"` : ''}>
                  <td><strong>${esc(r.name)}</strong></td>
                  <td dir="ltr">${esc(r.phone || '—')}</td>
                  <td>${esc(r.carName || '—')}</td>
                  <td>${statusBadge(r.status)}</td>
                  <td>${esc(fmtDate(r.createdAt))}</td>
                </tr>
              `).join('') : '<tr><td colspan="5" style="color:var(--muted);">لا توجد طلبات حجز مسجلة بعد.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head"><h2>آخر نشاطات الفريق</h2></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>المستخدم</th><th>الإجراء</th><th>الهدف</th><th>التوقيت</th></tr></thead>
            <tbody>
              ${(data.recentAudits || []).length ? data.recentAudits.map((a) => `
                <tr>
                  <td>${esc(a.user_email)}</td>
                  <td><code>${esc(a.action)}</code></td>
                  <td>${esc(a.target || '—')}</td>
                  <td>${esc(fmtDate(a.created_at))}</td>
                </tr>
              `).join('') : '<tr><td colspan="4" style="color:var(--muted);">لا توجد سجلات بعد.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('jumpAnalyticsBtn')?.addEventListener('click', () => switchTab('analytics'));
    contentEl.querySelectorAll('[data-ov-go]').forEach((btn) => btn.addEventListener('click', async () => {
      const tab = btn.dataset.ovGo;
      const filter = btn.dataset.ovFilter;
      if (tab === 'bookings' && state.bookingsUi) Object.assign(state.bookingsUi, { q: '', st: 'all', drv: 'all', pill: 'all' });
      await switchTab(tab);
      if (tab !== 'bookings' || !filter) return;
      const pill = contentEl.querySelector(`[data-bk-qst="${filter}"]`);
      if (pill) { pill.click(); return; }
      const sel = document.getElementById('bookStatusFilter');
      if (sel) { sel.value = filter; sel.dispatchEvent(new Event('change')); }
    }));
    contentEl.querySelector('[data-ov-action="new-booking"]')?.addEventListener('click', async () => {
      await switchTab('bookings');
      document.getElementById('addBookingBtn')?.click();
    });
    contentEl.querySelector('[data-ov-action="new-form"]')?.addEventListener('click', async () => {
      await switchTab('forms');
      document.getElementById('addFormBtn')?.click();
    });
    contentEl.querySelectorAll('[data-ov-booking]').forEach((row) => {
      const open = async () => {
        const id = row.dataset.ovBooking;
        if (state.bookingsUi) Object.assign(state.bookingsUi, { q: '', st: 'all', drv: 'all', pill: 'all' });
        await switchTab('bookings');
        const btn = contentEl.querySelector(`[data-view-booking="${CSS.escape(id)}"]`);
        if (btn) { btn.closest('tr')?.scrollIntoView({ block: 'center' }); btn.click(); }
      };
      row.addEventListener('click', open);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); open(); } });
    });
    contentEl.querySelector('[data-ov-action="palette"]')?.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('ee:palette'));
    });
    wireChartTooltips();
  }

  async function renderAnalytics() {
    const data = await api('/api/admin/analytics');
    const t = data.totals || {};
    const trend = data.dailyTrend || [];
    const worldCountries = data.worldCountries || data.topCountries || [];
    const countries = data.topCountries || [];
    const maxCountry = Math.max(1, ...countries.map((c) => Number(c.visitEntries || c.visits || 0)));
    const pages = data.topPages || [];
    const maxPage = Math.max(1, ...pages.map((p) => p.visits));
    const devs = data.devices || { mobile: 0, desktop: 0, tablet: 0 };

    const pagesPerVisit = (Number(t.allVisits || 0) / Math.max(1, Number(t.visitEntries || 0))).toFixed(1);
    const repeatPct = Number(t.visitEntries || 0) > Number(t.uniqueVisitors || 0)
      ? Math.min(100, Math.round(((Number(t.visitEntries) - Number(t.uniqueVisitors)) / Number(t.visitEntries)) * 100))
      : 0;

    const mkSpark = (vals, color) => {
      const w = 96; const h = 30; const mx = Math.max(1, ...vals);
      const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1) * w).toFixed(1)},${(h - 3 - (v / mx) * (h - 8)).toFixed(1)}`);
      return `<svg class="mk-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="M${pts.join(' L')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    };
    const last = trend[trend.length - 1] || {};
    const prev = trend[trend.length - 2] || {};
    const delta = (a, b) => {
      if (!b) return a ? '<em class="mk-up">جديد</em>' : '';
      const d = Math.round(((a - b) / b) * 100);
      return d === 0 ? '<em>مثل أمس</em>' : `<em class="${d > 0 ? 'mk-up' : 'mk-down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}% عن أمس</em>`;
    };
    const kpi = (label, big, sub, spark, color, extra = '') => `
      <div class="kpi-card mk-kpi"><div class="mk-kpi-top"><div class="kpi-label">${label}</div>${spark ? mkSpark(spark, color) : ''}</div><div class="kpi-val">${esc(big)}</div><div class="kpi-sub">${sub}${extra}</div></div>`;
    const medal = (i) => `<span class="mk-rank${i < 3 ? ` r${i + 1}` : ''}">${i + 1}</span>`;

    contentEl.innerHTML = `
      <div class="mk-head">
        <div><h2>إحصائيات الزوار</h2><p>حركة الموقع حسب توقيت القاهرة. التحديث مباشر عند فتح الصفحة.</p></div>
        <div class="mk-head-live"><i></i>اليوم ${esc(last.day || '')}</div>
      </div>

      <div class="kpi-grid mk-kpis">
        ${kpi('الزوار الفريدون', t.uniqueVisitors || 0, `اليوم: ${esc(t.todayUnique || 0)}`, trend.map((d) => d.uniqueVisitors), '#38bdf8', delta(Number(last.uniqueVisitors || 0), Number(prev.uniqueVisitors || 0)))}
        ${kpi('مرات الزيارة', t.visitEntries || 0, `اليوم: ${esc(t.todayVisitEntries || 0)} · تكرار ${esc(repeatPct)}%`, trend.map((d) => d.visitEntries), '#eebc45', '')}
        ${kpi('مشاهدات الصفحات', t.allVisits || 0, `اليوم: ${esc(t.todayVisits || 0)} · ${esc(pagesPerVisit)} صفحة/زيارة`, trend.map((d) => d.pageViews), '#34d399', '')}
        ${kpi('العملاء المسجلون', t.customersCount || 0, `مشاهدات آخر 7 أيام: ${esc(t.weekVisits || 0)}`, null, '#eebc45')}
      </div>

      <div class="adm-panel mk-panel">
        <div class="adm-panel-head">
          <div><h2>حركة الموقع (آخر 14 يومًا)</h2><small class="mk-sub">الأعمدة = مشاهدات الصفحات · الخط الذهبي = مرات الزيارة · الخط المنقّط = الزوار الفريدون. المس أي يوم لعرض تفاصيله.</small></div>
        </div>
        ${renderTrafficChart(trend)}
        <p class="mk-note">كل صفحة معروضة تُحسب مشاهدة. تبدأ زيارة جديدة بعد 30 دقيقة من الخمول، ويُحسب المتصفح مرة واحدة في اليوم ضمن «الزوار الفريدون».</p>
      </div>

      <div class="adm-panel mk-panel">
        <div class="adm-panel-head">
          <h2>الخريطة التفاعلية للدول وأماكن الدخول</h2>
          <div class="mk-sub">مرّر على أي نقطة ذهبية (أو المسها) لعرض تفاصيل الدولة</div>
        </div>
        ${renderWorldMapSvg(worldCountries)}
      </div>

      <div class="adm-analytics-grid">
        <div class="adm-panel mk-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>أكثر الدول دخولاً</h2><span class="mk-sub">آخر 30 يوم</span></div>
          <div class="adm-rank-list">
            ${countries.length ? countries.map((c, i) => {
              const entries = Number(c.visitEntries || c.visits || 0);
              return `
              <div class="adm-rank-item">
                <div class="adm-rank-top">
                  <span class="adm-rank-name">${medal(i)}${renderCountryFlag(c.countryCode)}<span>${esc(c.countryName)}</span></span>
                  <span class="mk-nums"><b>${esc(entries)}</b> زيارة<small>${esc(c.uniqueVisitors)} زائر · ${esc(c.visits || 0)} مشاهدة</small></span>
                </div>
                <div class="adm-progress"><i style="width:${Math.max(4, Math.round((entries / maxCountry) * 100))}%"></i></div>
              </div>`;
            }).join('') : '<p class="mk-empty">لا توجد بيانات دول بعد.</p>'}
          </div>
        </div>

        <div class="adm-panel mk-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>الأجهزة وأكثر الصفحات</h2><span class="mk-sub">آخر 30 يوم</span></div>
          <div style="margin-bottom:18px;">
            ${renderDonutSvg([
              { label: 'جوال', value: Number(devs.mobile || 0), color: '#eebc45' },
              { label: 'كمبيوتر', value: Number(devs.desktop || 0), color: '#38bdf8' },
              { label: 'تابلت', value: Number(devs.tablet || 0), color: '#34d399' }
            ], Number(devs.mobile || 0) + Number(devs.desktop || 0) + Number(devs.tablet || 0), 'المشاهدات')}
          </div>
          <div class="adm-rank-list">
            ${pages.length ? pages.map((p, i) => `
              <div class="adm-rank-item">
                <div class="adm-rank-top">
                  <span class="adm-rank-name">${medal(i)}<code dir="ltr">${esc(p.path)}</code></span>
                  <span class="mk-nums"><b>${esc(p.visits)}</b> مشاهدة<small>${esc(p.uniqueVisitors)} زائر</small></span>
                </div>
                <div class="adm-progress"><i style="width:${Math.max(4, Math.round((p.visits / maxPage) * 100))}%"></i></div>
              </div>
            `).join('') : '<p class="mk-empty">لا توجد بيانات صفحات بعد.</p>'}
          </div>
        </div>
      </div>

      <div class="adm-panel mk-panel" style="margin-top:18px;">
        <div class="adm-panel-head"><h2>أحدث الزيارات المباشرة</h2></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>الصفحة</th><th>الدولة / المدينة</th><th>الجهاز</th><th>الوقت</th></tr></thead>
            <tbody>
              ${(data.recentVisits || []).map((v) => `
                <tr>
                  <td dir="ltr"><code>${esc(v.path)}</code></td>
                  <td><span class="adm-rank-name">${renderCountryFlag(v.countryCode)}<span>${esc(v.countryName)}${v.city ? ' · ' + esc(v.city) : ''}</span></span></td>
                  <td>${esc(v.deviceType === 'mobile' ? 'جوال' : v.deviceType === 'tablet' ? 'تابلت' : 'كمبيوتر')}</td>
                  <td>${esc(fmtDate(v.createdAt))}</td>
                </tr>
              `).join('') || '<tr><td colspan="4" style="color:var(--muted);">لا توجد زيارات مسجلة بعد.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
    mountTrafficChart(trend);
    wireWorldMapTooltips(worldCountries);
  }

  const DRIVER_TASK_LABELS = {
    assigned: 'تم الإسناد',
    en_route: 'في الطريق',
    arrived: 'وصل للموقع',
    in_progress: 'الرحلة جارية',
    completed: 'مكتملة'
  };

  function driverTaskBadge(st) {
    const key = DRIVER_TASK_LABELS[st] ? st : 'assigned';
    const cls = key === 'completed' ? 'confirmed' : key === 'in_progress' || key === 'arrived' ? 'contacted' : 'pending';
    return `<span class="badge badge-${cls}">${esc(DRIVER_TASK_LABELS[key])}</span>`;
  }

  async function renderBookings() {
    const [bData, fData, dData] = await Promise.all([
      api('/api/admin/bookings'),
      api('/api/admin/fleet').catch(() => ({ cars: [] })),
      api('/api/admin/drivers').catch(() => ({ drivers: [] }))
    ]);
    state.bookings = bData.bookings || [];
    state.fleet = fData.cars || [];
    state.drivers = dData.drivers || [];
    const canManage = hasPerm('bookings.manage');
    const carsByName = new Map(state.fleet.map((c) => [c.name, c]));

    const counts = {
      total: state.bookings.length,
      pending: state.bookings.filter((b) => b.status === 'pending').length,
      contacted: state.bookings.filter((b) => b.status === 'contacted').length,
      confirmed: state.bookings.filter((b) => b.status === 'confirmed').length,
      completed: state.bookings.filter((b) => b.status === 'completed').length,
      assigned: state.bookings.filter((b) => Boolean(b.driverId)).length
    };
    // Keep search / filters / scroll when the list re-renders after an action.
    const ui = state.bookingsUi || (state.bookingsUi = { q: '', st: 'all', drv: 'all', pill: 'all' });
    const keepScroll = state.activeTab === 'bookings' && contentEl.querySelector('#bookingsTbody') ? window.scrollY : null;

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">إجمالي الحجوزات</div><div class="kpi-val">${esc(counts.total)}</div><div class="kpi-sub">الطلبات المسجلة بالنظام</div></div>
        <div class="kpi-card"><div class="kpi-label">بانتظار التأكيد</div><div class="kpi-val">${esc(counts.pending)}</div><div class="kpi-sub">تحتاج مراجعة أو تواصل</div></div>
        <div class="kpi-card"><div class="kpi-label">الحجوزات المؤكدة</div><div class="kpi-val">${esc(counts.confirmed)}</div><div class="kpi-sub">جاهزة للتشغيل</div></div>
        <div class="kpi-card"><div class="kpi-label">مسندة لسائقين</div><div class="kpi-val">${esc(counts.assigned)}</div><div class="kpi-sub">من أصل ${esc(counts.total)} حجز</div></div>
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2>إدارة الحجوزات والتحكم الكامل (${state.bookings.length})</h2>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;" id="bkQuickPills">
              ${[
                ['all', 'الكل', counts.total],
                ['pending', 'قيد المراجعة', counts.pending],
                ['contacted', 'تم التواصل', counts.contacted],
                ['confirmed', 'مؤكد', counts.confirmed],
                ['completed', 'مكتمل', counts.completed],
                ['unassigned', 'بدون سائق', state.bookings.filter((b) => !b.driverId && b.status !== 'cancelled').length]
              ].map(([k, l, n]) => `<button type="button" class="adm-btn adm-btn-sm ${ui.pill === k ? 'adm-btn-primary' : 'adm-btn-ghost'}" data-bk-qst="${k}">${l} (${n})</button>`).join('')}
            </div>
          </div>
          <div class="adm-toolbar">
            <input type="search" id="bookSearch" class="adm-input" placeholder="بحث بالرقم، الاسم، الجوال أو السيارة..." style="width:230px;">
            <select id="bookStatusFilter" class="adm-select" style="width:140px;">
              <option value="all">كل الحالات</option>
              <option value="pending">قيد المراجعة</option>
              <option value="contacted">تم التواصل</option>
              <option value="confirmed">مؤكد</option>
              <option value="completed">مكتمل</option>
              <option value="cancelled">ملغى</option>
            </select>
            <select id="bookDriverFilter" class="adm-select" style="width:155px;">
              <option value="all">كل السائقين</option>
              <option value="unassigned">بدون سائق</option>
              ${state.drivers.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
            </select>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addBookingBtn">+ حجز يدوي</button>' : ''}
            ${canManage ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="managePackagesBtn">إدارة الباقات</button>' : ''}
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="exportBookingsCsv">تصدير CSV</button>
          </div>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل والطلب</th><th>السيارة والخدمة</th><th>الموعد والمسار</th><th>السائق والتنفيذ</th><th>السعر والحالة</th><th>تحكم سريع</th></tr></thead>
            <tbody id="bookingsTbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = document.getElementById('bookingsTbody');
    const searchEl = document.getElementById('bookSearch');
    const filterEl = document.getElementById('bookStatusFilter');
    const driverFilterEl = document.getElementById('bookDriverFilter');
    let visibleRows = [];
    searchEl.value = ui.q;
    filterEl.value = ui.st;
    driverFilterEl.value = [...driverFilterEl.options].some((o) => o.value === ui.drv) ? ui.drv : 'all';

    function openBookingModal(item = null) {
      const isEdit = Boolean(item);
      if (isEdit) state.markNotificationsRead?.(item.id);
      const carVal = item?.carName || item?.details?.car || '';
      openModal(isEdit ? `إدارة الحجز #${esc(String(item.id).slice(0, 8))} — ${esc(item.details?.name || 'عميل')}` : 'إنشاء حجز يدوي جديد', `
        ${isEdit ? `
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:14px;" id="bkModalTabs">
            <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-bk-tab="ops">التشغيل والسائق</button>
            <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-bk-tab="days">الأيام والسائقين (${Number(item?.details?.durationDays) || 1})</button>
            <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-bk-tab="customer">بيانات العميل والرحلة</button>
            <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-bk-tab="chat">المحادثة والردود</button>
          </div>
        ` : ''}
        <form id="bookingEditForm" style="display:grid;gap:14px;">
          <div data-bk-pane="ops" style="display:grid;gap:12px;">
          ${!isEdit ? `
            <div class="adm-form-grid">
              <div class="adm-field"><label>اسم العميل</label><input id="bkName" class="adm-input" required></div>
              <div class="adm-field"><label>رقم الجوال</label><input id="bkPhone" dir="ltr" class="adm-input" placeholder="+20..." required></div>
            </div>
          ` : ''}
          <div class="adm-form-grid">
            <div class="adm-field">
              <label>السيارة المخصّصة</label>
              <select id="bkCar" class="adm-select">
                <option value="">غير محددة</option>
                ${state.fleet.map((c) => `<option value="${esc(c.name)}" data-id="${esc(c.id)}" ${carVal === c.name || item?.carId === c.id ? 'selected' : ''}>${esc(c.name)} (${esc(c.categoryLabel || c.category)})</option>`).join('')}
              </select>
            </div>
            <div class="adm-field">
              <label>السائق المسؤول</label>
              <select id="bkDriver" class="adm-select">
                <option value="">بدون تعيين</option>
                ${state.drivers.map((d) => `<option value="${esc(d.id)}" ${item?.driverId === d.id ? 'selected' : ''}>${esc(d.name)}${d.driverRankLabel ? ` — ${esc(d.driverRankLabel)}` : ''}</option>`).join('')}
              </select>
              <div id="bkDriverCars" class="fu-drvcars"></div>
            </div>
            <div class="adm-field">
              <label>نوع الخدمة</label>
              <select id="bkService" class="adm-select">
                <option value="car" ${(item?.serviceType || 'car') === 'car' ? 'selected' : ''}>سيارة بالسائق</option>
                <option value="comfort" ${item?.serviceType === 'comfort' ? 'selected' : ''}>خدمة المطار (كمفورت / VIP)</option>
                <option value="reception" ${item?.serviceType === 'reception' ? 'selected' : ''}>استقبال المطار</option>
                <option value="farewell" ${item?.serviceType === 'farewell' ? 'selected' : ''}>توديع المطار</option>
                <option value="both" ${item?.serviceType === 'both' ? 'selected' : ''}>سيارة + خدمة المطار</option>
              </select>
            </div>
            <div class="adm-field">
              <label>قيمة الحجز (USD)</label>
              <input id="bkPrice" type="number" min="0" step="5" class="adm-input" value="${esc(item?.priceUsd || 0)}">
            </div>
            <div class="adm-field">
              <label>تاريخ التنفيذ</label>
              <input id="bkDate" type="date" dir="ltr" class="adm-input" value="${esc(item?.pickupDate || '')}">
            </div>
            <div class="adm-field">
              <label>الوقت</label>
              <input id="bkTime" type="time" dir="ltr" class="adm-input" value="${esc(item?.pickupTime || '')}">
            </div>
            <div class="adm-field">
              <label>نقطة الاستلام</label>
              <input id="bkPickup" class="adm-input" placeholder="مطار القاهرة / الفندق..." value="${esc(item?.pickupLocation || '')}">
            </div>
            <div class="adm-field">
              <label>الوجهة</label>
              <input id="bkDropoff" class="adm-input" placeholder="الزمالك / التجمع..." value="${esc(item?.dropoffLocation || '')}">
            </div>
            <div class="adm-field">
              <label>حالة الحجز</label>
              <select id="editBookStatus" class="adm-select">
                <option value="pending" ${(item?.status || 'pending') === 'pending' ? 'selected' : ''}>قيد المراجعة</option>
                <option value="contacted" ${item?.status === 'contacted' ? 'selected' : ''}>تم التواصل</option>
                <option value="confirmed" ${item?.status === 'confirmed' ? 'selected' : ''}>مؤكد</option>
                <option value="completed" ${item?.status === 'completed' ? 'selected' : ''}>مكتمل</option>
                <option value="cancelled" ${item?.status === 'cancelled' ? 'selected' : ''}>ملغى</option>
              </select>
            </div>
            <div class="adm-field">
              <label>مدة الأيام</label>
              <input id="bkDurationDays" type="number" min="1" max="60" class="adm-input" value="${esc(item?.details?.durationDays || 1)}">
            </div>
            ${isEdit ? `
              <div class="adm-field">
                <label>حالة تنفيذ السائق</label>
                <select id="bkDriverStatus" class="adm-select">
                  <option value="assigned" ${(item?.driverStatus || 'assigned') === 'assigned' ? 'selected' : ''}>تم الإسناد</option>
                  <option value="en_route" ${item?.driverStatus === 'en_route' ? 'selected' : ''}>في الطريق</option>
                  <option value="arrived" ${item?.driverStatus === 'arrived' ? 'selected' : ''}>وصل للموقع</option>
                  <option value="in_progress" ${item?.driverStatus === 'in_progress' ? 'selected' : ''}>الرحلة جارية</option>
                  <option value="completed" ${item?.driverStatus === 'completed' ? 'selected' : ''}>مكتملة</option>
                </select>
              </div>
              <div class="adm-field">
                <label>فئة خدمة المطار</label>
                <select id="bkTier" class="adm-select">
                  <option value="comfort" ${item?.details?.airportTier !== 'vip' ? 'selected' : ''}>الاستقبال القياسي</option>
                  <option value="vip" ${item?.details?.airportTier === 'vip' ? 'selected' : ''}>مميزة VIP</option>
                </select>
              </div>
            ` : ''}
          </div>
          <div class="adm-field" style="margin:0;">
            <label>ملاحظات فريق العمل والتشغيل</label>
            <textarea id="editBookNotes" class="adm-textarea" rows="3">${esc(item?.staffNotes || '')}</textarea>
          </div>
          </div>

          ${isEdit ? `
            <div data-bk-pane="customer" style="display:none;gap:12px;">
              <div class="adm-form-grid">
                <div class="adm-field"><label>اسم العميل</label><input id="bkCustName" class="adm-input" value="${esc(item?.details?.name || '')}"></div>
                <div class="adm-field"><label>رقم الجوال</label><input id="bkCustPhone" dir="ltr" class="adm-input" value="${esc(item?.details?.phone || '')}"></div>
                <div class="adm-field"><label>البريد الإلكتروني</label><input id="bkCustEmail" dir="ltr" class="adm-input" value="${esc(item?.details?.email || '')}"></div>
                <div class="adm-field"><label>رقم الرحلة / الطيران</label><input id="bkFlt" dir="ltr" class="adm-input" value="${esc(item?.details?.flightTicket || '')}"></div>
                <div class="adm-field"><label>عدد الركاب</label><input id="bkPax" type="number" min="1" max="15" class="adm-input" value="${esc(item?.details?.passengers || 1)}"></div>
                <div class="adm-field"><label>عدد الشنط</label><input id="bkLug" type="number" min="0" max="20" class="adm-input" value="${esc(item?.details?.luggage || 0)}"></div>
              </div>
              <div class="adm-field"><label>سيارات إضافية (افصل بفاصلة ,)</label><input id="bkExtraCars" class="adm-input" value="${esc((item?.extraCars || item?.details?.extraCars || []).join(', '))}" placeholder="Mercedes G63, BMW 7 Series"></div>
              <div class="adm-field" style="margin-bottom:0;"><label>ملاحظات العميل</label><textarea id="bkCustNotes" class="adm-textarea" rows="3">${esc(item?.details?.notes || '')}</textarea></div>
            </div>
          ` : ''}

          <div id="bkModalActions" style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;">
            <button type="submit" class="adm-btn adm-btn-primary">${isEdit ? 'حفظ التغييرات الكاملة' : 'إنشاء الحجز'}</button>
            ${isEdit ? '<button type="button" class="adm-btn adm-btn-danger" id="deleteBookBtn">حذف الطلب</button>' : ''}
          </div>
        </form>
        ${isEdit ? `
          <div data-bk-pane="days" id="admBookDaysPane" style="display:none;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="color:var(--gold);font-size:13px;">جدول الأيام المفصل وتعيين السائقين (إنهاء اليوم متاح للإدارة فقط)</strong>
              <button type="button" id="admReloadDaysBtn" class="adm-btn adm-btn-ghost adm-btn-sm">تحديث الجدول</button>
            </div>
            <div id="admBookDaysList" style="display:grid;gap:10px;max-height:46vh;overflow-y:auto;"></div>
          </div>
          <div data-bk-pane="chat" style="display:none;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="color:var(--gold);font-size:13px;">محادثة الحجز المباشرة مع العميل</strong>
              <span id="admBookChatSenderBadge" style="font-size:11.5px;padding:3px 10px;border-radius:4px;background:rgba(238,188,69,.14);border:1px solid rgba(238,188,69,.32);color:var(--gold);font-weight:700;">سيظهر الرد باسم: ${esc(state.user?.name || 'المسؤول')}</span>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px 10px;background:#090909;border:1px solid var(--border-soft);border-radius:4px;">
              <span style="font-size:11.5px;color:var(--muted);margin-inline-end:4px;">هوية المرسل:</span>
              <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-bk-id-mode="self">باسمي (${esc(state.user?.name || 'المسؤول')})</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-bk-id-mode="إدارة EIGHTY EIGHT">إدارة EIGHTY EIGHT</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-bk-id-mode="فريق العمليات والتنسيق">فريق العمليات</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-bk-id-mode="الكونسيرج الخاص VIP">الكونسيرج VIP</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-bk-id-mode="custom">اسم مخصص</button>
              <input id="admBookChatCustomName" class="adm-input" placeholder="اكتب الاسم المخصص..." style="display:none;width:170px;height:32px;font-size:12px;">
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${['تم تأكيد حجزك بنجاح وجارٍ تجهيز السيارة.', 'السائق في طريقه إليك الآن.', 'يرجى تزويدنا برقم الرحلة أو تذكرة الطيران لتنسيق الاستقبال.'].map((qt) => `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-bk-quick-reply="${esc(qt)}" style="font-size:11px;">${esc(qt.slice(0, 32))}...</button>`).join('')}
            </div>
            <div id="admBookChatFeed" style="max-height:240px;overflow-y:auto;display:grid;gap:6px;background:#070707;border:1px solid var(--border-soft);border-radius:4px;padding:10px;"></div>
            <div style="display:flex;gap:8px;">
              <input id="admBookChatInp" class="adm-input" placeholder="اكتب رداً يظهر فوراً في صفحة حجز العميل..." style="flex:1;height:40px;">
              <button type="button" id="admBookChatSend" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
            </div>
          </div>
        ` : ''}
      `);

      if (isEdit) {
        document.querySelectorAll('[data-bk-tab]').forEach((tb) => tb.addEventListener('click', () => {
          const targetTab = tb.dataset.bkTab;
          document.querySelectorAll('[data-bk-tab]').forEach((b) => {
            b.className = `adm-btn adm-btn-sm ${b === tb ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
          });
          document.querySelectorAll('[data-bk-pane]').forEach((p) => {
            p.style.display = p.dataset.bkPane === targetTab ? 'grid' : 'none';
          });
          const actEl = document.getElementById('bkModalActions');
          if (actEl) actEl.style.display = (targetTab === 'chat' || targetTab === 'days') ? 'none' : 'flex';
        }));

        const renderDaysPane = async () => {
          const wrap = document.getElementById('admBookDaysList');
          if (!wrap) return;
          wrap.innerHTML = '<div style="font-size:12px;color:var(--muted);padding:10px;">جارٍ تحميل جدول الأيام...</div>';
          try {
            const fresh = await fetch(`/api/booking-requests/${encodeURIComponent(item.id)}`).then((r) => r.json());
            const days = Array.isArray(fresh.days) ? fresh.days : [];
            wrap.innerHTML = days.map((d) => {
              const isDone = d.status === 'completed';
              return `
                <div style="padding:12px;border-radius:4px;border:1px solid ${isDone ? 'rgba(52,211,153,.35)' : 'var(--border-soft)'};background:#090909;display:grid;gap:8px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div>
                      <strong style="color:#fff;font-size:13.5px;">اليوم ${d.dayNumber}</strong>
                      ${d.date ? `<span style="margin-inline-start:8px;font-size:12px;color:var(--gold);" dir="ltr">${esc(d.date)}</span>` : ''}
                    </div>
                    <span class="badge badge-${isDone ? 'confirmed' : 'pending'}">${isDone ? `مكتمل ومنتهي (${esc(d.closedBy || 'الإدارة')})` : 'قيد التنفيذ / مجدول'}</span>
                  </div>
                  <div class="adm-form-grid">
                    <div class="adm-field" style="margin:0;">
                      <label>سائق اليوم ${d.dayNumber}</label>
                      <select class="adm-select" data-native-select data-day-driver="${d.dayNumber}">
                        <option value="">— نفس السائق الأساسي / غير محدد —</option>
                        ${state.drivers.map((dr) => `<option value="${esc(dr.id)}" data-name="${esc(dr.name)}" ${d.driverId === dr.id ? 'selected' : ''}>${esc(dr.name)}</option>`).join('')}
                      </select>
                    </div>
                    <div class="adm-field" style="margin:0;">
                      <label>السيارة</label>
                      <input class="adm-input" data-day-car="${d.dayNumber}" value="${esc(d.carName || '')}" placeholder="اسم السيارة">
                    </div>
                  </div>
                  <div class="adm-field" style="margin:0;">
                    <label>ملاحظات اليوم</label>
                    <input class="adm-input" data-day-notes="${d.dayNumber}" value="${esc(d.notes || '')}" placeholder="مسار أو ملاحظات اليوم...">
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
                    <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-day-save="${d.dayNumber}">حفظ تعديلات اليوم</button>
                    ${isDone
                      ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-day-reopen="${d.dayNumber}">إعادة فتح اليوم</button>`
                      : `<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-day-close="${d.dayNumber}">إنهاء اليوم (إدارة)</button>`}
                  </div>
                </div>
              `;
            }).join('');
            const updateDay = async (dayNumber, extra = {}) => {
              const drvSel = wrap.querySelector(`[data-day-driver="${dayNumber}"]`);
              const drvOpt = drvSel?.options?.[drvSel.selectedIndex];
              const driverId = drvSel?.value || '';
              const driverName = driverId ? (drvOpt?.dataset?.name || drvOpt?.textContent || '') : '';
              const carName = wrap.querySelector(`[data-day-car="${dayNumber}"]`)?.value || '';
              const notes = wrap.querySelector(`[data-day-notes="${dayNumber}"]`)?.value || '';
              await api(`/api/booking-requests/${encodeURIComponent(item.id)}/days`, {
                method: 'PATCH',
                body: JSON.stringify({ dayNumber, driverId, driverName, carName, notes, ...extra })
              });
              showToast(extra.action === 'close' ? `تم إنهاء اليوم ${dayNumber} بنجاح` : `تم تحديث اليوم ${dayNumber}`);
              await renderDaysPane();
            };
            wrap.querySelectorAll('[data-day-save]').forEach((b) => b.addEventListener('click', () => updateDay(Number(b.dataset.daySave))));
            wrap.querySelectorAll('[data-day-close]').forEach((b) => b.addEventListener('click', () => updateDay(Number(b.dataset.dayClose), { action: 'close' })));
            wrap.querySelectorAll('[data-day-reopen]').forEach((b) => b.addEventListener('click', () => updateDay(Number(b.dataset.dayReopen), { action: 'reopen' })));
          } catch {
            wrap.innerHTML = '<div style="font-size:12px;color:#ef4444;">تعذر تحميل جدول الأيام.</div>';
          }
        };
        document.getElementById('admReloadDaysBtn')?.addEventListener('click', renderDaysPane);
        renderDaysPane();
        document.querySelectorAll('[data-bk-quick-reply]').forEach((qb) => qb.addEventListener('click', () => {
          const inp = document.getElementById('admBookChatInp');
          if (inp) { inp.value = qb.dataset.bkQuickReply; inp.focus(); }
        }));
        let selectedIdMode = sessionStorage.getItem('ee_adm_bk_id_mode') || 'self';
        const customInp = document.getElementById('admBookChatCustomName');
        if (customInp) customInp.value = sessionStorage.getItem('ee_adm_bk_custom_name') || '';
        const senderBadge = document.getElementById('admBookChatSenderBadge');
        const resolveSenderName = () => {
          if (selectedIdMode === 'custom') return customInp?.value?.trim() || state.user?.name || 'إدارة EIGHTY EIGHT';
          if (selectedIdMode === 'self') return state.user?.name || 'المسؤول';
          return selectedIdMode;
        };
        const syncIdentityUI = () => {
          document.querySelectorAll('[data-bk-id-mode]').forEach((b) => {
            b.className = `adm-btn adm-btn-sm ${b.dataset.bkIdMode === selectedIdMode ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
          });
          if (customInp) customInp.style.display = selectedIdMode === 'custom' ? 'block' : 'none';
          if (senderBadge) senderBadge.textContent = `سيظهر الرد باسم: ${resolveSenderName()}`;
        };
        syncIdentityUI();
        document.querySelectorAll('[data-bk-id-mode]').forEach((b) => b.addEventListener('click', () => {
          selectedIdMode = b.dataset.bkIdMode;
          sessionStorage.setItem('ee_adm_bk_id_mode', selectedIdMode);
          syncIdentityUI();
          if (selectedIdMode === 'custom') customInp?.focus();
        }));
        customInp?.addEventListener('input', () => {
          sessionStorage.setItem('ee_adm_bk_custom_name', customInp.value);
          syncIdentityUI();
        });
        let editingMsgId = null;
        let chatCustAvatar = item.customerAvatarUrl || '';
        const msgAvatar = (role, name) => {
          const isBrandSender = /EIGHTY\s*EIGHT|العمليات|الكونسيرج/i.test(String(name || ''));
          const isEmblem = role === 'staff' || role === 'driver';
          const src = role === 'staff'
            ? (isBrandSender ? '/assets/logo-square-512.png?v=20261203-v11' : '/assets/avatar-admin.png?v=20261203-v11')
            : role === 'driver'
              ? '/assets/avatar-driver.png?v=20261203-v11'
              : (chatCustAvatar || '/assets/avatar-customer.png?v=20261203-v11');
          if (isEmblem) {
            return `<img src="${esc(src)}" alt="${esc(name)}" title="${esc(name)}" style="width:32px;height:32px;object-fit:contain;background:transparent;flex:0 0 32px;">`;
          }
          return `<img src="${esc(src)}" alt="${esc(name)}" title="${esc(name)}" onerror="this.src='/assets/avatar-customer.png?v=20261203-v11'" style="width:30px;height:30px;border-radius:50%;object-fit:cover;border:1px solid rgba(238,188,69,.55);background:#050506;flex:0 0 30px;">`;
        };
        const renderAdmChatFeed = (msgs) => {
          const feed = document.getElementById('admBookChatFeed');
          if (!feed) return;
          feed.innerHTML = msgs.length ? msgs.map((m) => {
            const isStaff = m.sender_role === 'staff';
            const isDriver = m.sender_role === 'driver';
            const isSys = m.sender_role === 'system';
            if (isSys) return `<div style="text-align:center;font-size:11px;color:var(--muted);padding:3px 0;">${esc(m.message)}</div>`;
            const isSelf = isStaff; // Admin viewing: own/staff messages on LEFT (justify-self:end in RTL), others on RIGHT (justify-self:start)
            const isEditing = editingMsgId === m.id;
            const roleColor = isStaff ? '#eebc45' : (isDriver ? '#38bdf8' : '#34d399');
            const bg = isSelf ? 'rgba(238,188,69,.12)' : '#121318';
            const border = isSelf ? 'rgba(238,188,69,.32)' : (isDriver ? 'rgba(56,189,248,.28)' : 'var(--border-soft)');
            return `
              <div style="justify-self:${isSelf ? 'end' : 'start'};max-width:86%;display:flex;align-items:flex-end;gap:8px;flex-direction:${isSelf ? 'row-reverse' : 'row'};">
                ${msgAvatar(m.sender_role, m.sender_name)}
                <div style="padding:8px 11px;border-radius:6px;background:${bg};border:1px solid ${border};min-width:140px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:3px;">
                    <span style="font-size:10.5px;color:${roleColor};font-weight:700;">${esc(m.sender_name)}</span>
                    <span style="display:inline-flex;gap:6px;align-items:center;">
                      <button type="button" data-bk-msg-edit="${esc(m.id)}" style="background:none;border:0;color:var(--muted);cursor:pointer;font-size:10.5px;padding:0;">تعديل</button>
                      <button type="button" data-bk-msg-del="${esc(m.id)}" style="background:none;border:0;color:#ef4444;cursor:pointer;font-size:13px;line-height:1;padding:0 2px;" title="حذف الرسالة">×</button>
                    </span>
                  </div>
                  ${isEditing ? `
                    <div style="display:grid;gap:6px;margin-top:4px;">
                      <input type="text" class="adm-input" data-bk-edit-inp="${esc(m.id)}" value="${esc(m.message)}" style="height:32px;font-size:12px;">
                      <div style="display:flex;gap:6px;justify-content:flex-end;">
                        <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-bk-edit-save="${esc(m.id)}" style="padding:3px 10px;font-size:11px;">حفظ</button>
                        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-bk-edit-cancel style="padding:3px 10px;font-size:11px;">إلغاء</button>
                      </div>
                    </div>
                  ` : `<div style="font-size:12.5px;color:#fff;white-space:pre-wrap;line-height:1.5;">${esc(m.message)}</div>`}
                </div>
              </div>
            `;
          }).join('') : '<div style="font-size:12px;color:var(--muted);text-align:center;padding:12px;">لا توجد رسائل على هذا الحجز بعد.</div>';
          feed.scrollTop = feed.scrollHeight;
        };
        let cachedAdmMsgs = [];
        const loadAdmBkChat = async () => {
          try {
            const mr = await fetch(`/api/booking-requests/${encodeURIComponent(item.id)}/messages`, { cache: 'no-store' }).then((r) => r.json());
            if (mr.customerAvatarUrl) chatCustAvatar = mr.customerAvatarUrl;
            cachedAdmMsgs = mr.messages || [];
            renderAdmChatFeed(cachedAdmMsgs);
          } catch {}
        };
        loadAdmBkChat();
        const feedEl = document.getElementById('admBookChatFeed');
        feedEl?.addEventListener('click', async (e) => {
          const delBtn = e.target.closest('[data-bk-msg-del]');
          if (delBtn) {
            const msgId = delBtn.dataset.bkMsgDel;
            if (!(await window.AdmUI.confirm({ title: 'حذف الرسالة', message: 'ستختفي الرسالة من محادثة العميل أيضاً.', confirmText: 'حذف', cancelText: 'إلغاء', danger: true }))) return;
            try {
              await api(`/api/booking-requests/${encodeURIComponent(item.id)}/messages/${encodeURIComponent(msgId)}`, { method: 'DELETE' });
              cachedAdmMsgs = cachedAdmMsgs.filter((m) => m.id !== msgId);
              renderAdmChatFeed(cachedAdmMsgs);
              showToast('تم حذف الرسالة');
            } catch (err) {
              showToast(err.message || 'تعذر حذف الرسالة', 'danger');
            }
            return;
          }
          const editBtn = e.target.closest('[data-bk-msg-edit]');
          if (editBtn) {
            editingMsgId = editBtn.dataset.bkMsgEdit;
            renderAdmChatFeed(cachedAdmMsgs);
            const einp = feedEl.querySelector(`[data-bk-edit-inp="${editingMsgId}"]`);
            einp?.focus();
            return;
          }
          if (e.target.closest('[data-bk-edit-cancel]')) {
            editingMsgId = null;
            renderAdmChatFeed(cachedAdmMsgs);
            return;
          }
          const saveBtn = e.target.closest('[data-bk-edit-save]');
          if (saveBtn) {
            const msgId = saveBtn.dataset.bkEditSave;
            const einp = feedEl.querySelector(`[data-bk-edit-inp="${msgId}"]`);
            const nextTxt = einp?.value?.trim();
            if (!nextTxt) return;
            try {
              await api(`/api/booking-requests/${encodeURIComponent(item.id)}/messages/${encodeURIComponent(msgId)}`, {
                method: 'PATCH',
                body: JSON.stringify({ message: nextTxt })
              });
              editingMsgId = null;
              await loadAdmBkChat();
              showToast('تم تعديل الرسالة');
            } catch (err) {
              showToast(err.message || 'تعذر تعديل الرسالة', 'danger');
            }
          }
        });
        const sendBkChat = async () => {
          const inp = document.getElementById('admBookChatInp');
          const msg = inp?.value?.trim();
          if (!msg) return;
          const senderName = resolveSenderName();
          inp.value = '';
          try {
            await api(`/api/booking-requests/${encodeURIComponent(item.id)}/messages`, {
              method: 'POST',
              body: JSON.stringify({ message: msg, senderName })
            });
            await loadAdmBkChat();
          } catch (err) {
            showToast(err.message || 'تعذر إرسال الرسالة', 'danger');
          }
        };
        document.getElementById('admBookChatSend')?.addEventListener('click', sendBkChat);
        document.getElementById('admBookChatInp')?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); sendBkChat(); }
        });
      }

      // The chosen driver's cars, shown as plates so the dispatcher sees which car is coming.
      const drawBkDriverCars = () => {
        const d = state.drivers.find((x) => x.id === document.getElementById('bkDriver')?.value);
        const box = document.getElementById('bkDriverCars');
        if (!box) return;
        box.innerHTML = d && (d.cars || []).length ? d.cars.map((c) => `<span class="fu-drvcar"><small>${esc(c.name || '')}</small>${EEPlate.show(c.plate, { size: 'sm', empty: false })}</span>`).join('') : '';
      };
      document.getElementById('bkDriver')?.addEventListener('change', drawBkDriverCars);
      drawBkDriverCars();

      document.getElementById('bookingEditForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const carSel = document.getElementById('bkCar');
        const selOpt = carSel.options[carSel.selectedIndex];
        const payload = {
          carName: carSel.value,
          carId: selOpt?.dataset?.id || '',
          driverId: document.getElementById('bkDriver').value,
          serviceType: document.getElementById('bkService').value,
          priceUsd: Number(document.getElementById('bkPrice').value) || 0,
          durationDays: Number(document.getElementById('bkDurationDays')?.value || 1) || 1,
          pickupDate: document.getElementById('bkDate').value,
          pickupTime: document.getElementById('bkTime').value,
          pickupLocation: document.getElementById('bkPickup').value,
          dropoffLocation: document.getElementById('bkDropoff').value,
          status: document.getElementById('editBookStatus').value,
          staffNotes: document.getElementById('editBookNotes').value
        };
        if (isEdit) {
          payload.driverStatus = document.getElementById('bkDriverStatus').value;
          payload.airportTier = document.getElementById('bkTier')?.value || 'comfort';
          payload.customerName = document.getElementById('bkCustName')?.value || '';
          payload.customerPhone = document.getElementById('bkCustPhone')?.value || '';
          payload.customerEmail = document.getElementById('bkCustEmail')?.value || '';
          payload.flightTicket = document.getElementById('bkFlt')?.value || '';
          payload.passengers = Number(document.getElementById('bkPax')?.value || 1);
          payload.luggage = Number(document.getElementById('bkLug')?.value || 0);
          payload.customerNotes = document.getElementById('bkCustNotes')?.value || '';
          payload.extraCars = String(document.getElementById('bkExtraCars')?.value || '').split(',').map((s) => s.trim()).filter(Boolean);
          await api(`/api/admin/bookings/${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          showToast('تم تحديث الحجز وبيانات التشغيل بنجاح');
        } else {
          payload.name = document.getElementById('bkName').value;
          payload.phone = document.getElementById('bkPhone').value;
          await api('/api/admin/bookings', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          showToast('تم إنشاء الحجز اليدوي بنجاح');
        }
        closeModal();
        renderBookings();
      });

      document.getElementById('deleteBookBtn')?.addEventListener('click', async () => {
        const ok = await window.AdmUI.confirm({
          title: 'حذف الحجز نهائياً',
          message: 'سيتم حذف طلب الحجز وبياناته بالكامل ولا يمكن التراجع عن ذلك.',
          confirmText: 'حذف نهائي',
          cancelText: 'إلغاء',
          danger: true
        });
        if (!ok) return;
        await api(`/api/admin/bookings/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        closeModal();
        showToast('تم حذف الحجز', 'warning');
        renderBookings();
      });
    }

    async function openPackagesManager() {
      const pRes = await api('/api/admin/booking-packages').catch(() => ({ packages: [] }));
      let pkgs = Array.isArray(pRes.packages) ? JSON.parse(JSON.stringify(pRes.packages)) : [];

      const renderPkgModal = () => {
        openModal('إدارة باقات الحجز (تظهر في صفحة /booking)', `
          <div style="display:grid;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <small style="color:var(--muted);">أضف، عدّل، رتّب أو أخفِ أي باقة لتظهر مباشرة للعملاء في صفحة الحجز.</small>
              <button type="button" id="pkgAddBtn" class="adm-btn adm-btn-primary adm-btn-sm">+ إضافة باقة جديدة</button>
            </div>
            <div id="pkgCardsWrap" style="display:grid;gap:12px;max-height:60vh;overflow-y:auto;padding-inline-end:4px;">
              ${pkgs.map((pk, idx) => `
                <div class="adm-card" style="padding:14px;border:1px solid var(--border-soft);display:grid;gap:10px;" data-pkg-idx="${idx}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong style="color:var(--gold);">#${idx + 1} · ${esc(pk.title || 'باقة جديدة')}</strong>
                    <div style="display:flex;gap:6px;align-items:center;">
                      <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
                        <input type="checkbox" data-pkg-f="active" ${pk.active !== false ? 'checked' : ''} style="accent-color:#eebc45;"> مفعّلة
                      </label>
                      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pkg-up="${idx}">↑</button>
                      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pkg-dn="${idx}">↓</button>
                      <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-pkg-del="${idx}">حذف</button>
                    </div>
                  </div>
                  <div class="adm-form-grid">
                    <div class="adm-field" style="margin:0;"><label>عنوان الباقة</label><input class="adm-input" data-pkg-f="title" value="${esc(pk.title || '')}"></div>
                    <div class="adm-field" style="margin:0;"><label>الشارة (Badge)</label><input class="adm-input" data-pkg-f="badge" value="${esc(pk.badge || '')}" placeholder="مثال: الأكثر طلباً"></div>
                    <div class="adm-field" style="margin:0;"><label>نوع الخدمة</label>
                      <select class="adm-select" data-native-select data-pkg-f="service">
                        <option value="both" ${pk.service === 'both' ? 'selected' : ''}>باقة كاملة (سيارة + خدمة المطار)</option>
                        <option value="car" ${pk.service === 'car' ? 'selected' : ''}>سيارة بسائق خاص VIP</option>
                        <option value="reception" ${pk.service === 'reception' ? 'selected' : ''}>استقبال المطار فقط</option>
                        <option value="farewell" ${pk.service === 'farewell' ? 'selected' : ''}>توديع المطار فقط</option>
                      </select>
                    </div>
                    <div class="adm-field" style="margin:0;"><label>فئة المطار</label>
                      <select class="adm-select" data-native-select data-pkg-f="airportTier">
                        <option value="comfort" ${pk.airportTier !== 'vip' ? 'selected' : ''}>الاستقبال القياسي</option>
                        <option value="vip" ${pk.airportTier === 'vip' ? 'selected' : ''}>مميزة VIP</option>
                      </select>
                    </div>
                    <div class="adm-field" style="margin:0;"><label>سيارة افتراضية (اختياري)</label>
                      <select class="adm-select" data-native-select data-pkg-f="defaultCar">
                        <option value="">— حسب اختيار العميل —</option>
                        ${state.fleet.map((c) => `<option value="${esc(c.name)}" ${pk.defaultCar === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                      </select>
                    </div>
                    <div class="adm-field" style="margin:0;"><label>سعر الباقة التقديري ($ اختياري)</label><input type="number" min="0" class="adm-input" data-pkg-f="priceUsd" value="${Number(pk.priceUsd || 0)}"></div>
                  </div>
                  <div class="adm-field" style="margin:0;"><label>الوصف</label><textarea class="adm-textarea" rows="2" data-pkg-f="description">${esc(pk.description || '')}</textarea></div>
                  <div class="adm-field" style="margin:0;"><label>المميزات (ميزة في كل سطر)</label><textarea class="adm-textarea" rows="3" data-pkg-f="features">${esc((pk.features || []).join('\n'))}</textarea></div>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" id="pkgSaveAllBtn" class="adm-btn adm-btn-primary">حفظ جميع الباقات</button>
            </div>
          </div>
        `);

        const syncFromDom = () => {
          document.querySelectorAll('[data-pkg-idx]').forEach((card) => {
            const i = Number(card.dataset.pkgIdx);
            const pk = pkgs[i];
            if (!pk) return;
            pk.title = card.querySelector('[data-pkg-f="title"]')?.value || '';
            pk.badge = card.querySelector('[data-pkg-f="badge"]')?.value || '';
            pk.service = card.querySelector('[data-pkg-f="service"]')?.value || 'both';
            pk.airportTier = card.querySelector('[data-pkg-f="airportTier"]')?.value || 'comfort';
            pk.defaultCar = card.querySelector('[data-pkg-f="defaultCar"]')?.value || '';
            pk.priceUsd = Number(card.querySelector('[data-pkg-f="priceUsd"]')?.value || 0);
            pk.description = card.querySelector('[data-pkg-f="description"]')?.value || '';
            pk.features = String(card.querySelector('[data-pkg-f="features"]')?.value || '').split('\n').map((s) => s.trim()).filter(Boolean);
            pk.active = Boolean(card.querySelector('[data-pkg-f="active"]')?.checked);
          });
        };

        document.getElementById('pkgAddBtn')?.addEventListener('click', () => {
          syncFromDom();
          pkgs.push({
            id: 'pkg_' + Date.now().toString(36),
            title: 'باقة VIP جديدة',
            badge: 'جديد',
            description: 'وصف الباقة ومميزاتها...',
            service: 'both',
            airportTier: 'comfort',
            defaultCar: '',
            priceUsd: 0,
            features: ['سيارة فاخرة بسائق خاص', 'استقبال وتنسيق فوري'],
            active: true
          });
          renderPkgModal();
        });
        document.querySelectorAll('[data-pkg-up]').forEach((b) => b.addEventListener('click', () => {
          syncFromDom();
          const i = Number(b.dataset.pkgUp);
          if (i > 0) { [pkgs[i - 1], pkgs[i]] = [pkgs[i], pkgs[i - 1]]; renderPkgModal(); }
        }));
        document.querySelectorAll('[data-pkg-dn]').forEach((b) => b.addEventListener('click', () => {
          syncFromDom();
          const i = Number(b.dataset.pkgDn);
          if (i < pkgs.length - 1) { [pkgs[i + 1], pkgs[i]] = [pkgs[i], pkgs[i + 1]]; renderPkgModal(); }
        }));
        document.querySelectorAll('[data-pkg-del]').forEach((b) => b.addEventListener('click', () => {
          syncFromDom();
          pkgs.splice(Number(b.dataset.pkgDel), 1);
          renderPkgModal();
        }));
        document.getElementById('pkgSaveAllBtn')?.addEventListener('click', async () => {
          syncFromDom();
          await api('/api/admin/booking-packages', {
            method: 'PUT',
            body: JSON.stringify({ packages: pkgs })
          });
          closeModal();
          showToast('تم حفظ باقات الحجز بنجاح');
        });
      };
      renderPkgModal();
    }

    document.getElementById('managePackagesBtn')?.addEventListener('click', openPackagesManager);

    document.getElementById('addBookingBtn')?.addEventListener('click', () => openBookingModal());

    document.querySelectorAll('[data-bk-qst]').forEach((qb) => qb.addEventListener('click', () => {
      document.querySelectorAll('[data-bk-qst]').forEach((b) => {
        b.className = `adm-btn adm-btn-sm ${b === qb ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
      });
      const v = qb.dataset.bkQst;
      ui.pill = v;
      if (v === 'unassigned') {
        filterEl.value = 'all';
        driverFilterEl.value = 'unassigned';
      } else {
        filterEl.value = v;
        driverFilterEl.value = 'all';
      }
      draw();
    }));

    function draw() {
      const q = searchEl.value.trim().toLowerCase();
      const stFilter = filterEl.value;
      const drvFilter = driverFilterEl.value;
      ui.q = searchEl.value;
      ui.st = stFilter;
      ui.drv = drvFilter;
      const rows = state.bookings.filter((b) => {
        if (stFilter !== 'all' && b.status !== stFilter) return false;
        if (drvFilter === 'unassigned' && (b.driverId || b.status === 'cancelled')) return false;
        if (drvFilter !== 'all' && drvFilter !== 'unassigned' && b.driverId !== drvFilter) return false;
        if (!q) return true;
        const text = `${b.id || ''} ${b.details?.name || ''} ${b.details?.phone || ''} ${b.details?.email || ''} ${b.carName || ''} ${b.driverName || ''} ${b.details?.details || ''}`.toLowerCase();
        return text.includes(q);
      });
      visibleRows = rows;
      ui.pill = drvFilter === 'unassigned' && stFilter === 'all' ? 'unassigned' : (drvFilter === 'all' ? stFilter : '');
      document.querySelectorAll('[data-bk-qst]').forEach((b) => {
        b.className = `adm-btn adm-btn-sm ${b.dataset.bkQst === ui.pill ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
      });

      tbody.innerHTML = rows.length ? rows.map((b) => {
        const carObj = carsByName.get(b.carName);
        const daysCount = Number(b.details?.durationDays) || 1;
        const daysDone = Array.isArray(b.details?.days) ? b.details.days.filter((d) => d.status === 'completed').length : 0;
        const custInitial = esc(String(b.details?.name || 'ع').trim().charAt(0) || 'ع');
        const srvLabel = b.serviceType === 'both' ? 'باقة كاملة (سيارة + مطار)' : (b.serviceType === 'comfort' || b.serviceType === 'reception') ? 'خدمة المطار' : b.serviceType === 'farewell' ? 'توديع المطار' : 'سيارة بسائق';
        return `
          <tr>
            <td>
              <div style="display:flex;align-items:center;gap:9px;">
                <img src="${esc(b.customerAvatarUrl || '/assets/avatar-customer.png?v=20261203-v7')}" alt="" onerror="this.src='/assets/avatar-customer.png?v=20261203-v7'" style="width:32px;height:32px;border-radius:50%;object-fit:cover;border:1px solid rgba(238,188,69,.45);background:#050506;flex:0 0 32px;">
                <div>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <strong>${esc(b.details?.name || 'عميل')}</strong>
                    <span dir="ltr" style="font-size:10.5px;padding:1px 6px;border-radius:3px;background:rgba(255,255,255,.06);color:var(--gold);">#${esc(String(b.id).slice(0, 8))}</span>
                  </div>
                  <div dir="ltr" style="font-size:11.5px;color:var(--muted);margin-top:2px;">${esc(b.details?.phone || '—')}</div>
                </div>
              </div>
            </td>
            <td>
              <div class="adm-car-mini">
                ${carObj?.image ? `<img src="${esc(carObj.image)}" alt="">` : ''}
                <div>
                  <strong style="font-size:13px;">${esc(b.carName || 'غير محددة')}</strong>
                  <div style="font-size:11.5px;color:var(--muted);">${esc(srvLabel)} · <span style="color:var(--gold);">${daysCount} ${daysCount > 1 ? 'أيام' : 'يوم'}</span>${daysDone ? ` (${daysDone} منتهي)` : ''}</div>
                </div>
              </div>
            </td>
            <td>
              <div style="font-size:12.5px;font-weight:700;" dir="ltr">${esc(b.pickupDate || fmtDate(b.createdAt))}${b.pickupTime ? ` · ${esc(b.pickupTime)}` : ''}</div>
              ${(b.pickupLocation || b.dropoffLocation) ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${esc(b.pickupLocation || '—')} ← ${esc(b.dropoffLocation || '—')}</div>` : ''}
            </td>
            <td>
              <div style="font-size:12.5px;"><strong>${esc(b.driverName || 'لم يُعيّن بعد')}</strong></div>
              <div style="margin-top:4px;">${driverTaskBadge(b.driverStatus)}</div>
            </td>
            <td>
              <div style="font-weight:800;color:var(--gold);margin-bottom:4px;font-size:13.5px;">${b.priceUsd ? `$${esc(b.priceUsd)}` : 'حسب العرض'}</div>
              ${statusBadge(b.status)}
            </td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-view-booking="${esc(b.id)}">تحكم كامل</button>
                ${canManage ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pick-status="${esc(b.id)}">الحالة</button>` : ''}
                ${canManage && state.drivers.length ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pick-driver="${esc(b.id)}">السائق</button>` : ''}
                ${b.details?.phone ? `<a class="adm-btn adm-btn-ghost adm-btn-sm" href="https://wa.me/${esc(String(b.details.phone).replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب</a>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('') : '<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:24px;">لا توجد نتائج مطابقة.</td></tr>';

      tbody.querySelectorAll('[data-view-booking]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = state.bookings.find((x) => x.id === btn.dataset.viewBooking);
          if (item) openBookingModal(item);
        });
      });

      tbody.querySelectorAll('[data-pick-status]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const item = state.bookings.find((x) => x.id === btn.dataset.pickStatus);
          if (!item) return;
          const next = await window.AdmUI.choice({
            title: `تحديث حالة الحجز`,
            subtitle: `${item.details?.name || 'العميل'} — ${item.carName || ''}`,
            selected: item.status,
            options: [
              { value: 'pending', label: 'قيد المراجعة', sub: 'بانتظار مراجعة الفريق', badge: 'معلق' },
              { value: 'contacted', label: 'تم التواصل', sub: 'تم التحدث مع العميل', badge: 'متابعة' },
              { value: 'confirmed', label: 'مؤكد للتنفيذ', sub: 'الحجز جاهز ومثبت', badge: 'مؤكد' },
              { value: 'completed', label: 'مكتمل', sub: 'تم تنفيذ الخدمة بالكامل', badge: 'مكتمل' },
              { value: 'cancelled', label: 'ملغى', sub: 'إلغاء طلب الحجز', badge: 'ملغى' }
            ]
          });
          if (!next || next === item.status) return;
          await api(`/api/admin/bookings/${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: next })
          });
          showToast('تم تغيير حالة الحجز');
          renderBookings();
        });
      });

      tbody.querySelectorAll('[data-pick-driver]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const item = state.bookings.find((x) => x.id === btn.dataset.pickDriver);
          if (!item) return;
          const opts = [
            { value: '', label: 'إلغاء تعيين السائق', sub: 'جعل الحجز بدون سائق' },
            ...state.drivers.map((d) => ({
              value: d.id,
              label: d.name,
              sub: `${d.phone || 'بدون جوال'} · مهام نشطة: ${d.activeTasks}`,
              badge: d.driverRankLabel
            }))
          ];
          const chosen = await window.AdmUI.choice({
            title: 'تعيين سائق للحجز',
            subtitle: `العميل: ${item.details?.name || ''} · ${item.carName || 'سيارة'}`,
            selected: item.driverId || '',
            options: opts
          });
          if (chosen === null) return;
          await api(`/api/admin/bookings/${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ driverId: chosen })
          });
          showToast('تم تحديث السائق المسؤول عن الرحلة');
          renderBookings();
        });
      });
    }

    searchEl.addEventListener('input', draw);
    filterEl.addEventListener('change', draw);
    driverFilterEl.addEventListener('change', draw);
    document.getElementById('exportBookingsCsv').addEventListener('click', () => {
      // Export exactly what the admin is looking at (current search + filters).
      const source = visibleRows.length || searchEl.value.trim() || filterEl.value !== 'all' || driverFilterEl.value !== 'all' ? visibleRows : state.bookings;
      if (!source.length) { showToast('\u0644\u0627 \u062A\u0648\u062C\u062F \u062D\u062C\u0648\u0632\u0627\u062A \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u062A\u0635\u062F\u064A\u0631.', 'warning'); return; }
      const headers = ['ID', 'Name', 'Phone', 'Email', 'Car', 'Driver', 'Date', 'Time', 'PriceUSD', 'Status', 'CreatedAt', 'Notes'];
      const lines = [headers.join(',')].concat(source.map((b) => [
        b.id, b.details?.name, b.details?.phone, b.details?.email, b.carName, b.driverName,
        b.pickupDate, b.pickupTime, Number(b.priceUsd) || 0, STATUS_LABELS[b.status] || b.status, b.createdAt, b.staffNotes
      ].map(csvCell).join(',')));
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `eightyeight-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      showToast(`\u062A\u0645 \u062A\u0635\u062F\u064A\u0631 ${source.length} \u062D\u062C\u0632`);
    });
    draw();
    if (keepScroll !== null) requestAnimationFrame(() => window.scrollTo({ top: keepScroll }));
    document.dispatchEvent(new CustomEvent('ee:bookings'));
  }

  async function renderFleet() {
    const data = await api('/api/admin/fleet');
    state.fleet = data.cars || [];
    const canEdit = hasPerm('fleet.edit');
    let activeCat = 'all';

    const totalCars = state.fleet.length;
    const visibleCars = state.fleet.filter((c) => !c.hidden).length;
    const featuredCars = state.fleet.filter((c) => c.featured).length;
    const hiddenCars = totalCars - visibleCars;
    const totalUnits = state.fleet.reduce((n, c) => n + (c.units || []).length, 0);
    const freeUnits = state.fleet.reduce((n, c) => n + (c.units || []).filter((u) => u.status === 'available').length, 0);
    const UNIT_ST = { available: 'متاحة', in_service: 'في الخدمة', maintenance: 'في الصيانة', out: 'خارج الخدمة' };

    const CAT_NAMES = {
      all: 'الكل',
      vip: 'فخامة VIP',
      van: 'فان عائلي',
      suv: 'دفع رباعي SUV',
      sedan: 'سيدان عملية',
      sourced: 'مستأجرة من موردين'
    };

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">إجمالي السيارات</div><div class="kpi-val">${esc(totalCars)}</div><div class="kpi-sub">${esc(totalUnits)} وحدة فعلية · ${esc(freeUnits)} متاحة</div></div>
        <div class="kpi-card"><div class="kpi-label">ظاهرة للعملاء</div><div class="kpi-val">${esc(visibleCars)}</div><div class="kpi-sub">متاحة للحجز المباشر</div></div>
        <div class="kpi-card"><div class="kpi-label">سيارات مميزة</div><div class="kpi-val">${esc(featuredCars)}</div><div class="kpi-sub">تظهر في الرئيسية أولاً</div></div>
        <div class="kpi-card"><div class="kpi-label">مخفية مؤقتاً</div><div class="kpi-val">${esc(hiddenCars)}</div><div class="kpi-sub">غير ظاهرة بالواجهة العامة</div></div>
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>إدارة الأسطول وصالة العرض (${totalCars})</h2>
          <div class="adm-toolbar">
            <input type="search" id="fleetSearch" class="adm-input" placeholder="ابحث بالاسم أو الموديل..." style="width:230px;">
            ${canEdit ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="fleetBulkBtn">تخصيص أكثر من سيارة (0)</button>' : ''}
            ${canEdit ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="fleetPriceMatrixBtn">جدول تسعير السيارات</button>' : ''}
            ${canEdit ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addCarBtn">+ إضافة سيارة جديدة</button>' : ''}
          </div>
        </div>
        <div class="adm-cat-pills" id="fleetCatPills">
          ${Object.entries(CAT_NAMES).map(([id, lbl]) => `
            <button type="button" class="adm-cat-pill ${id === 'all' ? 'active' : ''}" data-cat="${esc(id)}">${esc(lbl)}</button>
          `).join('')}
        </div>
      </div>

      <div id="fleetGrid" class="adm-fleet-grid"></div>
    `;

    const gridEl = document.getElementById('fleetGrid');
    const searchEl = document.getElementById('fleetSearch');
    const pillsEl = document.getElementById('fleetCatPills');

    // Every physical copy of a model: plate, colour, year, status, VIN, mileage, documents, notes, and who drives it.
    function openUnitsModal(car) {
      if (!car) return;
      const list = (car.units || []).map((u) => ({ ...u }));
      const drvOf = (u) => u.drivers || [];
      openModal(`وحدات: ${car.name}`, `
        <div class="fu-wrap">
          <div class="fu-top">
            <span class="fu-count" id="fuCount"></span>
            ${canEdit ? `<span class="fu-add"><input type="number" id="fuN" min="1" max="50" value="1" class="adm-input" aria-label="عدد الوحدات المضافة"><button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="fuAdd">+ إضافة وحدات</button></span>` : ''}
          </div>
          <div id="fuList" class="fu-list"></div>
          ${canEdit ? '<button type="button" class="adm-btn adm-btn-primary" id="fuSave" style="width:100%;margin-top:12px;">حفظ الوحدات</button>' : ''}
        </div>
      `);
      const box = document.getElementById('fuList');
      const dis = canEdit ? '' : 'disabled';
      const countText = () => `${list.length} وحدة · ${list.filter((u) => u.status === 'available').length} متاحة`;
      function draw() {
        document.getElementById('fuCount').textContent = countText();
        box.innerHTML = list.length ? list.map((u, i) => `
          <div class="fu-unit st-${esc(u.status)}" data-ui="${i}">
            <div class="fu-unit-head">
              <span class="fu-id"><small>#${i + 1}</small>${EEPlate.show(u.plate, { size: 'sm' })}</span>
              <select class="adm-select" data-uf="status" ${dis}>${Object.entries(UNIT_ST).map(([k, v]) => `<option value="${k}" ${u.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
              ${drvOf(u).length ? `<span class="fu-drv">السائقون: ${drvOf(u).map((d) => esc(d.name)).join('، ')}</span>` : '<span class="fu-drv is-none">ما أحد مسنده له</span>'}
              ${canEdit ? '<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-ud aria-label="حذف الوحدة">✕</button>' : ''}
            </div>
            <div class="adm-form-grid">
              <div class="adm-field fu-plate-field"><label>رقم اللوحة (يعرّف الوحدة)</label>${EEPlate.field(u.plate, 'data-uf="plate"', { disabled: !canEdit })}</div>
              <div class="adm-field"><label>اللون</label><input class="adm-input" data-uf="color" maxlength="30" value="${esc(u.color)}" ${dis}></div>
              <div class="adm-field"><label>سنة الصنع</label><input class="adm-input" data-uf="year" dir="ltr" inputmode="numeric" maxlength="4" value="${esc(u.year)}" ${dis}></div>
              <div class="adm-field"><label>رقم الشاسيه (VIN)</label><input class="adm-input" data-uf="vin" dir="ltr" maxlength="32" value="${esc(u.vin)}" ${dis}></div>
              <div class="adm-field"><label>العداد (كم)</label><input class="adm-input" data-uf="mileageKm" type="number" min="0" value="${esc(u.mileageKm || 0)}" ${dis}></div>
              <div class="adm-field"><label>انتهاء التأمين / الرخصة</label><input class="adm-input" data-uf="insuranceUntil" type="date" value="${esc(u.insuranceUntil)}" ${dis}></div>
              <div class="adm-field"><label>موعد الصيانة القادم</label><input class="adm-input" data-uf="serviceDue" type="date" value="${esc(u.serviceDue)}" ${dis}></div>
              <div class="adm-field"><label>ملاحظات</label><input class="adm-input" data-uf="notes" maxlength="300" value="${esc(u.notes)}" ${dis}></div>
            </div>
          </div>`).join('') : '<div class="mem-note">ما في وحدات. اضغط «إضافة وحدات» وحدد العدد.</div>';
      }
      draw();
      box.addEventListener('input', (e) => {
        const row = e.target.closest('[data-ui]');
        if (!row || !e.target.dataset.uf) return;
        const u = list[Number(row.dataset.ui)];
        u[e.target.dataset.uf] = e.target.type === 'number' ? Number(e.target.value) || 0 : e.target.value;
        if (e.target.dataset.uf === 'status') { row.className = `fu-unit st-${u.status}`; document.getElementById('fuCount').textContent = countText(); }
      });
      box.addEventListener('click', async (e) => {
        const d = e.target.closest('[data-ud]');
        if (!d) return;
        const i = Number(d.closest('[data-ui]').dataset.ui);
        const u = list[i];
        if (drvOf(u).length || u.plate) {
          const ok = await window.AdmUI.confirm({ title: 'حذف وحدة', message: `${u.plate ? `اللوحة ${u.plate}. ` : ''}${drvOf(u).length ? 'الوحدة مسندة لسائقين. ' : ''}تأكيد الحذف؟`, confirmText: 'حذف', cancelText: 'إلغاء', danger: true });
          if (!ok) return;
        }
        list.splice(i, 1);
        draw();
      });
      document.getElementById('fuAdd')?.addEventListener('click', () => {
        const n = Math.max(1, Math.min(50, Number(document.getElementById('fuN').value) || 1));
        for (let k = 0; k < n; k++) list.push({ id: '', plate: '', color: '', year: String(car.year || '').replace(/\D/g, '').slice(0, 4), status: 'available', vin: '', mileageKm: 0, insuranceUntil: '', serviceDue: '', notes: '', drivers: [] });
        draw();
        box.lastElementChild?.querySelector('[data-eep-l]')?.focus();
      });
      document.getElementById('fuSave')?.addEventListener('click', async () => {
        try {
          await api(`/api/admin/fleet/${encodeURIComponent(car.id)}`, { method: 'PUT', body: JSON.stringify({ units: list.map(({ drivers, ...u }) => u) }) });
          closeModal();
          showToast('تم حفظ وحدات السيارة');
          renderFleet();
        } catch (err) { showToast(err.message, 'danger'); }
      });
    }

    function openCarModal(car = null) {
      const isEdit = Boolean(car);
      const curCat = String(car?.category || 'suv').toLowerCase();
      const slots = car?.gallerySlots || {};
      const slotDefs = [
        { key: 'main', label: 'الصورة الرئيسية (الخارجية)', url: car?.image || '/assets/fleet/toyota-fortuner-2025.jpg' },
        { key: 'angle', label: 'زاوية 3/4 جانبية', url: slots.angle || '' },
        { key: 'rear', label: 'الإطلالة الخلفية', url: slots.rear || '' },
        { key: 'interior', label: 'المقصورة الداخلية VIP', url: slots.interior || '' }
      ];
      openModal(isEdit ? `تخصيص السيارة: ${car.name}` : 'إضافة سيارة جديدة للأسطول', `
        <form id="carForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>اسم السيارة</label><input id="cName" class="adm-input" value="${esc(car?.name || '')}" required></div>
            <div class="adm-field">
              <label>الفئة</label>
              <select id="cCat" class="adm-select">
                <option value="vip" ${curCat === 'vip' ? 'selected' : ''}>فخامة VIP</option>
                <option value="van" ${curCat === 'van' ? 'selected' : ''}>فان عائلي VIP</option>
                <option value="suv" ${curCat === 'suv' ? 'selected' : ''}>دفع رباعي SUV</option>
                <option value="sedan" ${curCat === 'sedan' ? 'selected' : ''}>سيدان عملية</option>
              </select>
            </div>
            <div class="adm-field"><label>الموديل / السنة</label><input id="cYear" class="adm-input" value="${esc(car?.year || '2025')}"></div>
            <div class="adm-field"><label>السعر اليومي (USD)</label><input id="cRate" type="number" min="0" step="5" class="adm-input" value="${esc(car?.dailyRateUsd ?? 0)}"></div>
            <div class="adm-field"><label>وسم السعر المخصص (اختياري)</label><input id="cPriceLbl" class="adm-input" placeholder="مثال: تسعير مخصص VIP" value="${esc(car?.priceLabel || '')}"></div>
            <div class="adm-field"><label>الشارة المميزة (Badge)</label><input id="cBadge" class="adm-input" placeholder="مثال: أيقونة الفخامة" value="${esc(car?.badge || '')}"></div>
            <div class="adm-field"><label>عدد الركاب</label><input id="cSeats" type="number" min="1" max="20" class="adm-input" value="${esc(car?.seats ?? 4)}"></div>
            <div class="adm-field"><label>عدد الحقائب</label><input id="cLug" type="number" min="0" max="20" class="adm-input" value="${esc(car?.luggage ?? 3)}"></div>
          </div>
          ${isEdit ? '' : '<div class="adm-field"><label>لوحات النسخ — كل لوحة = وحدة من هذه السيارة (تقدر تضيف الباقي لاحقاً)</label><div id="cPlates" class="fu-newplates"></div><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="cPlateAdd">+ لوحة أخرى</button></div>'}
          <div class="adm-field"><label>مسار الصورة الرئيسية</label><input id="cImg" class="adm-input" dir="ltr" value="${esc(car?.image || '/assets/fleet/toyota-fortuner-2025.jpg')}"></div>
          <div class="adm-field"><label>المميزات المختصرة (مفصولة بفاصلة ,)</label><input id="cHigh" class="adm-input" value="${esc((car?.highlights || []).join(', '))}"></div>
          <div class="adm-field"><label>تجهيزات نافذة التفاصيل (سطر لكل بند)</label><textarea id="cPerks" class="adm-textarea" rows="3" placeholder="سائق محترف بزي رسمي 24/7&#10;إنترنت Wi-Fi ومياه باردة">${esc((car?.perks || []).join('\n'))}</textarea></div>
          <div class="adm-field"><label>الوصف التسويقي للسيارة</label><textarea id="cDesc" class="adm-textarea" rows="2">${esc(car?.description || '')}</textarea></div>
          <div class="adm-form-grid">
            <div class="adm-field"><label>ملاحظة استقبال المطار</label><input id="cModeAir" class="adm-input" value="${esc(car?.modeNotes?.airport || '')}"></div>
            <div class="adm-field"><label>ملاحظة الإيجار اليومي</label><input id="cModeDaily" class="adm-input" value="${esc(car?.modeNotes?.daily || '')}"></div>
          </div>
          <div class="adm-field"><label>ملاحظة رحلات المحافظات</label><input id="cModeGov" class="adm-input" value="${esc(car?.modeNotes?.governorates || '')}"></div>
          <div style="margin:12px 0;padding:12px;border:1px solid rgba(238,188,69,.22);border-radius:4px;background:rgba(238,188,69,.04);">
            <div style="font-size:12.5px;font-weight:800;color:var(--gold);margin-bottom:8px;">آلية الاستئجار الخاص (بدون سائق / شروط خاصة)</div>
            <div class="adm-form-grid">
              <div class="adm-field">
                <label>نظام التأجير</label>
                <select id="cRentalMode" class="adm-select">
                  <option value="chauffeur_only" ${(car?.rentalMode || 'chauffeur_only') === 'chauffeur_only' ? 'selected' : ''}>بسائق خاص فقط</option>
                  <option value="self_drive_allowed" ${car?.rentalMode === 'self_drive_allowed' ? 'selected' : ''}>متاح بدون سائق أو بسائق</option>
                  <option value="rental_special" ${car?.rentalMode === 'rental_special' ? 'selected' : ''}>تأجير بآلية خاصة</option>
                </select>
              </div>
              <div class="adm-field"><label>سعر بدون سائق (USD/يوم)</label><input id="cSelfRate" type="number" min="0" step="5" class="adm-input" value="${esc(car?.selfDriveRateUsd ?? 0)}"></div>
              <div class="adm-field"><label>مبلغ التأمين المسترد (USD)</label><input id="cDeposit" type="number" min="0" step="25" class="adm-input" value="${esc(car?.depositUsd ?? 0)}"></div>
              <div class="adm-field"><label>الحد اليومي (كم) / أقل مدة (أيام)</label>
                <div style="display:flex;gap:6px;">
                  <input id="cDailyKm" type="number" min="0" class="adm-input" value="${esc(car?.dailyKmLimit ?? 250)}" placeholder="كم">
                  <input id="cMinDays" type="number" min="1" class="adm-input" value="${esc(car?.minDays ?? 1)}" placeholder="أيام">
                </div>
              </div>
            </div>
            <div class="adm-field" style="margin-bottom:0;"><label>شروط وضوابط الاستئجار الخاص</label><input id="cRentalTerms" class="adm-input" value="${esc(car?.rentalTerms || '')}" placeholder="مثال: يشترط رخصة سارية وتأمين مسترد عند الاستلام"></div>
          </div>
          <div style="margin:12px 0;padding:12px;border:1px solid rgba(56,189,248,.24);border-radius:4px;background:rgba(56,189,248,.04);">
            <div style="font-size:12.5px;font-weight:800;color:#38bdf8;margin-bottom:8px;">ملكية السيارة وتوفيرها بالإيجار من مورد خارجي</div>
            <div class="adm-form-grid">
              <div class="adm-field">
                <label>مصدر السيارة</label>
                <select id="cOwnership" class="adm-select">
                  <option value="owned" ${(car?.ownershipType || 'owned') === 'owned' ? 'selected' : ''}>مملوكة للأسطول</option>
                  <option value="sourced" ${car?.ownershipType === 'sourced' ? 'selected' : ''}>نجيبها إيجار من مورد / مكتب خارجي</option>
                </select>
              </div>
              <div class="adm-field"><label>تكلفة المورد اليومية (USD)</label><input id="cSupCost" type="number" min="0" step="5" class="adm-input" value="${esc(car?.supplierCostUsd ?? 0)}"></div>
              <div class="adm-field"><label>اسم المورد / المكتب</label><input id="cSupName" class="adm-input" value="${esc(car?.supplierName || '')}" placeholder="مثال: مكتب النيل لتأجير السيارات"></div>
              <div class="adm-field"><label>جوال المورد للتنسيق</label><input id="cSupPhone" dir="ltr" class="adm-input" value="${esc(car?.supplierPhone || '')}" placeholder="+20 1..."></div>
            </div>
            <div class="adm-field" style="margin-bottom:0;"><label>ملاحظات التوفير والاستلام من المورد</label><input id="cSupNotes" class="adm-input" value="${esc(car?.sourcingNotes || '')}" placeholder="مثال: يُحجز قبلها بـ 12 ساعة"></div>
          </div>

          ${isEdit ? `
            <div style="margin:14px 0;">
              <label style="display:block;font-size:13px;font-weight:800;color:var(--gold);margin-bottom:8px;">رفع وتحديث صور المعرض (4 زوايا)</label>
              <div class="adm-fleet-upload-grid">
                ${slotDefs.map((sl) => `
                  <div class="adm-fleet-slot">
                    <div style="font-size:12px;font-weight:700;color:#fff;">${esc(sl.label)}</div>
                    <img id="prev_${sl.key}" src="${esc(sl.url || '/assets/logo.png?v=20261211')}" alt="${esc(sl.label)}">
                    <input type="file" accept="image/jpeg,image/png,image/webp" class="adm-input" data-car-upload="${sl.key}" style="padding:6px;font-size:11.5px;">
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="adm-form-grid" style="margin-bottom:16px;">
            <label class="adm-toggle-card">
              <span><strong>مميزة في الرئيسية</strong><br><small style="color:var(--muted);">ترتيب متقدم في الواجهة</small></span>
              <span class="adm-switch"><input type="checkbox" id="cFeat" ${car?.featured ? 'checked' : ''}><span class="adm-switch-track" aria-hidden="true"></span></span>
            </label>
            <label class="adm-toggle-card">
              <span><strong>إخفاء مؤقت</strong><br><small style="color:var(--muted);">عدم عرضها للعملاء حالياً</small></span>
              <span class="adm-switch"><input type="checkbox" id="cHidden" ${car?.hidden ? 'checked' : ''}><span class="adm-switch-track" aria-hidden="true"></span></span>
            </label>
          </div>
          ${isEdit ? `<button type="button" class="adm-btn adm-btn-ghost" id="cOpenUnits" style="width:100%;margin-bottom:8px;">الوحدات واللوحات (${(car.units || []).length}) ←</button>` : ''}
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isEdit ? 'حفظ تخصيصات السيارة' : 'إضافة السيارة للأسطول'}</button>
        </form>
      `);
      document.getElementById('cOpenUnits')?.addEventListener('click', () => openUnitsModal(car));
      const addPlateRow = () => {
        const row = document.createElement('div');
        row.className = 'fu-newplate';
        row.innerHTML = EEPlate.field('', 'data-np') + '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" aria-label="إزالة">✕</button>';
        row.querySelector('button').addEventListener('click', () => { if (document.querySelectorAll('.fu-newplate').length > 1) row.remove(); else row.querySelectorAll('input').forEach((i) => { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); });
        document.getElementById('cPlates').appendChild(row);
        return row;
      };
      if (!isEdit) { addPlateRow(); document.getElementById('cPlateAdd').addEventListener('click', () => addPlateRow().querySelector('[data-eep-l]').focus()); }

      if (isEdit) {
        document.querySelectorAll('[data-car-upload]').forEach((inp) => {
          inp.addEventListener('change', async () => {
            const file = inp.files?.[0];
            if (!file) return;
            const slot = inp.dataset.carUpload;
            const reader = new FileReader();
            reader.onload = async () => {
              try {
                const res = await api(`/api/admin/fleet/${encodeURIComponent(car.id)}/upload-image`, {
                  method: 'POST',
                  body: JSON.stringify({ slot, dataUrl: reader.result })
                });
                const prevImg = document.getElementById(`prev_${slot}`);
                if (prevImg) prevImg.src = res.url;
                if (slot === 'main') document.getElementById('cImg').value = res.url.split('?')[0];
                showToast(`تم رفع وتحديث الصورة (${slot})`);
              } catch (err) {
                showToast(err.message, 'danger');
              }
            };
            reader.readAsDataURL(file);
          });
        });
      }

      document.getElementById('carForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          name: document.getElementById('cName').value,
          category: document.getElementById('cCat').value,
          year: document.getElementById('cYear').value,
          dailyRateUsd: Number(document.getElementById('cRate').value) || 0,
          priceLabel: document.getElementById('cPriceLbl').value,
          badge: document.getElementById('cBadge').value,
          seats: Number(document.getElementById('cSeats').value) || 4,
          luggage: Number(document.getElementById('cLug').value) || 3,
          image: document.getElementById('cImg').value,
          highlights: document.getElementById('cHigh').value,
          perks: document.getElementById('cPerks').value,
          modeNotes: {
            airport: document.getElementById('cModeAir').value,
            daily: document.getElementById('cModeDaily').value,
            governorates: document.getElementById('cModeGov').value
          },
          description: document.getElementById('cDesc').value,
          rentalMode: document.getElementById('cRentalMode').value,
          selfDriveRateUsd: Number(document.getElementById('cSelfRate').value) || 0,
          depositUsd: Number(document.getElementById('cDeposit').value) || 0,
          dailyKmLimit: Number(document.getElementById('cDailyKm').value) || 250,
          minDays: Number(document.getElementById('cMinDays').value) || 1,
          rentalTerms: document.getElementById('cRentalTerms').value,
          ownershipType: document.getElementById('cOwnership').value,
          supplierCostUsd: Number(document.getElementById('cSupCost').value) || 0,
          supplierName: document.getElementById('cSupName').value,
          supplierPhone: document.getElementById('cSupPhone').value,
          sourcingNotes: document.getElementById('cSupNotes').value,
          featured: document.getElementById('cFeat').checked,
          hidden: document.getElementById('cHidden').checked
        };
        if (!isEdit) {
          if (document.querySelector('#cPlates .eep-field.is-bad')) { showToast('إحدى اللوحات غير مكتملة أو غير صحيحة', 'danger'); return; }
          payload.units = [...document.querySelectorAll('#cPlates [data-np]')].map((i) => i.value).filter(Boolean).map((plate) => ({ plate, year: payload.year, status: 'available' }));
        }
        if (isEdit) {
          await api(`/api/admin/fleet/${encodeURIComponent(car.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
          showToast('تم حفظ تخصيصات السيارة بنجاح');
        } else {
          await api('/api/admin/fleet', { method: 'POST', body: JSON.stringify(payload) });
          showToast('تمت إضافة السيارة بنجاح');
        }
        closeModal();
        renderFleet();
      });
    }

    if (canEdit) {
      document.getElementById('addCarBtn').addEventListener('click', () => openCarModal());
      document.getElementById('fleetBulkBtn')?.addEventListener('click', () => {
        const pickedIds = [...document.querySelectorAll('[data-bulk-car]:checked')].map((el) => el.dataset.bulkCar);
        if (!pickedIds.length) { showToast('حدد سيارتين أو أكثر من مربعات الاختيار أولاً', 'danger'); return; }
        openModal(`تخصيص جماعي لـ ${pickedIds.length} سيارة`, `
          <form id="fleetBulkForm">
            <p style="font-size:12.5px;color:var(--muted);margin-top:0;">اترك أي حقل فارغاً إذا كنت لا تريد تغييره في السيارات المحددة.</p>
            <div class="adm-form-grid">
              <div class="adm-field"><label>السعر اليومي للعميل (USD)</label><input id="fbRate" type="number" min="0" step="5" class="adm-input" placeholder="تجاهل إذا فارغ"></div>
              <div class="adm-field">
                <label>مصدر السيارة</label>
                <select id="fbOwn" class="adm-select">
                  <option value="">— بدون تغيير —</option>
                  <option value="owned">مملوكة للأسطول</option>
                  <option value="sourced">نجيبها إيجار من مورد</option>
                </select>
              </div>
              <div class="adm-field"><label>اسم المورد (اختياري)</label><input id="fbSupName" class="adm-input" placeholder="مكتب التوفير"></div>
              <div class="adm-field"><label>تكلفة المورد (USD)</label><input id="fbSupCost" type="number" min="0" step="5" class="adm-input" placeholder="تجاهل إذا فارغ"></div>
              <div class="adm-field">
                <label>نظام التأجير</label>
                <select id="fbRmode" class="adm-select">
                  <option value="">— بدون تغيير —</option>
                  <option value="chauffeur_only">بسائق فقط</option>
                  <option value="self_drive_allowed">متاح بدون سائق</option>
                  <option value="rental_special">تأجير بآلية خاصة</option>
                </select>
              </div>
              <div class="adm-field">
                <label>الحالة</label>
                <select id="fbHidden" class="adm-select">
                  <option value="">— بدون تغيير —</option>
                  <option value="false">إظهار للعملاء</option>
                  <option value="true">إخفاء مؤقت</option>
                </select>
              </div>
            </div>
            <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">تطبيق التخصيص على ${pickedIds.length} سيارة</button>
          </form>
        `);
        document.getElementById('fleetBulkForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          await api('/api/admin/fleet/bulk', {
            method: 'PUT',
            body: JSON.stringify({
              ids: pickedIds,
              patch: {
                dailyRateUsd: document.getElementById('fbRate').value,
                ownershipType: document.getElementById('fbOwn').value,
                supplierName: document.getElementById('fbSupName').value,
                supplierCostUsd: document.getElementById('fbSupCost').value,
                rentalMode: document.getElementById('fbRmode').value,
                hidden: document.getElementById('fbHidden').value
              }
            })
          });
          closeModal();
          showToast(`تم تحديث ${pickedIds.length} سيارة بنجاح`);
          renderFleet();
        });
      });
      document.getElementById('fleetPriceMatrixBtn')?.addEventListener('click', () => {
        openModal('تحديد سعر كل سيارة بالأسطول', `
          <form id="fleetMatrixForm">
            <div class="adm-table-wrap" style="max-height:420px;overflow-y:auto;">
              <table class="adm-table">
                <thead><tr><th>السيارة</th><th>الفئة</th><th>السعر اليومي (USD)</th><th>وسم السعر</th></tr></thead>
                <tbody>
                  ${state.fleet.map((c) => `
                    <tr data-pm-id="${esc(c.id)}">
                      <td><strong>${esc(c.name)}</strong></td>
                      <td>${esc(CAT_NAMES[String(c.category || '').toLowerCase()] || c.category)}</td>
                      <td><input type="number" min="0" step="5" class="adm-input pm-rate" value="${esc(c.dailyRateUsd ?? 0)}" style="width:110px;"></td>
                      <td><input type="text" class="adm-input pm-lbl" value="${esc(c.priceLabel || '')}" placeholder="مثال: تسعير مخصص" style="width:150px;"></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;margin-top:14px;">حفظ أسعار جميع السيارات</button>
          </form>
        `);
        document.getElementById('fleetMatrixForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const rows = [...document.querySelectorAll('#fleetMatrixForm tr[data-pm-id]')];
          await Promise.all(rows.map((tr) => api(`/api/admin/fleet/${encodeURIComponent(tr.dataset.pmId)}`, {
            method: 'PUT',
            body: JSON.stringify({
              dailyRateUsd: Number(tr.querySelector('.pm-rate').value) || 0,
              priceLabel: tr.querySelector('.pm-lbl').value.trim()
            })
          })));
          closeModal();
          showToast('تم تحديث أسعار جميع السيارات بنجاح');
          renderFleet();
        });
      });
    }

    pillsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      activeCat = btn.dataset.cat;
      pillsEl.querySelectorAll('.adm-cat-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      draw();
    });

    function draw() {
      const q = searchEl.value.trim().toLowerCase();
      const rows = state.fleet.filter((c) => {
        if (activeCat === 'sourced') { if (c.ownershipType !== 'sourced') return false; }
        else if (activeCat !== 'all' && String(c.category || '').toLowerCase() !== activeCat) return false;
        if (q && !`${c.name} ${c.categoryLabel || c.category} ${c.year || ''} ${c.supplierName || ''} ${(c.units || []).map((u) => `${u.plate} ${u.color} ${u.vin}`).join(' ')}`.toLowerCase().includes(q)) return false;
        return true;
      });

      gridEl.innerHTML = rows.length ? rows.map((c) => `
        <article class="adm-fleet-card ${c.hidden ? 'is-hidden' : ''}">
          <div class="adm-fleet-media">
            <img src="${esc(c.image || '/assets/logo.png?v=20261211')}" alt="${esc(c.name)}" loading="lazy" onerror="this.src='/assets/logo.png?v=20261211'">
            <div class="adm-fleet-badges">
              ${canEdit ? `<label style="display:inline-flex;align-items:center;gap:4px;background:rgba(7,7,7,.85);padding:2px 6px;border-radius:3px;border:1px solid rgba(238,188,69,.35);cursor:pointer;font-size:11px;color:#fff;"><input type="checkbox" data-bulk-car="${esc(c.id)}" style="accent-color:#eebc45;"> تحديد</label>` : ''}
              <span class="badge ${c.hidden ? 'badge-cancelled' : 'badge-confirmed'}">${c.hidden ? 'مخفية' : 'ظاهرة'}</span>
              ${c.featured ? '<span class="adm-fleet-feat">مميزة VIP</span>' : ''}
              ${c.ownershipType === 'sourced' ? `<span class="badge badge-contacted">مورد: ${esc(c.supplierName || 'خارجي')}${c.supplierCostUsd ? ` ($${esc(c.supplierCostUsd)})` : ''}</span>` : ''}
            </div>
          </div>
          <div class="adm-fleet-body">
            <div class="adm-fleet-top">
              <div>
                <h3>${esc(c.name)}</h3>
                <div class="adm-fleet-cat">${esc(c.categoryLabel || CAT_NAMES[c.category] || c.category)} · ${esc(c.year || '2025')}</div>
              </div>
              <span class="adm-fleet-rate">${c.dailyRateUsd ? `$${esc(c.dailyRateUsd)}/يوم` : 'حسب العرض'}</span>
            </div>
            <div class="adm-fleet-specs">
              <span>${esc(c.seats || 4)} ركاب</span>
              <span>${esc(c.luggage || 3)} حقائب</span>
              <span>بالسائق</span>
            </div>
            ${c.description ? `<p style="margin:0;font-size:12.5px;color:var(--muted);line-height:1.6;">${esc(c.description)}</p>` : ''}
            ${(() => {
              const us = c.units || [];
              if (!us.length) return `<button type="button" class="fu-sum is-empty" data-units-car="${esc(c.id)}">لم تُسجَّل وحدات بعد — أضف النسخ واللوحات</button>`;
              const by = (st) => us.filter((u) => u.status === st).length;
              return `<button type="button" class="fu-sum" data-units-car="${esc(c.id)}" title="إدارة الوحدات">
                <strong>${us.length} ${us.length === 1 ? 'وحدة' : 'وحدات'}</strong>
                <span class="fu-dot st-available">${by('available')} متاحة</span>
                ${by('in_service') ? `<span class="fu-dot st-in_service">${by('in_service')} بالخدمة</span>` : ''}
                ${by('maintenance') ? `<span class="fu-dot st-maintenance">${by('maintenance')} صيانة</span>` : ''}
                ${by('out') ? `<span class="fu-dot st-out">${by('out')} خارج</span>` : ''}
                <span class="fu-plates">${us.slice(0, 4).map((u) => EEPlate.show(u.plate, { size: 'sm' })).join('')}${us.length > 4 ? '<small>+' + (us.length - 4) + '</small>' : ''}</span>
              </button>`;
            })()}
            ${canEdit ? `
              <div class="adm-fleet-actions">
                <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-edit-car="${esc(c.id)}">تعديل</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-units-car="${esc(c.id)}">الوحدات</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-toggle-car="${esc(c.id)}">${c.hidden ? 'إظهار' : 'إخفاء'}</button>
                <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-car="${esc(c.id)}">حذف</button>
              </div>
            ` : ''}
          </div>
        </article>
      `).join('') : '<div class="adm-panel" style="grid-column:1/-1;text-align:center;color:var(--muted);">لا توجد سيارات مطابقة للبحث أو التصنيف المحدد.</div>';

      gridEl.querySelectorAll('[data-units-car]').forEach((b) => {
        b.addEventListener('click', () => openUnitsModal(state.fleet.find((x) => x.id === b.dataset.unitsCar)));
      });
      if (canEdit) {
        gridEl.querySelectorAll('[data-edit-car]').forEach((b) => {
          b.addEventListener('click', () => openCarModal(state.fleet.find((x) => x.id === b.dataset.editCar)));
        });
        gridEl.querySelectorAll('[data-toggle-car]').forEach((b) => {
          b.addEventListener('click', async () => {
            const car = state.fleet.find((x) => x.id === b.dataset.toggleCar);
            if (!car) return;
            await api(`/api/admin/fleet/${encodeURIComponent(car.id)}`, {
              method: 'PUT',
              body: JSON.stringify({ ...car, hidden: !car.hidden })
            });
            showToast(car.hidden ? 'تم إظهار السيارة للعملاء' : 'تم إخفاء السيارة مؤقتاً');
            renderFleet();
          });
        });
        gridEl.querySelectorAll('[data-del-car]').forEach((b) => {
          b.addEventListener('click', async () => {
            const ok = await window.AdmUI.confirm({
              title: 'حذف سيارة من الأسطول',
              message: 'هل تريد إزالة هذه السيارة نهائياً من قاعدة بيانات الأسطول؟',
              confirmText: 'حذف السيارة',
              cancelText: 'إلغاء',
              danger: true
            });
            if (!ok) return;
            await api(`/api/admin/fleet/${encodeURIComponent(b.dataset.delCar)}`, { method: 'DELETE' });
            showToast('تم حذف السيارة', 'warning');
            renderFleet();
          });
        });
      }
    }

    searchEl.addEventListener('input', draw);
    draw();
  }

  async function renderLocations() {
    const data = await api('/api/admin/locations');
    state.locations = data.points || [];
    const canEdit = hasPerm('map.edit');

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>مواقع خريطة القاهرة (${state.locations.length})</h2>
          <div class="adm-toolbar">
            <input type="search" id="locSearch" class="adm-input" placeholder="ابحث عن موقع..." style="width:220px;">
            ${canEdit ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addLocBtn">إضافة موقع</button>' : ''}
          </div>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>الاسم</th><th>المنطقة</th><th>التصنيف</th><th>الإحداثيات</th><th>إجراءات</th></tr></thead>
            <tbody id="locTbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = document.getElementById('locTbody');
    const searchEl = document.getElementById('locSearch');

    function openLocModal(loc = null) {
      const isEdit = Boolean(loc);
      openModal(isEdit ? `تعديل موقع: ${loc.name}` : 'إضافة موقع جديد', `
        <form id="locForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>اسم الموقع</label><input id="lName" class="adm-input" value="${esc(loc?.name || '')}" required></div>
            <div class="adm-field"><label>المنطقة / الوصف المختصر</label><input id="lZone" class="adm-input" value="${esc(loc?.zone || 'وسط القاهرة')}"></div>
            <div class="adm-field">
              <label>التصنيف</label>
              <select id="lType" class="adm-select">
                <option value="landmark" ${loc?.type === 'landmark' ? 'selected' : ''}>معلم سياحي</option>
                <option value="mall" ${loc?.type === 'mall' ? 'selected' : ''}>مول وتسوق</option>
                <option value="dining" ${loc?.type === 'dining' ? 'selected' : ''}>مطعم / كافيه</option>
                <option value="district" ${loc?.type === 'district' ? 'selected' : ''}>حي سكني</option>
                <option value="airport" ${loc?.type === 'airport' ? 'selected' : ''}>صالة مطار</option>
              </select>
            </div>
            <div class="adm-field"><label>خط العرض (Lat)</label><input id="lLat" type="number" step="any" class="adm-input" dir="ltr" value="${esc(loc?.lat ?? 30.0444)}" required></div>
            <div class="adm-field"><label>خط الطول (Lng)</label><input id="lLng" type="number" step="any" class="adm-input" dir="ltr" value="${esc(loc?.lng ?? 31.2357)}" required></div>
          </div>
          <div class="adm-field"><label>ملاحظة</label><textarea id="lNote" class="adm-textarea" rows="2">${esc(loc?.note || '')}</textarea></div>
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isEdit ? 'حفظ التعديلات' : 'إضافة الموقع'}</button>
        </form>
      `);
      document.getElementById('locForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          name: document.getElementById('lName').value,
          zone: document.getElementById('lZone').value,
          type: document.getElementById('lType').value,
          lat: Number(document.getElementById('lLat').value),
          lng: Number(document.getElementById('lLng').value),
          note: document.getElementById('lNote').value
        };
        if (isEdit) {
          await api(`/api/admin/locations/${encodeURIComponent(loc.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
          showToast('تم تحديث الموقع');
        } else {
          await api('/api/admin/locations', { method: 'POST', body: JSON.stringify(payload) });
          showToast('تمت إضافة الموقع');
        }
        closeModal();
        renderLocations();
      });
    }

    if (canEdit) {
      document.getElementById('addLocBtn').addEventListener('click', () => openLocModal());
    }

    function draw() {
      const q = searchEl.value.trim().toLowerCase();
      const rows = state.locations.filter((p) => !q || `${p.name} ${p.zone} ${p.type}`.toLowerCase().includes(q));
      tbody.innerHTML = rows.map((p) => `
        <tr>
          <td><strong>${esc(p.name)}</strong></td>
          <td>${esc(p.zone)}</td>
          <td><code>${esc(p.type)}</code></td>
          <td dir="ltr">${esc(p.lat)}, ${esc(p.lng)}</td>
          <td>
            ${canEdit ? `
              <div style="display:flex;gap:6px;">
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-loc="${esc(p.id)}">تعديل</button>
                <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-loc="${esc(p.id)}">حذف</button>
              </div>
            ` : '—'}
          </td>
        </tr>
      `).join('');

      if (canEdit) {
        tbody.querySelectorAll('[data-edit-loc]').forEach((b) => {
          b.addEventListener('click', () => openLocModal(state.locations.find((x) => x.id === b.dataset.editLoc)));
        });
        tbody.querySelectorAll('[data-del-loc]').forEach((b) => {
          b.addEventListener('click', async () => {
            const ok = await window.AdmUI.confirm({
              title: 'حذف موقع من الخريطة',
              message: 'هل أنت متأكد من حذف هذا الموقع من خريطة القاهرة؟',
              confirmText: 'حذف الموقع',
              cancelText: 'إلغاء',
              danger: true
            });
            if (!ok) return;
            await api(`/api/admin/locations/${encodeURIComponent(b.dataset.delLoc)}`, { method: 'DELETE' });
            showToast('تم حذف الموقع', 'warning');
            renderLocations();
          });
        });
      }
    }

    searchEl.addEventListener('input', draw);
    draw();
  }

  async function renderFlights() {
    const data = await api('/api/admin/flights');
    const canManage = hasPerm('flights.manage');
    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>رحلات الوصول إلى القاهرة <small style="color:var(--muted);font-weight:600;font-size:12px;">(${esc(data.cacheEntries)} مسار محفوظ)</small></h2>
          ${canManage ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="clearFlightCacheBtn" title="يجبر النظام على جلب بيانات الرحلات من جديد">تحديث بيانات الرحلات</button>' : ''}
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>الرحلة</th><th>الشركة</th><th>القادمة من</th><th>الوصول</th><th>الصالة</th></tr></thead>
            <tbody>
              ${(data.flights || []).slice(0, 40).map((f) => `
                <tr>
                  <td dir="ltr"><strong>${esc(f.flight || f.flightNumber || '—')}</strong></td>
                  <td>${esc(f.airline || '—')}</td>
                  <td>${esc(f.from || f.origin || '—')}</td>
                  <td dir="ltr">${esc(f.arrival || f.time || '—')}</td>
                  <td>${esc(f.terminal || '—')}</td>
                </tr>
              `).join('') || '<tr><td colspan="5">لا توجد رحلات.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
    const clearBtn = document.getElementById('clearFlightCacheBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        await api('/api/admin/flights/clear-cache', { method: 'POST' });
        showToast('تم تفريغ كاش الطيران بنجاح');
        renderFlights();
      });
    }
  }

  // Which slice of the settings page is shown (set by the sub-tab handlers).
  let settingsView = 'general';
  let usersView = 'admins';
  let couponsView = 'coupons';
  let inboxView = 'mail';

  async function renderSettings() {
    const [data, fData, prData] = await Promise.all([
      api('/api/admin/settings'),
      api('/api/admin/fleet').catch(() => ({ cars: [] })),
      api('/api/pricing-rules').catch(() => ({ rules: {} }))
    ]);
    const c = data.comfort || {};
    const p = c.pricing || {};
    const s = data.siteSettings || {};
    const fleetCars = fData.cars || [];
    const pr = prData.rules || {};
    const canEdit = hasPerm('settings.edit');

    const toggleCard = (id, title, sub, checked, extraClass = '') => `
      <label class="adm-toggle-card ${extraClass}">
        <span><strong>${esc(title)}</strong><br><small style="color:var(--muted);">${esc(sub)}</small></span>
        <span class="adm-switch">
          <input type="checkbox" id="${esc(id)}" ${checked ? 'checked' : ''} ${canEdit ? '' : 'disabled'}>
          <span class="adm-switch-track" aria-hidden="true"></span>
        </span>
      </label>
    `;

    const bookingToggles = [
      ['sBookSystem', 'تفعيل نظام الحجز بالكامل', 'عند التعطيل يتوقف الحجز من الموقع ومن واتساب مع ظهور رسالة الإيقاف للعملاء', s.bookingSystemEnabled !== 'false'],
      ['sBookOnline', 'تفعيل إرسال الطلب من الموقع (أونلاين)', 'يتحكم في زر "أرسل الطلب من الموقع"', s.onlineBookingEnabled !== 'false'],
      ['sBookLogin', 'تسجيل الدخول مطلوب لتثبيت الحجز عبر الموقع', 'عند التفعيل لازم العميل يسجّل دخوله قبل إرسال الطلب. عند الإغلاق يقدر أي زائر يرسل طلبه بدون حساب', s.bookingRequireLogin !== 'false'],
      ['sBookWa', 'تفعيل الحجز عبر واتساب', 'يتحكم في زر "تابع عبر واتساب"', s.whatsappBookingEnabled !== 'false'],
      ['fBookingPage', 'تفعيل صفحة الحجز (/booking)', 'عند الإيقاف تتحول صفحة /booking لصفحة صيانة وإيقاف مؤقت', s.bookingPageEnabled !== 'false']
    ];

    const featureToggles = [
      ['fCustAuth', 'نظام الحسابات وبوابة العملاء', '/account — عند الإيقاف يختفي زر حسابي وتُغلق البوابة', s.customerAuthEnabled !== 'false'],
      ['fCustReg', 'التسجيل الجديد (إنشاء حسابات)', 'يسمح بفتح حسابات جديدة عبر البريد أو Google أو الرمز السريع', s.customerRegistrationEnabled !== 'false'],
      ['fSupport', 'نظام الدعم المباشر (للمسجلين فقط)', 'أيقونة ونافذة الدعم في الموقع (لا تظهر للزوار إلا بعد تسجيل الدخول)', s.supportEnabled !== 'false'],
      ['fAdvisor', 'المستشار الذكي (AI)', '/advisor', s.advisorEnabled !== 'false'],
      ['fCairoMap', 'خريطة القاهرة التفاعلية', '/cairo-map', s.cairoMapEnabled !== 'false'],
      ['fTravel', 'صفحة الوصول للقاهرة', '/travel-to-cairo', s.travelPageEnabled !== 'false'],
      ['fFleet', 'صفحة الأسطول', '/fleet', s.fleetPageEnabled !== 'false'],
      ['fComfort', 'خدمة المطار (الاستقبال والتوديع)', '/comfort', s.comfortPageEnabled !== 'false'],
      ['fRefund', 'صفحة سياسة الاسترجاع', '/refund-policy', s.refundPolicyEnabled !== 'false']
    ];

    const loginToggles = [
      ['lPageOn', 'تفعيل بوابة دخول الإدارة (/login)', 'عند الإيقاف لا يفتح /login للعامة إلا عبر رمز الطوارئ ?key=...', s.adminLoginPageEnabled !== 'false'],
      ['lStandalone', 'تشغيل /login كبوابة مستقلة دائماً', 'يفصل دخول الإدارة عن بوابة العملاء الموحدة حتى لو كانت مفعّلة', s.adminLoginStandalone === 'true'],
      ['lPassOn', 'السماح بالدخول بكلمة المرور', 'تفعيل نموذج البريد وكلمة المرور في /login و /api/auth/login', s.adminLoginAllowPassword !== 'false'],
      ['lOtpOn', 'السماح بالدخول برمز التحقق (OTP)', 'تفعيل إرسال والتحقق من الرمز السداسي لبريد المشرفين', s.adminLoginAllowOtp !== 'false'],
      ['lGoogleOn', 'السماح بالدخول عبر Google OAuth', 'إظهار وتفعيل زر المتابعة بحساب Google للمشرفين', s.adminLoginAllowGoogle !== 'false']
    ];

    const navToggles = [
      ['nHome', 'رابط الرئيسية', 'إظهار رابط «الرئيسية» في الشريط العلوي', s.navShowHome !== 'false'],
      ['nFleet', 'رابط الأسطول', 'إظهار رابط «الأسطول» في الناف بار', s.navShowFleet !== 'false'],
      ['nComfort', 'رابط خدمة المطار', 'إظهار رابط «خدمة المطار» في الناف بار', s.navShowComfort !== 'false'],
      ['nTravel', 'رابط الوصول للقاهرة', 'إظهار رابط «الوصول للقاهرة» في الناف بار', s.navShowTravel !== 'false'],
      ['nMap', 'رابط خريطة القاهرة', 'إظهار رابط «خريطة القاهرة» في الناف بار', s.navShowMap !== 'false'],
      ['nAdvisor', 'رابط المستشار الذكي', 'إظهار رابط «المستشار الذكي» في الناف بار', s.navShowAdvisor !== 'false'],
      ['nAccount', 'زر «حسابي» في الناف بار', 'إظهار زر بوابة العملاء في الناف بار (يختفي تلقائياً إذا أُغلق نظام الحسابات)', s.navShowAccount !== 'false'],
      ['nLang', 'مبدّل اللغة (AR / EN)', 'إظهار زر تبديل اللغة في الشريط العلوي', s.navShowLang !== 'false'],
      ['nCurrency', 'مبدّل العملة (USD / SAR)', 'إظهار زر تبديل العملات في الشريط العلوي', s.navShowCurrency !== 'false'],
      ['nBookBtn', 'زر «احجز الآن»', 'إظهار زر الحجز السريع في الشريط العلوي', s.navShowBookBtn !== 'false']
    ];

    const dis = canEdit ? '' : 'disabled';
    const PANELS = {
      maintenance: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>وضع الصيانة وشريط الإعلان</h2></div>
            <div style="display:grid;gap:12px;">
              ${toggleCard('sSiteMaint', 'تفعيل وضع الصيانة الشامل للموقع بالكامل', 'يغلق كل صفحات الزوار برسالة الصيانة مع إبقاء لوحة /admin و /login متاحة للمشرفين', s.siteMaintenanceMode === 'true', 'adm-danger-card')}
              <div class="adm-field">
                <label for="fMaintMsg">رسالة الصيانة عند تعطيل أي صفحة أو تفعيل الوضع الشامل</label>
                <input id="fMaintMsg" class="adm-input" value="${esc(s.maintenanceMessage || '')}" placeholder="هذه الخدمة متوقفة مؤقتاً للصيانة والتحديث من الإدارة." ${dis}>
              </div>
              ${toggleCard('sBannerOn', 'إظهار شريط الإعلان العلوي في جميع صفحات الموقع', 'شريط رفيع يظهر أسفل شريط التنقل مع إمكانية إغلاقه من الزائر', s.announcementBannerEnabled === 'true')}
              <div class="adm-field" style="margin-bottom:0;">
                <label for="sNote">نص الإعلان أو التنويه العام</label>
                <input id="sNote" class="adm-input" value="${esc(s.announcement || '')}" placeholder="مثال: خدمة استقبال مطار القاهرة متوفرة على مدار الساعة 24/7" ${dis}>
              </div>
            </div>
          </div>`,
      booking: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>التحكم في نظام الحجز</h2></div>
            <div class="adm-form-grid" style="margin-bottom:14px;">
              ${bookingToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
            <div class="adm-field" style="margin-bottom:0;">
              <label for="sBookMsg">رسالة الإيقاف المؤقت (تظهر عند تعطيل نظام الحجز)</label>
              <input id="sBookMsg" class="adm-input" value="${esc(s.bookingDisabledMessage || '')}" placeholder="مثال: نظام الحجز متوقف مؤقتاً للتحديث، يرجى المحاولة لاحقاً." ${dis}>
            </div>
          </div>`,
      tracking: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>التتبع والإعلانات (TikTok Pixel)</h2></div>
            <div class="adm-field" style="margin-bottom:0;">
              <label for="sTikTok">معرّف TikTok Pixel (أو الصق كود البكسل كامل)</label>
              <input id="sTikTok" class="adm-input" dir="ltr" value="${esc(s.tiktokPixelId || '')}" placeholder="مثال: DCE518RC77U4IHGH5ETG" ${dis}>
              <small style="color:var(--muted);">يُضاف تلقائياً لكل صفحات الموقع العامة (الرئيسية، الحجز، الأسطول...). اتركه فارغ لإيقاف التتبع. ما يُحمَّل في لوحة الإدارة.</small>
            </div>
          </div>`,
      advisor: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>حدود استخدام المستشار الذكي</h2></div>
            <div class="adm-form-grid">
              <div class="adm-field">
                <label for="sAdvGuestLimit">الحد الأقصى للزوار (بدون حساب)</label>
                <input id="sAdvGuestLimit" type="number" min="0" max="500" class="adm-input" value="${esc(s.advisorGuestLimit ?? 5)}" ${dis}>
              </div>
              <div class="adm-field">
                <label for="sAdvAccountBonus">الرسائل الإضافية عند تسجيل الدخول بالحساب</label>
                <input id="sAdvAccountBonus" type="number" min="0" max="500" class="adm-input" value="${esc(s.advisorAccountBonus ?? 10)}" ${dis}>
              </div>
            </div>
          </div>`,
      features: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>تشغيل وإيقاف صفحات وأنظمة الموقع</h2></div>
            <div class="adm-form-grid">
              ${featureToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
          </div>`,
      navbar: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>شريط التنقل للعملاء (Navbar)</h2></div>
            ${canEdit ? `
              <div class="adm-quick-bar">
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="navAllOnBtn">إظهار جميع العناصر</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="navMinimalBtn">الوضع المختصر (الرئيسية والأسطول فقط)</button>
              </div>
            ` : ''}
            <div class="adm-form-grid">
              ${navToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
          </div>`,
      login: `
          <div class="adm-panel">
            <div class="adm-panel-head">
              <h2>بوابة دخول المشرفين (/login)</h2>
              <a href="/login?preview=1" target="_blank" rel="noopener" class="adm-btn adm-btn-ghost adm-btn-sm">معاينة /login ↗</a>
            </div>
            <div style="display:grid;gap:12px;margin-bottom:16px;">
              ${loginToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
            <div class="adm-form-grid">
              <div class="adm-field">
                <label for="lTitle">العنوان الرئيسي لصفحة الدخول</label>
                <input id="lTitle" class="adm-input" value="${esc(s.adminLoginTitle || '')}" placeholder="بوابة الإدارة والتحكم" ${dis}>
              </div>
              <div class="adm-field">
                <label for="lSubtitle">الوصف الفرعي أسفل الشعار</label>
                <input id="lSubtitle" class="adm-input" value="${esc(s.adminLoginSubtitle || '')}" placeholder="دخول المشرفين وفريق التشغيل عبر Google أو البريد الإلكتروني" ${dis}>
              </div>
            </div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin-bottom:0;">
                <label for="lNotice">تنويه إداري داخل بطاقة الدخول (اختياري)</label>
                <input id="lNotice" class="adm-input" value="${esc(s.adminLoginNotice || '')}" placeholder="اتركه فارغاً لعدم إظهار أي تنويه" ${dis}>
              </div>
              <div class="adm-field" style="margin-bottom:0;">
                <label for="lEmergKey">مفتاح الطوارئ لتجاوز إغلاق البوابة (?key=...)</label>
                <input id="lEmergKey" class="adm-input" dir="ltr" value="${esc(s.adminLoginEmergencyKey || '')}" placeholder="مثال: ee-rescue-2026 (اتركه فارغاً لتعطيل التجاوز)" ${dis}>
              </div>
            </div>
          </div>`,
      airport: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>تسعير خدمة المطار</h2></div>
            <h3 style="font-size:13.5px;color:var(--gold);margin:0 0 10px;">الاستقبال القياسي (الإنهاء الفوري)</h3>
            <div class="adm-form-grid">
              <div class="adm-field"><label for="sSingle">فرد واحد (USD)</label><input id="sSingle" type="number" class="adm-input" value="${esc(p.singleUsd ?? 20)}" ${dis}></div>
              <div class="adm-field"><label for="sCouple">فردين (USD)</label><input id="sCouple" type="number" class="adm-input" value="${esc(p.coupleUsd ?? 35)}" ${dis}></div>
              <div class="adm-field"><label for="sGroup">3+ أفراد — للفرد (USD)</label><input id="sGroup" type="number" class="adm-input" value="${esc(p.groupPerPersonUsd ?? 15)}" ${dis}></div>
              <div class="adm-field"><label for="sVisa">رسوم الفيزا الاختيارية (USD)</label><input id="sVisa" type="number" class="adm-input" value="${esc(c.visaFeeUsd ?? 30)}" ${dis}></div>
            </div>
            <h3 style="font-size:13.5px;color:var(--gold);margin:14px 0 10px;">مميزة VIP (صالة كبار الشخصيات)</h3>
            <div class="adm-form-grid">
              <div class="adm-field"><label for="sVipSingle">فرد واحد (USD)</label><input id="sVipSingle" type="number" class="adm-input" value="${esc(c.tiers?.vip?.singleUsd ?? 45)}" ${dis}></div>
              <div class="adm-field"><label for="sVipCouple">فردين (USD)</label><input id="sVipCouple" type="number" class="adm-input" value="${esc(c.tiers?.vip?.coupleUsd ?? 80)}" ${dis}></div>
              <div class="adm-field"><label for="sVipGroup">3+ أفراد — للفرد (USD)</label><input id="sVipGroup" type="number" class="adm-input" value="${esc(c.tiers?.vip?.groupPerPersonUsd ?? 35)}" ${dis}></div>
            </div>
            <div class="adm-field" style="margin-bottom:0;"><label for="sRule">شرط حجز خدمة المطار</label><input id="sRule" class="adm-input" value="${esc(c.bookingRule || '')}" ${dis}></div>
          </div>`,
      rules: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>الرسوم والخصومات التلقائية</h2></div>
            <div class="adm-form-grid">
              <div class="adm-field"><label for="prExtraStop">رسوم المحطة الإضافية (USD)</label><input id="prExtraStop" type="number" min="0" step="1" class="adm-input" value="${esc(pr.extraStopUsd ?? 15)}" ${dis}></div>
              <div class="adm-field"><label for="prWeeklyDisc">خصم الإيجار الأسبوعي 7+ أيام (%)</label><input id="prWeeklyDisc" type="number" min="0" max="80" step="1" class="adm-input" value="${esc(pr.weeklyDiscountPct ?? 10)}" ${dis}></div>
              <div class="adm-field"><label for="prWeekendMult">نسبة نهاية الأسبوع (%)</label><input id="prWeekendMult" type="number" min="0" max="100" step="1" class="adm-input" value="${esc(pr.weekendMultiplierPct ?? 0)}" ${dis}></div>
              <div class="adm-field"><label for="prDeposit">التأمين الافتراضي للاستئجار (USD)</label><input id="prDeposit" type="number" min="0" step="25" class="adm-input" value="${esc(pr.defaultDepositUsd ?? 300)}" ${dis}></div>
              <div class="adm-field"><label for="prSelfDriveDisc">خصم الاستئجار بدون سائق (%)</label><input id="prSelfDriveDisc" type="number" min="0" max="70" step="1" class="adm-input" value="${esc(pr.selfDriveDiscountPct ?? 15)}" ${dis}></div>
              <div class="adm-field"><label for="prDriverAddon">إضافة السائق اليومية (USD)</label><input id="prDriverAddon" type="number" min="0" step="5" class="adm-input" value="${esc(pr.driverDailyAddonUsd ?? 25)}" ${dis}></div>
              <div class="adm-field"><label for="prHourlyFactor">نسبة الساعة من السعر اليومي (%)</label><input id="prHourlyFactor" type="number" min="5" max="100" step="1" class="adm-input" value="${esc(pr.hourlyRateFactorPct ?? 20)}" ${dis}></div>
            </div>
          </div>`,
      carPrices: `
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>سعر كل سيارة ونظام التأجير (USD / اليوم)</h2></div>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>السيارة</th><th>الفئة</th><th>السعر اليومي (USD)</th><th>نظام الاستئجار</th><th>سعر بدون سائق</th><th>التأمين (USD)</th><th>وسم السعر</th></tr></thead>
                <tbody>
                  ${fleetCars.length ? fleetCars.map((car) => `
                    <tr>
                      <td><strong>${esc(car.name)}</strong> <small style="color:var(--muted);">(${esc(car.year)})</small></td>
                      <td>${esc(car.categoryLabel || car.category)}</td>
                      <td><input type="number" min="0" step="5" class="adm-input" data-car-rate="${esc(car.id)}" value="${esc(car.dailyRateUsd ?? 0)}" style="width:95px;" ${dis}></td>
                      <td>
                        <select class="adm-select" data-car-rmode="${esc(car.id)}" style="width:155px;" ${dis}>
                          <option value="chauffeur_only" ${(car.rentalMode || 'chauffeur_only') === 'chauffeur_only' ? 'selected' : ''}>بسائق فقط</option>
                          <option value="self_drive_allowed" ${car.rentalMode === 'self_drive_allowed' ? 'selected' : ''}>بدون سائق / بسائق</option>
                          <option value="rental_special" ${car.rentalMode === 'rental_special' ? 'selected' : ''}>تأجير بآلية خاصة</option>
                        </select>
                      </td>
                      <td><input type="number" min="0" step="5" class="adm-input" data-car-srate="${esc(car.id)}" value="${esc(car.selfDriveRateUsd ?? 0)}" style="width:95px;" ${dis}></td>
                      <td><input type="number" min="0" step="25" class="adm-input" data-car-dep="${esc(car.id)}" value="${esc(car.depositUsd ?? 0)}" style="width:95px;" ${dis}></td>
                      <td><input type="text" class="adm-input" data-car-label="${esc(car.id)}" value="${esc(car.priceLabel || '')}" placeholder="تسعير VIP" ${dis}></td>
                    </tr>
                  `).join('') : '<tr><td colspan="7" style="color:var(--muted);">لا توجد سيارات في الأسطول بعد.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>`
    };
    const VIEWS = {
      general: { panels: ['maintenance', 'booking', 'tracking', 'advisor'], note: 'تُطبّق فوراً على الموقع بعد الحفظ.' },
      pages: { panels: ['features', 'navbar'], note: 'تُطبّق فوراً على الموقع بعد الحفظ.' },
      security: { panels: ['login'], note: 'انتبه: إغلاق كل طرق الدخول قد يمنعك من الدخول — احتفظ بمفتاح الطوارئ.' },
      pricing: { panels: ['airport', 'rules'], note: 'الأسعار الجديدة تظهر للعملاء مباشرة بعد الحفظ.' },
      fleet_prices: { panels: ['carPrices'], note: 'الأسعار الجديدة تظهر في صفحة الأسطول والحجز مباشرة بعد الحفظ.' }
    };
    const view = VIEWS[settingsView] ? settingsView : 'general';
    const cfg = VIEWS[view];

    contentEl.innerHTML = `
      <form id="settingsForm" data-settings-view="${esc(view)}">
        ${cfg.panels.map((k) => PANELS[k]).join('')}
        ${canEdit ? `
          <div class="adm-save-bar">
            <span style="font-size:13px;color:var(--muted);font-weight:700;">${esc(cfg.note)}</span>
            <button type="submit" class="adm-btn adm-btn-primary">حفظ التغييرات</button>
          </div>
        ` : ''}
      </form>
    `;

    if (!canEdit) return;

    const navIds = ['nHome', 'nFleet', 'nComfort', 'nTravel', 'nMap', 'nAdvisor', 'nAccount', 'nLang', 'nCurrency', 'nBookBtn'];
    document.getElementById('navAllOnBtn')?.addEventListener('click', () => {
      navIds.forEach((id) => { const el = document.getElementById(id); if (el) el.checked = true; });
      showToast('تم تحديد جميع عناصر الشريط — اضغط حفظ للتطبيق');
    });
    document.getElementById('navMinimalBtn')?.addEventListener('click', () => {
      const keep = new Set(['nHome', 'nFleet', 'nAccount', 'nBookBtn']);
      navIds.forEach((id) => { const el = document.getElementById(id); if (el) el.checked = keep.has(id); });
      showToast('تم ضبط الوضع المختصر — اضغط حفظ للتطبيق');
    });

    // Field id → site_settings key. Only fields rendered in the current view are sent.
    const SITE_CHECKS = {
      sSiteMaint: 'siteMaintenanceMode', sBannerOn: 'announcementBannerEnabled',
      sBookSystem: 'bookingSystemEnabled', sBookOnline: 'onlineBookingEnabled', sBookWa: 'whatsappBookingEnabled', sBookLogin: 'bookingRequireLogin', fBookingPage: 'bookingPageEnabled',
      fCustAuth: 'customerAuthEnabled', fCustReg: 'customerRegistrationEnabled', fSupport: 'supportEnabled', fAdvisor: 'advisorEnabled',
      fCairoMap: 'cairoMapEnabled', fTravel: 'travelPageEnabled', fFleet: 'fleetPageEnabled', fComfort: 'comfortPageEnabled', fRefund: 'refundPolicyEnabled',
      lPageOn: 'adminLoginPageEnabled', lStandalone: 'adminLoginStandalone', lPassOn: 'adminLoginAllowPassword', lOtpOn: 'adminLoginAllowOtp', lGoogleOn: 'adminLoginAllowGoogle',
      nHome: 'navShowHome', nFleet: 'navShowFleet', nComfort: 'navShowComfort', nTravel: 'navShowTravel', nMap: 'navShowMap',
      nAdvisor: 'navShowAdvisor', nAccount: 'navShowAccount', nLang: 'navShowLang', nCurrency: 'navShowCurrency', nBookBtn: 'navShowBookBtn'
    };
    const SITE_TEXTS = {
      fMaintMsg: ['maintenanceMessage', false], sNote: ['announcement', false], sBookMsg: ['bookingDisabledMessage', false],
      lTitle: ['adminLoginTitle', true], lSubtitle: ['adminLoginSubtitle', true], lNotice: ['adminLoginNotice', true], lEmergKey: ['adminLoginEmergencyKey', true]
    };
    const el = (id) => document.getElementById(id);
    const num = (id) => Number(el(id).value);

    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.currentTarget.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const siteSettings = {};
        Object.entries(SITE_CHECKS).forEach(([id, key]) => { if (el(id)) siteSettings[key] = el(id).checked ? 'true' : 'false'; });
        Object.entries(SITE_TEXTS).forEach(([id, [key, trim]]) => { if (el(id)) siteSettings[key] = trim ? el(id).value.trim() : el(id).value; });
        if (el('sTikTok')) {
          const raw = el('sTikTok').value.trim();
          const id = (raw.match(/ttq\.load\(\s*['"]([A-Za-z0-9]+)['"]/) || [])[1] || raw;
          if (id && !/^[A-Za-z0-9]{8,32}$/.test(id)) throw new Error('معرّف TikTok Pixel غير صالح. الصق المعرّف أو الكود كامل.');
          siteSettings.tiktokPixelId = id;
        }
        if (el('sAdvGuestLimit')) siteSettings.advisorGuestLimit = String(Math.max(0, num('sAdvGuestLimit') || 0));
        if (el('sAdvAccountBonus')) siteSettings.advisorAccountBonus = String(Math.max(0, num('sAdvAccountBonus') || 0));

        const body = {};
        if (Object.keys(siteSettings).length) body.siteSettings = siteSettings;
        if (el('sSingle')) {
          body.comfort = {
            singleUsd: num('sSingle'), coupleUsd: num('sCouple'), groupPerPersonUsd: num('sGroup'),
            vipSingleUsd: num('sVipSingle'), vipCoupleUsd: num('sVipCouple'), vipGroupPerPersonUsd: num('sVipGroup'),
            visaFeeUsd: num('sVisa'), bookingRule: el('sRule').value
          };
        }
        const jobs = [];
        if (body.siteSettings || body.comfort) jobs.push(api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(body) }));
        if (el('prExtraStop')) {
          jobs.push(api('/api/admin/pricing-rules', {
            method: 'PUT',
            body: JSON.stringify({
              extraStopUsd: num('prExtraStop') || 0,
              weeklyDiscountPct: num('prWeeklyDisc') || 0,
              weekendMultiplierPct: num('prWeekendMult') || 0,
              defaultDepositUsd: num('prDeposit') || 0,
              selfDriveDiscountPct: num('prSelfDriveDisc') || 0,
              driverDailyAddonUsd: num('prDriverAddon') || 0,
              hourlyRateFactorPct: num('prHourlyFactor') || 20
            })
          }));
        }
        const rateInputs = [...contentEl.querySelectorAll('[data-car-rate]')];
        if (rateInputs.length) {
          const prices = rateInputs.map((inp) => {
            const id = inp.dataset.carRate;
            const q = (attr) => contentEl.querySelector(`[${attr}="${CSS.escape(id)}"]`);
            return {
              id,
              dailyRateUsd: Number(inp.value) || 0,
              priceLabel: q('data-car-label')?.value || '',
              rentalMode: q('data-car-rmode')?.value || 'chauffeur_only',
              selfDriveRateUsd: Number(q('data-car-srate')?.value) || 0,
              depositUsd: Number(q('data-car-dep')?.value) || 0
            };
          });
          jobs.push(api('/api/admin/fleet/prices', { method: 'PUT', body: JSON.stringify({ prices }) }));
        }
        await Promise.all(jobs);
        showToast('تم حفظ التغييرات بنجاح');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  async function renderUsers() {
    const [data, fData] = await Promise.all([
      api('/api/admin/users'),
      api('/api/admin/fleet').catch(() => ({ cars: [] }))
    ]);
    const canManage = hasPerm('users.manage');
    const roles = data.roles || [];
    const ranks = data.driverRanks || state.driverRanks || [];
    const allPermissions = data.allPermissions || [];
    const notifEvents = data.notifEvents || [];
    const cars = fData.cars || [];
    const users = data.users || [];
    const roleById = Object.fromEntries(roles.map((r) => [r.id, r]));

    const permGroups = {};
    allPermissions.forEach((p) => { (permGroups[p.group] = permGroups[p.group] || []).push(p); });

    const adminsList = users.filter((u) => u.role !== 'driver');
    const driversList = users.filter((u) => u.role === 'driver');
    const adminRolesOnly = roles.filter((r) => r.id !== 'driver');
    const carName = (id) => cars.find((c) => c.id === id)?.name || '';
    // Several drivers may share a car and a driver may have several cars; this lists who else has a given car.
    const carHolders = (carId, exceptId) => driversList.filter((d) => d.id !== exceptId && (d.cars || []).some((c) => c.carId === carId));
    const carsLabel = (u) => (u.cars || []).map((c) => `${carName(c.carId)} ${c.plate || ''}`).join(' ');
    const initials = (name) => {
      const n = String(name || '').trim();
      if (!n) return '؟';
      return /[؀-ۿ]/.test(n.charAt(0)) ? n.replace(/^م\.\s*/, '').charAt(0) : n.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
    };
    const hasAll = (perms) => (perms || []).includes('*');
    const eventsFor = (perms) => notifEvents.filter((ev) => hasAll(perms) || ev.perms.some((p) => perms.includes(p)) || (ev.driverOwn && perms.includes('driver.tasks')));
    function notifSummary(u) {
      const np = u.notifyPrefs;
      if (!np) return '—';
      if (!np.enabled) return '<span class="mem-notif is-off">متوقفة</span>';
      const evs = eventsFor(u.permissions || []);
      const on = evs.filter((ev) => np.events?.[ev.key] !== false).length;
      const custom = Object.keys(np.overrides || {}).length;
      return `<span class="mem-notif">${on}/${evs.length}${np.email ? ' · بريد' : ''}${custom ? ' · مخصصة' : ''}</span>`;
    }
    const avatar = (u, color) => `<span class="mem-av" style="--c:${esc(color || '#eebc45')}">${esc(initials(u.name))}</span>`;

    const views = {
      admins: () => `
        <div class="adm-panel">
          <div class="adm-panel-head">
            <div><h2>أعضاء الإدارة (${adminsList.length})</h2><small style="color:var(--muted);">اضغط على أي عضو لتعديل بياناته وصلاحياته وإشعاراته من مكان واحد.</small></div>
            <div class="adm-toolbar">
              <input type="search" id="usrSearch" class="adm-input" placeholder="ابحث بالاسم أو البريد أو الرتبة..." style="width:230px;">
              ${canManage ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="pwPolicyBtn">سياسة كلمات المرور</button><button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addAdminBtn">+ عضو جديد</button>' : ''}
            </div>
          </div>
          <div class="mem-stats">
            <div><b>${adminsList.length}</b><span>عضو</span></div>
            <div><b>${adminsList.filter((u) => u.active).length}</b><span>نشط</span></div>
            <div><b>${adminsList.filter((u) => (u.permOverrides?.grant?.length || 0) + (u.permOverrides?.revoke?.length || 0)).length}</b><span>بصلاحيات مخصصة</span></div>
            <div><b>${adminsList.filter((u) => u.notifyPrefs && !u.notifyPrefs.enabled).length}</b><span>إشعاراتهم متوقفة</span></div>
            <div><b>${adminsList.reduce((n, u) => n + (u.activeSessions || 0), 0)}</b><span>جلسة مفتوحة</span></div>
          </div>
          <div class="adm-table-wrap">
            <table class="adm-table mem-table" id="usrTable">
              <thead><tr><th>العضو</th><th>الرتبة</th><th>الصلاحيات</th><th>الإشعارات</th><th>الحالة</th><th>آخر دخول</th><th></th></tr></thead>
              <tbody>
                ${adminsList.length ? adminsList.map((u) => {
                  const custom = (u.permOverrides?.grant?.length || 0) + (u.permOverrides?.revoke?.length || 0);
                  return `
                  <tr data-usr-row="${esc(`${u.name} ${u.email} ${u.roleLabel}`.toLowerCase())}" ${canManage ? `data-edit-user="${esc(u.id)}" class="is-clickable"` : ''}>
                    <td><div class="mem-cell">${avatar(u, u.roleColor)}<div><strong>${esc(u.name)}</strong><div class="mem-sub" dir="ltr">${esc(u.email)}</div></div></div></td>
                    <td>
                      ${canManage && u.role !== 'developer' && u.id !== state.user.id ? `
                        <select class="adm-select mem-quick" data-quick-role="${esc(u.id)}" aria-label="رتبة ${esc(u.name)}">
                          ${adminRolesOnly.filter((r) => r.id !== 'developer' || state.user.role === 'developer').map((r) => `<option value="${esc(r.id)}" ${u.role === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
                        </select>` : `<span class="adm-role-pill" style="border-color:${esc(u.roleColor || '#eebc45')}55;color:${esc(u.roleColor || '#eebc45')};">${esc(u.roleLabel)}</span>`}
                    </td>
                    <td>${hasAll(u.permissions) ? '<span class="mem-sub">كاملة</span>' : `<span class="mem-sub">${(u.permissions || []).length} صلاحية</span>`}${custom ? '<span class="mem-tag">مخصصة</span>' : ''}</td>
                    <td>${notifSummary(u)}</td>
                    <td>${u.active ? '<span class="badge badge-confirmed">نشط</span>' : '<span class="badge badge-cancelled">معطل</span>'}</td>
                    <td class="mem-sub">${esc(fmtDate(u.last_login_at))}</td>
                    <td>${canManage ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-user="${esc(u.id)}">تعديل</button>` : ''}</td>
                  </tr>`;
                }).join('') : '<tr><td colspan="7" style="color:var(--muted);">لا يوجد أعضاء بعد.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`,

      drivers: () => {
        const assignedCount = driversList.filter((d) => (d.cars || []).length).length;
        return `
        <div class="adm-panel">
          <div class="adm-panel-head">
            <div><h2>السائقون وسياراتهم (${driversList.length})</h2><small style="color:var(--muted);">${assignedCount} من ${driversList.length} لهم سيارة أو أكثر. السائق يقدر يكون له عدة سيارات، والسيارة الواحدة تنسند لأكثر من سائق. السيارة الأولى هي الأساسية.</small></div>
            <div class="adm-toolbar">
              <input type="search" id="drvSearch" class="adm-input" placeholder="ابحث عن سائق أو سيارة أو لوحة..." style="width:230px;">
              ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addDriverBtn">+ سائق جديد</button>' : ''}
            </div>
          </div>
          <div class="drv-cards" id="drvCards">
            ${driversList.length ? driversList.map((u) => {
              const mine = u.cars || [];
              const free = cars.filter((c) => !mine.some((m) => m.carId === c.id));
              return `
              <article class="drv-card" data-drv-row="${esc(`${u.name} ${u.email} ${u.driverRankLabel} ${u.phone} ${carsLabel(u)}`.toLowerCase())}">
                <div class="drv-card-top">
                  ${avatar(u, u.driverRankColor)}
                  <div class="drv-card-id">
                    <strong>${esc(u.name)}</strong>
                    <div class="mem-sub" dir="ltr">${esc(u.phone || u.email)}</div>
                  </div>
                  ${u.openTrips ? `<span class="mem-tag is-custom">${u.openTrips} رحلة</span>` : ''}
                  ${u.active ? '' : '<span class="badge badge-cancelled">معطل</span>'}
                </div>
                <div class="drv-card-car${mine.length ? '' : ' is-empty'}">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7L5 12v5z"></path><circle cx="7.5" cy="17.5" r="1.5"></circle><circle cx="16.5" cy="17.5" r="1.5"></circle></svg>
                  <div>
                    ${mine.length ? `<ul class="drv-car-list">${mine.map((c, k) => {
                      const shared = carHolders(c.carId, u.id);
                      return `
                      <li>
                        <div class="drv-car-line">
                          <strong>${esc(carName(c.carId) || c.carId)}</strong>
                          ${k === 0 && mine.length > 1 ? '<span class="mem-tag is-custom">أساسية</span>' : ''}
                          ${c.plate ? EEPlate.show(c.plate, { size: 'sm', empty: false }) : ''}
                          ${c.color ? `<span class="mem-sub">${esc(c.color)}</span>` : ''}
                          ${canManage ? `<span class="drv-car-tools">${k > 0 ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-car-main="${esc(u.id)}" data-car="${esc(c.carId)}" title="اجعلها الأساسية">★</button>` : ''}<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-car-del="${esc(u.id)}" data-car="${esc(c.carId)}" aria-label="إزالة السيارة">✕</button></span>` : ''}
                        </div>
                        ${shared.length ? `<div class="drv-car-warn is-info">مشتركة مع ${shared.map((o) => esc(o.name)).join('، ')}</div>` : ''}
                      </li>`;
                    }).join('')}</ul>` : '<strong class="mem-sub">بدون سيارة خاصة</strong>'}
                    ${canManage ? `
                      <select class="adm-select drv-car-select" data-quick-car-add="${esc(u.id)}" aria-label="إضافة سيارة لـ ${esc(u.name)}" ${free.length ? '' : 'disabled'}>
                        <option value="">+ إضافة سيارة…</option>
                        ${free.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
                      </select>` : ''}
                  </div>
                </div>
                <div class="drv-card-foot">
                  ${canManage ? `
                    <select class="adm-select mem-quick" data-quick-rank="${esc(u.id)}" aria-label="رتبة ${esc(u.name)}">
                      <option value="" ${u.driverRank ? '' : 'selected'}>بدون رتبة</option>
                      ${ranks.map((rk) => `<option value="${esc(rk.id)}" ${u.driverRank === rk.id ? 'selected' : ''}>${esc(rk.label)}</option>`).join('')}
                    </select>
                    <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-dm-driver="${esc(u.id)}">رسالة</button>
                    <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-user="${esc(u.id)}">تعديل</button>
                  ` : (u.driverRankLabel ? `<span class="adm-driver-rank">${esc(u.driverRankLabel)}</span>` : '')}
                </div>
              </article>`;
            }).join('') : '<div style="color:var(--muted);padding:16px;">لا يوجد سائقون مسجلون بعد.</div>'}
          </div>
        </div>

        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>رتب السائقين</h2>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="addRankBtn">+ رتبة سائق</button>' : ''}
          </div>
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>الأولوية</th><th>الرتبة</th><th>السائقون</th><th>ملاحظات / مزايا</th><th></th></tr></thead>
              <tbody>
                ${ranks.map((rk) => `
                  <tr>
                    <td><strong>#${esc(rk.priority || 1)}</strong></td>
                    <td><span class="adm-driver-rank" style="border-color:${esc(rk.color || '#eebc45')}66;color:${esc(rk.color || '#eebc45')};">${esc(rk.label)}</span></td>
                    <td>${driversList.filter((d) => d.driverRank === rk.id).length}</td>
                    <td>${esc(rk.notes || '—')}</td>
                    <td>${canManage ? `<div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-rank-move="up" data-rank-id="${esc(rk.id)}" aria-label="تقديم">↑</button><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-rank-move="down" data-rank-id="${esc(rk.id)}" aria-label="تأخير">↓</button><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-rank="${esc(rk.id)}">تعديل</button><button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-rank="${esc(rk.id)}">حذف</button></div>` : ''}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
      },

      roles: () => `
        <div class="adm-panel">
          <div class="adm-panel-head">
            <div><h2>الرتب والصلاحيات</h2><small style="color:var(--muted);">كل رتبة تحدد ما يقدر يشوفه ويعدله أعضاؤها، والإشعارات اللي توصلهم افتراضياً.</small></div>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addRoleBtn">+ رتبة جديدة</button>' : ''}
          </div>
          <div class="role-cards">
            ${roles.map((r) => {
              const members = users.filter((u) => u.role === r.id);
              const evs = eventsFor(r.permissions || []);
              const evOn = evs.filter((ev) => r.notifyDefaults?.[ev.key] !== false).length;
              return `
              <article class="role-card" style="--c:${esc(r.color || '#eebc45')}">
                <div class="role-card-head">
                  <strong>${esc(r.label)}</strong>
                  ${r.builtin ? '<span class="mem-tag">أساسية</span>' : '<span class="mem-tag is-custom">مخصصة</span>'}
                </div>
                <div class="role-card-stats">
                  <div><b>${hasAll(r.permissions) ? 'الكل' : (r.permissions || []).length}</b><span>صلاحية</span></div>
                  <div><b>${members.length}</b><span>عضو</span></div>
                  <div><b>${evOn}/${evs.length}</b><span>إشعار</span></div>
                </div>
                <div class="role-card-members">${members.slice(0, 6).map((u) => avatar(u, r.color)).join('')}${members.length > 6 ? `<span class="mem-sub">+${members.length - 6}</span>` : ''}</div>
                ${canManage ? `
                  <div class="role-card-actions">
                    <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-role="${esc(r.id)}">تعديل الرتبة</button>
                    ${!r.builtin || (r.id !== 'developer' && r.id !== 'super_admin' && r.id !== 'driver') ? `<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-role="${esc(r.id)}">حذف</button>` : ''}
                  </div>` : ''}
              </article>`;
            }).join('')}
          </div>
        </div>`
    };

    contentEl.innerHTML = (views[usersView] || views.admins)();

    function bindSearch(inputId, selector, key) {
      document.getElementById(inputId)?.addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        contentEl.querySelectorAll(selector).forEach((el) => { el.style.display = !q || (el.dataset[key] || '').includes(q) ? '' : 'none'; });
      });
    }
    bindSearch('usrSearch', '#usrTable tbody tr', 'usrRow');
    bindSearch('drvSearch', '#drvCards .drv-card', 'drvRow');

    contentEl.querySelectorAll('[data-quick-role]').forEach((sel) => {
      sel.addEventListener('click', (e) => e.stopPropagation());
      sel.addEventListener('change', async () => {
        await api(`/api/admin/users/${encodeURIComponent(sel.dataset.quickRole)}`, { method: 'PATCH', body: JSON.stringify({ role: sel.value }) });
        showToast('تم تحديث رتبة العضو');
        renderUsers();
      });
    });
    contentEl.querySelectorAll('[data-quick-rank]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await api(`/api/admin/users/${encodeURIComponent(sel.dataset.quickRank)}`, { method: 'PATCH', body: JSON.stringify({ role: 'driver', driverRank: sel.value }) });
        showToast('تم تحديث رتبة السائق');
        renderUsers();
      });
    });
    // Cars are saved as the driver's whole list, so add / remove / reorder are all one PATCH.
    const saveCars = async (drv, list, msg) => {
      await api(`/api/admin/users/${encodeURIComponent(drv.id)}`, { method: 'PATCH', body: JSON.stringify({ cars: list }) });
      showToast(msg);
      renderUsers();
    };
    contentEl.querySelectorAll('[data-quick-car-add]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const drv = driversList.find((d) => d.id === sel.dataset.quickCarAdd);
        if (!drv || !sel.value) return;
        // Sharing a car between drivers is normal, so no confirmation — the card just shows who else has it.
        await saveCars(drv, [...(drv.cars || []), { carId: sel.value }], `تمت إضافة ${carName(sel.value)} لـ ${drv.name}`);
      });
    });
    document.getElementById('drvCards')?.addEventListener('click', async (e) => {
      const del = e.target.closest('[data-car-del]');
      const main = e.target.closest('[data-car-main]');
      const btn = del || main;
      if (!btn) return;
      const drv = driversList.find((d) => d.id === (del ? btn.dataset.carDel : btn.dataset.carMain));
      if (!drv) return;
      const carId = btn.dataset.car;
      if (del) await saveCars(drv, (drv.cars || []).filter((c) => c.carId !== carId), `تمت إزالة ${carName(carId)} من ${drv.name}`);
      else await saveCars(drv, [(drv.cars || []).find((c) => c.carId === carId), ...(drv.cars || []).filter((c) => c.carId !== carId)], `${carName(carId)} صارت السيارة الأساسية`);
    });

    // ----- Role editor -----
    function openRoleModal(role = null) {
      const isEdit = Boolean(role);
      const isAll = hasAll(role?.permissions);
      const activePerms = new Set(role?.permissions || []);
      const defaults = role?.notifyDefaults || {};
      modalBody.closest('.adm-modal')?.classList.add('frm-modal-wide');
      openModal(isEdit ? `تعديل الرتبة: ${role.label}` : 'رتبة جديدة', `
        <form id="roleEditorForm" class="mem-editor">
          <div class="adm-form-grid">
            <div class="adm-field"><label>اسم الرتبة</label><input id="reLabel" class="adm-input" value="${esc(role?.label || '')}" required placeholder="منسق كبار الشخصيات"></div>
            <div class="adm-field"><label>المعرّف (بالإنجليزية)</label><input id="reId" class="adm-input" dir="ltr" value="${esc(role?.id || '')}" ${isEdit ? 'disabled' : 'required'} placeholder="vip_coordinator"></div>
            <div class="adm-field"><label>لون الشارة</label><div class="mem-color"><input id="reColorPick" type="color" value="${esc(role?.color || '#eebc45')}"><input id="reColor" class="adm-input" dir="ltr" value="${esc(role?.color || '#eebc45')}" maxlength="7"></div></div>
          </div>
          <section class="mem-section">
            <div class="mem-section-head"><h3>الصلاحيات</h3><span class="mem-sub" id="rePermCount"></span></div>
            ${isAll ? '<div class="mem-note">هذه الرتبة تملك كل الصلاحيات تلقائياً ولا يمكن تقليصها.</div>' : `
              <input type="search" id="rePermSearch" class="adm-input" placeholder="ابحث عن صلاحية..." style="margin-bottom:10px;">
              <div class="perm-groups">
                ${Object.entries(permGroups).map(([grp, items]) => `
                  <div class="perm-group" data-perm-group>
                    <label class="perm-group-head"><input type="checkbox" data-group-all> <strong>${esc(grp)}</strong></label>
                    ${items.map((pm) => `<label class="perm-row" data-perm-label="${esc(pm.label.toLowerCase())}"><input type="checkbox" class="re-perm-cb" value="${esc(pm.id)}" ${activePerms.has(pm.id) ? 'checked' : ''}><span>${esc(pm.label)}</span></label>`).join('')}
                  </div>`).join('')}
              </div>`}
          </section>
          <section class="mem-section">
            <div class="mem-section-head"><h3>إشعارات الرتبة الافتراضية</h3><span class="mem-sub">يقدر أي عضو يغيّرها لنفسه من ملفه</span></div>
            <div class="notif-list" id="reNotifList"></div>
          </section>
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">حفظ الرتبة</button>
        </form>
      `);
      const form = document.getElementById('roleEditorForm');
      const currentPerms = () => (isAll ? ['*'] : [...form.querySelectorAll('.re-perm-cb:checked')].map((x) => x.value));
      const notifState = {};
      notifEvents.forEach((ev) => { notifState[ev.key] = defaults[ev.key] !== false; });
      function drawRoleNotifs() {
        const evs = eventsFor(currentPerms());
        document.getElementById('reNotifList').innerHTML = evs.length ? evs.map((ev) => `
          <label class="notif-row"><span>${esc(ev.label)}</span><span class="adm-switch"><input type="checkbox" data-re-ev="${esc(ev.key)}" ${notifState[ev.key] ? 'checked' : ''}><span class="adm-switch-track" aria-hidden="true"></span></span></label>`).join('')
          : '<div class="mem-note">لا توجد إشعارات متاحة بهذه الصلاحيات.</div>';
      }
      function syncGroups() {
        form.querySelectorAll('[data-perm-group]').forEach((g) => {
          const cbs = [...g.querySelectorAll('.re-perm-cb')];
          const on = cbs.filter((c) => c.checked).length;
          const all = g.querySelector('[data-group-all]');
          all.checked = on === cbs.length;
          all.indeterminate = on > 0 && on < cbs.length;
        });
        const cnt = document.getElementById('rePermCount');
        if (cnt) cnt.textContent = isAll ? 'كل الصلاحيات' : `${currentPerms().length} من ${allPermissions.length}`;
      }
      form.addEventListener('change', (e) => {
        if (e.target.matches('[data-group-all]')) {
          e.target.closest('[data-perm-group]').querySelectorAll('.re-perm-cb').forEach((c) => { c.checked = e.target.checked; });
        }
        if (e.target.matches('[data-re-ev]')) notifState[e.target.dataset.reEv] = e.target.checked;
        if (e.target.matches('.re-perm-cb, [data-group-all]')) { syncGroups(); drawRoleNotifs(); }
      });
      document.getElementById('rePermSearch')?.addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        form.querySelectorAll('.perm-row').forEach((r) => { r.style.display = !q || r.dataset.permLabel.includes(q) ? '' : 'none'; });
      });
      const pick = document.getElementById('reColorPick');
      const txt = document.getElementById('reColor');
      pick.addEventListener('input', () => { txt.value = pick.value; });
      txt.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(txt.value)) pick.value = txt.value; });
      syncGroups();
      drawRoleNotifs();
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const rid = isEdit ? role.id : document.getElementById('reId').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const events = {};
        notifEvents.forEach((ev) => { events[ev.key] = notifState[ev.key]; });
        await api(`/api/admin/rbac/roles/${encodeURIComponent(rid)}`, {
          method: 'PUT',
          body: JSON.stringify({ label: document.getElementById('reLabel').value, color: txt.value, permissions: currentPerms(), notify: { events } })
        });
        closeModal();
        showToast('تم حفظ الرتبة');
        renderUsers();
      });
    }

    function openRankModal(rank = null) {
      const isEdit = Boolean(rank);
      openModal(isEdit ? `تعديل رتبة السائق: ${rank.label}` : 'رتبة سائق جديدة', `
        <form id="rankEditorForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>اسم الرتبة</label><input id="rkLabel" class="adm-input" value="${esc(rank?.label || '')}" required placeholder="كابتن VIP"></div>
            <div class="adm-field"><label>المعرّف (بالإنجليزية)</label><input id="rkId" class="adm-input" dir="ltr" value="${esc(rank?.id || '')}" ${isEdit ? 'disabled' : 'required'} placeholder="royal_captain"></div>
            <div class="adm-field"><label>لون الشارة</label><input id="rkColor" type="color" class="adm-input" value="${esc(rank?.color || '#eebc45')}"></div>
            <div class="adm-field"><label>الأولوية (1 = الأعلى)</label><input id="rkPrio" type="number" min="1" max="99" class="adm-input" value="${esc(rank?.priority || 3)}"></div>
          </div>
          <div class="adm-field"><label>ملاحظات ومزايا الرتبة</label><input id="rkNotes" class="adm-input" value="${esc(rank?.notes || '')}" placeholder="مثال: أولوية رحلات المطار"></div>
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">حفظ رتبة السائق</button>
        </form>
      `);
      document.getElementById('rankEditorForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const rkid = isEdit ? rank.id : document.getElementById('rkId').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
        await api(`/api/admin/rbac/driver-ranks/${encodeURIComponent(rkid)}`, {
          method: 'PUT',
          body: JSON.stringify({
            label: document.getElementById('rkLabel').value,
            color: document.getElementById('rkColor').value,
            priority: Number(document.getElementById('rkPrio').value) || 3,
            notes: document.getElementById('rkNotes').value
          })
        });
        closeModal();
        showToast('تم حفظ رتبة السائق');
        renderUsers();
      });
    }

    // ----- Member editor: account, permissions, notifications, driver & vehicle, security -----
    function openUserModal(user = null, presetRole = '') {
      const isEdit = Boolean(user);
      const isSelf = isEdit && user.id === state.user.id;
      let role = user?.role || (presetRole === 'driver' ? 'driver' : 'booking_agent');
      const roleOptions = roles.filter((r) => (r.id !== 'developer' || state.user.role === 'developer'));
      // Permission overrides are kept per permission id: true = granted, false = revoked.
      const overrides = {};
      (user?.permOverrides?.grant || []).forEach((p) => { overrides[p] = true; });
      (user?.permOverrides?.revoke || []).forEach((p) => { overrides[p] = false; });
      const np = user?.notifyPrefs || { enabled: true, inApp: true, email: false, overrides: {} };
      const notifChoice = {};
      notifEvents.forEach((ev) => {
        const o = np.overrides?.[ev.key];
        notifChoice[ev.key] = o === true ? 'on' : o === false ? 'off' : 'inherit';
      });
      const myCars = (user?.cars || []).map((c) => ({ ...c }));
      let tab = presetRole === 'driver' || user?.role === 'driver' ? 'driver' : 'account';

      const rolePerms = () => roleById[role]?.permissions || [];
      const effective = () => {
        if (hasAll(rolePerms())) return ['*'];
        const set = new Set(rolePerms());
        Object.entries(overrides).forEach(([p, on]) => { if (on) set.add(p); else set.delete(p); });
        return [...set];
      };

      modalBody.closest('.adm-modal')?.classList.add('frm-modal-wide');
      openModal(isEdit ? user.name : (presetRole === 'driver' ? 'سائق جديد' : 'عضو جديد'), `
        <form id="userForm" class="mem-editor">
          ${isEdit ? `
            <div class="mem-hero">
              ${avatar(user, roleById[role]?.color)}
              <div><strong>${esc(user.name)}</strong><div class="mem-sub" dir="ltr">${esc(user.email)}</div></div>
              <span class="adm-role-pill" id="ueRolePill"></span>
            </div>` : ''}
          <div class="mem-tabs" role="tablist">
            ${[['account', 'الحساب والرتبة'], ['perms', 'الصلاحيات'], ['notifs', 'الإشعارات'], ['driver', 'السائق والسيارة'], ['security', 'الأمان']].map(([k, l]) => `<button type="button" class="mem-tab" role="tab" data-mem-tab="${k}">${l}</button>`).join('')}
          </div>

          <section class="mem-pane" data-mem-pane="account">
            <div class="adm-form-grid">
              <div class="adm-field"><label>الاسم الكامل</label><input id="uName" class="adm-input" value="${esc(user?.name || '')}" required></div>
              <div class="adm-field"><label>البريد الإلكتروني</label><input id="uEmail" type="email" dir="ltr" class="adm-input" value="${esc(user?.email || '')}" required></div>
              <div class="adm-field"><label>رقم الجوال</label><input id="uPhone" dir="ltr" class="adm-input" placeholder="+2010..." value="${esc(user?.phone || '')}"></div>
              <div class="adm-field">
                <label>الرتبة</label>
                <select id="uRole" class="adm-select" ${isSelf || user?.role === 'developer' && state.user.role !== 'developer' ? 'disabled' : ''}>
                  ${roleOptions.map((r) => `<option value="${esc(r.id)}" ${role === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
                </select>
              </div>
            </div>
            ${!isEdit ? `<div class="adm-field"><label>كلمة المرور (8 أحرف على الأقل)</label><input id="uPassNew" type="password" dir="ltr" class="adm-input" minlength="8" required autocomplete="new-password"></div>` : ''}
            <div class="adm-field"><label>ملاحظات داخلية عن العضو (ما تظهر له)</label><textarea id="uNotes" class="adm-textarea" rows="3" maxlength="1000" placeholder="مثال: يشتغل نوبة المطار، رقم طوارئ، رخصة تنتهي 2027">${esc(user?.staffNotes || '')}</textarea></div>
            ${isSelf ? '<div class="mem-note">هذا حسابك. لا يمكنك تغيير رتبتك أو صلاحياتك بنفسك.</div>' : ''}
          </section>

          <section class="mem-pane" data-mem-pane="perms">
            <div class="mem-section-head"><h3>صلاحيات هذا العضو</h3><span class="mem-sub" id="uePermCount"></span></div>
            <div class="mem-note" id="uePermNote"></div>
            <div class="perm-groups" id="uePerms"></div>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="uePermReset" style="margin-top:10px;">إرجاع لصلاحيات الرتبة</button>
          </section>

          <section class="mem-pane" data-mem-pane="notifs">
            <div class="notif-master">
              <label class="notif-row is-strong"><span>استلام الإشعارات</span><span class="adm-switch"><input type="checkbox" id="unEnabled" ${np.enabled !== false ? 'checked' : ''}><span class="adm-switch-track" aria-hidden="true"></span></span></label>
              <div class="notif-channels">
                <label class="cal-check"><input type="checkbox" id="unInApp" ${np.inApp !== false ? 'checked' : ''}> جرس لوحة التحكم</label>
                <label class="cal-check"><input type="checkbox" id="unEmail" ${np.email ? 'checked' : ''}> نسخة على البريد</label>
              </div>
            </div>
            <div class="mem-section-head"><h3>الأحداث</h3><span class="mem-sub">"حسب الرتبة" يتبع إعداد رتبة <b id="ueRoleName"></b></span></div>
            <div class="notif-list" id="ueNotifs"></div>
          </section>

          <section class="mem-pane" data-mem-pane="driver">
            <div class="adm-form-grid">
              <div class="adm-field">
                <label>رتبة السائق</label>
                <select id="uDriverRank" class="adm-select">
                  <option value="">بدون رتبة سائق</option>
                  ${ranks.map((rk) => `<option value="${esc(rk.id)}" ${user?.driverRank === rk.id ? 'selected' : ''}>${esc(rk.label)}</option>`).join('')}
                </select>
              </div>
              <div class="adm-field">
                <label>الحالة</label>
                <select id="uAvail" class="adm-select">
                  ${[['available', 'متاح للمهام'], ['busy', 'في مهمة حالياً'], ['off_duty', 'خارج الخدمة / إجازة']].map(([k, l]) => `<option value="${k}" ${(user?.availability || 'available') === k ? 'selected' : ''}>${l}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="mem-section-head"><h3>سيارات السائق</h3><span class="mem-sub">السيارة الأولى هي الأساسية · نفس السيارة تنفع لأكثر من سائق</span></div>
            <div class="drv-edit-cars" id="ueCars"></div>
            <div class="drv-edit-add">
              <select id="ueCarAdd" class="adm-select" aria-label="إضافة سيارة"></select>
            </div>
          </section>

          <section class="mem-pane" data-mem-pane="security">
            ${isEdit ? `
              <div class="adm-field"><label>كلمة مرور جديدة (اختياري — 8 أحرف على الأقل)</label><input id="uPass" type="password" dir="ltr" class="adm-input" minlength="8" autocomplete="new-password"></div>
              <label class="adm-toggle-card" style="margin-bottom:12px;">
                <span><strong>الحساب مفعّل</strong><br><small style="color:var(--muted);">إيقافه يسجّل خروج العضو فوراً ويمنعه من الدخول</small></span>
                <span class="adm-switch"><input type="checkbox" id="uActive" ${user.active ? 'checked' : ''} ${isSelf ? 'disabled' : ''}><span class="adm-switch-track" aria-hidden="true"></span></span>
              </label>
              <label class="adm-toggle-card" style="margin-bottom:12px;">
                <span><strong>إنهاء كل الجلسات الآن</strong><br><small style="color:var(--muted);">${user.activeSessions ? `${user.activeSessions} جلسة مفتوحة حالياً` : 'لا توجد جلسات مفتوحة'} · يحتاج يسجّل دخول من جديد</small></span>
                <span class="adm-switch"><input type="checkbox" id="uRevoke" ${isSelf || !user.activeSessions ? 'disabled' : ''}><span class="adm-switch-track" aria-hidden="true"></span></span>
              </label>
              ${canManage && user.role !== 'developer' || isSelf ? pwToolsHtml({ changedAt: user.password_changed_at, customer: false, canManage }) : ''}
              <div class="mem-meta-grid">
                <div><span>تاريخ الإضافة</span><b>${esc(fmtDate(user.created_at))}</b></div>
                <div><span>آخر دخول</span><b>${esc(fmtDate(user.last_login_at))}</b></div>
              </div>
              ${!isSelf && user.role !== 'developer' ? `
                <div class="mem-danger">
                  <div><strong>حذف العضو</strong><br><small>يحذف الحساب نهائياً ويُنهي جلساته. لا يمكن التراجع.</small></div>
                  <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" id="uDelete">حذف الحساب</button>
                </div>` : ''}
            ` : '<div class="mem-note">كلمة المرور تُحدد من تبويب "الحساب والرتبة".</div>'}
          </section>

          <div class="mem-savebar">
            <span class="mem-sub" id="ueSummary"></span>
            <button type="submit" class="adm-btn adm-btn-primary">${isEdit ? 'حفظ التعديلات' : 'إنشاء الحساب'}</button>
          </div>
        </form>
      `);

      const form = document.getElementById('userForm');
      const roleSel = document.getElementById('uRole');

      function showTab(k) {
        tab = k;
        form.querySelectorAll('[data-mem-tab]').forEach((b) => { const on = b.dataset.memTab === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
        form.querySelectorAll('[data-mem-pane]').forEach((p) => { p.hidden = p.dataset.memPane !== k; });
      }
      function drawPerms() {
        const base = rolePerms();
        const box = document.getElementById('uePerms');
        const note = document.getElementById('uePermNote');
        const locked = isSelf || hasAll(base);
        note.textContent = hasAll(base)
          ? `رتبة ${roleById[role]?.label || ''} تملك كل الصلاحيات تلقائياً.`
          : isSelf ? 'لا يمكنك تعديل صلاحياتك بنفسك.' : 'الصلاحيات المعلّمة "من الرتبة" تأتي مع الرتبة. أي تغيير هنا يطبّق على هذا العضو فقط.';
        document.getElementById('uePermReset').hidden = locked || !Object.keys(overrides).length;
        const eff = effective();
        box.innerHTML = Object.entries(permGroups).map(([grp, items]) => `
          <div class="perm-group">
            <div class="perm-group-head"><strong>${esc(grp)}</strong></div>
            ${items.map((pm) => {
              const fromRole = hasAll(base) || base.includes(pm.id);
              const on = hasAll(eff) || eff.includes(pm.id);
              const custom = pm.id in overrides && overrides[pm.id] !== fromRole;
              return `<label class="perm-row${custom ? ' is-custom' : ''}"><input type="checkbox" data-ue-perm="${esc(pm.id)}" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''}><span>${esc(pm.label)}</span>${custom ? `<em>${on ? 'مضافة له' : 'مسحوبة منه'}</em>` : (fromRole ? '<em class="is-role">من الرتبة</em>' : '')}</label>`;
            }).join('')}
          </div>`).join('');
        const customCount = Object.keys(overrides).filter((p) => overrides[p] !== (hasAll(base) || base.includes(p))).length;
        document.getElementById('uePermCount').textContent = hasAll(eff) ? 'كل الصلاحيات' : `${eff.length} من ${allPermissions.length}${customCount ? ` · ${customCount} مخصصة` : ''}`;
      }
      function drawNotifs() {
        const defs = roleById[role]?.notifyDefaults || {};
        document.getElementById('ueRoleName').textContent = roleById[role]?.label || role;
        const evs = eventsFor(effective());
        const box = document.getElementById('ueNotifs');
        const off = !document.getElementById('unEnabled').checked;
        box.classList.toggle('is-disabled', off);
        box.innerHTML = evs.length ? evs.map((ev) => {
          const roleOn = defs[ev.key] !== false;
          const c = notifChoice[ev.key];
          return `
            <div class="notif-row">
              <span>${esc(ev.label)}</span>
              <div class="seg" role="radiogroup" aria-label="${esc(ev.label)}">
                <button type="button" class="${c === 'inherit' ? 'on' : ''}" data-ne="${esc(ev.key)}" data-nv="inherit">حسب الرتبة <small>(${roleOn ? 'تشغيل' : 'إيقاف'})</small></button>
                <button type="button" class="${c === 'on' ? 'on' : ''}" data-ne="${esc(ev.key)}" data-nv="on">تشغيل</button>
                <button type="button" class="${c === 'off' ? 'on' : ''}" data-ne="${esc(ev.key)}" data-nv="off">إيقاف</button>
              </div>
            </div>`;
        }).join('') : '<div class="mem-note">صلاحيات هذا العضو لا تسمح له باستلام أي إشعار.</div>';
      }
      // The driver's cars, edited as a list (first = main). Each carries its own plate / colour / year / notes.
      function drawCars() {
        const box = document.getElementById('ueCars');
        box.innerHTML = myCars.length ? myCars.map((c, k) => {
          const shared = carHolders(c.carId, user?.id);
          return `
          <div class="drv-edit-car" data-ck="${k}">
            <div class="drv-edit-car-head">
              <strong>${esc(carName(c.carId) || c.carId)}</strong>
              ${k === 0 ? '<span class="mem-tag is-custom">أساسية</span>' : ''}
              ${shared.length ? `<span class="mem-sub">مشتركة مع ${shared.map((h) => esc(h.name)).join('، ')}</span>` : ''}
              <span class="drv-car-tools">
                ${k > 0 ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-ce="main" title="اجعلها الأساسية">★ أساسية</button>` : ''}
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-ce="up" ${k === 0 ? 'disabled' : ''} aria-label="تقديم">↑</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-ce="down" ${k === myCars.length - 1 ? 'disabled' : ''} aria-label="تأخير">↓</button>
                <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-ce="del" aria-label="إزالة">✕</button>
              </span>
            </div>
            ${(() => {
              const us = cars.find((x) => x.id === c.carId)?.units || [];
              if (!us.length) return '';
              const taken = (u) => (u.drivers || []).filter((d) => d.id !== user?.id);
              return `<div class="adm-field"><label>وحدة محددة من الأسطول (اختياري — تعبّي اللوحة واللون تلقائياً)</label><select class="adm-select" data-cf="unitId"><option value="">— بدون ربط بوحدة —</option>${us.map((u, i) => `<option value="${esc(u.id)}" ${c.unitId === u.id ? 'selected' : ''}>#${i + 1} ${esc(u.plate || 'بدون لوحة')}${u.color ? ` · ${esc(u.color)}` : ''}${taken(u).length ? ` — مع ${esc(taken(u).map((d) => d.name).join('، '))}` : ''}${u.status !== 'available' ? ` (${esc({ in_service: 'في الخدمة', maintenance: 'صيانة', out: 'خارج الخدمة' }[u.status] || '')})` : ''}</option>`).join('')}</select></div>`;
            })()}
            <div class="adm-form-grid">
              <div class="adm-field fu-plate-field"><label>رقم اللوحة</label>${EEPlate.field(c.plate || '', 'data-cf="plate"')}</div>
              <div class="adm-field"><label>اللون</label><input class="adm-input" data-cf="color" maxlength="30" value="${esc(c.color || '')}" placeholder="أسود"></div>
              <div class="adm-field"><label>سنة الصنع</label><input class="adm-input" data-cf="year" dir="ltr" inputmode="numeric" maxlength="4" value="${esc(c.year || '')}" placeholder="2024"></div>
              <div class="adm-field"><label>ملاحظات</label><input class="adm-input" data-cf="notes" maxlength="200" value="${esc(c.notes || '')}" placeholder="تأمين شامل حتى 2027"></div>
            </div>
          </div>`;
        }).join('') : '<div class="mem-note">ما في سيارة مسندة. اختر سيارة من القائمة بالأسفل.</div>';
        const free = cars.filter((c) => !myCars.some((m) => m.carId === c.id));
        const add = document.getElementById('ueCarAdd');
        add.innerHTML = `<option value="">+ إضافة سيارة…</option>${free.map((c) => { const h = carHolders(c.id, user?.id); return `<option value="${esc(c.id)}">${esc(c.name)}${h.length ? ` — مع ${esc(h.map((x) => x.name).join('، '))}` : ''}</option>`; }).join('')}`;
        add.disabled = !free.length;
      }
      function syncRoleUi() {
        const r = roleById[role];
        const pill = document.getElementById('ueRolePill');
        if (pill) { pill.textContent = r?.label || role; pill.style.color = r?.color || '#eebc45'; pill.style.borderColor = `${r?.color || '#eebc45'}55`; }
        const isDrv = role === 'driver';
        form.querySelector('[data-mem-tab="driver"]').hidden = !isDrv && !(user?.driverRank);
        if (tab === 'driver' && form.querySelector('[data-mem-tab="driver"]').hidden) showTab('account');
        drawPerms();
        drawNotifs();
      }

      form.querySelector('.mem-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-mem-tab]'); if (b) showTab(b.dataset.memTab); });
      roleSel?.addEventListener('change', () => {
        role = roleSel.value;
        Object.keys(overrides).forEach((k) => delete overrides[k]); // a new role starts from its own permissions
        syncRoleUi();
      });
      document.getElementById('uePerms').addEventListener('change', (e) => {
        const cb = e.target.closest('[data-ue-perm]');
        if (!cb) return;
        const p = cb.dataset.uePerm;
        const fromRole = rolePerms().includes(p);
        if (cb.checked === fromRole) delete overrides[p]; else overrides[p] = cb.checked;
        drawPerms();
        drawNotifs();
      });
      document.getElementById('uePermReset').addEventListener('click', () => { Object.keys(overrides).forEach((k) => delete overrides[k]); drawPerms(); drawNotifs(); });
      document.getElementById('ueNotifs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ne]');
        if (!b) return;
        notifChoice[b.dataset.ne] = b.dataset.nv;
        drawNotifs();
      });
      document.getElementById('unEnabled').addEventListener('change', drawNotifs);
      document.getElementById('ueCarAdd').addEventListener('change', (e) => {
        if (!e.target.value) return;
        myCars.push({ carId: e.target.value });
        drawCars();
        document.querySelector(`[data-ck="${myCars.length - 1}"] [data-eep-l]`)?.focus();
      });
      const carsBox = document.getElementById('ueCars');
      carsBox.addEventListener('input', (e) => {
        const row = e.target.closest('[data-ck]');
        if (row && e.target.dataset.cf) myCars[Number(row.dataset.ck)][e.target.dataset.cf] = e.target.value;
      });
      carsBox.addEventListener('change', (e) => {
        const sel = e.target.closest('select[data-cf="unitId"]');
        const row = sel?.closest('[data-ck]');
        if (!row) return;
        const mc = myCars[Number(row.dataset.ck)];
        const unit = (cars.find((x) => x.id === mc.carId)?.units || []).find((u) => u.id === sel.value);
        mc.unitId = sel.value;
        if (unit) Object.assign(mc, { plate: unit.plate || '', color: unit.color || '', year: unit.year || '' });
        drawCars();
      });
      carsBox.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ce]');
        if (!b) return;
        const k = Number(b.closest('[data-ck]').dataset.ck);
        if (b.dataset.ce === 'del') myCars.splice(k, 1);
        else if (b.dataset.ce === 'main') myCars.unshift(...myCars.splice(k, 1));
        else { const j = k + (b.dataset.ce === 'up' ? -1 : 1); if (j >= 0 && j < myCars.length) [myCars[k], myCars[j]] = [myCars[j], myCars[k]]; }
        drawCars();
      });

      showTab(tab);
      syncRoleUi();
      drawCars();
      if (isEdit) bindPwTools(form, `/api/admin/users/${encodeURIComponent(user.id)}/password`);

      document.getElementById('uDelete')?.addEventListener('click', async () => {
        const ok = await window.AdmUI.confirm({ title: 'حذف الحساب', message: `حذف حساب ${user.name} نهائياً؟ لا يمكن التراجع.`, confirmText: 'حذف الحساب', danger: true });
        if (!ok) return;
        await api(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' });
        closeModal();
        showToast('تم حذف الحساب', 'warning');
        renderUsers();
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const base = rolePerms();
        const grant = [];
        const revoke = [];
        Object.entries(overrides).forEach(([p, on]) => {
          if (on && !base.includes(p)) grant.push(p);
          if (!on && base.includes(p)) revoke.push(p);
        });
        const events = {};
        notifEvents.forEach((ev) => { events[ev.key] = notifChoice[ev.key]; });
        const showsDriver = !form.querySelector('[data-mem-tab="driver"]').hidden;
        const payload = {
          name: document.getElementById('uName').value,
          role,
          phone: document.getElementById('uPhone').value,
          notifyPrefs: {
            enabled: document.getElementById('unEnabled').checked,
            inApp: document.getElementById('unInApp').checked,
            email: document.getElementById('unEmail').checked,
            events
          }
        };
        if (showsDriver) {
          payload.driverRank = document.getElementById('uDriverRank').value;
          payload.cars = myCars;
          payload.availability = document.getElementById('uAvail').value;
        } else if (isEdit && role !== 'driver') {
          payload.cars = [];
        }
        payload.staffNotes = document.getElementById('uNotes').value;
        if (!isSelf && !hasAll(base)) payload.permOverrides = { grant, revoke };
        if (isEdit) {
          const pass = document.getElementById('uPass').value;
          if (pass && pass.length < 8) { showTab('security'); showToast('كلمة المرور لازم تكون 8 أحرف على الأقل', 'error'); return; }
          payload.email = document.getElementById('uEmail').value;
          payload.active = isSelf ? true : document.getElementById('uActive').checked;
          if (pass) payload.password = pass;
          if (document.getElementById('uRevoke')?.checked) payload.revokeSessions = true;
          if (isSelf) delete payload.role;
          await api(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
          showToast('تم حفظ التعديلات');
        } else {
          payload.email = document.getElementById('uEmail').value;
          payload.password = document.getElementById('uPassNew').value;
          await api('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) });
          showToast('تم إنشاء الحساب');
        }
        closeModal();
        renderUsers();
      });
    }

    if (canManage) {
      document.getElementById('pwPolicyBtn')?.addEventListener('click', async () => {
        const cur = await api('/api/admin/password-policy');
        openModal('سياسة كلمات المرور', `
          <div class="adm-field"><label>الحد الأدنى لطول كلمة المرور (6 – 64)</label><input id="pwMinLen" type="number" min="6" max="64" class="adm-input" value="${esc(cur.minLength)}"></div>
          <small style="display:block;color:var(--muted);margin-bottom:12px;">يسري على تسجيل العملاء الجدد وتغيير الكلمة وإعادة التعيين، وعلى الكلمات اللي تحددها الإدارة. الكلمات الحالية ما تتأثر.</small>
          <button type="button" class="adm-btn adm-btn-primary" id="pwMinSave">حفظ</button>`);
        document.getElementById('pwMinSave').addEventListener('click', async () => {
          try {
            await api('/api/admin/password-policy', { method: 'PUT', body: JSON.stringify({ minLength: Number(document.getElementById('pwMinLen').value) }) });
            showToast('تم حفظ السياسة');
            closeModal();
          } catch (err) { showToast(err.message || 'تعذّر الحفظ', 'error'); }
        });
      });
      document.getElementById('addAdminBtn')?.addEventListener('click', () => openUserModal(null, 'admin'));
      document.getElementById('addDriverBtn')?.addEventListener('click', () => openUserModal(null, 'driver'));
      document.getElementById('addRoleBtn')?.addEventListener('click', () => openRoleModal(null));
      document.getElementById('addRankBtn')?.addEventListener('click', () => openRankModal(null));
      // contentEl outlives each render, so drop the previous render's handler (its data would be stale).
      if (contentEl._usersClick) contentEl.removeEventListener('click', contentEl._usersClick);
      contentEl._usersClick = async (e) => {
        if (e.target.closest('select, a, input')) return;
        const edit = e.target.closest('[data-edit-user]');
        if (edit) { openUserModal(users.find((x) => x.id === edit.dataset.editUser)); return; }
        const er = e.target.closest('[data-edit-role]');
        if (er) { openRoleModal(roles.find((r) => r.id === er.dataset.editRole)); return; }
        const dr = e.target.closest('[data-del-role]');
        if (dr) {
          const members = users.filter((u) => u.role === dr.dataset.delRole).length;
          const ok = await window.AdmUI.confirm({ title: 'حذف الرتبة', message: members ? `في ${members} عضو على هذه الرتبة، وبينتقلون لرتبة أخرى. متأكد؟` : 'حذف هذه الرتبة؟', danger: true });
          if (!ok) return;
          await api(`/api/admin/rbac/roles/${encodeURIComponent(dr.dataset.delRole)}`, { method: 'DELETE' });
          showToast('تم حذف الرتبة', 'warning');
          renderUsers();
          return;
        }
        const ek = e.target.closest('[data-edit-rank]');
        if (ek) { openRankModal(ranks.find((r) => r.id === ek.dataset.editRank)); return; }
        const mv = e.target.closest('[data-rank-move]');
        if (mv) {
          const ids = ranks.map((r) => r.id);
          const i = ids.indexOf(mv.dataset.rankId);
          const j = i + (mv.dataset.rankMove === 'up' ? -1 : 1);
          if (i < 0 || j < 0 || j >= ids.length) return;
          [ids[i], ids[j]] = [ids[j], ids[i]];
          await api('/api/admin/rbac/driver-ranks-order', { method: 'POST', body: JSON.stringify({ order: ids }) });
          renderUsers();
          return;
        }
        const dk = e.target.closest('[data-del-rank]');
        if (dk) {
          const holders = users.filter((x) => x.driverRank === dk.dataset.delRank).length;
          const ok = await window.AdmUI.confirm({ title: 'حذف رتبة السائق', message: holders ? `بتنحذف الرتبة وبيصير ${holders} سائق بدون رتبة (ما بيتغير فيهم شي ثاني).` : 'حذف رتبة السائق هذه؟', danger: true });
          if (!ok) return;
          const dr = await api(`/api/admin/rbac/driver-ranks/${encodeURIComponent(dk.dataset.delRank)}`, { method: 'DELETE' });
          showToast(dr.cleared ? `تم حذف الرتبة، و${dr.cleared} سائق صاروا بدون رتبة` : 'تم حذف رتبة السائق', 'warning');
          renderUsers();
          return;
        }
        const dm = e.target.closest('[data-dm-driver]');
        if (dm) {
          const drv = users.find((x) => x.id === dm.dataset.dmDriver);
          if (!drv) return;
          openModal(`رسالة إلى ${drv.name}`, `
            <form id="dmDriverForm">
              <div class="adm-field"><label>الموضوع</label><input id="dmDrvSub" class="adm-input" value="توجيه مباشر من الإدارة" required></div>
              <div class="adm-field"><label>نص الرسالة</label><textarea id="dmDrvMsg" class="adm-textarea" rows="3" required></textarea></div>
              <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">إرسال</button>
            </form>`);
          document.getElementById('dmDriverForm').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            await api('/api/admin/support/dm', { method: 'POST', body: JSON.stringify({ driverId: drv.id, subject: document.getElementById('dmDrvSub').value, message: document.getElementById('dmDrvMsg').value }) });
            closeModal();
            showToast(`تم إرسال الرسالة إلى ${drv.name}`);
          });
        }
      };
      contentEl.addEventListener('click', contentEl._usersClick);
    }
  }

  async function renderAudit() {
    const data = await api('/api/admin/audit');
    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head"><h2>سجل التدقيق الأمني (Audit Log)</h2></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>المستخدم</th><th>الرتبة</th><th>الإجراء</th><th>الهدف</th><th>التفاصيل</th><th>IP</th><th>الوقت</th></tr></thead>
            <tbody>
              ${(data.logs || []).map((l) => `
                <tr>
                  <td>${esc(l.user_email)}</td>
                  <td>${esc(l.user_role)}</td>
                  <td><code>${esc(l.action)}</code></td>
                  <td>${esc(l.target || '—')}</td>
                  <td>${esc(l.details || '—')}</td>
                  <td dir="ltr">${esc(l.ip || '—')}</td>
                  <td>${esc(fmtDate(l.created_at))}</td>
                </tr>
              `).join('') || '<tr><td colspan="7">لا توجد سجلات.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  async function renderCustomers() {
    const data = await api('/api/admin/customers');
    const customers = data.customers || [];
    const canManage = hasPerm('users.manage');
    let filterMode = 'all';

    const verifiedCnt = customers.filter((c) => c.emailVerified).length;
    const googleCnt = customers.filter((c) => c.googleLinked).length;
    const suspendedCnt = customers.filter((c) => c.suspended).length;

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">إجمالي العملاء</div><div class="kpi-val">${esc(customers.length)}</div><div class="kpi-sub">حسابات مسجلة بالبوابة</div></div>
        <div class="kpi-card"><div class="kpi-label">حسابات موثقة</div><div class="kpi-val">${esc(verifiedCnt)}</div><div class="kpi-sub">تحقق البريد مكتمل</div></div>
        <div class="kpi-card"><div class="kpi-label">مرتبطة بـ Google</div><div class="kpi-val">${esc(googleCnt)}</div><div class="kpi-sub">دخول سريع عبر Google</div></div>
        <div class="kpi-card"><div class="kpi-label">حسابات موقوفة</div><div class="kpi-val">${esc(suspendedCnt)}</div><div class="kpi-sub">تم إيقاف دخولها</div></div>
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>إدارة بيانات العملاء والتحكم الكامل (${customers.length})</h2>
          <div class="adm-toolbar">
            <input type="search" id="custSearch" class="adm-input" placeholder="بحث بالاسم أو البريد أو الجوال..." style="width:240px;">
            <a href="/api/admin/tools/export/customers" class="adm-btn adm-btn-ghost adm-btn-sm">تصدير CSV</a>
          </div>
        </div>
        <div class="adm-cat-pills" id="custFilterPills" style="margin-bottom:14px;">
          <button type="button" class="adm-cat-pill active" data-cf="all">الكل (${customers.length})</button>
          <button type="button" class="adm-cat-pill" data-cf="verified">موثق (${verifiedCnt})</button>
          <button type="button" class="adm-cat-pill" data-cf="unverified">غير موثق (${customers.length - verifiedCnt})</button>
          <button type="button" class="adm-cat-pill" data-cf="suspended">موقوف (${suspendedCnt})</button>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل</th><th>البريد الإلكتروني</th><th>الدولة والجوال</th><th>المحفظة</th><th>الحماية والأجهزة</th><th>الحجوزات</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody id="custTbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = document.getElementById('custTbody');
    const searchEl = document.getElementById('custSearch');

    function draw() {
      const q = searchEl.value.trim().toLowerCase();
      const rows = customers.filter((c) => {
        if (filterMode === 'verified' && !c.emailVerified) return false;
        if (filterMode === 'unverified' && c.emailVerified) return false;
        if (filterMode === 'suspended' && !c.suspended) return false;
        if (q && !`${c.name} ${c.email} ${c.phone} ${c.country}`.toLowerCase().includes(q)) return false;
        return true;
      });
      tbody.innerHTML = rows.length ? rows.map((c) => `
        <tr>
          <td>
            <strong>${esc(c.name)}</strong>
            ${c.staffRole === 'driver'
              ? `<div><span class="badge badge-contacted" style="margin-top:3px;">سائق${c.driverRankLabel ? `: ${esc(c.driverRankLabel)}` : ''}</span></div>`
              : c.staffRole
                ? `<div><span class="badge badge-confirmed" style="margin-top:3px;">إداري: ${esc(c.staffRoleLabel)}</span></div>`
                : ''}
            <div style="font-size:11px;color:var(--muted);">منذ ${esc(fmtDate(c.createdAt))}</div>
          </td>
          <td dir="ltr">${esc(c.email)}</td>
          <td><div style="display:flex;align-items:center;gap:6px;">${renderCountryFlag(c.country)}<span dir="ltr">${esc(c.phone ? `${c.phoneCountry} ${c.phone}` : '—')}</span></div></td>
          <td><strong dir="ltr" style="color:var(--gold);">$${esc(c.walletBalanceUsd || 0)}</strong></td>
          <td>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${c.googleLinked ? '<span class="badge badge-contacted">Google</span>' : ''}
              ${c.otpEnabled ? '<span class="badge badge-confirmed">OTP</span>' : ''}
              <span class="badge badge-pending">${esc(c.activeSessions)} جهاز</span>
            </div>
          </td>
          <td><strong>${esc(c.bookingsCount)}</strong></td>
          <td>
            ${c.suspended
              ? '<span class="badge badge-cancelled">موقوف</span>'
              : c.emailVerified
                ? '<span class="badge badge-confirmed">نشط وموثق</span>'
                : '<span class="badge badge-pending">بانتظار التوثيق</span>'}
          </td>
          <td>
            <div style="display:flex;gap:6px;">
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-manage-cust="${esc(c.id)}">إدارة كاملة</button>
              ${canManage ? `<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-grant-cust="${esc(c.id)}">منح رتبة</button>` : ''}
              ${canManage ? `<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-cust="${esc(c.id)}">حذف</button>` : ''}
            </div>
          </td>
        </tr>
      `).join('') : '<tr><td colspan="7" style="color:var(--muted);">لا توجد حسابات مطابقة للبحث.</td></tr>';

      tbody.querySelectorAll('[data-grant-cust]').forEach((b) => {
        b.addEventListener('click', async () => {
          const cust = customers.find((x) => x.id === b.dataset.grantCust);
          if (!cust) return;
          const [rbac, flRes] = await Promise.all([
            api('/api/admin/rbac').catch(() => ({ roles: [], driverRanks: [] })),
            api('/api/admin/fleet').catch(() => ({ cars: [] }))
          ]);
          const adminRoles = (rbac.roles || []).filter((r) => r.id !== 'driver' && (r.id !== 'developer' || state.user.role === 'developer'));
          const availRanks = rbac.driverRanks || [];
          const fleetCars = flRes.cars || [];
          let grantType = cust.staffRole === 'driver' ? 'driver' : 'admin';

          openModal(`منح وتعيين رتبة لـ: ${cust.name}`, `
            <form id="grantRoleForm">
              <p style="font-size:12.5px;color:var(--muted);margin-top:0;">حساب العميل: <strong dir="ltr" style="color:#fff;">${esc(cust.email)}</strong></p>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">
                <button type="button" class="adm-btn ${grantType === 'admin' ? 'adm-btn-primary' : 'adm-btn-ghost'}" id="grTabAdmin">رتبة إدارية (مشرف)</button>
                <button type="button" class="adm-btn ${grantType === 'driver' ? 'adm-btn-primary' : 'adm-btn-ghost'}" id="grTabDriver">رتبة سائق (منصة السائقين)</button>
              </div>
              <div id="grAdminPane" style="display:${grantType === 'admin' ? 'grid' : 'none'};gap:10px;margin-bottom:12px;">
                <div class="adm-field" style="margin:0;">
                  <label>اختر الرتبة الإدارية</label>
                  <select id="grRole" class="adm-select">
                    ${adminRoles.map((r) => `<option value="${esc(r.id)}" ${cust.staffRole === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div id="grDriverPane" style="display:${grantType === 'driver' ? 'grid' : 'none'};gap:10px;margin-bottom:12px;">
                <div class="adm-field" style="margin:0;">
                  <label>اختر رتبة السائق</label>
                  <select id="grRank" class="adm-select">
                    <option value="">بدون رتبة</option>
                    ${availRanks.map((rk) => `<option value="${esc(rk.id)}" ${cust.driverRank === rk.id ? 'selected' : ''}>${esc(rk.label)}</option>`).join('')}
                  </select>
                </div>
                <div class="adm-field" style="margin:0;">
                  <label>السيارة المخصصة للسائق (اختياري)</label>
                  <select id="grCar" class="adm-select">
                    <option value="">— غير محددة —</option>
                    ${fleetCars.map((car) => `<option value="${esc(car.id)}" ${cust.assignedCarId === car.id ? 'selected' : ''}>${esc(car.name)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="adm-field">
                <label>كلمة مرور للدخول (اختياري - 8 أحرف على الأقل)</label>
                <input id="grPass" type="password" dir="ltr" class="adm-input" placeholder="اتركه فارغاً للتعيين التلقائي">
              </div>
              <div style="display:flex;gap:8px;">
                <button type="submit" class="adm-btn adm-btn-primary" style="flex:1;">حفظ ومنح الرتبة</button>
                ${cust.staffRole && cust.staffRole !== 'developer' ? '<button type="button" id="grRevokeBtn" class="adm-btn adm-btn-danger">سحب الرتبة</button>' : ''}
              </div>
            </form>
          `);

          const tabAdm = document.getElementById('grTabAdmin');
          const tabDrv = document.getElementById('grTabDriver');
          const paneAdm = document.getElementById('grAdminPane');
          const paneDrv = document.getElementById('grDriverPane');
          const setType = (t) => {
            grantType = t;
            tabAdm.className = `adm-btn ${t === 'admin' ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
            tabDrv.className = `adm-btn ${t === 'driver' ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
            paneAdm.style.display = t === 'admin' ? 'grid' : 'none';
            paneDrv.style.display = t === 'driver' ? 'grid' : 'none';
          };
          tabAdm.addEventListener('click', () => setType('admin'));
          tabDrv.addEventListener('click', () => setType('driver'));

          document.getElementById('grRevokeBtn')?.addEventListener('click', async () => {
            if (!(await window.AdmUI.confirm({ title: 'سحب الرتبة', message: `سيفقد ${cust.name || 'العميل'} صلاحيات لوحة التحكم فوراً.`, confirmText: 'سحب الرتبة', cancelText: 'إلغاء', danger: true }))) return;
            await api(`/api/admin/customers/${encodeURIComponent(cust.id)}/grant-role`, { method: 'DELETE' });
            closeModal();
            showToast(`تم سحب الرتبة من ${cust.name}`);
            renderCustomers();
          });

          document.getElementById('grantRoleForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const isDrv = grantType === 'driver';
            await api(`/api/admin/customers/${encodeURIComponent(cust.id)}/grant-role`, {
              method: 'POST',
              body: JSON.stringify({
                role: isDrv ? 'driver' : document.getElementById('grRole').value,
                driverRank: isDrv ? document.getElementById('grRank').value : '',
                assignedCarId: isDrv ? document.getElementById('grCar').value : '',
                password: document.getElementById('grPass').value
              })
            });
            closeModal();
            showToast(`تم منح ${cust.name} الرتبة بنجاح`);
            renderCustomers();
          });
        });
      });

      tbody.querySelectorAll('[data-manage-cust]').forEach((b) => {
        b.addEventListener('click', async () => {
          const detail = await api(`/api/admin/customers/${encodeURIComponent(b.dataset.manageCust)}`);
          const cust = detail.customer;
          const sessions = detail.sessions || [];
          const custBookings = detail.bookings || [];
          const custStats = detail.stats || { bookingsCount: 0, completedCount: 0, cancelledCount: 0, spendUsd: 0 };
          const custActivity = detail.activity || [];
          const ST_LABEL = { pending: 'قيد المراجعة', contacted: 'تم التواصل', confirmed: 'مؤكد', completed: 'مكتمل', cancelled: 'ملغي' };
          openModal(`تحكم كامل بالعميل: ${cust.name}`, `
            <div class="adm-cust-360">
              <div class="adm-cust-stats">
                <div><b>${custStats.bookingsCount}</b><small>حجوزات</small></div>
                <div><b>${custStats.completedCount}</b><small>مكتملة</small></div>
                <div><b>${custStats.cancelledCount}</b><small>ملغاة</small></div>
                <div><b dir="ltr">$${Number(custStats.spendUsd || 0).toLocaleString('en-US')}</b><small>إجمالي الإنفاق</small></div>
              </div>
              <div class="adm-cust-cols">
                <section>
                  <h4>سجل الحجوزات</h4>
                  ${custBookings.length ? `<div class="adm-cust-list">${custBookings.map((bk) => `
                    <button type="button" class="adm-cust-row" data-cust-booking="${esc(bk.id)}">
                      <span><strong>${esc(bk.carName || 'حجز')}</strong><small dir="ltr">#${esc(String(bk.id).slice(0, 8))} · ${esc(bk.date || fmtDate(bk.createdAt))}</small></span>
                      ${statusBadge(bk.status)}
                    </button>`).join('')}</div>` : '<div class="adm-cust-empty">لا توجد حجوزات مرتبطة بهذا العميل.</div>'}
                </section>
                <section>
                  <h4>آخر النشاطات</h4>
                  ${custActivity.length ? `<ol class="adm-cust-timeline">${custActivity.map((a) => `
                    <li class="ev-${esc(a.eventType)}"><strong>${esc(a.title)}</strong>${a.body ? `<small>${esc(a.body)}</small>` : ''}<time>${esc(fmtDate(a.createdAt))}</time></li>`).join('')}</ol>` : '<div class="adm-cust-empty">لا توجد نشاطات مسجلة بعد.</div>'}
                </section>
              </div>
            </div>
            <form id="custEditForm">
              <div class="adm-form-grid">
                <div class="adm-field"><label>الاسم الكامل</label><input id="ceName" class="adm-input" value="${esc(cust.name)}" required></div>
                <div class="adm-field"><label>رمز الدولة (ISO)</label><input id="ceCountry" dir="ltr" class="adm-input" value="${esc(cust.country || 'EG')}"></div>
                <div class="adm-field"><label>مفتاح الجوال</label><input id="cePhoneCo" dir="ltr" class="adm-input" value="${esc(cust.phoneCountry || '+20')}"></div>
                <div class="adm-field"><label>رقم الجوال</label><input id="cePhone" dir="ltr" class="adm-input" value="${esc(cust.phone || '')}"></div>
              </div>
              <div class="adm-form-grid" style="margin-bottom:14px;">
                <label class="adm-toggle-card"><span><strong>موثق البريد</strong></span><span class="adm-switch"><input type="checkbox" id="ceVer" ${cust.emailVerified ? 'checked' : ''}><span class="adm-switch-track"></span></span></label>
                <label class="adm-toggle-card"><span><strong>تفعيل تحقق OTP</strong></span><span class="adm-switch"><input type="checkbox" id="ceOtp" ${cust.otpEnabled ? 'checked' : ''}><span class="adm-switch-track"></span></span></label>
              </div>
              <label class="adm-toggle-card adm-danger-card" style="margin-bottom:14px;">
                <span><strong>إيقاف / حظر الحساب</strong><br><small style="color:var(--muted);">يمنع الدخول ويطرد كافة الجلسات فوراً</small></span>
                <span class="adm-switch"><input type="checkbox" id="ceSusp" ${cust.suspended ? 'checked' : ''}><span class="adm-switch-track"></span></span>
              </label>
              ${canManage ? '<button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">حفظ التعديلات</button>' : ''}
            </form>
            <div style="margin-top:16px;padding:12px;border:1px solid rgba(238,188,69,.24);border-radius:4px;background:rgba(238,188,69,.04);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong style="font-size:13px;color:var(--gold);">محفظة العميل اليدوية</strong>
                <strong id="ceWalletBal" dir="ltr" style="font-size:15px;color:#fff;">$${esc(cust.walletBalanceUsd || 0)}</strong>
              </div>
              ${canManage ? `
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                  <input id="ceWalletAmt" type="number" min="1" step="5" class="adm-input" placeholder="المبلغ USD" style="width:115px;">
                  <input id="ceWalletDesc" class="adm-input" placeholder="السبب (مثال: شحن يدوي / تعويض)" style="flex:1;min-width:140px;">
                  <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="ceWalletAdd">+ إضافة</button>
                  <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" id="ceWalletSub">- خصم</button>
                </div>
              ` : ''}
            </div>
            ${pwToolsHtml({ hasPassword: cust.hasPassword, changedAt: cust.passwordChangedAt, customer: true, canManage })}
            <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border-soft);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <strong style="font-size:13.5px;color:var(--gold);">الأجهزة المتصلة (${sessions.length})</strong>
                ${canManage && sessions.length ? '<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" id="kickAllSessBtn">طرد جميع الأجهزة</button>' : ''}
              </div>
              ${sessions.length ? sessions.map((s) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;background:#0a0a0a;border:1px solid var(--border-soft);border-radius:4px;margin-bottom:6px;font-size:12px;">
                  <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;">
                    <div dir="ltr">${esc(s.ip || 'IP')}</div>
                    <div style="color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(String(s.userAgent || '').slice(0, 58))}</div>
                  </div>
                  ${canManage ? `<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-kick-sess="${esc(s.tokenHash)}">طرد</button>` : ''}
                </div>
              `).join('') : '<div style="color:var(--muted);font-size:12px;">لا توجد جلسات نشطة حالياً.</div>'}
            </div>
          `);

          bindPwTools(modalBody, `/api/admin/customers/${encodeURIComponent(cust.id)}/password`);

          document.querySelectorAll('[data-cust-booking]').forEach((rowBtn) => rowBtn.addEventListener('click', async () => {
            closeModal();
            await openNotificationTarget({ linkTab: 'bookings', refId: rowBtn.dataset.custBooking });
          }));

          document.getElementById('custEditForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!canManage) return;
            await api(`/api/admin/customers/${encodeURIComponent(cust.id)}`, {
              method: 'PATCH',
              body: JSON.stringify({
                name: document.getElementById('ceName').value,
                country: document.getElementById('ceCountry').value,
                phoneCountry: document.getElementById('cePhoneCo').value,
                phone: document.getElementById('cePhone').value,
                emailVerified: document.getElementById('ceVer').checked,
                otpEnabled: document.getElementById('ceOtp').checked,
                suspended: document.getElementById('ceSusp').checked
              })
            });
            showToast('تم حفظ بيانات العميل بنجاح');
            closeModal();
            renderCustomers();
          });

          const doWalletAdj = async (mode) => {
            const amt = Number(document.getElementById('ceWalletAmt')?.value) || 0;
            if (amt <= 0) { showToast('أدخل مبلغاً صحيحاً أكبر من 0', 'danger'); return; }
            const desc = document.getElementById('ceWalletDesc')?.value?.trim() || '';
            const res = await api(`/api/admin/customers/${encodeURIComponent(cust.id)}/wallet`, {
              method: 'POST',
              body: JSON.stringify({ mode, amountUsd: amt, description: desc })
            });
            document.getElementById('ceWalletBal').textContent = `$${res.balanceUsd}`;
            showToast(mode === 'credit' ? `تمت إضافة $${amt} للمحفظة` : `تم خصم $${amt} من المحفظة`);
            renderCustomers();
          };
          document.getElementById('ceWalletAdd')?.addEventListener('click', () => doWalletAdj('credit'));
          document.getElementById('ceWalletSub')?.addEventListener('click', () => doWalletAdj('debit'));

          document.getElementById('kickAllSessBtn')?.addEventListener('click', async () => {
            if (!(await window.AdmUI.confirm({ title: 'طرد جميع الأجهزة', message: 'سيتم تسجيل خروج العميل من كل أجهزته، وسيحتاج لتسجيل الدخول من جديد.', confirmText: 'طرد الكل', cancelText: 'إلغاء', danger: true }))) return;
            await api(`/api/admin/customers/${encodeURIComponent(cust.id)}/sessions/all`, { method: 'DELETE' });
            showToast('تم طرد جميع أجهزة العميل');
            closeModal();
            renderCustomers();
          });

          document.querySelectorAll('[data-kick-sess]').forEach((kb) => {
            kb.addEventListener('click', async () => {
              await api(`/api/admin/customers/${encodeURIComponent(cust.id)}/sessions/${encodeURIComponent(kb.dataset.kickSess)}`, { method: 'DELETE' });
              showToast('تم طرد الجهاز');
              closeModal();
              renderCustomers();
            });
          });
        });
      });

      tbody.querySelectorAll('[data-del-cust]').forEach((b) => {
        b.addEventListener('click', async () => {
          const ok = await window.AdmUI.confirm({
            title: 'حذف حساب عميل نهائياً',
            message: 'سيتم حذف حساب العميل وجلساته بالكامل ولا يمكن التراجع.',
            confirmText: 'حذف الحساب',
            cancelText: 'إلغاء',
            danger: true
          });
          if (!ok) return;
          await api(`/api/admin/customers/${encodeURIComponent(b.dataset.delCust)}`, { method: 'DELETE' });
          showToast('تم حذف حساب العميل', 'warning');
          renderCustomers();
        });
      });
    }

    document.getElementById('custFilterPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cf]');
      if (!btn) return;
      filterMode = btn.dataset.cf;
      document.querySelectorAll('#custFilterPills .adm-cat-pill').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      draw();
    });
    searchEl.addEventListener('input', draw);
    draw();
  }

  async function renderTools() {
    const sys = await api('/api/admin/tools/system');
    const dbs = sys.dbs || {};
    const ast = sys.assets || {};
    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">بيئة التشغيل</div><div class="kpi-val" style="font-size:20px;" dir="ltr">${esc(sys.nodeVersion || 'Node')}</div><div class="kpi-sub">مدة التشغيل: ${esc(Math.floor((sys.uptimeSec || 0) / 60))} دقيقة</div></div>
        <div class="kpi-card"><div class="kpi-label">استهلاك الذاكرة</div><div class="kpi-val">${esc(sys.memoryMb || 0)} MB</div><div class="kpi-sub">أداء الخادم المباشر</div></div>
        <div class="kpi-card"><div class="kpi-label">قواعد البيانات SQLite</div><div class="kpi-val">${esc(Math.round((dbs.adminKb || 0) + (dbs.customersKb || 0) + (dbs.bookingsKb || 0)))} KB</div><div class="kpi-sub">إدارة: ${esc(dbs.adminKb)}KB · عملاء: ${esc(dbs.customersKb)}KB</div></div>
        <div class="kpi-card"><div class="kpi-label">صور وموارد الأصول</div><div class="kpi-val">${esc(ast.totalMb || 0)} MB</div><div class="kpi-sub">إجمالي الملفات: ${esc(ast.count || 0)} صورة</div></div>
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head"><h2>أدوات التصدير السريع والتقارير (CSV)</h2></div>
        <div class="adm-quick-bar">
          <a href="/api/admin/tools/export/bookings" class="adm-btn adm-btn-primary adm-btn-sm">تصدير سجل الحجوزات (Excel CSV)</a>
          <a href="/api/admin/tools/export/customers" class="adm-btn adm-btn-ghost adm-btn-sm">تصدير قائمة العملاء (Excel CSV)</a>
          <a href="/api/admin/tools/export/analytics" class="adm-btn adm-btn-ghost adm-btn-sm">تصدير إحصائيات الدول (Excel CSV)</a>
        </div>
      </div>
    `;
  }

  async function renderRefunds() {
    const data = await api('/api/admin/refunds');
    const list = data.refunds || [];
    const canManage = hasPerm('bookings.manage');
    const LABELS = { pending: 'قيد المراجعة', approved: 'مقبول', refunded: 'تم الاسترجاع', rejected: 'مرفوض' };
    const CLS = { pending: 'pending', approved: 'contacted', refunded: 'confirmed', rejected: 'cancelled' };

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head"><h2>طلبات الاسترجاع (${list.length})</h2></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>المرجع</th><th>رقم الحجز</th><th>العميل</th><th>الجوال</th><th>وسيلة الدفع</th><th>الحالة</th><th>ARN</th><th>إجراءات</th></tr></thead>
            <tbody>
              ${list.length ? list.map((r) => `
                <tr>
                  <td dir="ltr"><code>${esc(r.reference_code)}</code></td>
                  <td dir="ltr">${esc(r.booking_ref)}</td>
                  <td><strong>${esc(r.name)}</strong></td>
                  <td dir="ltr">${esc(r.phone)}</td>
                  <td>${esc(r.payment_method)}</td>
                  <td><span class="badge badge-${esc(CLS[r.status] || 'pending')}">${esc(LABELS[r.status] || r.status)}</span></td>
                  <td dir="ltr">${esc(r.refund_arn || '—')}</td>
                  <td><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-view-rf="${esc(r.id)}">تفاصيل</button></td>
                </tr>
              `).join('') : '<tr><td colspan="8" style="color:var(--muted);">لا توجد طلبات استرجاع بعد.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    contentEl.querySelectorAll('[data-view-rf]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = list.find((x) => x.id === b.dataset.viewRf);
        if (!item) return;
        openModal(`طلب استرجاع: ${item.reference_code}`, `
          <p style="font-size:13px;color:var(--muted);margin-top:0;">رقم الحجز: <strong>${esc(item.booking_ref)}</strong> | وسيلة الدفع: ${esc(item.payment_method)}</p>
          <pre style="white-space:pre-wrap;background:#09090b;padding:14px;border-radius:10px;border:1px solid var(--border-soft);font-size:13px;">${esc(item.reason)}</pre>
          ${canManage ? `
            <form id="rfEditForm" style="margin-top:14px;">
              <div class="adm-field">
                <label>الحالة</label>
                <select id="rfSt" class="adm-select">
                  <option value="pending" ${item.status === 'pending' ? 'selected' : ''}>قيد المراجعة</option>
                  <option value="approved" ${item.status === 'approved' ? 'selected' : ''}>مقبول</option>
                  <option value="refunded" ${item.status === 'refunded' ? 'selected' : ''}>تم الاسترجاع</option>
                  <option value="rejected" ${item.status === 'rejected' ? 'selected' : ''}>مرفوض</option>
                </select>
              </div>
              <div class="adm-field"><label>رقم مرجع البنك / ARN</label><input id="rfArn" class="adm-input" dir="ltr" value="${esc(item.refund_arn || '')}" placeholder="ARN / Bank Ref"></div>
              <div class="adm-field"><label>ملاحظات داخلية</label><textarea id="rfNotes" class="adm-textarea" rows="2">${esc(item.staff_notes || '')}</textarea></div>
              <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">حفظ التحديث</button>
            </form>
          ` : ''}
        `);
        const form = document.getElementById('rfEditForm');
        if (form) {
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            await api(`/api/admin/refunds/${encodeURIComponent(item.id)}`, {
              method: 'PATCH',
              body: JSON.stringify({
                status: document.getElementById('rfSt').value,
                refundArn: document.getElementById('rfArn').value,
                staffNotes: document.getElementById('rfNotes').value
              })
            });
            closeModal();
            showToast('تم تحديث طلب الاسترجاع');
            renderRefunds();
          });
        }
      });
    });
  }

  async function renderInbox() {
    const [data, cfgRes, custRes] = await Promise.all([
      api('/api/admin/inbox'),
      api('/api/admin/email-config').catch(() => ({ config: null })),
      api('/api/admin/customers').catch(() => ({ customers: [] }))
    ]);
    const emails = data.emails || [];
    const sentEmails = data.sentEmails || [];
    let drafts = data.drafts || [];
    const gateway = data.gateway || { provider: 'console-preview', configured: false, domain: '88eg.xyz' };
    const emailCfg = cfgRes?.config || {};
    const custList = custRes?.customers || [];
    const canManage = hasPerm('bookings.manage');
    const canEditCfg = hasPerm('settings.edit');
    const unreadCnt = emails.filter((m) => m.status === 'unread' && !m.archived).length;
    const starredCnt = emails.filter((m) => m.starred && !m.archived).length;
    const archivedCnt = emails.filter((m) => m.archived).length;
    const inboxCnt = emails.filter((m) => !m.archived).length;
    let activeFolder = 'inbox'; // inbox | starred | sent | drafts | archive | broadcast | templates | inbound_setup
    const checkedIds = new Set();

    const normSub = (s) => String(s || '(بدون موضوع)').replace(/^(re|fwd|fw)\s*:\s*/gi, '').trim().toLowerCase() || '(بدون موضوع)';

    const decodeMimeStr = (val) => {
      const s = String(val || '');
      if (!/=\?[^?]+\?[BQ]\?[^?]*\?=/i.test(s)) return s;
      return s.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=\s*/gi, (m, _cs, enc, data) => {
        try {
          if (enc.toUpperCase() === 'B') {
            const bin = atob(data.replace(/\s+/g, ''));
            const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
            return new TextDecoder('utf-8').decode(bytes);
          }
          const cleaned = data.replace(/_/g, ' ');
          const bytes = [];
          for (let i = 0; i < cleaned.length; i++) {
            if (cleaned[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
              bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
              i += 2;
            } else {
              bytes.push(cleaned.charCodeAt(i));
            }
          }
          return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
        } catch { return m; }
      }).trim();
    };

    function buildThreads(folder) {
      const map = new Map();
      const pushMsg = (msg) => {
        const cleanSub = decodeMimeStr(msg.subject || '(بدون موضوع)');
        const key = `${msg.peerEmail}||${normSub(cleanSub)}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            peerEmail: msg.peerEmail,
            peerName: decodeMimeStr(msg.peerName || msg.peerEmail),
            subject: cleanSub.replace(/^(re|fwd|fw)\s*:\s*/i, '').trim() || '(بدون موضوع)',
            messages: [],
            inboundIds: [],
            unread: false,
            starred: false,
            archived: false,
            latestAt: msg.created_at
          });
        }
        const th = map.get(key);
        th.messages.push(msg);
        if (msg.dir === 'in') {
          th.inboundIds.push(msg.id);
          if (msg.status === 'unread') th.unread = true;
          if (msg.starred) th.starred = true;
          if (msg.archived) th.archived = true;
        }
        if (new Date(msg.created_at) > new Date(th.latestAt)) th.latestAt = msg.created_at;
      };

      if (folder === 'sent') {
        sentEmails.forEach((s) => {
          pushMsg({
            id: s.id, dir: 'out', from_email: s.from_email, from_name: emailCfg.fromName || 'EIGHTY EIGHT',
            to_email: s.to_email, peerEmail: String(s.to_email || '').toLowerCase(),
            subject: s.subject, text_body: s.body_text || '', html_body: s.html_body || '',
            status: 'sent', created_at: s.created_at, provider: s.provider
          });
        });
        emails.forEach((m) => {
          const peer = String(m.from_email || '').toLowerCase();
          const key = `${peer}||${normSub(m.subject)}`;
          if (map.has(key)) {
            pushMsg({
              id: m.id, dir: 'in', from_email: m.from_email, from_name: m.from_name || m.from_email,
              to_email: m.to_email, peerEmail: peer, subject: m.subject,
              text_body: m.text_body || '', html_body: m.html_body || '',
              status: m.status, starred: m.starred, archived: m.archived, created_at: m.created_at
            });
          }
        });
      } else {
        emails.forEach((m) => {
          pushMsg({
            id: m.id, dir: 'in', from_email: m.from_email, from_name: m.from_name || m.from_email,
            to_email: m.to_email, peerEmail: String(m.from_email || '').toLowerCase(),
            subject: m.subject, text_body: m.text_body || '', html_body: m.html_body || '',
            status: m.status, starred: m.starred, archived: m.archived, created_at: m.created_at
          });
        });
        sentEmails.forEach((s) => {
          const peer = String(s.to_email || '').toLowerCase();
          const key = `${peer}||${normSub(s.subject)}`;
          if (map.has(key)) {
            pushMsg({
              id: s.id, dir: 'out', from_email: s.from_email, from_name: emailCfg.fromName || 'EIGHTY EIGHT',
              to_email: s.to_email, peerEmail: peer, subject: s.subject,
              text_body: s.body_text || '', html_body: s.html_body || '',
              status: 'sent', created_at: s.created_at, provider: s.provider
            });
          }
        });
      }

      const list = [...map.values()].map((th) => {
        th.messages.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        th.lastMsg = th.messages[th.messages.length - 1];
        return th;
      });
      list.sort((a, b) => new Date(b.latestAt) - new Date(a.latestAt));
      return list;
    }

    let selectedThreadKey = buildThreads('inbox').find((t) => !t.archived)?.key || '';

    contentEl.innerHTML = `
      <div class="gm-shell">
        <aside class="gm-nav">
          ${canManage ? '<button type="button" class="gm-compose-btn" id="composeMailBtn">+ إنشاء رسالة</button>' : ''}
          <button type="button" class="gm-folder-btn active" data-gm-folder="inbox"><span>البريد الوارد</span><span class="gm-folder-cnt">${esc(unreadCnt || inboxCnt)}</span></button>
          <button type="button" class="gm-folder-btn" data-gm-folder="starred"><span>المميزة بنجمة ★</span><span class="gm-folder-cnt">${esc(starredCnt)}</span></button>
          <button type="button" class="gm-folder-btn" data-gm-folder="sent"><span>البريد المرسل</span><span class="gm-folder-cnt">${esc(sentEmails.length)}</span></button>
          <button type="button" class="gm-folder-btn" data-gm-folder="drafts"><span>المسودات</span><span class="gm-folder-cnt">${esc(drafts.length)}</span></button>
          <button type="button" class="gm-folder-btn" data-gm-folder="archive"><span>الأرشيف</span><span class="gm-folder-cnt">${esc(archivedCnt)}</span></button>
          ${canManage ? '<button type="button" class="gm-folder-btn" data-gm-folder="broadcast"><span>حملات جماعية</span></button>' : ''}
          <button type="button" class="gm-folder-btn" data-gm-folder="templates"><span>القوالب والهوية (10)</span></button>
          <button type="button" class="gm-folder-btn" data-gm-folder="inbound_setup"><span>استقبال الوارد (Webhook)</span></button>
          <div class="gm-gw-pill">
            <div style="color:${gateway.configured ? '#34d399' : '#eebc45'};font-weight:800;">● ${esc(gateway.configured ? `متصل (${gateway.provider})` : 'وضع المعاينة')}</div>
            <div dir="ltr" style="margin-top:2px;">@${esc(gateway.domain)}</div>
          </div>
        </aside>

        <div class="gm-list-col" id="gmListCol"></div>
        <div class="gm-read-col" id="gmReadCol"></div>
      </div>
    `;

    const listCol = document.getElementById('gmListCol');
    const readCol = document.getElementById('gmReadCol');
    const gmShell = contentEl.querySelector('.gm-shell');
    const wrap = listCol;
    const setActiveTabBtn = () => {};
    const outBtn = null, drfBtn = null, bdcBtn = null, tplBtn = null;

    function setFolderUi(folder) {
      activeFolder = folder;
      contentEl.querySelectorAll('[data-gm-folder]').forEach((b) => b.classList.toggle('active', b.dataset.gmFolder === folder));
      const isFullWidth = ['drafts', 'broadcast', 'templates', 'compose', 'inbound_setup'].includes(folder);
      readCol.style.display = isFullWidth ? 'none' : 'flex';
      listCol.style.gridColumn = isFullWidth ? '2 / -1' : '';
      listCol.style.padding = isFullWidth ? '16px' : '0';
      if (isFullWidth) listCol.style.overflowY = 'auto';
      else listCol.style.overflowY = '';
      gmShell.style.gridTemplateColumns = isFullWidth ? '220px 1fr' : '';
    }

    function drawReadPane() {
      const threads = buildThreads(activeFolder);
      const th = threads.find((t) => t.key === selectedThreadKey);
      if (!th) {
        readCol.innerHTML = `
          <div style="margin:auto;text-align:center;color:var(--muted);padding:32px 16px;">
            <div style="font-size:32px;color:var(--gold);margin-bottom:8px;">✉</div>
            <strong style="display:block;color:#fff;margin-bottom:6px;">اختر محادثة لقراءتها كاملة كـ Gmail</strong>
            <small style="display:block;margin-bottom:14px;">تجمع المحادثات كل الرسائل الواردة والردود المرسلة في سلسلة زمنية واحدة.</small>
            ${activeFolder === 'inbox' && !emails.length ? '<button type="button" id="gmEmptySetupBtn" class="adm-btn adm-btn-primary adm-btn-sm">تفعيل استقبال البريد الوارد / مزامنة Resend</button>' : ''}
          </div>
        `;
        document.getElementById('gmEmptySetupBtn')?.addEventListener('click', () => { setFolderUi('inbound_setup'); showInboundSetup(); });
        return;
      }

      const lastInbound = [...th.messages].reverse().find((x) => x.dir === 'in');
      const expandedSet = new Set([th.messages[th.messages.length - 1]?.id]);
      const htmlModeSet = new Set();
      th.messages.forEach((m) => { if (m.html_body) htmlModeSet.add(m.id); });

      const renderThreadCards = () => {
        const cardsBox = document.getElementById('gmThreadCards');
        if (!cardsBox) return;
        cardsBox.innerHTML = th.messages.map((msg) => {
          const isOpen = expandedSet.has(msg.id);
          const isHtml = htmlModeSet.has(msg.id) && Boolean(msg.html_body);
          const isOut = msg.dir === 'out';
          const avTxt = isOut ? '88' : esc((msg.from_email || 'C').slice(0, 1).toUpperCase());
          const cleanText = msg.text_body || '(رسالة HTML مصممة)';
          return `
            <div class="gm-msg-card ${isOut ? 'is-outbound' : ''}">
              <div class="gm-msg-head" data-gm-toggle="${esc(msg.id)}">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                  <div class="gm-avatar" style="${isOut ? 'background:rgba(238,188,69,.22);color:#eebc45;' : ''}">${avTxt}</div>
                  <div style="min-width:0;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong style="font-size:13px;color:#fff;">${esc(decodeMimeStr(msg.from_name || msg.from_email))}</strong>
                      <span dir="ltr" style="font-size:11.5px;color:var(--muted);">&lt;${esc(msg.from_email)}&gt;</span>
                      <span class="adm-badge ${isOut ? 'confirmed' : 'contacted'}" style="font-size:10px;padding:1px 6px;">${isOut ? 'مرسل' : 'وارد'}</span>
                    </div>
                    <div style="font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      ${isOpen ? `إلى: <span dir="ltr">${esc(msg.to_email)}</span>` : esc(cleanText.slice(0, 80))}
                    </div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                  <span style="font-size:11px;color:var(--muted);" dir="ltr">${esc(fmtDate(msg.created_at))}</span>
                  <span style="color:var(--gold);font-size:12px;">${isOpen ? '▾' : '▸'}</span>
                </div>
              </div>
              ${isOpen ? `
                <div class="gm-msg-body">
                  ${msg.html_body ? `
                    <div style="display:flex;justify-content:flex-end;margin-bottom:8px;">
                      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-gm-html-tog="${esc(msg.id)}">${isHtml ? 'عرض النص العادي' : 'عرض التصميم HTML'}</button>
                    </div>
                  ` : ''}
                  ${isHtml
                    ? `<iframe class="gm-html-frame" sandbox="allow-same-origin" srcdoc="${esc(`<style>body{margin:0;padding:14px 16px;background:#ffffff;color:#111827;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;font-size:14px;line-height:1.7;word-break:break-word;direction:auto;}img{max-width:100%;height:auto;}</style>${msg.html_body}`)}"></iframe>`
                    : `<div style="white-space:pre-wrap;line-height:1.7;font-size:13.5px;color:#e5e7eb;word-break:break-word;">${esc(cleanText)}</div>`}
                </div>
              ` : ''}
            </div>
          `;
        }).join('');

        cardsBox.querySelectorAll('[data-gm-toggle]').forEach((h) => {
          h.addEventListener('click', () => {
            const id = h.dataset.gmToggle;
            if (expandedSet.has(id)) expandedSet.delete(id);
            else expandedSet.add(id);
            renderThreadCards();
          });
        });
        cardsBox.querySelectorAll('[data-gm-html-tog]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.gmHtmlTog;
            if (htmlModeSet.has(id)) htmlModeSet.delete(id);
            else htmlModeSet.add(id);
            renderThreadCards();
          });
        });
      };

      readCol.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--border-soft);margin-bottom:14px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;flex:1;">
            <h3 style="margin:0;font-size:16.5px;color:#fff;word-break:break-word;line-height:1.45;">${esc(th.subject)}</h3>
            <span class="gm-thread-cnt">${th.messages.length} رسائل</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
            ${lastInbound ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmReadStar">${th.starred ? '★ مميزة' : '☆ تمييز'}</button>` : ''}
            ${lastInbound ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmReadArch">${th.archived ? 'استرجاع للوارد' : 'أرشفة'}</button>` : ''}
            ${lastInbound ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmReadUnread">غير مقروء</button>' : ''}
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmReadStudioReply">رد عبر الاستوديو</button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmReadFwd">إعادة توجيه</button>
            ${canManage && lastInbound ? '<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" id="gmReadDel">حذف</button>' : ''}
          </div>
        </div>
        <div id="gmThreadCards" style="flex:1;overflow-y:auto;padding-inline-end:2px;"></div>
        ${canManage ? `
          <form id="gmInlineReplyForm" style="margin-top:12px;border:1px solid rgba(238,188,69,.28);border-radius:5px;padding:12px;background:#070707;display:grid;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="font-size:12px;color:var(--gold);font-weight:700;">رد في المحادثة إلى <span dir="ltr">${esc(th.peerEmail)}</span></div>
              <select id="gmReplyPrefix" class="adm-select" data-native-select style="width:auto;min-width:165px;height:34px;font-size:12px;color:#fff;background:#121318;border:1px solid rgba(238,188,69,.32);border-radius:4px;padding:0 10px;">
                <option value="info">info@88eg.xyz</option>
                <option value="support">support@88eg.xyz</option>
                <option value="vip">vip@88eg.xyz</option>
                <option value="bookings">bookings@88eg.xyz</option>
              </select>
            </div>
            <textarea id="gmInlineReplyTxt" class="adm-textarea" rows="3" placeholder="اكتب ردك هنا ليُرسل مباشرة ويُضاف للمحادثة..." required></textarea>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="submit" id="gmInlineReplyBtn" class="adm-btn adm-btn-primary adm-btn-sm">إرسال الرد</button>
            </div>
          </form>
        ` : ''}
      `;

      renderThreadCards();

      document.getElementById('gmReadStar')?.addEventListener('click', async () => {
        if (!th.inboundIds.length) return;
        await api('/api/admin/inbox/bulk', { method: 'POST', body: JSON.stringify({ ids: th.inboundIds, action: th.starred ? 'unstar' : 'star' }) });
        renderInbox();
      });
      document.getElementById('gmReadArch')?.addEventListener('click', async () => {
        if (!th.inboundIds.length) return;
        await api('/api/admin/inbox/bulk', { method: 'POST', body: JSON.stringify({ ids: th.inboundIds, action: th.archived ? 'unarchive' : 'archive' }) });
        showToast(th.archived ? 'تمت استعادة المحادثة للوارد' : 'تمت أرشفة المحادثة');
        renderInbox();
      });
      document.getElementById('gmReadUnread')?.addEventListener('click', async () => {
        if (!th.inboundIds.length) return;
        await api('/api/admin/inbox/bulk', { method: 'POST', body: JSON.stringify({ ids: th.inboundIds, action: 'unread' }) });
        showToast('تم تحديد المحادثة كغير مقروءة');
        renderInbox();
      });
      document.getElementById('gmReadDel')?.addEventListener('click', async () => {
        if (!th.inboundIds.length) return;
        await api('/api/admin/inbox/bulk', { method: 'POST', body: JSON.stringify({ ids: th.inboundIds, action: 'delete' }) });
        showToast('تم حذف المحادثة');
        renderInbox();
      });
      document.getElementById('gmReadStudioReply')?.addEventListener('click', () => {
        openComposeStudio({
          to: th.peerEmail,
          subject: `Re: ${th.subject}`,
          heading: th.subject,
          bodyText: `مرحباً {{name}}،\n\n`
        });
      });
      document.getElementById('gmReadFwd')?.addEventListener('click', () => {
        openComposeStudio({
          subject: `Fwd: ${th.subject}`,
          bodyText: `--- رسالة مُعاد توجيهها من ${th.lastMsg?.from_email || ''} ---\n${th.lastMsg?.text_body || ''}`
        });
      });
      document.getElementById('gmInlineReplyForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('gmInlineReplyBtn');
        const replyText = document.getElementById('gmInlineReplyTxt').value;
        const fromPrefix = document.getElementById('gmReplyPrefix')?.value || 'info';
        if (btn) { btn.disabled = true; btn.textContent = 'جارٍ الإرسال...'; }
        try {
          if (lastInbound) {
            await api(`/api/admin/inbox/${encodeURIComponent(lastInbound.id)}/reply`, {
              method: 'POST',
              body: JSON.stringify({ replyText, fromPrefix })
            });
          } else {
            await api('/api/admin/inbox/send', {
              method: 'POST',
              body: JSON.stringify({ fromPrefix, to: th.peerEmail, subject: `Re: ${th.subject}`, bodyText: replyText })
            });
          }
          showToast('تم إرسال الرد وإضافته للمحادثة');
          renderInbox();
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = 'إرسال الرد'; }
        }
      });
    }

    function showMailList() {
      setFolderUi(activeFolder);
      listCol.innerHTML = `
        <div class="gm-toolbar">
          <input type="checkbox" id="gmSelectAll" style="accent-color:#eebc45;" title="تحديد الكل">
          <input type="search" id="inbSearch" class="adm-input" placeholder="ابحث في المحادثات..." style="flex:1;min-width:130px;height:34px;">
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmSyncBtn" title="تحديث الرسائل الواردة من Cloudflare">↻ تحديث</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmCfSetupBtn" title="إعدادات ربط Cloudflare">ربط Cloudflare</button>
          ${activeFolder !== 'sent' ? `
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmBulkRead">كمقروء</button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="gmBulkArch">${activeFolder === 'archive' ? 'إلغاء الأرشفة' : 'أرشفة'}</button>
            <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" id="gmBulkDel">حذف</button>
          ` : ''}
        </div>
        <div class="gm-rows" id="gmRowsWrap"></div>
      `;

      const drawRows = () => {
        const q = (document.getElementById('inbSearch')?.value || '').trim().toLowerCase();
        const threads = buildThreads(activeFolder).filter((th) => {
          if (activeFolder === 'inbox' && th.archived) return false;
          if (activeFolder === 'starred' && (!th.starred || th.archived)) return false;
          if (activeFolder === 'archive' && !th.archived) return false;
          if (q && !`${th.peerEmail} ${th.peerName} ${th.subject} ${th.lastMsg?.text_body || ''}`.toLowerCase().includes(q)) return false;
          return true;
        });

        const rowsEl = document.getElementById('gmRowsWrap');
        rowsEl.innerHTML = threads.length ? threads.map((th) => `
          <div class="gm-row ${th.key === selectedThreadKey ? 'active' : ''} ${th.unread ? 'is-unread' : ''}" data-gm-th="${esc(th.key)}">
            ${th.inboundIds.length ? `<input type="checkbox" class="gm-cb" data-gm-cb="${esc(th.inboundIds[0])}" ${checkedIds.has(th.inboundIds[0]) ? 'checked' : ''} style="accent-color:#eebc45;">` : '<span></span>'}
            ${th.inboundIds.length ? `<button type="button" class="gm-star ${th.starred ? 'on' : ''}" data-gm-star="${esc(th.inboundIds[0])}" title="تمييز بنجمة">${th.starred ? '★' : '☆'}</button>` : '<span style="color:var(--gold);font-size:11px;">↗</span>'}
            <div class="gm-row-main">
              <div class="gm-row-top">
                <span class="gm-row-sender" dir="ltr">${esc(th.peerName || th.peerEmail)} ${th.messages.length > 1 ? `<span class="gm-thread-cnt">${th.messages.length}</span>` : ''}</span>
                <span class="gm-row-date" dir="ltr">${esc(fmtDate(th.latestAt))}</span>
              </div>
              <div class="gm-row-sub">${esc(th.subject)}</div>
              <div class="gm-row-snip">${esc(String(th.lastMsg?.text_body || '').slice(0, 75))}</div>
            </div>
          </div>
        `).join('') : '<div style="padding:36px 16px;text-align:center;color:var(--muted);font-size:13px;">لا توجد محادثات في هذا المجلد.</div>';

        rowsEl.querySelectorAll('[data-gm-cb]').forEach((cb) => {
          cb.addEventListener('click', (e) => {
            e.stopPropagation();
            if (cb.checked) checkedIds.add(cb.dataset.gmCb);
            else checkedIds.delete(cb.dataset.gmCb);
          });
        });
        rowsEl.querySelectorAll('[data-gm-star]').forEach((stBtn) => {
          stBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const m = emails.find((x) => x.id === stBtn.dataset.gmStar);
            if (!m) return;
            await api(`/api/admin/inbox/${encodeURIComponent(m.id)}`, { method: 'PATCH', body: JSON.stringify({ starred: !m.starred }) });
            m.starred = !m.starred;
            drawRows();
            drawReadPane();
          });
        });
        rowsEl.querySelectorAll('[data-gm-th]').forEach((rowEl) => {
          rowEl.addEventListener('click', () => {
            selectedThreadKey = rowEl.dataset.gmTh;
            const th = buildThreads(activeFolder).find((t) => t.key === selectedThreadKey);
            if (th && th.unread && canManage && th.inboundIds.length) {
              th.inboundIds.forEach((id) => {
                const m = emails.find((x) => x.id === id);
                if (m) m.status = 'read';
              });
              api('/api/admin/inbox/bulk', { method: 'POST', body: JSON.stringify({ ids: th.inboundIds, action: 'read' }) }).catch(() => {});
            }
            drawRows();
            drawReadPane();
          });
        });
      };

      document.getElementById('inbSearch')?.addEventListener('input', drawRows);
      document.getElementById('gmSyncBtn')?.addEventListener('click', async () => {
        const btn = document.getElementById('gmSyncBtn');
        if (btn) { btn.disabled = true; btn.textContent = 'جارٍ التحديث...'; }
        try {
          await renderInbox();
          showToast('تم تحديث البريد الوارد');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '↻ تحديث'; }
        }
      });
      document.getElementById('gmCfSetupBtn')?.addEventListener('click', () => {
        setFolderUi('inbound_setup');
        showInboundSetup();
      });
      document.getElementById('gmSelectAll')?.addEventListener('change', (e) => {
        document.querySelectorAll('[data-gm-cb]').forEach((cb) => {
          cb.checked = e.target.checked;
          if (e.target.checked) checkedIds.add(cb.dataset.gmCb);
          else checkedIds.delete(cb.dataset.gmCb);
        });
      });
      const runBulk = async (action) => {
        const ids = [...checkedIds];
        if (!ids.length) { showToast('حدد محادثة واحدة على الأقل', 'danger'); return; }
        await api('/api/admin/inbox/bulk', { method: 'POST', body: JSON.stringify({ ids, action }) });
        checkedIds.clear();
        showToast('تم تنفيذ الإجراء بنجاح');
        renderInbox();
      };
      document.getElementById('gmBulkRead')?.addEventListener('click', () => runBulk('read'));
      document.getElementById('gmBulkArch')?.addEventListener('click', () => runBulk(activeFolder === 'archive' ? 'unarchive' : 'archive'));
      document.getElementById('gmBulkDel')?.addEventListener('click', () => runBulk('delete'));
      drawRows();
      drawReadPane();
    }

    async function showInboundSetup() {
      const info = await api('/api/admin/inbox/inbound-setup').catch(() => ({}));
      const cfWorkerSnippet = `export default {
  async email(message, env, ctx) {
    const raw = await new Response(message.raw).text();
    const subject = message.headers.get("subject") || "(بدون عنوان)";
    const fromHeader = message.headers.get("from") || message.from;

    const decodePart = (partRaw) => {
      const m = partRaw.match(/Content-Transfer-Encoding:\\s*([^\\r\\n]+)/i);
      const enc = (m?.[1] || "").trim().toLowerCase();
      const bodyIdx = partRaw.search(/\\r?\\n\\r?\\n/);
      let body = bodyIdx !== -1 ? partRaw.slice(bodyIdx).trim() : partRaw;
      if (enc === "base64") {
        try {
          const bin = atob(body.replace(/\\s+/g, ""));
          const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
          return new TextDecoder("utf-8").decode(bytes);
        } catch {}
      } else if (enc === "quoted-printable") {
        try {
          const cleaned = body.replace(/=\\r?\\n/g, "");
          const bytes = [];
          for (let i = 0; i < cleaned.length; i++) {
            if (cleaned[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
              bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
              i += 2;
            } else {
              bytes.push(cleaned.charCodeAt(i));
            }
          }
          return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
        } catch {}
      }
      return body;
    };

    const plainMatch = raw.match(/Content-Type:\\s*text\\/plain[\\s\\S]*?(?=\\r?\\n--|$)/i);
    let cleanText = plainMatch ? decodePart(plainMatch[0]) : "";
    if (!cleanText) {
      const idx = raw.indexOf("\\r\\n\\r\\n");
      cleanText = idx !== -1 ? raw.slice(idx + 4).trim() : raw;
    }

    const htmlMatch = raw.match(/Content-Type:\\s*text\\/html[\\s\\S]*?(?=\\r?\\n--|$)/i);
    const htmlBody = htmlMatch ? decodePart(htmlMatch[0]) : "";

    const res = await fetch("${info.webhookUrlHeaderOnly || 'https://88eg.xyz/api/webhooks/inbound-email'}", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": "${info.webhookSecret || ''}"
      },
      body: JSON.stringify({
        from: message.from,
        fromName: fromHeader.replace(/<[^>]+>/g, "").replace(/["']/g, "").trim(),
        to: message.to,
        subject,
        text: cleanText.slice(0, 18000),
        html: htmlBody.slice(0, 35000)
      })
    });
    console.log("inbound-email status:", res.status, await res.text());
  }
};`;
      wrap.innerHTML = `
        <div style="max-width:860px;display:grid;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <h2 style="margin:0;font-size:17px;color:#fff;">ربط البريد الوارد عبر Cloudflare (@88eg.xyz)</h2>
              <small style="color:var(--muted);">استقبال فوري لجميع رسائل info@88eg.xyz و support@88eg.xyz مع دعم الترميز العربي UTF-8</small>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" id="inbTestBtn" class="adm-btn adm-btn-primary adm-btn-sm">محاكاة رسالة واردة تجريبية</button>
              <button type="button" id="inbBackInboxBtn" class="adm-btn adm-btn-ghost adm-btn-sm">العودة للوارد</button>
            </div>
          </div>

          <div class="adm-card" style="padding:14px;display:grid;gap:10px;border:1px solid rgba(238,188,69,.28);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="color:var(--gold);font-size:13.5px;">1) كود Cloudflare Email Worker الجاهز (يدعم العربية و HTML)</strong>
              <button type="button" id="inbCopyCfBtn" class="adm-btn adm-btn-primary adm-btn-sm">نسخ كود Worker</button>
            </div>
            <small style="color:var(--muted);">في لوحة Cloudflare ← Workers ← افتح الـ Worker الخاص بالبريد ← الصق هذا الكود واضغط <strong>Deploy</strong>:</small>
            <textarea id="inbCfCode" class="adm-textarea" rows="11" dir="ltr" readonly style="font-family:monospace;font-size:11.5px;">${esc(cfWorkerSnippet)}</textarea>
          </div>

          <div class="adm-card" style="padding:14px;display:grid;gap:8px;">
            <strong style="color:var(--gold);font-size:13.5px;">2) تفعيل القاعدة في Cloudflare Email Routing</strong>
            <div style="font-size:12.5px;color:var(--titanium);line-height:1.7;">
              • افتح <strong>Email → Email Routing → Routing rules</strong> للدومين <code>88eg.xyz</code>.<br>
              • فعّل قاعدة <strong>Catch-all</strong> (أو أضف قاعدة لـ <code>info@88eg.xyz</code> و<code>support@88eg.xyz</code>) واختر <strong>Send to a Worker</strong> ثم حدد الـ Worker.<br>
              • تأكد أن الحالة <strong>Enabled</strong>، ثم أرسل رسالة من Gmail إلى <code>info@88eg.xyz</code>.
            </div>
          </div>

          <div class="adm-card" style="padding:14px;display:grid;gap:10px;">
            <strong style="color:var(--gold);font-size:13.5px;">3) بيانات Webhook والمفتاح السري (للمراجعة)</strong>
            <div style="display:flex;gap:6px;">
              <input id="inbWhUrl" class="adm-input" dir="ltr" readonly value="${esc(info.webhookUrlHeaderOnly || 'https://88eg.xyz/api/webhooks/inbound-email')}">
              <button type="button" id="inbCopyWhBtn" class="adm-btn adm-btn-ghost adm-btn-sm">نسخ الرابط</button>
            </div>
            <div style="display:flex;gap:6px;">
              <input id="inbWhSecret" class="adm-input" dir="ltr" readonly value="${esc(info.webhookSecret || '')}">
              <button type="button" id="inbCopySecretBtn" class="adm-btn adm-btn-ghost adm-btn-sm">نسخ المفتاح</button>
            </div>
          </div>

          <details class="adm-card" style="padding:12px 14px;">
            <summary style="cursor:pointer;color:var(--muted);font-size:12.5px;font-weight:700;">خيار إضافي: المزامنة عبر Resend Receiving (اختياري)</summary>
            <div style="display:grid;gap:10px;margin-top:10px;">
              <div style="display:flex;gap:6px;">
                <input id="inbResendRecKey" class="adm-input" dir="ltr" type="password" placeholder="${info.hasResendReceivingKey ? '•••••••• (محفوظ بالفعل)' : 're_xxxxxxxxx'}">
                <button type="button" id="inbSaveRecKeyBtn" class="adm-btn adm-btn-ghost adm-btn-sm">حفظ المفتاح</button>
                <button type="button" id="inbSyncNowBtn" class="adm-btn adm-btn-ghost adm-btn-sm">↻ مزامنة Resend</button>
              </div>
            </div>
          </details>
        </div>
      `;

      document.getElementById('inbBackInboxBtn')?.addEventListener('click', () => {
        activeFolder = 'inbox';
        renderInbox();
      });
      document.getElementById('inbCopyCfBtn')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(document.getElementById('inbCfCode')?.value || '');
        showToast('تم نسخ كود Cloudflare Worker بنجاح');
      });
      document.getElementById('inbCopyWhBtn')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(document.getElementById('inbWhUrl')?.value || '');
        showToast('تم نسخ رابط Webhook بنجاح');
      });
      document.getElementById('inbCopySecretBtn')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(document.getElementById('inbWhSecret')?.value || '');
        showToast('تم نسخ المفتاح السري بنجاح');
      });
      document.getElementById('inbTestBtn')?.addEventListener('click', async () => {
        await api('/api/admin/inbox/test-inbound', { method: 'POST', body: JSON.stringify({}) });
        showToast('تم استلام رسالة تجريبية في البريد الوارد');
        activeFolder = 'inbox';
        renderInbox();
      });
      document.getElementById('inbSyncNowBtn')?.addEventListener('click', async () => {
        try {
          const r = await api('/api/admin/inbox/sync-resend', { method: 'POST' });
          showToast(`تم استيراد ${r.imported || 0} رسالة من Resend`);
          activeFolder = 'inbox';
          renderInbox();
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
      document.getElementById('inbSaveRecKeyBtn')?.addEventListener('click', async () => {
        if (!canEditCfg) return showToast('يتطلب صلاحية تعديل الإعدادات', 'danger');
        const key = document.getElementById('inbResendRecKey')?.value || '';
        await api('/api/admin/inbox/inbound-setup', { method: 'POST', body: JSON.stringify({ resendReceivingApiKey: key }) });
        showToast('تم حفظ مفتاح Resend للمزامنة بنجاح');
        showInboundSetup();
      });
    }

    function showDrafts() {
      setActiveTabBtn(drfBtn);
      wrap.innerHTML = `
        <table class="adm-table">
          <thead><tr><th>الموضوع</th><th>المستلم</th><th>آخر تعديل</th><th>إجراء</th></tr></thead>
          <tbody>
            ${drafts.length ? drafts.map((d) => `
              <tr>
                <td><strong>${esc(d.subject)}</strong></td>
                <td dir="ltr">${esc(d.to || '—')}</td>
                <td dir="ltr">${esc(fmtDate(d.updatedAt))}</td>
                <td>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-use-draft="${esc(d.id)}">فتح وإرسال</button>
                    <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-draft="${esc(d.id)}">حذف</button>
                  </div>
                </td>
              </tr>
            `).join('') : '<tr><td colspan="4" style="color:var(--muted);">لا توجد مسودات محفوظة. يمكنك حفظ أي رسالة كمسودة من الاستوديو.</td></tr>'}
          </tbody>
        </table>
      `;
      wrap.querySelectorAll('[data-del-draft]').forEach((b) => {
        b.addEventListener('click', async () => {
          if (!(await window.AdmUI.confirm({ title: 'حذف المسودة', message: 'سيتم حذف هذه المسودة نهائياً.', confirmText: 'حذف', cancelText: 'إلغاء', danger: true }))) return;
          const r = await api(`/api/admin/inbox/drafts/${encodeURIComponent(b.dataset.delDraft)}`, { method: 'DELETE' });
          drafts = r.drafts || [];
          showToast('تم حذف المسودة');
          showDrafts();
        });
      });
      wrap.querySelectorAll('[data-use-draft]').forEach((b) => {
        b.addEventListener('click', () => {
          const d = drafts.find((x) => x.id === b.dataset.useDraft);
          if (d) openComposeStudio(d);
        });
      });
    }

    function showBroadcast() {
      openComposeStudio({ sendMode: 'campaign' });
    }

    function showSent() {
      activeFolder = 'sent';
      const sentThreads = buildThreads('sent');
      selectedThreadKey = sentThreads[0]?.key || '';
      showMailList();
    }

    function showTemplates() {
      setActiveTabBtn(tplBtn);
      const tpls = emailCfg.templates || {};
      const TPL_LABELS = {
        otp_verify: 'رمز توثيق البريد (OTP Verify)',
        otp_login: 'رمز تسجيل الدخول (OTP Login)',
        otp_device: 'رمز طرد جهاز متصل (OTP Device)',
        otp_admin: 'رمز دخول الإدارة والسائقين (Staff OTP)',
        welcome: 'رسالة الترحيب بالعميل',
        booking_created: 'استلام طلب حجز جديد',
        booking_confirmed: 'تأكيد الحجز وتفاصيله',
        driver_assigned: 'إشعار تكليف السائق للعميل',
        refund_update: 'تحديث طلب الاسترجاع',
        support_reply: 'رد الدعم المباشر'
      };
      let activeTplKey = 'otp_login';
      const curTpl = () => tpls[activeTplKey] || { subject: '', heading: '', badge: '', body: '', theme: 'obsidian_gold', ctaLabel: '', ctaUrl: '' };

      wrap.innerHTML = `
        <form id="emailCfgForm" style="display:grid;gap:16px;">
          <div class="adm-card" style="padding:14px;">
            <h3 style="margin:0 0 10px;font-size:14.5px;color:var(--gold);">1) الهوية العامة للمرسل</h3>
            <div class="adm-form-grid">
              <div class="adm-field"><label>اسم المرسل الافتراضي</label><input id="ecFromName" class="adm-input" value="${esc(emailCfg.fromName || 'EIGHTY EIGHT')}"></div>
              <div class="adm-field"><label>بادئة الإيميل (@88eg.xyz)</label><input id="ecFromPrefix" dir="ltr" class="adm-input" value="${esc(emailCfg.fromPrefix || 'info')}"></div>
              <div class="adm-field"><label>بريد الردود (Reply-To)</label><input id="ecReplyTo" dir="ltr" class="adm-input" value="${esc(emailCfg.replyTo || 'support@88eg.xyz')}"></div>
              <div class="adm-field"><label>لون التمييز العام (Hex)</label><input id="ecAccent" dir="ltr" class="adm-input" value="${esc(emailCfg.accentColor || '#eebc45')}"></div>
              <div class="adm-field"><label>نص الترويسة أعلى القالب</label><input id="ecHeader" class="adm-input" value="${esc(emailCfg.brandHeader || 'EIGHTY EIGHT · القاهرة')}"></div>
              <div class="adm-field"><label>نص التذييل أسفل البريد</label><input id="ecFooter" class="adm-input" value="${esc(emailCfg.brandFooter || '')}"></div>
            </div>
          </div>

          <div class="adm-card" style="padding:14px;">
            <h3 style="margin:0 0 10px;font-size:14.5px;color:var(--gold);">2) اختر رسالة النظام للتخصيص الكامل (OTP · الحجز · الدعم)</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap;" id="ecTplPills">
              ${Object.entries(TPL_LABELS).map(([k, lbl]) => `<button type="button" class="adm-btn adm-btn-sm ${k === activeTplKey ? 'adm-btn-primary' : 'adm-btn-ghost'}" data-ec-tpl="${k}">${esc(lbl)}</button>`).join('')}
            </div>
          </div>

          <div class="adm-tpl-grid">
            <div style="display:grid;gap:10px;">
              <div class="adm-form-grid">
                <div class="adm-field">
                  <label>الثيم الأساسي للقالب</label>
                  <select id="ecTplTheme" class="adm-select" data-native-select>
                    <option value="obsidian_gold">أسود أوبسيديان وذهبي</option>
                    <option value="light_executive">أبيض رسمي فاخر</option>
                    <option value="midnight_clean">داكن مبسّط</option>
                    <option value="plain">نص عادي</option>
                  </select>
                </div>
                <div class="adm-field">
                  <label>الخط والاتجاه</label>
                  <div style="display:flex;gap:6px;">
                    <select id="ecTplFont" class="adm-select" data-native-select style="flex:1;">
                      <option value="Cairo">Cairo</option>
                      <option value="Tajawal">Tajawal</option>
                      <option value="Arial">Arial</option>
                    </select>
                    <select id="ecTplAlign" class="adm-select" data-native-select style="width:100px;">
                      <option value="right">يمين</option>
                      <option value="center">وسط</option>
                      <option value="left">يسار</option>
                    </select>
                  </div>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px;padding:10px;background:#080808;border:1px solid var(--border-soft);border-radius:4px;">
                <label style="font-size:11px;color:var(--muted);display:grid;gap:4px;">خلفية خارجية<input type="color" id="ecTplOuterBg" value="#060606" style="width:100%;height:30px;border:0;background:none;cursor:pointer;"></label>
                <label style="font-size:11px;color:var(--muted);display:grid;gap:4px;">خلفية البطاقة<input type="color" id="ecTplCardBg" value="#0b0b0b" style="width:100%;height:30px;border:0;background:none;cursor:pointer;"></label>
                <label style="font-size:11px;color:var(--muted);display:grid;gap:4px;">لون النص<input type="color" id="ecTplTextColor" value="#d2d7e0" style="width:100%;height:30px;border:0;background:none;cursor:pointer;"></label>
                <label style="font-size:11px;color:var(--muted);display:grid;gap:4px;">لون الزر/التمييز<input type="color" id="ecTplAccent" value="#eebc45" style="width:100%;height:30px;border:0;background:none;cursor:pointer;"></label>
                <label style="font-size:11px;color:var(--muted);display:grid;gap:4px;">استدارة الزوايا
                  <select id="ecTplRadius" class="adm-select" data-native-select style="height:30px;font-size:11.5px;">
                    <option value="0px">حاد (0px)</option>
                    <option value="4px">كلاسيك (4px)</option>
                    <option value="10px">ناعم (10px)</option>
                    <option value="14px">دائري (14px)</option>
                  </select>
                </label>
              </div>

              <div style="display:flex;gap:14px;flex-wrap:wrap;padding:6px 2px;">
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;"><input type="checkbox" id="ecTplShowLogo" style="accent-color:#eebc45;"> إظهار شعار المنصة</label>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;"><input type="checkbox" id="ecTplShowFooter" checked style="accent-color:#eebc45;"> إظهار التذييل</label>
              </div>

              <div class="adm-field"><label>الموضوع (Subject)</label><input id="ecTplSub" class="adm-input"></div>
              <div class="adm-form-grid">
                <div class="adm-field"><label>الشارة (Badge)</label><input id="ecTplBadge" class="adm-input"></div>
                <div class="adm-field"><label>العنوان الرئيسي (Heading)</label><input id="ecTplHead" class="adm-input"></div>
              </div>
              <div class="adm-field"><label>نص الرسالة (يدعم {{name}}, {{otp}}, {{bookingId}}, {{car}}, {{driverName}})</label><textarea id="ecTplBody" class="adm-textarea" rows="4"></textarea></div>
              <div class="adm-form-grid">
                <div class="adm-field"><label>نص الزر (اختياري)</label><input id="ecTplCtaLabel" class="adm-input"></div>
                <div class="adm-field"><label>رابط الزر</label><input id="ecTplCtaUrl" dir="ltr" class="adm-input"></div>
              </div>

              <details style="padding:10px;background:#080808;border:1px solid var(--border-soft);border-radius:4px;">
                <summary style="cursor:pointer;font-size:12px;color:var(--gold);font-weight:700;">تخصيص HTML حر بالكامل (اختياري — يتجاوز القالب الافتراضي)</summary>
                <div style="margin-top:8px;display:grid;gap:6px;">
                  <small style="color:var(--muted);">اتركه فارغاً لاستخدام المصمم أعلاه، أو اكتب كود HTML كامل يدعم {{name}}, {{otp}}, {{otpBox}}, {{bookingId}}, {{car}}:</small>
                  <textarea id="ecTplCustomHtml" class="adm-textarea" rows="5" dir="ltr" style="font-family:monospace;font-size:11.5px;" placeholder="<div>...</div>"></textarea>
                </div>
              </details>

              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                ${canEditCfg ? '<button type="submit" class="adm-btn adm-btn-primary">حفظ جميع القوالب والتخصيصات</button>' : ''}
                ${canManage ? '<button type="button" id="ecTestSendBtn" class="adm-btn adm-btn-ghost">إرسال اختبار لحسابي</button>' : ''}
              </div>
            </div>
            <div>
              <h3 style="margin:0 0 12px;font-size:14.5px;color:var(--gold);">معاينة حية للقالب</h3>
              <div class="adm-mail-preview" id="ecLivePreview"></div>
            </div>
          </div>
        </form>
      `;

      const syncToFields = () => {
        const t = curTpl();
        const th = t.theme || 'obsidian_gold';
        const isL = th === 'light_executive';
        document.querySelectorAll('[data-ec-tpl]').forEach((b) => {
          b.className = `adm-btn adm-btn-sm ${b.dataset.ecTpl === activeTplKey ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
        });
        document.getElementById('ecTplTheme').value = th;
        document.getElementById('ecTplFont').value = t.fontFamily || 'Cairo';
        document.getElementById('ecTplAlign').value = t.textAlign || 'right';
        document.getElementById('ecTplOuterBg').value = t.outerBg || (isL ? '#f3f4f6' : '#060606');
        document.getElementById('ecTplCardBg').value = t.cardBg || (isL ? '#ffffff' : th === 'midnight_clean' ? '#101010' : '#0b0b0b');
        document.getElementById('ecTplTextColor').value = t.textColor || (isL ? '#374151' : '#d2d7e0');
        document.getElementById('ecTplAccent').value = t.accentColor || document.getElementById('ecAccent').value || '#eebc45';
        document.getElementById('ecTplRadius').value = t.borderRadius || '5px';
        document.getElementById('ecTplShowLogo').checked = Boolean(t.showLogo);
        document.getElementById('ecTplShowFooter').checked = t.showFooter !== false;
        document.getElementById('ecTplSub').value = t.subject || '';
        document.getElementById('ecTplBadge').value = t.badge || '';
        document.getElementById('ecTplHead').value = t.heading || '';
        document.getElementById('ecTplBody').value = t.body || '';
        document.getElementById('ecTplCtaLabel').value = t.ctaLabel || '';
        document.getElementById('ecTplCtaUrl').value = t.ctaUrl || '';
        document.getElementById('ecTplCustomHtml').value = t.customHtml || '';
        drawTplPreview();
      };
      const saveCurrentTplMemory = () => {
        tpls[activeTplKey] = {
          theme: document.getElementById('ecTplTheme').value,
          fontFamily: document.getElementById('ecTplFont').value,
          textAlign: document.getElementById('ecTplAlign').value,
          outerBg: document.getElementById('ecTplOuterBg').value,
          cardBg: document.getElementById('ecTplCardBg').value,
          textColor: document.getElementById('ecTplTextColor').value,
          accentColor: document.getElementById('ecTplAccent').value,
          borderRadius: document.getElementById('ecTplRadius').value,
          showLogo: document.getElementById('ecTplShowLogo').checked,
          showFooter: document.getElementById('ecTplShowFooter').checked,
          subject: document.getElementById('ecTplSub').value,
          badge: document.getElementById('ecTplBadge').value,
          heading: document.getElementById('ecTplHead').value,
          body: document.getElementById('ecTplBody').value,
          ctaLabel: document.getElementById('ecTplCtaLabel').value,
          ctaUrl: document.getElementById('ecTplCtaUrl').value,
          customHtml: document.getElementById('ecTplCustomHtml').value
        };
      };
      function drawTplPreview() {
        const prev = document.getElementById('ecLivePreview');
        if (!prev) return;
        const customHtml = document.getElementById('ecTplCustomHtml').value.trim();
        const th = document.getElementById('ecTplTheme').value;
        const acc = document.getElementById('ecTplAccent').value || document.getElementById('ecAccent').value || '#eebc45';
        const outerBg = document.getElementById('ecTplOuterBg').value || '#060606';
        const cardBg = document.getElementById('ecTplCardBg').value || '#0b0b0b';
        const txtCol = document.getElementById('ecTplTextColor').value || '#d2d7e0';
        const rad = document.getElementById('ecTplRadius').value || '5px';
        const font = document.getElementById('ecTplFont').value || 'Cairo';
        const align = document.getElementById('ecTplAlign').value || 'right';
        const showLogo = document.getElementById('ecTplShowLogo').checked;
        const showFooter = document.getElementById('ecTplShowFooter').checked;
        const head = document.getElementById('ecTplHead').value || 'عنوان الرسالة';
        const badge = document.getElementById('ecTplBadge').value;
        const otpSample = `<div style="margin:14px 0;background:${th === 'light_executive' ? '#f3f4f6' : '#060606'};border:1px solid ${acc}88;border-radius:4px;padding:12px;text-align:center;font-size:24px;font-weight:800;letter-spacing:6px;color:${acc};direction:ltr;">482910</div>`;
        if (customHtml) {
          prev.innerHTML = customHtml
            .replace(/\{\{otpBox\}\}/g, otpSample)
            .replace(/\{\{otp\}\}/g, '482910')
            .replace(/\{\{name\}\}/g, 'أحمد')
            .replace(/\{\{bookingId\}\}/g, '88A12F09')
            .replace(/\{\{car\}\}/g, 'Mercedes S500');
          return;
        }
        const body = esc(document.getElementById('ecTplBody').value || '')
          .replace(/\n/g, '<br>')
          .replace(/\{\{otp\}\}/g, `<strong style="color:${acc}">482910</strong>`)
          .replace(/\{\{name\}\}/g, 'أحمد')
          .replace(/\{\{bookingId\}\}/g, '88A12F09')
          .replace(/\{\{car\}\}/g, 'Mercedes S500');
        const ctaL = document.getElementById('ecTplCtaLabel').value;
        const hdr = document.getElementById('ecHeader').value || 'EIGHTY EIGHT';
        const ftr = document.getElementById('ecFooter').value || '';
        const isL = th === 'light_executive';
        const logoBlock = showLogo ? `<div style="margin-bottom:10px;"><img src="/assets/logo.png?v=20261211" alt="EIGHTY EIGHT" style="height:32px;width:auto;"></div>` : '';
        const ftrBlock = showFooter && ftr ? `<div style="margin-top:16px;padding-top:10px;border-top:1px solid ${isL ? '#e5e7eb' : '#222'};font-size:11px;color:${isL ? '#6b7280' : '#8e95a3'};">${esc(ftr)}</div>` : '';
        prev.innerHTML = `<div style="background:${outerBg};padding:18px;border-radius:6px;font-family:${font},Tajawal,Arial,sans-serif;"><div style="background:${cardBg};border:1px solid ${acc}55;border-top:3px solid ${acc};padding:20px;border-radius:${rad};text-align:${align};color:${isL ? '#111827' : '#f5f6f8'};">${logoBlock}<div style="font-weight:800;color:${acc};font-size:13px;margin-bottom:8px;">${esc(hdr)}</div>${badge ? `<span style="display:inline-block;padding:3px 9px;background:${acc}22;color:${acc};border:1px solid ${acc}55;border-radius:3px;font-size:11px;font-weight:800;margin-bottom:8px;">${esc(badge)}</span>` : ''}<h3 style="margin:0 0 8px;color:${isL ? '#111827' : '#fff'};">${esc(head)}</h3><div style="font-size:13px;line-height:1.7;color:${txtCol};">${body}</div>${activeTplKey.startsWith('otp') ? otpSample : ''}${ctaL ? `<div style="margin-top:14px;"><span style="display:inline-block;padding:9px 18px;background:${acc};color:#140f03;font-weight:800;border-radius:${rad};font-size:12.5px;">${esc(ctaL)}</span></div>` : ''}${ftrBlock}</div></div>`;
      }

      document.querySelectorAll('[data-ec-tpl]').forEach((b) => b.addEventListener('click', () => {
        saveCurrentTplMemory();
        activeTplKey = b.dataset.ecTpl;
        syncToFields();
      }));
      ['ecHeader', 'ecFooter', 'ecAccent', 'ecTplTheme', 'ecTplFont', 'ecTplAlign', 'ecTplOuterBg', 'ecTplCardBg', 'ecTplTextColor', 'ecTplAccent', 'ecTplRadius', 'ecTplShowLogo', 'ecTplShowFooter', 'ecTplSub', 'ecTplBadge', 'ecTplHead', 'ecTplBody', 'ecTplCtaLabel', 'ecTplCtaUrl', 'ecTplCustomHtml'].forEach((id) => {
        document.getElementById(id)?.addEventListener('input', drawTplPreview);
        document.getElementById(id)?.addEventListener('change', drawTplPreview);
      });
      syncToFields();

      document.getElementById('emailCfgForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        saveCurrentTplMemory();
        await api('/api/admin/email-config', {
          method: 'PUT',
          body: JSON.stringify({
            fromName: document.getElementById('ecFromName').value,
            fromPrefix: document.getElementById('ecFromPrefix').value,
            replyTo: document.getElementById('ecReplyTo').value,
            brandHeader: document.getElementById('ecHeader').value,
            brandFooter: document.getElementById('ecFooter').value,
            accentColor: document.getElementById('ecAccent').value,
            templates: tpls
          })
        });
        showToast('تم حفظ إعدادات وقوالب البريد بنجاح');
      });

      document.getElementById('ecTestSendBtn')?.addEventListener('click', async () => {
        await api('/api/admin/inbox/test', {
          method: 'POST',
          body: JSON.stringify({ templateKey: activeTplKey })
        });
        showToast('تم إرسال رسالة الاختبار إلى بريدك');
      });
    }

    contentEl.querySelectorAll('[data-gm-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.gmFolder;
        setFolderUi(f);
        if (f === 'sent') showSent();
        else if (f === 'drafts') showDrafts();
        else if (f === 'broadcast') showBroadcast();
        else if (f === 'templates') showTemplates();
        else if (f === 'inbound_setup') showInboundSetup();
        else {
          selectedThreadKey = buildThreads(f).find((t) => (f === 'archive' ? t.archived : f === 'starred' ? (t.starred && !t.archived) : !t.archived))?.key || '';
          showMailList();
        }
      });
    });
    // The mail page is shared by three sub-tabs: mailbox, campaigns and templates/setup.
    const MAIL_ONLY = ['broadcast', 'templates', 'inbound_setup'];
    if (inboxView === 'campaigns' && canManage) {
      gmShell.classList.add('gm-solo');
      setFolderUi('broadcast');
      showBroadcast();
    } else if (inboxView === 'templates') {
      contentEl.querySelectorAll('[data-gm-folder]').forEach((b) => { b.hidden = !['templates', 'inbound_setup'].includes(b.dataset.gmFolder); });
      document.getElementById('composeMailBtn')?.setAttribute('hidden', '');
      setFolderUi('templates');
      showTemplates();
    } else {
      contentEl.querySelectorAll('[data-gm-folder]').forEach((b) => { if (MAIL_ONLY.includes(b.dataset.gmFolder)) b.hidden = true; });
      showMailList();
    }

    function openComposeStudio(prefill = {}) {
      setFolderUi('compose');
      const uid = () => 'blk_' + Math.random().toString(36).slice(2, 9);
      const TPL_STORAGE_KEY = 'ee_studio_templates_v1';

      const globalCfg = {
        sendMode: prefill.sendMode === 'campaign' ? 'campaign' : 'single',
        campaignSegment: 'verified',
        customRecipients: '',
        fromName: emailCfg.fromName || 'EIGHTY EIGHT',
        fromPrefix: emailCfg.fromPrefix || 'info',
        to: prefill.to || '',
        subject: prefill.subject || 'رسالة خاصة من EIGHTY EIGHT',
        preheader: prefill.preheader || '',
        outerBg: '#060606',
        cardBg: '#0b0b0b',
        borderColor: '#eebc45',
        accentColor: prefill.accentColor || emailCfg.accentColor || '#eebc45',
        headingColor: '#ffffff',
        textColor: '#d2d7e0',
        mutedColor: '#8e95a3',
        topBorderWidth: 3,
        cardShadow: 'gold',
        cardWidth: 600,
        cardRadius: 6,
        cardPadding: 24,
        fontFamily: 'Cairo',
        baseFontSize: 14,
        lineHeight: 1.8,
        dir: 'rtl'
      };

      let segmentCounts = { all: '...', verified: '...', wallet: '...' };

      let blocks = [
        {
          id: uid(),
          type: 'header',
          brand: emailCfg.brandHeader || 'EIGHTY EIGHT · القاهرة',
          subtitle: 'VIP Concierge & Luxury Chauffeur',
          showLogo: true,
          logoUrl: '/assets/logo.png?v=20261211',
          logoWidth: 44,
          logoRadius: 6,
          logoBorder: true,
          logoPosition: 'inline',
          align: 'right',
          bg: 'transparent',
          color: '#eebc45',
          subColor: '#8e95a3',
          borderBottom: true,
          padY: 12
        },
        { id: uid(), type: 'badge', text: prefill.badgeText || 'عضوية VIP · القاهرة', bg: '#eebc45', color: '#140f03', align: 'right', radius: 4, padY: 6 },
        { id: uid(), type: 'hero', title: prefill.heading || 'مرحباً بك في EIGHTY EIGHT', subtitle: 'نرتّب رحلتك في القاهرة بأعلى درجات الفخامة والانضباط.', align: 'right', bg: 'linear-gradient(135deg,#12100b,#0b0b0b)', borderColor: '#eebc45', titleColor: '#ffffff', subColor: '#a1a7b3', fontSize: 22, radius: 6, padY: 16 },
        { id: uid(), type: 'text', text: prefill.bodyText || 'مرحباً {{name}}،\nيسعدنا تواصلك معنا. يمكنك تعديل هذا النص أو سحب بلوكات جديدة وإعادة ترتيبها بحرية تامة.', align: 'right', bg: 'transparent', color: '#d2d7e0', fontSize: 14, padY: 10 },
        { id: uid(), type: 'info_table', rows: [{ k: 'السيارة', v: '{{car}}' }, { k: 'رقم الطلب', v: '{{booking_id}}' }], bg: '#070707', borderColor: '#262626', labelColor: '#9aa1ac', valColor: '#ffffff', padY: 10 },
        { id: uid(), type: 'button', label: 'افتح بوابتك الآن', url: 'https://88eg.xyz/booking', bg: '#eebc45', color: '#140f03', radius: 4, align: 'center', fullWidth: false, fontSize: 13.5, padY: 14 },
        { id: uid(), type: 'divider', color: '#262626', thickness: 1, style: 'solid', padY: 10 },
        { id: uid(), type: 'footer', text: emailCfg.brandFooter || 'EIGHTY EIGHT · القاهرة، مصر · 24/7', bg: 'transparent', color: '#8e95a3', align: 'center', fontSize: 11.5, padY: 8 }
      ];

      let selectedId = blocks[0].id;
      let inspTab = 'block';
      let previewDevice = 'desktop';
      let dragSrcId = null;

      const BLOCK_TYPES = [
        { type: 'header', label: 'ترويسة وشعار' },
        { type: 'hero', label: 'بنر عنوان بارز' },
        { type: 'badge', label: 'شارة VIP' },
        { type: 'text', label: 'فقرة نصية' },
        { type: 'image', label: 'صورة / سيارة' },
        { type: 'button', label: 'زر إجراء CTA' },
        { type: 'info_table', label: 'جدول بيانات' },
        { type: 'columns', label: 'عمودين متجاورين' },
        { type: 'divider', label: 'خط فاصل' },
        { type: 'spacer', label: 'مسافة فارغة' },
        { type: 'footer', label: 'تذييل البريد' }
      ];

      const THEME_PRESETS = {
        obsidian_gold: {
          label: 'أوبسيديان ذهبي',
          outerBg: '#060606', cardBg: '#0b0b0b', borderColor: '#eebc45', accentColor: '#eebc45',
          headingColor: '#ffffff', textColor: '#d2d7e0', mutedColor: '#8e95a3',
          heroBg: 'linear-gradient(135deg,#12100b,#0b0b0b)', tableBg: '#070707', tableBorder: '#262626',
          btnText: '#140f03', colBg: '#111111'
        },
        midnight_slate: {
          label: 'سليت ليلي فاخر',
          outerBg: '#090d16', cardBg: '#111827', borderColor: '#38bdf8', accentColor: '#38bdf8',
          headingColor: '#f8fafc', textColor: '#cbd5e1', mutedColor: '#94a3b8',
          heroBg: 'linear-gradient(135deg,#0f172a,#1e293b)', tableBg: '#0b1120', tableBorder: '#1e293b',
          btnText: '#082f49', colBg: '#0f172a'
        },
        executive_white: {
          label: 'أبيض تنفيذي',
          outerBg: '#f3f4f6', cardBg: '#ffffff', borderColor: '#d1d5db', accentColor: '#b8860b',
          headingColor: '#111827', textColor: '#374151', mutedColor: '#6b7280',
          heroBg: '#f9fafb', tableBg: '#f9fafb', tableBorder: '#e5e7eb',
          btnText: '#ffffff', colBg: '#f9fafb'
        },
        royal_ivory: {
          label: 'عاجي ملكي',
          outerBg: '#f5f0e6', cardBg: '#fffdf9', borderColor: '#d6c7a9', accentColor: '#b48327',
          headingColor: '#1c1917', textColor: '#44403c', mutedColor: '#78716c',
          heroBg: '#faf6ed', tableBg: '#faf6ed', tableBorder: '#e7dfd0',
          btnText: '#ffffff', colBg: '#faf6ed'
        }
      };

      function applyThemePreset(presetKey, syncBlocks = true) {
        const p = THEME_PRESETS[presetKey];
        if (!p) return;
        globalCfg.outerBg = p.outerBg;
        globalCfg.cardBg = p.cardBg;
        globalCfg.borderColor = p.borderColor;
        globalCfg.accentColor = p.accentColor;
        globalCfg.headingColor = p.headingColor;
        globalCfg.textColor = p.textColor;
        globalCfg.mutedColor = p.mutedColor;
        if (syncBlocks) {
          syncThemeToAllBlocks(p);
        }
      }

      function syncThemeToAllBlocks(pOverride = null) {
        const isLight = ['#ffffff', '#fffdf9', '#f9fafb'].includes((globalCfg.cardBg || '').toLowerCase());
        const acc = globalCfg.accentColor;
        const hd = globalCfg.headingColor || (isLight ? '#111827' : '#ffffff');
        const tx = globalCfg.textColor || (isLight ? '#374151' : '#d2d7e0');
        const mu = globalCfg.mutedColor || (isLight ? '#6b7280' : '#8e95a3');
        const subBg = pOverride ? pOverride.heroBg : (isLight ? '#f9fafb' : '#12100b');
        const tblBg = pOverride ? pOverride.tableBg : (isLight ? '#f9fafb' : '#070707');
        const tblBdr = pOverride ? pOverride.tableBorder : (isLight ? '#e5e7eb' : '#262626');
        const btnTxt = pOverride ? pOverride.btnText : '#140f03';

        blocks.forEach((b) => {
          if (b.type === 'header') { b.color = acc; b.subColor = mu; }
          else if (b.type === 'badge') { b.bg = acc; b.color = btnTxt; }
          else if (b.type === 'hero') { b.bg = subBg; b.titleColor = hd; b.subColor = mu; b.borderColor = acc; }
          else if (b.type === 'text') { b.color = tx; }
          else if (b.type === 'button') { b.bg = acc; b.color = btnTxt; }
          else if (b.type === 'info_table') { b.bg = tblBg; b.borderColor = tblBdr; b.labelColor = mu; b.valColor = hd; }
          else if (b.type === 'columns') { b.bg = tblBg; b.borderColor = tblBdr; b.titleColor = acc; b.textColor = tx; }
          else if (b.type === 'divider') { b.color = tblBdr; }
          else if (b.type === 'footer') { b.color = mu; }
        });
      }

      function createDefaultBlock(type) {
        const id = uid();
        if (type === 'header') {
          return {
            id, type, brand: 'EIGHTY EIGHT · القاهرة', subtitle: 'VIP Concierge',
            showLogo: true, logoUrl: '/assets/logo.png?v=20261211', logoWidth: 44, logoRadius: 6,
            logoBorder: true, logoPosition: 'inline', align: 'right', bg: 'transparent',
            color: globalCfg.accentColor, subColor: globalCfg.mutedColor, borderBottom: true, padY: 12
          };
        }
        if (type === 'hero') return { id, type, title: 'عنوان رئيسي جديد', subtitle: 'وصف فرعي أنيق يظهر تحت العنوان', align: 'right', bg: '#11100c', borderColor: globalCfg.accentColor, titleColor: globalCfg.headingColor, subColor: globalCfg.mutedColor, fontSize: 20, radius: 6, padY: 16 };
        if (type === 'badge') return { id, type, text: 'تنبيه خاص · VIP', bg: globalCfg.accentColor, color: '#140f03', align: 'right', radius: 4, padY: 6 };
        if (type === 'text') return { id, type, text: 'اكتب فقرتك النصية هنا مع دعم {{name}}...', align: 'right', bg: 'transparent', color: globalCfg.textColor, fontSize: globalCfg.baseFontSize || 14, padY: 10 };
        if (type === 'image') return { id, type, url: 'https://88eg.xyz/assets/fleet/mercedes-s500.jpg', alt: 'EIGHTY EIGHT Fleet', widthPct: 100, radius: 6, link: '', bg: 'transparent', padY: 10 };
        if (type === 'button') return { id, type, label: 'تأكيد الآن', url: 'https://88eg.xyz/booking', bg: globalCfg.accentColor, color: '#140f03', radius: 4, align: 'center', fullWidth: false, fontSize: 13.5, padY: 12 };
        if (type === 'info_table') return { id, type, rows: [{ k: 'الخدمة', v: 'استقبال VIP' }, { k: 'الموعد', v: '{{date}}' }], bg: '#070707', borderColor: '#262626', labelColor: globalCfg.mutedColor, valColor: globalCfg.headingColor, padY: 10 };
        if (type === 'columns') return { id, type, rightTitle: 'استقبال المطار', rightText: 'خدمة المطار وكبار الشخصيات', leftTitle: 'سيارة بسائق', leftText: 'أحدث سيارات 2025–2027 في القاهرة', bg: '#111111', borderColor: '#262626', titleColor: globalCfg.accentColor, textColor: globalCfg.textColor, padY: 10 };
        if (type === 'divider') return { id, type, color: '#2b2b2b', thickness: 1, style: 'solid', padY: 10 };
        if (type === 'spacer') return { id, type, height: 24 };
        return { id, type: 'footer', text: 'EIGHTY EIGHT · القاهرة، مصر', bg: 'transparent', color: globalCfg.mutedColor, align: 'center', fontSize: 11.5, padY: 8 };
      }

      function resolveAssetUrl(url, forPreview) {
        const u = String(url || '').trim();
        if (!u) return '';
        if (forPreview) {
          return u.startsWith('https://88eg.xyz/') ? u.replace('https://88eg.xyz', '') : u;
        }
        return u.startsWith('/') ? 'https://88eg.xyz' + u : u;
      }

      function renderBlockHtml(b, forPreview = false) {
        const wrapStart = forPreview
          ? `<div class="eb-preview-block ${b.id === selectedId ? 'selected' : ''}" data-eb-sel="${b.id}" style="padding:${b.padY ?? 8}px 0;">`
          : `<div style="padding:${b.padY ?? 8}px 0;">`;
        const wrapEnd = '</div>';
        const txtHtml = (s) => esc(s || '').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

        let inner = '';
        if (b.type === 'header') {
          const logoSrc = resolveAssetUrl(b.logoUrl || '/assets/logo.png?v=20261211', forPreview);
          const lw = Number(b.logoWidth) || 44;
          const lr = Number(b.logoRadius ?? 6);
          const lBdr = b.logoBorder !== false ? `border:1px solid ${b.color}66;` : '';
          const logoImg = b.showLogo && logoSrc
            ? `<img src="${esc(logoSrc)}" alt="Logo" style="width:${lw}px;height:auto;max-height:${lw * 1.4}px;object-fit:contain;border-radius:${lr}px;${lBdr}vertical-align:middle;${b.logoPosition === 'inline' ? 'margin-inline-end:12px;' : 'margin-bottom:8px;display:inline-block;'}">`
            : '';
          const textPart = b.logoPosition === 'only'
            ? ''
            : `<span style="display:${b.logoPosition === 'top' ? 'block' : 'inline-block'};vertical-align:middle;"><strong style="font-size:16px;color:${b.color};display:block;letter-spacing:.02em;">${esc(b.brand)}</strong>${b.subtitle ? `<span style="font-size:11.5px;color:${b.subColor || '#8e95a3'};display:block;margin-top:2px;">${esc(b.subtitle)}</span>` : ''}</span>`;
          const bdrBtm = b.borderBottom ? `border-bottom:1px solid ${b.color}33;padding-bottom:12px;` : '';
          inner = `<div style="text-align:${b.align};background:${b.bg || 'transparent'};padding:8px 6px;${bdrBtm}">${logoImg}${b.logoPosition === 'top' && logoImg ? '<br>' : ''}${textPart}</div>`;
        } else if (b.type === 'hero') {
          inner = `<div style="text-align:${b.align};background:${b.bg};padding:20px 18px;border-radius:${b.radius ?? 6}px;border:1px solid ${b.borderColor || globalCfg.accentColor}40;"><h2 style="margin:0 0 6px;font-size:${b.fontSize || 22}px;color:${b.titleColor};line-height:1.35;">${esc(b.title)}</h2>${b.subtitle ? `<p style="margin:0;font-size:13.5px;color:${b.subColor};line-height:1.65;">${txtHtml(b.subtitle)}</p>` : ''}</div>`;
        } else if (b.type === 'badge') {
          inner = `<div style="text-align:${b.align};"><span style="display:inline-block;padding:4px 12px;border-radius:${b.radius ?? 4}px;font-size:11.5px;font-weight:800;background:${b.bg};color:${b.color};">${esc(b.text)}</span></div>`;
        } else if (b.type === 'text') {
          inner = `<div style="text-align:${b.align};background:${b.bg || 'transparent'};padding:${b.bg && b.bg !== 'transparent' ? '10px 12px' : '0'};border-radius:4px;color:${b.color};font-size:${b.fontSize || globalCfg.baseFontSize || 14}px;line-height:${globalCfg.lineHeight || 1.8};">${txtHtml(b.text)}</div>`;
        } else if (b.type === 'image') {
          const srcUrl = resolveAssetUrl(b.url, forPreview);
          const imgTag = `<img src="${esc(srcUrl)}" alt="${esc(b.alt || '')}" style="width:${b.widthPct || 100}%;max-width:100%;height:auto;border-radius:${b.radius || 0}px;display:block;margin:0 auto;">`;
          inner = `<div style="background:${b.bg || 'transparent'};padding:${b.bg && b.bg !== 'transparent' ? '8px' : '0'};border-radius:4px;">${b.link && !forPreview ? `<a href="${esc(b.link)}">${imgTag}</a>` : imgTag}</div>`;
        } else if (b.type === 'button') {
          const btnStyle = `display:${b.fullWidth ? 'block' : 'inline-block'};text-align:center;background:${b.bg};color:${b.color};text-decoration:none;font-weight:800;padding:12px 24px;border-radius:${b.radius ?? 4}px;font-size:${b.fontSize || 13.5}px;`;
          inner = `<div style="text-align:${b.align};">${forPreview ? `<span style="${btnStyle}">${esc(b.label)}</span>` : `<a href="${esc(b.url || '#')}" style="${btnStyle}">${esc(b.label)}</a>`}</div>`;
        } else if (b.type === 'info_table') {
          inner = `<table style="width:100%;border-collapse:collapse;background:${b.bg};border:1px solid ${b.borderColor};border-radius:4px;">${(b.rows || []).map((r) => `<tr><td style="padding:9px 12px;font-size:12.5px;color:${b.labelColor};border-bottom:1px solid ${b.borderColor};width:38%;">${esc(r.k)}</td><td style="padding:9px 12px;font-size:13px;font-weight:700;color:${b.valColor};border-bottom:1px solid ${b.borderColor};">${esc(r.v)}</td></tr>`).join('')}</table>`;
        } else if (b.type === 'columns') {
          inner = `<table style="width:100%;border-collapse:separate;border-spacing:8px 0;"><tr><td style="width:50%;vertical-align:top;background:${b.bg};border:1px solid ${b.borderColor};border-radius:4px;padding:12px;"><strong style="display:block;font-size:13px;color:${b.titleColor};margin-bottom:4px;">${esc(b.rightTitle)}</strong><div style="font-size:12.5px;color:${b.textColor};line-height:1.6;">${txtHtml(b.rightText)}</div></td><td style="width:50%;vertical-align:top;background:${b.bg};border:1px solid ${b.borderColor};border-radius:4px;padding:12px;"><strong style="display:block;font-size:13px;color:${b.titleColor};margin-bottom:4px;">${esc(b.leftTitle)}</strong><div style="font-size:12.5px;color:${b.textColor};line-height:1.6;">${txtHtml(b.leftText)}</div></td></tr></table>`;
        } else if (b.type === 'divider') {
          inner = `<hr style="border:0;border-top:${b.thickness || 1}px ${b.style || 'solid'} ${b.color};margin:0;">`;
        } else if (b.type === 'spacer') {
          return forPreview
            ? `<div class="eb-preview-block ${b.id === selectedId ? 'selected' : ''}" data-eb-sel="${b.id}" style="height:${b.height || 20}px;border:1px dashed rgba(255,255,255,.06);"></div>`
            : `<div style="height:${b.height || 20}px;"></div>`;
        } else if (b.type === 'footer') {
          inner = `<div style="text-align:${b.align};background:${b.bg || 'transparent'};padding:${b.bg && b.bg !== 'transparent' ? '10px 12px' : '0'};border-radius:4px;color:${b.color};font-size:${b.fontSize || 11.5}px;line-height:1.6;">${txtHtml(b.text)}</div>`;
        }
        return wrapStart + inner + wrapEnd;
      }

      function buildFullEmailHtml(forPreview = false) {
        const pre = (!forPreview && globalCfg.preheader)
          ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;">${esc(globalCfg.preheader)}</div>`
          : '';
        const shadowCss = globalCfg.cardShadow === 'gold'
          ? 'box-shadow:0 18px 46px rgba(0,0,0,.45),0 0 0 1px rgba(238,188,69,.12);'
          : globalCfg.cardShadow === 'soft'
            ? 'box-shadow:0 14px 36px rgba(0,0,0,.22);'
            : '';
        const topStrip = Number(globalCfg.topBorderWidth) > 0
          ? `border-top:${globalCfg.topBorderWidth}px solid ${globalCfg.accentColor};`
          : '';
        const bodyBlocks = blocks.map((b) => renderBlockHtml(b, forPreview)).join('');
        return `${pre}<div dir="${globalCfg.dir}" style="background:${globalCfg.outerBg};padding:26px 14px;font-family:${globalCfg.fontFamily},Tajawal,Arial,sans-serif;font-size:${globalCfg.baseFontSize || 14}px;line-height:${globalCfg.lineHeight || 1.8};"><div style="max-width:${globalCfg.cardWidth}px;margin:0 auto;background:${globalCfg.cardBg};border:1px solid ${globalCfg.borderColor}66;${topStrip}border-radius:${globalCfg.cardRadius}px;padding:${globalCfg.cardPadding}px;${shadowCss}">${bodyBlocks}</div></div>`;
      }

      listCol.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--border-soft);">
          <div>
            <h2 style="margin:0;font-size:17px;color:#fff;">استوديو البريد والحملات الجماعية المتكامل</h2>
            <small style="color:var(--muted);">تحكم كامل بالشعار والثيم والبلوكات، مع إرسال فردي أو حملات جماعية مباشرة</small>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <div style="display:inline-flex;border:1px solid var(--border-soft);border-radius:4px;overflow:hidden;">
              <button type="button" id="cmModeSingleBtn" class="adm-btn adm-btn-sm ${globalCfg.sendMode === 'single' ? 'adm-btn-primary' : 'adm-btn-ghost'}" style="border-radius:0;border:0;">رسالة فردية</button>
              <button type="button" id="cmModeCampBtn" class="adm-btn adm-btn-sm ${globalCfg.sendMode === 'campaign' ? 'adm-btn-primary' : 'adm-btn-ghost'}" style="border-radius:0;border:0;">حملة جماعية</button>
            </div>
            <button type="button" id="cmBackToInbox" class="adm-btn adm-btn-ghost adm-btn-sm">← رجوع للوارد</button>
            <button type="button" id="cmSaveDraftBtn" class="adm-btn adm-btn-ghost adm-btn-sm">حفظ مسودة</button>
            <button type="button" id="cmTestSelfBtn" class="adm-btn adm-btn-ghost adm-btn-sm">إرسال اختبار لي</button>
            <button type="button" id="cmSendBtn" class="adm-btn adm-btn-primary adm-btn-sm">${globalCfg.sendMode === 'campaign' ? 'إطلاق الحملة الجماعية' : 'إرسال الرسالة الآن'}</button>
          </div>
        </div>

        <div class="eb-workspace">
          <div style="display:grid;gap:12px;">
            <div class="eb-panel">
              <div class="ms-card-title"><span>+ إضافة بلوك جديد</span></div>
              <div class="eb-palette-grid">
                ${BLOCK_TYPES.map((bt) => `<button type="button" class="eb-add-blk" data-eb-add="${bt.type}">+ ${bt.label}</button>`).join('')}
              </div>
            </div>
            <div class="eb-panel">
              <div class="ms-card-title"><span>طبقات الرسالة (اسحب للترتيب)</span><small style="color:var(--muted);" id="ebCountLbl">${blocks.length}</small></div>
              <div class="eb-stack" id="ebStackList"></div>
            </div>
          </div>

          <div class="eb-canvas-wrap">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
              <div class="ms-envelope" id="msEnvelope" style="flex:1;min-width:220px;"></div>
              <div style="display:flex;gap:4px;">
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm active" data-prev-mode="desktop">مكتب</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-prev-mode="tablet">تابلت</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-prev-mode="mobile">جوال</button>
              </div>
            </div>
            <div id="mailLivePreview" style="margin:0 auto;width:100%;transition:max-width .2s ease;border:1px solid var(--border-soft);border-radius:4px;overflow:hidden;"></div>
          </div>

          <div class="eb-panel">
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
              <button type="button" class="adm-btn adm-btn-sm ${inspTab === 'block' ? 'adm-btn-primary' : 'adm-btn-ghost'}" data-eb-it="block">البلوك</button>
              <button type="button" class="adm-btn adm-btn-sm ${inspTab === 'global' ? 'adm-btn-primary' : 'adm-btn-ghost'}" data-eb-it="global">الثيم</button>
              <button type="button" class="adm-btn adm-btn-sm ${inspTab === 'campaign' ? 'adm-btn-primary' : 'adm-btn-ghost'}" data-eb-it="campaign">الإرسال</button>
              <button type="button" class="adm-btn adm-btn-sm ${inspTab === 'html' ? 'adm-btn-primary' : 'adm-btn-ghost'}" data-eb-it="html">HTML</button>
            </div>
            <div id="ebInspectorBody" style="display:grid;gap:10px;max-height:580px;overflow-y:auto;padding-inline-end:2px;"></div>
          </div>
        </div>
      `;

      api('/api/admin/inbox/segments').then((seg) => {
        segmentCounts = seg || segmentCounts;
        if (inspTab === 'campaign') drawInspector();
        drawCanvas();
      }).catch(() => {});

      function syncModeButtons() {
        const sBtn = document.getElementById('cmModeSingleBtn');
        const cBtn = document.getElementById('cmModeCampBtn');
        const sendBtn = document.getElementById('cmSendBtn');
        if (sBtn) sBtn.className = `adm-btn adm-btn-sm ${globalCfg.sendMode === 'single' ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
        if (cBtn) cBtn.className = `adm-btn adm-btn-sm ${globalCfg.sendMode === 'campaign' ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
        if (sendBtn) sendBtn.textContent = globalCfg.sendMode === 'campaign' ? 'إطلاق الحملة الجماعية' : 'إرسال الرسالة الآن';
      }

      function drawCanvas() {
        const envEl = document.getElementById('msEnvelope');
        if (envEl) {
          const segLabels = {
            verified: `العملاء الموثّقون (${segmentCounts.verified})`,
            all: `جميع العملاء النشطين (${segmentCounts.all})`,
            wallet: `أصحاب رصيد المحفظة (${segmentCounts.wallet})`,
            custom: 'قائمة إيميلات مخصصة'
          };
          const toSummary = globalCfg.sendMode === 'campaign'
            ? `حملة جماعية: ${segLabels[globalCfg.campaignSegment] || globalCfg.campaignSegment}`
            : (globalCfg.to || 'لم يحدد بعد');
          envEl.innerHTML = `<div>من: <strong dir="ltr">${esc(globalCfg.fromName)} &lt;${esc(globalCfg.fromPrefix)}@88eg.xyz&gt;</strong> · إلى: <strong ${globalCfg.sendMode === 'single' ? 'dir="ltr"' : ''}>${esc(toSummary)}</strong></div><div>الموضوع: <strong>${esc(globalCfg.subject)}</strong></div>`;
        }
        const prevEl = document.getElementById('mailLivePreview');
        if (prevEl) {
          prevEl.innerHTML = buildFullEmailHtml(true);
          prevEl.querySelectorAll('[data-eb-sel]').forEach((el) => {
            el.addEventListener('click', (e) => {
              e.stopPropagation();
              selectedId = el.dataset.ebSel;
              inspTab = 'block';
              syncInspectorTabs();
              drawStack();
              drawCanvas();
              drawInspector();
            });
          });
        }
        const cntEl = document.getElementById('ebCountLbl');
        if (cntEl) cntEl.textContent = String(blocks.length);
      }

      function drawStack() {
        const stackEl = document.getElementById('ebStackList');
        if (!stackEl) return;
        const lblMap = Object.fromEntries(BLOCK_TYPES.map((x) => [x.type, x.label]));
        stackEl.innerHTML = blocks.map((b, idx) => {
          const sub = b.title || b.text || b.brand || b.label || '';
          return `
            <div class="eb-blk-item ${b.id === selectedId ? 'active' : ''}" draggable="true" data-eb-id="${b.id}">
              <span class="eb-drag-handle" title="اسحب للترتيب">⋮⋮</span>
              <div style="flex:1;min-width:0;cursor:pointer;" data-eb-pick="${b.id}">
                <strong style="display:block;font-size:12px;color:#fff;">${esc(lblMap[b.type] || b.type)}</strong>
                <small style="display:block;color:var(--muted);font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(String(sub).slice(0, 32))}</small>
              </div>
              <div class="eb-blk-acts">
                <button type="button" data-eb-up="${idx}" title="أعلى">↑</button>
                <button type="button" data-eb-dn="${idx}" title="أسفل">↓</button>
                <button type="button" data-eb-dup="${idx}" title="تكرار">⧉</button>
                <button type="button" data-eb-del="${idx}" title="حذف" style="color:#ef4444;">×</button>
              </div>
            </div>
          `;
        }).join('');

        stackEl.querySelectorAll('[data-eb-pick]').forEach((el) => {
          el.addEventListener('click', () => {
            selectedId = el.dataset.ebPick;
            inspTab = 'block';
            syncInspectorTabs();
            drawStack();
            drawCanvas();
            drawInspector();
          });
        });
        stackEl.querySelectorAll('[data-eb-up]').forEach((btn) => btn.addEventListener('click', () => {
          const i = Number(btn.dataset.ebUp);
          if (i > 0) { [blocks[i - 1], blocks[i]] = [blocks[i], blocks[i - 1]]; drawStack(); drawCanvas(); }
        }));
        stackEl.querySelectorAll('[data-eb-dn]').forEach((btn) => btn.addEventListener('click', () => {
          const i = Number(btn.dataset.ebDn);
          if (i < blocks.length - 1) { [blocks[i + 1], blocks[i]] = [blocks[i], blocks[i + 1]]; drawStack(); drawCanvas(); }
        }));
        stackEl.querySelectorAll('[data-eb-dup]').forEach((btn) => btn.addEventListener('click', () => {
          const i = Number(btn.dataset.ebDup);
          const copy = JSON.parse(JSON.stringify(blocks[i]));
          copy.id = uid();
          blocks.splice(i + 1, 0, copy);
          selectedId = copy.id;
          drawStack(); drawCanvas(); drawInspector();
        }));
        stackEl.querySelectorAll('[data-eb-del]').forEach((btn) => btn.addEventListener('click', () => {
          const i = Number(btn.dataset.ebDel);
          if (blocks.length <= 1) return showToast('يجب بقاء بلوك واحد على الأقل', 'danger');
          const removed = blocks.splice(i, 1)[0];
          if (selectedId === removed.id) selectedId = blocks[0]?.id || null;
          drawStack(); drawCanvas(); drawInspector();
        }));

        stackEl.querySelectorAll('.eb-blk-item').forEach((item) => {
          item.addEventListener('dragstart', () => { dragSrcId = item.dataset.ebId; item.style.opacity = '0.5'; });
          item.addEventListener('dragend', () => { item.style.opacity = '1'; dragSrcId = null; });
          item.addEventListener('dragover', (e) => { e.preventDefault(); item.style.borderColor = '#eebc45'; });
          item.addEventListener('dragleave', () => { item.style.borderColor = ''; });
          item.addEventListener('drop', (e) => {
            e.preventDefault();
            item.style.borderColor = '';
            const targetId = item.dataset.ebId;
            if (!dragSrcId || dragSrcId === targetId) return;
            const fromI = blocks.findIndex((x) => x.id === dragSrcId);
            const toI = blocks.findIndex((x) => x.id === targetId);
            if (fromI === -1 || toI === -1) return;
            const [moved] = blocks.splice(fromI, 1);
            blocks.splice(toI, 0, moved);
            drawStack(); drawCanvas();
          });
        });
      }

      function syncInspectorTabs() {
        listCol.querySelectorAll('[data-eb-it]').forEach((b) => {
          const on = b.dataset.ebIt === inspTab;
          b.className = `adm-btn adm-btn-sm ${on ? 'adm-btn-primary' : 'adm-btn-ghost'}`;
        });
      }

      async function uploadMailAssetFile(file, onUrl) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const res = await api('/api/admin/inbox/upload-asset', {
              method: 'POST',
              body: JSON.stringify({ dataUrl: reader.result })
            });
            if (res.url) {
              onUrl(res.url);
              showToast('تم رفع الصورة بنجاح');
            }
          } catch (err) {
            showToast(err.message || 'فشل رفع الصورة', 'danger');
          }
        };
        reader.readAsDataURL(file);
      }

      function loadSavedTemplates() {
        try {
          const raw = localStorage.getItem(TPL_STORAGE_KEY);
          return raw ? JSON.parse(raw) : [];
        } catch { return []; }
      }

      function drawInspector() {
        const box = document.getElementById('ebInspectorBody');
        if (!box) return;

        if (inspTab === 'html') {
          box.innerHTML = `
            <div class="adm-field" style="margin:0;">
              <label>كود HTML المولّد للرسالة</label>
              <textarea id="ebRawHtmlBox" class="adm-textarea" rows="16" dir="ltr" style="font-family:monospace;font-size:11px;">${esc(buildFullEmailHtml(false))}</textarea>
            </div>
            <button type="button" id="ebCopyHtmlBtn" class="adm-btn adm-btn-ghost adm-btn-sm">نسخ كود HTML</button>
          `;
          document.getElementById('ebCopyHtmlBtn')?.addEventListener('click', () => {
            navigator.clipboard?.writeText(document.getElementById('ebRawHtmlBox').value);
            showToast('تم نسخ كود HTML بالكامل');
          });
          return;
        }

        if (inspTab === 'campaign') {
          box.innerHTML = `
            <div class="adm-field" style="margin:0;">
              <label>نوع الإرسال</label>
              <select id="ebSendModeSel" class="adm-select" data-native-select>
                <option value="single" ${globalCfg.sendMode === 'single' ? 'selected' : ''}>رسالة فردية لمستلم واحد</option>
                <option value="campaign" ${globalCfg.sendMode === 'campaign' ? 'selected' : ''}>حملة جماعية (Broadcast)</option>
              </select>
            </div>
            <div id="ebSingleTargetBox" style="display:${globalCfg.sendMode === 'single' ? 'grid' : 'none'};gap:8px;">
              <div class="adm-field" style="margin:0;"><label>اختر عميلاً سريعاً</label>
                <select id="ebGToPick" class="adm-select" data-native-select>
                  <option value="">— اختر عميلاً —</option>
                  ${custList.slice(0, 80).map((cu) => `<option value="${esc(cu.email)}">${esc(cu.name)} (${esc(cu.email)})</option>`).join('')}
                </select>
              </div>
              <div class="adm-field" style="margin:0;"><label>إلى (بريد المستلم)</label><input id="ebGTo" dir="ltr" class="adm-input" value="${esc(globalCfg.to)}" placeholder="client@gmail.com"></div>
            </div>
            <div id="ebCampaignTargetBox" style="display:${globalCfg.sendMode === 'campaign' ? 'grid' : 'none'};gap:8px;">
              <div class="adm-field" style="margin:0;">
                <label>شريحة المستلمين (الحملة الجماعية)</label>
                <select id="ebCampSeg" class="adm-select" data-native-select>
                  <option value="verified" ${globalCfg.campaignSegment === 'verified' ? 'selected' : ''}>العملاء الموثّقون بالبريد (${segmentCounts.verified})</option>
                  <option value="all" ${globalCfg.campaignSegment === 'all' ? 'selected' : ''}>جميع العملاء النشطين (${segmentCounts.all})</option>
                  <option value="wallet" ${globalCfg.campaignSegment === 'wallet' ? 'selected' : ''}>أصحاب رصيد المحفظة (${segmentCounts.wallet})</option>
                  <option value="custom" ${globalCfg.campaignSegment === 'custom' ? 'selected' : ''}>قائمة إيميلات مخصصة</option>
                </select>
              </div>
              <div id="ebCustomRecBox" class="adm-field" style="margin:0;display:${globalCfg.campaignSegment === 'custom' ? 'block' : 'none'};">
                <label>قائمة الإيميلات (إيميل في كل سطر أو مفصول بفاصلة)</label>
                <textarea id="ebCustomRecTxt" class="adm-textarea" rows="4" dir="ltr" placeholder="vip1@gmail.com&#10;vip2@gmail.com">${esc(globalCfg.customRecipients)}</textarea>
              </div>
              <div style="font-size:11.5px;color:var(--gold);background:rgba(238,188,69,.08);border:1px solid rgba(238,188,69,.22);border-radius:4px;padding:8px;">
                سيتم إرسال التصميم الكامل من الاستوديو لكل مستلم مع استبدال <code>{{name}}</code> و<code>{{email}}</code> تلقائياً.
              </div>
            </div>
            <div class="adm-field" style="margin:0;"><label>الموضوع (Subject)</label><input id="ebGSub" class="adm-input" value="${esc(globalCfg.subject)}"></div>
            <div class="adm-field" style="margin:0;"><label>نص المعاينة (Preheader)</label><input id="ebGPre" class="adm-input" value="${esc(globalCfg.preheader)}" placeholder="ملخص يظهر بجانب الموضوع في Gmail"></div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>اسم المرسل</label><input id="ebGFName" class="adm-input" value="${esc(globalCfg.fromName)}"></div>
              <div class="adm-field" style="margin:0;"><label>بادئة المرسل (@88eg.xyz)</label><input id="ebGFPref" dir="ltr" class="adm-input" value="${esc(globalCfg.fromPrefix)}"></div>
            </div>
          `;
          document.getElementById('ebSendModeSel')?.addEventListener('change', (e) => {
            globalCfg.sendMode = e.target.value;
            syncModeButtons();
            drawInspector();
            drawCanvas();
          });
          document.getElementById('ebGToPick')?.addEventListener('change', (e) => {
            if (e.target.value) { globalCfg.to = e.target.value; document.getElementById('ebGTo').value = e.target.value; drawCanvas(); }
          });
          document.getElementById('ebCampSeg')?.addEventListener('change', (e) => {
            globalCfg.campaignSegment = e.target.value;
            const cBox = document.getElementById('ebCustomRecBox');
            if (cBox) cBox.style.display = e.target.value === 'custom' ? 'block' : 'none';
            drawCanvas();
          });
          document.getElementById('ebCustomRecTxt')?.addEventListener('input', (e) => { globalCfg.customRecipients = e.target.value; });
          document.getElementById('ebGTo')?.addEventListener('input', (e) => { globalCfg.to = e.target.value; drawCanvas(); });
          document.getElementById('ebGSub')?.addEventListener('input', (e) => { globalCfg.subject = e.target.value; drawCanvas(); });
          document.getElementById('ebGPre')?.addEventListener('input', (e) => { globalCfg.preheader = e.target.value; });
          document.getElementById('ebGFName')?.addEventListener('input', (e) => { globalCfg.fromName = e.target.value; drawCanvas(); });
          document.getElementById('ebGFPref')?.addEventListener('input', (e) => { globalCfg.fromPrefix = e.target.value; drawCanvas(); });
          return;
        }

        if (inspTab === 'global') {
          const savedTpls = loadSavedTemplates();
          box.innerHTML = `
            <div style="display:grid;gap:6px;">
              <strong style="font-size:12px;color:var(--gold);">ثيمات جاهزة (تطبق على البطاقة والبلوكات)</strong>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                ${Object.entries(THEME_PRESETS).map(([k, p]) => `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-eb-preset="${k}">${esc(p.label)}</button>`).join('')}
              </div>
              <button type="button" id="ebSyncBlocksBtn" class="adm-btn adm-btn-ghost adm-btn-sm">تطبيق الألوان الحالية على كل البلوكات</button>
            </div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>خلفية خارجية</label><input type="color" id="ebGOutBg" value="${esc(globalCfg.outerBg)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>خلفية البطاقة</label><input type="color" id="ebGCardBg" value="${esc(globalCfg.cardBg)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون الإطار</label><input type="color" id="ebGBdr" value="${esc(globalCfg.borderColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>اللون المميز</label><input type="color" id="ebGAcc" value="${esc(globalCfg.accentColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون العناوين</label><input type="color" id="ebGHdC" value="${esc(globalCfg.headingColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون النصوص</label><input type="color" id="ebGTxC" value="${esc(globalCfg.textColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
            </div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>العرض (px)</label><input type="number" min="440" max="780" step="10" id="ebGW" class="adm-input" value="${globalCfg.cardWidth}"></div>
              <div class="adm-field" style="margin:0;"><label>الحواف (px)</label><input type="number" min="0" max="28" id="ebGRad" class="adm-input" value="${globalCfg.cardRadius}"></div>
              <div class="adm-field" style="margin:0;"><label>الحشو الداخلي</label><input type="number" min="8" max="56" id="ebGPad" class="adm-input" value="${globalCfg.cardPadding}"></div>
              <div class="adm-field" style="margin:0;"><label>شريط علوي (px)</label><input type="number" min="0" max="10" id="ebGTopW" class="adm-input" value="${globalCfg.topBorderWidth}"></div>
            </div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>حجم الخط</label><input type="number" min="11" max="20" id="ebGBfs" class="adm-input" value="${globalCfg.baseFontSize}"></div>
              <div class="adm-field" style="margin:0;"><label>تباعد الأسطر</label><input type="number" min="1.2" max="2.5" step="0.1" id="ebGLh" class="adm-input" value="${globalCfg.lineHeight}"></div>
              <div class="adm-field" style="margin:0;"><label>الظل</label><select id="ebGShd" class="adm-select" data-native-select><option value="gold" ${globalCfg.cardShadow === 'gold' ? 'selected' : ''}>وهج ذهبي</option><option value="soft" ${globalCfg.cardShadow === 'soft' ? 'selected' : ''}>ناعم</option><option value="none" ${globalCfg.cardShadow === 'none' ? 'selected' : ''}>بدون</option></select></div>
              <div class="adm-field" style="margin:0;"><label>الاتجاه</label><select id="ebGDir" class="adm-select" data-native-select><option value="rtl" ${globalCfg.dir === 'rtl' ? 'selected' : ''}>عربي RTL</option><option value="ltr" ${globalCfg.dir === 'ltr' ? 'selected' : ''}>إنجليزي LTR</option></select></div>
            </div>
            <div class="adm-field" style="margin:0;"><label>الخط الأساسي</label><select id="ebGFont" class="adm-select" data-native-select><option value="Cairo" ${globalCfg.fontFamily === 'Cairo' ? 'selected' : ''}>Cairo</option><option value="Tajawal" ${globalCfg.fontFamily === 'Tajawal' ? 'selected' : ''}>Tajawal</option><option value="IBM Plex Sans Arabic" ${globalCfg.fontFamily === 'IBM Plex Sans Arabic' ? 'selected' : ''}>IBM Plex Sans Arabic</option><option value="Arial" ${globalCfg.fontFamily === 'Arial' ? 'selected' : ''}>Arial</option><option value="Georgia" ${globalCfg.fontFamily === 'Georgia' ? 'selected' : ''}>Georgia</option></select></div>
            <div style="border-top:1px solid var(--border-soft);padding-top:10px;display:grid;gap:6px;">
              <strong style="font-size:12px;color:var(--gold);">القوالب المحفوظة</strong>
              <div style="display:flex;gap:6px;">
                <input id="ebSaveTplName" class="adm-input" placeholder="اسم القالب الجديد..." style="height:34px;">
                <button type="button" id="ebSaveTplBtn" class="adm-btn adm-btn-ghost adm-btn-sm">حفظ</button>
              </div>
              ${savedTpls.length ? savedTpls.map((tp, ti) => `<div style="display:flex;gap:4px;align-items:center;"><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" style="flex:1;justify-content:flex-start;" data-eb-load-tpl="${ti}">${esc(tp.name)}</button><button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-eb-del-tpl="${ti}" style="padding:0 8px;">×</button></div>`).join('') : '<small style="color:var(--muted);">لا توجد قوالب محفوظة بعد.</small>'}
            </div>
          `;
          const bindG = (id, key, num = false) => {
            document.getElementById(id)?.addEventListener('input', (e) => {
              globalCfg[key] = num ? (Number(e.target.value) || 0) : e.target.value;
              drawCanvas();
            });
          };
          box.querySelectorAll('[data-eb-preset]').forEach((pb) => pb.addEventListener('click', () => {
            applyThemePreset(pb.dataset.ebPreset, true);
            drawInspector();
            drawCanvas();
          }));
          document.getElementById('ebSyncBlocksBtn')?.addEventListener('click', () => {
            syncThemeToAllBlocks();
            drawCanvas();
            showToast('تم توحيد ألوان جميع البلوكات مع الثيم');
          });
          bindG('ebGOutBg', 'outerBg'); bindG('ebGCardBg', 'cardBg'); bindG('ebGBdr', 'borderColor');
          bindG('ebGAcc', 'accentColor'); bindG('ebGHdC', 'headingColor'); bindG('ebGTxC', 'textColor');
          bindG('ebGW', 'cardWidth', true); bindG('ebGRad', 'cardRadius', true); bindG('ebGPad', 'cardPadding', true);
          bindG('ebGTopW', 'topBorderWidth', true); bindG('ebGBfs', 'baseFontSize', true); bindG('ebGLh', 'lineHeight', true);
          bindG('ebGShd', 'cardShadow'); bindG('ebGDir', 'dir'); bindG('ebGFont', 'fontFamily');
          document.getElementById('ebSaveTplBtn')?.addEventListener('click', () => {
            const name = String(document.getElementById('ebSaveTplName')?.value || '').trim();
            if (!name) return showToast('أدخل اسماً للقالب', 'danger');
            const list = loadSavedTemplates();
            list.unshift({ name, globalCfg: { ...globalCfg }, blocks: JSON.parse(JSON.stringify(blocks)) });
            localStorage.setItem(TPL_STORAGE_KEY, JSON.stringify(list.slice(0, 15)));
            drawInspector();
            showToast('تم حفظ القالب في المتصفح');
          });
          box.querySelectorAll('[data-eb-load-tpl]').forEach((lb) => lb.addEventListener('click', () => {
            const tp = loadSavedTemplates()[Number(lb.dataset.ebLoadTpl)];
            if (!tp) return;
            Object.assign(globalCfg, tp.globalCfg || {});
            blocks = JSON.parse(JSON.stringify(tp.blocks || []));
            selectedId = blocks[0]?.id || null;
            drawStack(); drawCanvas(); drawInspector();
            showToast(`تم تحميل القالب: ${tp.name}`);
          }));
          box.querySelectorAll('[data-eb-del-tpl]').forEach((db) => db.addEventListener('click', () => {
            const list = loadSavedTemplates();
            list.splice(Number(db.dataset.ebDelTpl), 1);
            localStorage.setItem(TPL_STORAGE_KEY, JSON.stringify(list));
            drawInspector();
          }));
          return;
        }

        const b = blocks.find((x) => x.id === selectedId);
        if (!b) { box.innerHTML = '<div style="color:var(--muted);font-size:12px;">اختر بلوكاً لتعديله.</div>'; return; }

        const alignSel = (cur) => `<select id="ebBAlign" class="adm-select" data-native-select><option value="right" ${cur === 'right' ? 'selected' : ''}>يمين</option><option value="center" ${cur === 'center' ? 'selected' : ''}>توسيط</option><option value="left" ${cur === 'left' ? 'selected' : ''}>يسار</option></select>`;
        let fieldsHtml = '';
        if (b.type === 'header') {
          fieldsHtml = `
            <div class="adm-field" style="margin:0;"><label>اسم العلامة</label><input id="ebHBrand" class="adm-input" value="${esc(b.brand)}"></div>
            <div class="adm-field" style="margin:0;"><label>الوصف الفرعي</label><input id="ebHSub" class="adm-input" value="${esc(b.subtitle)}"></div>
            <div class="adm-field" style="margin:0;"><label>رابط الشعار (Logo URL)</label><input id="ebHLogoUrl" dir="ltr" class="adm-input" value="${esc(b.logoUrl || '/assets/logo.png?v=20261211')}"></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <label class="adm-btn adm-btn-ghost adm-btn-sm" style="cursor:pointer;">رفع شعار<input type="file" id="ebHLogoFile" accept="image/*" style="display:none;"></label>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-eb-logo-pre="/assets/logo.png?v=20261211">شعار 88</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-eb-logo-pre="/assets/advisor-bot.png">شعار VIP</button>
            </div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>حجم الشعار (px)</label><input type="number" min="24" max="180" id="ebHLogoW" class="adm-input" value="${b.logoWidth || 44}"></div>
              <div class="adm-field" style="margin:0;"><label>استدارة الشعار</label><input type="number" min="0" max="90" id="ebHLogoR" class="adm-input" value="${b.logoRadius ?? 6}"></div>
              <div class="adm-field" style="margin:0;"><label>موضع الشعار</label><select id="ebHLogoPos" class="adm-select" data-native-select><option value="inline" ${b.logoPosition === 'inline' ? 'selected' : ''}>بجانب النص</option><option value="top" ${b.logoPosition === 'top' ? 'selected' : ''}>فوق النص</option><option value="only" ${b.logoPosition === 'only' ? 'selected' : ''}>شعار فقط</option></select></div>
              <div class="adm-field" style="margin:0;"><label>المحاذاة</label>${alignSel(b.align)}</div>
              <div class="adm-field" style="margin:0;"><label>لون العنوان</label><input type="color" id="ebHCol" value="${esc(b.color)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>خلفية الترويسة</label><input id="ebHBg" dir="ltr" class="adm-input" value="${esc(b.bg || 'transparent')}"></div>
            </div>
            <label class="adm-toggle-card"><span><strong>إظهار الشعار</strong></span><span class="adm-switch"><input type="checkbox" id="ebHLogo" ${b.showLogo ? 'checked' : ''}><span class="adm-switch-track"></span></span></label>
            <label class="adm-toggle-card"><span><strong>إطار حول الشعار</strong></span><span class="adm-switch"><input type="checkbox" id="ebHLogoBdr" ${b.logoBorder !== false ? 'checked' : ''}><span class="adm-switch-track"></span></span></label>
            <label class="adm-toggle-card"><span><strong>خط فاصل أسفل الترويسة</strong></span><span class="adm-switch"><input type="checkbox" id="ebHBdrBtm" ${b.borderBottom ? 'checked' : ''}><span class="adm-switch-track"></span></span></label>
          `;
        } else if (b.type === 'hero') {
          fieldsHtml = `
            <div class="adm-field" style="margin:0;"><label>العنوان الرئيسي</label><input id="ebHrTitle" class="adm-input" value="${esc(b.title)}"></div>
            <div class="adm-field" style="margin:0;"><label>النص الفرعي</label><textarea id="ebHrSub" class="adm-textarea" rows="2">${esc(b.subtitle)}</textarea></div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>حجم الخط</label><input type="number" min="14" max="36" id="ebHrFs" class="adm-input" value="${b.fontSize || 22}"></div>
              <div class="adm-field" style="margin:0;"><label>المحاذاة</label>${alignSel(b.align)}</div>
              <div class="adm-field" style="margin:0;"><label>لون العنوان</label><input type="color" id="ebHrTc" value="${esc(b.titleColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون الفرعي</label><input type="color" id="ebHrSc" value="${esc(b.subColor || '#a1a7b3')}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون الإطار</label><input type="color" id="ebHrBc" value="${esc(b.borderColor || globalCfg.accentColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>الاستدارة (px)</label><input type="number" min="0" max="24" id="ebHrRad" class="adm-input" value="${b.radius ?? 6}"></div>
            </div>
            <div class="adm-field" style="margin:0;"><label>الخلفية (لون أو Gradient)</label><input id="ebHrBg" dir="ltr" class="adm-input" value="${esc(b.bg)}"></div>
          `;
        } else if (b.type === 'badge') {
          fieldsHtml = `
            <div class="adm-field" style="margin:0;"><label>نص الشارة</label><input id="ebBgTxt" class="adm-input" value="${esc(b.text)}"></div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>الخلفية</label><input type="color" id="ebBgC" value="${esc(b.bg)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون النص</label><input type="color" id="ebBgTc" value="${esc(b.color)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>الاستدارة</label><input type="number" min="0" max="20" id="ebBgR" class="adm-input" value="${b.radius ?? 4}"></div>
              <div class="adm-field" style="margin:0;"><label>المحاذاة</label>${alignSel(b.align)}</div>
            </div>
          `;
        } else if (b.type === 'text') {
          fieldsHtml = `
            <div style="display:flex;gap:4px;flex-wrap:wrap;" dir="ltr">
              ${['{{name}}', '{{email}}', '{{booking_id}}', '{{car}}', '{{date}}', '{{amount}}'].map((v) => `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-eb-var="${v}" style="padding:2px 6px;font-size:10.5px;">${v}</button>`).join('')}
            </div>
            <div class="adm-field" style="margin:0;"><label>النص (**للتعريض**)</label><textarea id="ebTxtBody" class="adm-textarea" rows="5">${esc(b.text)}</textarea></div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>حجم الخط</label><input type="number" min="11" max="26" id="ebTxtFs" class="adm-input" value="${b.fontSize || 14}"></div>
              <div class="adm-field" style="margin:0;"><label>لون النص</label><input type="color" id="ebTxtCol" value="${esc(b.color)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>خلفية البلوك</label><input id="ebTxtBg" dir="ltr" class="adm-input" value="${esc(b.bg || 'transparent')}"></div>
              <div class="adm-field" style="margin:0;"><label>المحاذاة</label>${alignSel(b.align)}</div>
            </div>
          `;
        } else if (b.type === 'image') {
          fieldsHtml = `
            <div class="adm-field" style="margin:0;"><label>رابط الصورة</label><input id="ebImgUrl" dir="ltr" class="adm-input" value="${esc(b.url)}"></div>
            <label class="adm-btn adm-btn-ghost adm-btn-sm" style="cursor:pointer;justify-self:start;">رفع صورة من الجهاز<input type="file" id="ebImgFile" accept="image/*" style="display:none;"></label>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>العرض (%)</label><input type="number" min="20" max="100" id="ebImgW" class="adm-input" value="${b.widthPct || 100}"></div>
              <div class="adm-field" style="margin:0;"><label>الاستدارة (px)</label><input type="number" min="0" max="40" id="ebImgR" class="adm-input" value="${b.radius || 0}"></div>
            </div>
            <div class="adm-field" style="margin:0;"><label>رابط عند النقر (اختياري)</label><input id="ebImgLnk" dir="ltr" class="adm-input" value="${esc(b.link || '')}"></div>
          `;
        } else if (b.type === 'button') {
          fieldsHtml = `
            <div class="adm-field" style="margin:0;"><label>نص الزر</label><input id="ebBtnLbl" class="adm-input" value="${esc(b.label)}"></div>
            <div class="adm-field" style="margin:0;"><label>الرابط (URL)</label><input id="ebBtnUrl" dir="ltr" class="adm-input" value="${esc(b.url)}"></div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>لون الزر</label><input type="color" id="ebBtnBg" value="${esc(b.bg)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون النص</label><input type="color" id="ebBtnCol" value="${esc(b.color)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>الاستدارة</label><input type="number" min="0" max="24" id="ebBtnR" class="adm-input" value="${b.radius ?? 4}"></div>
              <div class="adm-field" style="margin:0;"><label>حجم الخط</label><input type="number" min="11" max="20" id="ebBtnFs" class="adm-input" value="${b.fontSize || 13.5}"></div>
            </div>
            <div class="adm-field" style="margin:0;"><label>المحاذاة</label>${alignSel(b.align)}</div>
            <label class="adm-toggle-card"><span><strong>تمديد بعرض كامل</strong></span><span class="adm-switch"><input type="checkbox" id="ebBtnFull" ${b.fullWidth ? 'checked' : ''}><span class="adm-switch-track"></span></span></label>
          `;
        } else if (b.type === 'info_table') {
          fieldsHtml = `
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:12px;color:var(--gold);">صفوف الجدول</strong>
              <button type="button" id="ebTblAddRow" class="adm-btn adm-btn-ghost adm-btn-sm">+ سطر</button>
            </div>
            <div style="display:grid;gap:6px;" id="ebTblRows">
              ${(b.rows || []).map((r, ri) => `
                <div style="display:flex;gap:4px;">
                  <input class="adm-input" data-tbl-k="${ri}" value="${esc(r.k)}" placeholder="العنوان" style="height:32px;font-size:12px;">
                  <input class="adm-input" data-tbl-v="${ri}" value="${esc(r.v)}" placeholder="القيمة" style="height:32px;font-size:12px;">
                  <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-tbl-del="${ri}" style="padding:0 8px;">×</button>
                </div>
              `).join('')}
            </div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>خلفية الجدول</label><input type="color" id="ebTblBg" value="${esc(b.bg)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون الحدود</label><input type="color" id="ebTblBdr" value="${esc(b.borderColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون التسمية</label><input type="color" id="ebTblLc" value="${esc(b.labelColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون القيمة</label><input type="color" id="ebTblVc" value="${esc(b.valColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
            </div>
          `;
        } else if (b.type === 'columns') {
          fieldsHtml = `
            <div class="adm-field" style="margin:0;"><label>عنوان العمود الأول</label><input id="ebColRT" class="adm-input" value="${esc(b.rightTitle)}"></div>
            <div class="adm-field" style="margin:0;"><label>نص العمود الأول</label><textarea id="ebColRB" class="adm-textarea" rows="2">${esc(b.rightText)}</textarea></div>
            <div class="adm-field" style="margin:0;"><label>عنوان العمود الثاني</label><input id="ebColLT" class="adm-input" value="${esc(b.leftTitle)}"></div>
            <div class="adm-field" style="margin:0;"><label>نص العمود الثاني</label><textarea id="ebColLB" class="adm-textarea" rows="2">${esc(b.leftText)}</textarea></div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>الخلفية</label><input type="color" id="ebColBg" value="${esc(b.bg)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>الحدود</label><input type="color" id="ebColBdr" value="${esc(b.borderColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون العنوان</label><input type="color" id="ebColTc" value="${esc(b.titleColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>لون النص</label><input type="color" id="ebColXc" value="${esc(b.textColor)}" style="width:100%;height:34px;border:0;background:none;"></div>
            </div>
          `;
        } else if (b.type === 'divider') {
          fieldsHtml = `
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>اللون</label><input type="color" id="ebDivCol" value="${esc(b.color)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>السماكة (px)</label><input type="number" min="1" max="8" id="ebDivTh" class="adm-input" value="${b.thickness || 1}"></div>
            </div>
            <div class="adm-field" style="margin:0;"><label>النمط</label><select id="ebDivSt" class="adm-select" data-native-select><option value="solid" ${b.style === 'solid' ? 'selected' : ''}>متصل</option><option value="dashed" ${b.style === 'dashed' ? 'selected' : ''}>متقطع</option><option value="dotted" ${b.style === 'dotted' ? 'selected' : ''}>منقط</option></select></div>
          `;
        } else if (b.type === 'spacer') {
          fieldsHtml = `<div class="adm-field" style="margin:0;"><label>الارتفاع (px)</label><input type="number" min="6" max="80" id="ebSpcH" class="adm-input" value="${b.height || 20}"></div>`;
        } else if (b.type === 'footer') {
          fieldsHtml = `
            <div class="adm-field" style="margin:0;"><label>نص التذييل</label><textarea id="ebFtTxt" class="adm-textarea" rows="2">${esc(b.text)}</textarea></div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin:0;"><label>لون النص</label><input type="color" id="ebFtCol" value="${esc(b.color)}" style="width:100%;height:34px;border:0;background:none;"></div>
              <div class="adm-field" style="margin:0;"><label>حجم الخط</label><input type="number" min="10" max="16" id="ebFtFs" class="adm-input" value="${b.fontSize || 11.5}"></div>
              <div class="adm-field" style="margin:0;"><label>الخلفية</label><input id="ebFtBg" dir="ltr" class="adm-input" value="${esc(b.bg || 'transparent')}"></div>
              <div class="adm-field" style="margin:0;"><label>المحاذاة</label>${alignSel(b.align)}</div>
            </div>
          `;
        }

        const padField = b.type !== 'spacer'
          ? `<div class="adm-field" style="margin:0;"><label>المسافة العلوية/السفلية (px)</label><input type="number" min="0" max="40" id="ebPadY" class="adm-input" value="${b.padY ?? 8}"></div>`
          : '';
        box.innerHTML = fieldsHtml + padField;

        const bindB = (id, key, num = false) => {
          document.getElementById(id)?.addEventListener('input', (e) => {
            b[key] = num ? (Number(e.target.value) || 0) : e.target.value;
            drawCanvas();
          });
        };
        bindB('ebBAlign', 'align');
        bindB('ebPadY', 'padY', true);
        if (b.type === 'header') {
          bindB('ebHBrand', 'brand'); bindB('ebHSub', 'subtitle'); bindB('ebHLogoUrl', 'logoUrl');
          bindB('ebHLogoW', 'logoWidth', true); bindB('ebHLogoR', 'logoRadius', true); bindB('ebHLogoPos', 'logoPosition');
          bindB('ebHCol', 'color'); bindB('ebHBg', 'bg');
          document.getElementById('ebHLogo')?.addEventListener('change', (e) => { b.showLogo = e.target.checked; drawCanvas(); });
          document.getElementById('ebHLogoBdr')?.addEventListener('change', (e) => { b.logoBorder = e.target.checked; drawCanvas(); });
          document.getElementById('ebHBdrBtm')?.addEventListener('change', (e) => { b.borderBottom = e.target.checked; drawCanvas(); });
          document.getElementById('ebHLogoFile')?.addEventListener('change', (e) => {
            uploadMailAssetFile(e.target.files?.[0], (url) => {
              b.logoUrl = url;
              const inp = document.getElementById('ebHLogoUrl');
              if (inp) inp.value = url;
              drawCanvas();
            });
          });
          box.querySelectorAll('[data-eb-logo-pre]').forEach((lp) => lp.addEventListener('click', () => {
            b.logoUrl = lp.dataset.ebLogoPre;
            const inp = document.getElementById('ebHLogoUrl');
            if (inp) inp.value = b.logoUrl;
            drawCanvas();
          }));
        } else if (b.type === 'hero') {
          bindB('ebHrTitle', 'title'); bindB('ebHrSub', 'subtitle'); bindB('ebHrFs', 'fontSize', true);
          bindB('ebHrTc', 'titleColor'); bindB('ebHrSc', 'subColor'); bindB('ebHrBc', 'borderColor');
          bindB('ebHrRad', 'radius', true); bindB('ebHrBg', 'bg');
        } else if (b.type === 'badge') {
          bindB('ebBgTxt', 'text'); bindB('ebBgC', 'bg'); bindB('ebBgTc', 'color'); bindB('ebBgR', 'radius', true);
        } else if (b.type === 'text') {
          bindB('ebTxtBody', 'text'); bindB('ebTxtFs', 'fontSize', true); bindB('ebTxtCol', 'color'); bindB('ebTxtBg', 'bg');
          box.querySelectorAll('[data-eb-var]').forEach((vb) => vb.addEventListener('click', () => {
            const ta = document.getElementById('ebTxtBody');
            if (!ta) return;
            const pos = ta.selectionStart ?? ta.value.length;
            ta.value = ta.value.slice(0, pos) + vb.dataset.ebVar + ta.value.slice(pos);
            b.text = ta.value;
            drawCanvas();
          }));
        } else if (b.type === 'image') {
          bindB('ebImgUrl', 'url'); bindB('ebImgW', 'widthPct', true); bindB('ebImgR', 'radius', true); bindB('ebImgLnk', 'link');
          document.getElementById('ebImgFile')?.addEventListener('change', (e) => {
            uploadMailAssetFile(e.target.files?.[0], (url) => {
              b.url = url;
              const inp = document.getElementById('ebImgUrl');
              if (inp) inp.value = url;
              drawCanvas();
            });
          });
        } else if (b.type === 'button') {
          bindB('ebBtnLbl', 'label'); bindB('ebBtnUrl', 'url'); bindB('ebBtnBg', 'bg'); bindB('ebBtnCol', 'color');
          bindB('ebBtnR', 'radius', true); bindB('ebBtnFs', 'fontSize', true);
          document.getElementById('ebBtnFull')?.addEventListener('change', (e) => { b.fullWidth = e.target.checked; drawCanvas(); });
        } else if (b.type === 'info_table') {
          document.getElementById('ebTblAddRow')?.addEventListener('click', () => { b.rows.push({ k: 'بند', v: 'قيمة' }); drawInspector(); drawCanvas(); });
          box.querySelectorAll('[data-tbl-k]').forEach((inp) => inp.addEventListener('input', () => { b.rows[Number(inp.dataset.tblK)].k = inp.value; drawCanvas(); }));
          box.querySelectorAll('[data-tbl-v]').forEach((inp) => inp.addEventListener('input', () => { b.rows[Number(inp.dataset.tblV)].v = inp.value; drawCanvas(); }));
          box.querySelectorAll('[data-tbl-del]').forEach((db) => db.addEventListener('click', () => { b.rows.splice(Number(db.dataset.tblDel), 1); drawInspector(); drawCanvas(); }));
          bindB('ebTblBg', 'bg'); bindB('ebTblBdr', 'borderColor'); bindB('ebTblLc', 'labelColor'); bindB('ebTblVc', 'valColor');
        } else if (b.type === 'columns') {
          bindB('ebColRT', 'rightTitle'); bindB('ebColRB', 'rightText'); bindB('ebColLT', 'leftTitle'); bindB('ebColLB', 'leftText');
          bindB('ebColBg', 'bg'); bindB('ebColBdr', 'borderColor'); bindB('ebColTc', 'titleColor'); bindB('ebColXc', 'textColor');
        } else if (b.type === 'divider') {
          bindB('ebDivCol', 'color'); bindB('ebDivTh', 'thickness', true); bindB('ebDivSt', 'style');
        } else if (b.type === 'spacer') {
          bindB('ebSpcH', 'height', true);
        } else if (b.type === 'footer') {
          bindB('ebFtTxt', 'text'); bindB('ebFtCol', 'color'); bindB('ebFtFs', 'fontSize', true); bindB('ebFtBg', 'bg');
        }
      }

      listCol.querySelectorAll('[data-eb-add]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nb = createDefaultBlock(btn.dataset.ebAdd);
          blocks.push(nb);
          selectedId = nb.id;
          inspTab = 'block';
          syncInspectorTabs();
          drawStack();
          drawCanvas();
          drawInspector();
        });
      });

      listCol.querySelectorAll('[data-eb-it]').forEach((btn) => {
        btn.addEventListener('click', () => {
          inspTab = btn.dataset.ebIt;
          syncInspectorTabs();
          drawInspector();
        });
      });

      listCol.querySelectorAll('[data-prev-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          previewDevice = btn.dataset.prevMode;
          listCol.querySelectorAll('[data-prev-mode]').forEach((b) => b.classList.toggle('active', b === btn));
          const box = document.getElementById('mailLivePreview');
          if (box) box.style.maxWidth = previewDevice === 'mobile' ? '375px' : previewDevice === 'tablet' ? '560px' : '100%';
        });
      });

      document.getElementById('cmModeSingleBtn')?.addEventListener('click', () => {
        globalCfg.sendMode = 'single';
        inspTab = 'campaign';
        syncModeButtons(); syncInspectorTabs(); drawInspector(); drawCanvas();
      });
      document.getElementById('cmModeCampBtn')?.addEventListener('click', () => {
        globalCfg.sendMode = 'campaign';
        inspTab = 'campaign';
        syncModeButtons(); syncInspectorTabs(); drawInspector(); drawCanvas();
      });

      document.getElementById('cmBackToInbox')?.addEventListener('click', () => {
        if (inboxView === 'campaigns') { setFolderUi('broadcast'); showBroadcast(); return; }
        if (inboxView === 'templates') { setFolderUi('templates'); showTemplates(); return; }
        activeFolder = 'inbox';
        setFolderUi('inbox');
        showMailList();
      });
      document.getElementById('cmSaveDraftBtn')?.addEventListener('click', async () => {
        const r = await api('/api/admin/inbox/drafts', {
          method: 'POST',
          body: JSON.stringify({ to: globalCfg.to, subject: globalCfg.subject, bodyText: blocks.map((b) => b.text || b.title || '').filter(Boolean).join('\n') })
        });
        drafts = r.drafts || [];
        showToast('تم حفظ المسودة بنجاح');
      });

      const sendStudioMail = async (toOverride = '') => {
        const plainBody = blocks.map((b) => b.text || b.title || '').filter(Boolean).join('\n') || globalCfg.subject;
        const fullHtml = buildFullEmailHtml(false);
        const btn = document.getElementById('cmSendBtn');

        if (!toOverride && globalCfg.sendMode === 'campaign') {
          if (globalCfg.campaignSegment === 'custom' && !String(globalCfg.customRecipients || '').trim()) {
            inspTab = 'campaign'; syncInspectorTabs(); drawInspector();
            return showToast('أدخل إيميلات المستلمين للحملة المخصصة أولاً', 'danger');
          }
          if (btn) { btn.disabled = true; btn.textContent = 'جارٍ إطلاق الحملة...'; }
          try {
            const res = await api('/api/admin/inbox/broadcast', {
              method: 'POST',
              body: JSON.stringify({
                fromName: globalCfg.fromName,
                fromPrefix: globalCfg.fromPrefix,
                segment: globalCfg.campaignSegment,
                customRecipients: globalCfg.customRecipients,
                subject: globalCfg.subject,
                bodyText: plainBody,
                customHtml: fullHtml
              })
            });
            showToast(`تم إطلاق الحملة: أُرسل إلى ${res.sentCount || 0} من أصل ${res.totalTargets || 0} مستلم`);
            renderInbox();
          } catch (err) {
            showToast(err.message, 'danger');
          } finally {
            if (btn) { btn.disabled = false; syncModeButtons(); }
          }
          return;
        }

        const target = toOverride || globalCfg.to;
        if (!target || !target.includes('@')) {
          inspTab = 'campaign';
          syncInspectorTabs();
          drawInspector();
          showToast('أدخل بريد المستلم في تبويب الإرسال أولاً', 'danger');
          return;
        }
        if (btn) { btn.disabled = true; btn.textContent = 'جارٍ الإرسال...'; }
        try {
          const res = await api('/api/admin/inbox/send', {
            method: 'POST',
            body: JSON.stringify({
              fromName: globalCfg.fromName,
              fromPrefix: globalCfg.fromPrefix,
              to: target,
              subject: globalCfg.subject,
              bodyText: plainBody,
              customHtml: fullHtml
            })
          });
          showToast(toOverride ? `تم إرسال نسخة الاختبار إلى ${toOverride}` : `تم إرسال الرسالة بنجاح (${res.provider || 'sent'})`);
          if (!toOverride) renderInbox();
        } catch (err) {
          showToast(err.message, 'danger');
        } finally {
          if (btn) { btn.disabled = false; syncModeButtons(); }
        }
      };

      document.getElementById('cmTestSelfBtn')?.addEventListener('click', () => sendStudioMail(state.user?.email || ''));
      document.getElementById('cmSendBtn')?.addEventListener('click', () => sendStudioMail());

      drawStack();
      drawCanvas();
      drawInspector();
    }
    const composeBtn = document.getElementById('composeMailBtn');
    if (composeBtn) {
      composeBtn.addEventListener('click', () => openComposeStudio());
    }
  }

  async function renderSchedules() {
    const isDriver = state.user?.role === 'driver';
    const [sData, dData, fData] = await Promise.all([
      api('/api/admin/schedules'),
      api('/api/admin/drivers').catch(() => ({ drivers: [] })),
      api('/api/admin/fleet').catch(() => ({ cars: [] }))
    ]);
    const tasks = sData.tasks || [];
    const drivers = dData.drivers || [];
    const cars = fData.cars || [];
    const todayStr = ymd(new Date());
    const tomorrowStr = ymd(new Date(Date.now() + 86400000));
    let viewMode = localStorage.getItem('ee-admin-sch-view') === 'cards' ? 'cards' : 'table';

    contentEl.innerHTML = `
      ${isDriver ? `
        <div class="adm-panel">
          <div class="adm-panel-head">
            <div>
              <h2>جدول مهام السائق: ${esc(state.user.name)}</h2>
              <p style="margin:4px 0 0;font-size:13px;color:var(--muted);">
                ${state.user.driverRankLabel ? `<span class="adm-driver-rank">${esc(state.user.driverRankLabel)}</span>` : ''}
                ${state.user.phone ? ` · <span dir="ltr">${esc(state.user.phone)}</span>` : ''}
              </p>
            </div>
            <span class="adm-role-pill">${esc(tasks.filter((t) => t.driverStatus !== 'completed').length)} مهام نشطة</span>
          </div>
        </div>
      ` : `
        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>جدول المهام والتشغيل بالتاريخ الكامل (${tasks.length})</h2>
            <div class="adm-toolbar">
              <input type="date" id="schExactDate" class="adm-input" style="width:155px;" title="تصفية بتاريخ محدد">
              <select id="schDateFilter" class="adm-select" style="width:150px;">
                <option value="all">كل المواعيد</option>
                <option value="today">اليوم (${esc(todayStr)})</option>
                <option value="tomorrow">غداً (${esc(tomorrowStr)})</option>
                <option value="unscheduled">بدون تاريخ</option>
              </select>
              <select id="schDriverFilter" class="adm-select" style="width:165px;">
                <option value="all">كل السائقين</option>
                <option value="unassigned">بحاجة لتعيين سائق</option>
                ${drivers.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
              </select>
              <select id="schCarFilter" class="adm-select" style="width:165px;">
                <option value="all">كل السيارات</option>
                ${cars.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('')}
              </select>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="schViewToggleBtn">${viewMode === 'table' ? 'عرض كبطاقات' : 'عرض كجدول كامل'}</button>
              ${hasPerm('bookings.manage') ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="schNewTaskBtn">+ مهمة جديدة</button>' : ''}
            </div>
          </div>
          ${drivers.length ? `
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;">
              ${drivers.map((d) => `
                <div style="padding:8px 12px;border-radius:4px;background:#090909;border:1px solid var(--border-soft);font-size:12px;">
                  <strong>${esc(d.name)}</strong>
                  <span class="adm-driver-rank" style="margin-inline-start:6px;">${esc(d.driverRankLabel)}</span>
                  <span style="color:var(--muted);margin-inline-start:6px;">المهام: <strong style="color:var(--gold);">${esc(d.activeTasks)}</strong></span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `}

      <div id="schedulesContainer"></div>
    `;

    const container = document.getElementById('schedulesContainer');
    const exactDateEl = document.getElementById('schExactDate');
    const dateFilter = document.getElementById('schDateFilter');
    const drvFilter = document.getElementById('schDriverFilter');
    const carFilter = document.getElementById('schCarFilter');
    const viewToggleBtn = document.getElementById('schViewToggleBtn');

    function openMultiAssignModal(t = null) {
      const isNew = !t;
      t = t || { customerName: '', customerPhone: '', pickupDate: todayStr, pickupTime: '12:00', carName: '', driverId: '', pickupLocation: '', dropoffLocation: '', priceUsd: 0, staffNotes: '', extraDrivers: [], extraCars: [] };
      const extraIds = new Set((t.extraDrivers || []).map((x) => x.id));
      const extraCarSet = new Set(t.extraCars || []);
      openModal(isNew ? 'إضافة مهمة جديدة للجدول' : `تعديل المهمة وتعيين السائقين والسيارات: ${t.customerName}`, `
        <form id="schEditForm">
          <div class="adm-form-grid">
            ${isNew ? `
              <div class="adm-field"><label>اسم العميل</label><input id="seCustName" class="adm-input" required></div>
              <div class="adm-field"><label>جوال العميل</label><input id="seCustPhone" class="adm-input" dir="ltr" required></div>
            ` : ''}
            <div class="adm-field"><label>تاريخ الاستلام</label><input id="seDate" type="date" class="adm-input" value="${esc(t.pickupDate || '')}"></div>
            <div class="adm-field"><label>وقت الاستلام</label><input id="seTime" type="time" class="adm-input" value="${esc(t.pickupTime || '')}"></div>
            <div class="adm-field">
              <label>السيارة الأساسية</label>
              <select id="seCar" class="adm-select">
                <option value="">— اختر السيارة —</option>
                ${cars.map((c) => `<option value="${esc(c.name)}" ${t.carName === c.name ? 'selected' : ''}>${esc(c.name)} (${c.dailyRateUsd ? `$${c.dailyRateUsd}` : 'VIP'})</option>`).join('')}
              </select>
            </div>
            <div class="adm-field">
              <label>السائق الأساسي</label>
              <select id="seDrv" class="adm-select">
                <option value="">— بدون سائق —</option>
                ${drivers.map((d) => `<option value="${esc(d.id)}" ${t.driverId === d.id ? 'selected' : ''}>${esc(d.name)}${d.driverRankLabel ? ` (${esc(d.driverRankLabel)})` : ''}</option>`).join('')}
              </select>
            </div>
            <div class="adm-field"><label>السعر (USD)</label><input id="sePrice" type="number" min="0" class="adm-input" value="${esc(t.priceUsd || 0)}"></div>
            <div class="adm-field"><label>موقع الاستلام</label><input id="sePick" class="adm-input" value="${esc(t.pickupLocation || '')}"></div>
            <div class="adm-field"><label>موقع التوصيل</label><input id="seDrop" class="adm-input" value="${esc(t.dropoffLocation || '')}"></div>
          </div>
          ${drivers.length ? `
            <div class="adm-field">
              <label>سائقون إضافيون / مرافقون (يمكن اختيار أكثر من سائق)</label>
              <div style="display:flex;flex-wrap:wrap;gap:8px;padding:10px;background:#090909;border:1px solid var(--border-soft);border-radius:4px;">
                ${drivers.map((d) => `
                  <label style="display:inline-flex;align-items:center;gap:6px;padding:4px 9px;background:#121212;border:1px solid rgba(255,255,255,.08);border-radius:4px;font-size:12px;cursor:pointer;">
                    <input type="checkbox" class="se-extra-drv" value="${esc(d.id)}" ${extraIds.has(d.id) ? 'checked' : ''}>
                    <span>${esc(d.name)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          ` : ''}
          ${cars.length ? `
            <div class="adm-field">
              <label>سيارات إضافية للموكب أو العائلة (اختياري)</label>
              <div style="display:flex;flex-wrap:wrap;gap:8px;padding:10px;background:#090909;border:1px solid var(--border-soft);border-radius:4px;max-height:130px;overflow-y:auto;">
                ${cars.map((c) => `
                  <label style="display:inline-flex;align-items:center;gap:6px;padding:4px 9px;background:#121212;border:1px solid rgba(255,255,255,.08);border-radius:4px;font-size:12px;cursor:pointer;">
                    <input type="checkbox" class="se-extra-car" value="${esc(c.name)}" ${extraCarSet.has(c.name) ? 'checked' : ''}>
                    <span>${esc(c.name)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <div class="adm-field"><label>ملاحظات التشغيل</label><textarea id="seNotes" class="adm-textarea" rows="2">${esc(t.staffNotes || '')}</textarea></div>
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isNew ? 'إضافة المهمة إلى الجدول' : 'حفظ جدول المهمة'}</button>
        </form>
      `);
      // Picking a driver fills in their own car when the task has none yet (tasks store the car name).
      document.getElementById('seDrv').addEventListener('change', (ev) => {
        const drv = drivers.find((d) => d.id === ev.target.value);
        const carSel = document.getElementById('seCar');
        // A driver may have several cars: the main one is suggested, and any of them is accepted without a warning.
        const own = (drv?.cars || []).map((c) => c.name).filter(Boolean);
        const ownCar = own.length ? { name: own[0] } : (drv?.assignedCarId ? cars.find((c) => c.id === drv.assignedCarId) : null);
        if (!ownCar || !carSel) return;
        if (!carSel.value) { carSel.value = ownCar.name; carSel.dispatchEvent(new Event('change', { bubbles: true })); showToast(`تم اختيار سيارة ${drv.name}: ${ownCar.name}`); }
        else if (own.length ? !own.includes(carSel.value) : carSel.value !== ownCar.name) showToast(`تنبيه: سيارات ${drv.name}: ${(own.length ? own : [ownCar.name]).join('، ')}`, 'warning');
      });
      document.getElementById('schEditForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const extraDriverIds = [...document.querySelectorAll('.se-extra-drv:checked')].map((el) => el.value);
        const extraCars = [...document.querySelectorAll('.se-extra-car:checked')].map((el) => el.value);
        const payload = {
          pickupDate: document.getElementById('seDate').value,
          pickupTime: document.getElementById('seTime').value,
          carName: document.getElementById('seCar').value,
          driverId: document.getElementById('seDrv').value,
          extraDriverIds,
          extraCars,
          priceUsd: Number(document.getElementById('sePrice').value) || 0,
          pickupLocation: document.getElementById('sePick').value,
          dropoffLocation: document.getElementById('seDrop').value,
          staffNotes: document.getElementById('seNotes').value
        };
        if (isNew) {
          payload.name = document.getElementById('seCustName').value;
          payload.phone = document.getElementById('seCustPhone').value;
          await api('/api/admin/bookings', { method: 'POST', body: JSON.stringify(payload) });
          showToast('تمت إضافة المهمة للجدول');
        } else {
          await api(`/api/admin/bookings/${encodeURIComponent(t.id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
          showToast('تم حفظ جدول المهمة والسائقين بنجاح');
        }
        closeModal();
        renderSchedules();
      });
    }

    function draw() {
      const ed = exactDateEl?.value || '';
      const df = dateFilter?.value || 'all';
      const drf = drvFilter?.value || 'all';
      const cf = carFilter?.value || 'all';
      const list = tasks.filter((t) => {
        if (ed && t.pickupDate !== ed) return false;
        if (df === 'today' && t.pickupDate !== todayStr) return false;
        if (df === 'tomorrow' && t.pickupDate !== tomorrowStr) return false;
        if (df === 'unscheduled' && t.pickupDate) return false;
        const allDrvIds = [t.driverId, ...(t.extraDrivers || []).map((x) => x.id)].filter(Boolean);
        if (drf === 'unassigned' && allDrvIds.length > 0) return false;
        if (drf !== 'all' && drf !== 'unassigned' && !allDrvIds.includes(drf)) return false;
        if (cf !== 'all' && t.carName !== cf) return false;
        return true;
      });

      if (viewMode === 'table') {
        container.innerHTML = `
          <div class="adm-panel">
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>التاريخ والوقت</th>
                    <th>العميل والجوال</th>
                    <th>السيارة والسعر</th>
                    <th>السائقون والرتب</th>
                    <th>المسار والتفاصيل الكاملة</th>
                    <th>الحالة</th>
                    <th>تحكم</th>
                  </tr>
                </thead>
                <tbody>
                  ${list.length ? list.map((t) => {
                    const extras = (t.extraDrivers || []).map((d) => `<div style="font-size:11.5px;color:var(--muted);">+ ${esc(d.name)}</div>`).join('');
                    return `
                    <tr>
                      <td>
                        <strong dir="ltr" style="color:var(--gold);">${esc(t.pickupDate || 'غير محدد')}</strong>
                        <div dir="ltr" style="font-size:11.5px;color:var(--muted);">${esc(t.pickupTime || '—')} · أنشئ: ${esc(fmtDate(t.createdAt))}</div>
                      </td>
                      <td>
                        <strong>${esc(t.customerName)}</strong>
                        <div dir="ltr" style="font-size:11.5px;color:var(--muted);">${esc(t.customerPhone || '—')}</div>
                        ${t.passengers ? `<div style="font-size:11px;color:var(--muted);">ركاب: ${esc(t.passengers)} | شنط: ${esc(t.luggage || 0)}</div>` : ''}
                      </td>
                      <td>
                        <strong>${esc(t.carName || 'غير محددة')}</strong>
                        ${(t.extraCars || []).map((cn) => `<div style="font-size:11.5px;color:var(--muted);">+ ${esc(cn)}</div>`).join('')}
                        <div style="font-size:11.5px;color:var(--gold);">${t.priceUsd > 0 ? `$${esc(t.priceUsd)}` : 'حسب العرض'}</div>
                      </td>
                      <td>
                        <div>${t.driverName ? `<strong>${esc(t.driverName)}</strong>` : '<span style="color:var(--muted);">لم يُعيّن</span>'} ${t.driverRankLabel ? `<span class="adm-driver-rank">${esc(t.driverRankLabel)}</span>` : ''}</div>
                        ${extras}
                      </td>
                      <td style="max-width:260px;">
                        ${(t.pickupLocation || t.dropoffLocation) ? `<div style="font-size:12px;">${esc(t.pickupLocation || '—')} ← ${esc(t.dropoffLocation || '—')}</div>` : ''}
                        ${t.flightTicket ? `<div style="font-size:11.5px;color:var(--info);">رحلة: ${esc(t.flightTicket)}</div>` : ''}
                        ${t.detailsText ? `<div style="font-size:11.5px;color:var(--muted);white-space:pre-line;max-height:48px;overflow:hidden;">${esc(t.detailsText.slice(0, 140))}</div>` : ''}
                        ${t.staffNotes ? `<div style="font-size:11px;color:var(--gold);margin-top:2px;">ملاحظة: ${esc(t.staffNotes)}</div>` : ''}
                      </td>
                      <td>
                        <div style="display:grid;gap:4px;">${driverTaskBadge(t.driverStatus)} ${statusBadge(t.status)}</div>
                      </td>
                      <td>
                        <div style="display:flex;gap:5px;flex-wrap:wrap;">
                          ${!isDriver && hasPerm('bookings.manage') ? `<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-sch-edit="${esc(t.id)}">تعديل / سائقون</button>` : ''}
                          ${isDriver || hasPerm('driver.tasks') ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-task-step="${esc(t.id)}">تحديث الحالة</button>` : ''}
                          ${t.customerPhone ? `<a class="adm-btn adm-btn-ghost adm-btn-sm" href="https://wa.me/${esc(String(t.customerPhone).replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب</a>` : ''}
                        </div>
                      </td>
                    </tr>
                  `;
                  }).join('') : '<tr><td colspan="7" style="color:var(--muted);text-align:center;">لا توجد مهام مجدولة ضمن هذا الفلتر.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        `;
      } else {
        container.innerHTML = `<div class="adm-schedule-grid">${list.length ? list.map((t) => `
          <article class="adm-task-card">
            <div class="adm-task-top">
              <div>
                <strong style="font-size:15px;color:#fff;">${esc(t.customerName)}</strong>
                <div dir="ltr" style="font-size:12.5px;color:var(--muted);margin-top:2px;">${esc(t.customerPhone || '—')}</div>
              </div>
              <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                ${driverTaskBadge(t.driverStatus)}
                ${statusBadge(t.status)}
              </div>
            </div>
            <div style="padding:10px 12px;border-radius:4px;background:#070709;border:1px solid var(--border-soft);font-size:13px;line-height:1.7;">
              <div><strong>السيارة:</strong> ${esc(t.carName || 'غير محددة')} ${t.priceUsd > 0 ? `($${esc(t.priceUsd)})` : ''}</div>
              <div><strong>الموعد:</strong> <span dir="ltr">${esc(t.pickupDate || 'غير محدد')}${t.pickupTime ? ` · ${esc(t.pickupTime)}` : ''}</span></div>
              ${(t.pickupLocation || t.dropoffLocation) ? `<div><strong>المسار:</strong> ${esc(t.pickupLocation || '—')} ← ${esc(t.dropoffLocation || '—')}</div>` : ''}
              ${!isDriver ? `<div><strong>السائقون:</strong> ${esc(t.driverName || 'لم يُعيّن')}${(t.extraDrivers || []).length ? ` + ${t.extraDrivers.map((d) => esc(d.name)).join('، ')}` : ''}</div>` : ''}
            </div>
            ${t.detailsText ? `<div style="font-size:12px;color:var(--muted);white-space:pre-line;max-height:76px;overflow:hidden;">${esc(t.detailsText.slice(0, 180))}</div>` : ''}
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;">
              ${isDriver || hasPerm('driver.tasks') ? `<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-task-step="${esc(t.id)}">تحديث حالة التنفيذ</button>` : ''}
              ${!isDriver && hasPerm('bookings.manage') ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-sch-edit="${esc(t.id)}">تعديل / سائقون</button>` : ''}
              ${t.customerPhone ? `<a class="adm-btn adm-btn-ghost adm-btn-sm" href="https://wa.me/${esc(String(t.customerPhone).replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب العميل</a>` : ''}
            </div>
          </article>
        `).join('') : '<div class="adm-panel" style="grid-column:1/-1;color:var(--muted);text-align:center;">لا توجد مهام مجدولة.</div>'}</div>`;
      }

      container.querySelectorAll('[data-sch-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = tasks.find((x) => x.id === btn.dataset.schEdit);
          if (t) openMultiAssignModal(t);
        });
      });

      container.querySelectorAll('[data-task-step]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const t = tasks.find((x) => x.id === btn.dataset.taskStep);
          if (!t) return;
          const next = await window.AdmUI.choice({
            title: `حالة تنفيذ المهمة: ${t.customerName}`,
            subtitle: `${t.carName || ''} — ${t.pickupLocation || ''}`,
            selected: t.driverStatus,
            searchable: false,
            options: [
              { value: 'assigned', label: 'تم الإسناد', sub: 'بانتظار الانطلاق' },
              { value: 'en_route', label: 'في الطريق للعميل', sub: 'تم التحرك إلى موقع الاستلام' },
              { value: 'arrived', label: 'وصلت للموقع', sub: 'السائق في انتظار العميل' },
              { value: 'in_progress', label: 'الرحلة جارية الآن', sub: 'العميل على متن السيارة' },
              { value: 'completed', label: 'تمت الرحلة بنجاح', sub: 'اكتملت المهمة' }
            ]
          });
          if (!next || next === t.driverStatus) return;
          await api(`/api/admin/driver-tasks/${encodeURIComponent(t.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ driverStatus: next })
          });
          showToast('تم تحديث حالة المهمة');
          renderSchedules();
        });
      });
    }

    exactDateEl?.addEventListener('change', draw);
    dateFilter?.addEventListener('change', draw);
    drvFilter?.addEventListener('change', draw);
    carFilter?.addEventListener('change', draw);
    document.getElementById('schNewTaskBtn')?.addEventListener('click', () => openMultiAssignModal(null));
    viewToggleBtn?.addEventListener('click', () => {
      viewMode = viewMode === 'table' ? 'cards' : 'table';
      try { localStorage.setItem('ee-admin-sch-view', viewMode); } catch {}
      viewToggleBtn.textContent = viewMode === 'table' ? 'عرض كبطاقات' : 'عرض كجدول كامل';
      draw();
    });
    draw();
  }

  async function renderSupportChats(viewMode) {
    const mode = viewMode === 'ai' ? 'ai' : 'human';
    const [tData, dData] = await Promise.all([
      api(`/api/admin/support/threads${mode === 'ai' ? '?mode=ai' : ''}`),
      state.user?.role === 'driver' ? Promise.resolve({ drivers: [] }) : api('/api/admin/drivers').catch(() => ({ drivers: [] }))
    ]);
    const threads = tData.threads || [];
    const drivers = dData.drivers || [];
    let activeId = threads[0]?.id || null;
    let statusFilter = 'all';

    const CAT_LABELS = { general: 'دعم عام', driver: 'تنسيق السائق', booking: 'متابعة حجز', vip: 'خدمة VIP' };
    const ST_LABELS = { open: 'مفتوحة', resolved: 'تم الحل', closed: 'مغلقة' };

    contentEl.innerHTML = `
      <div id="supAiPanel"></div>
      <div id="supAiModelsPanel"></div>
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>${mode === 'ai' ? 'محادثات المساعد الذكي' : 'مركز محادثات الدعم والسائقين'} (${threads.length})</h2>
          <div class="adm-toolbar">
            <input type="search" id="supSearchInput" class="adm-input" placeholder="ابحث في المحادثات..." style="width:200px;">
            <a href="/support" target="_blank" class="adm-btn adm-btn-ghost adm-btn-sm">صفحة الدعم الكاملة</a>
            ${state.user?.role === 'driver' ? '' : `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="supModeBtn">${mode === 'ai' ? 'صندوق الدعم' : 'محادثات المساعد الذكي'}</button>`}
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="supRefreshBtn">تحديث</button>
          </div>
        </div>
        <div class="adm-cat-pills" id="supFilterPills" style="margin-bottom:12px;">
          <button type="button" class="adm-cat-pill active" data-sf="all">الكل (${threads.length})</button>
          <button type="button" class="adm-cat-pill" data-sf="open">مفتوحة (${threads.filter((x) => x.status === 'open').length})</button>
          <button type="button" class="adm-cat-pill" data-sf="resolved">تم الحل (${threads.filter((x) => x.status === 'resolved').length})</button>
          <button type="button" class="adm-cat-pill" data-sf="closed">مغلقة (${threads.filter((x) => x.status === 'closed').length})</button>
        </div>
        <div class="adm-chat-split">
          <div class="adm-chat-list" id="supThreadList"></div>
          <div class="adm-chat-thread" id="supThreadPane">
            <div style="margin:auto;color:var(--muted);">اختر محادثة لعرض الرسائل والرد.</div>
          </div>
        </div>
      </div>
    `;

    const listEl = document.getElementById('supThreadList');
    const paneEl = document.getElementById('supThreadPane');
    const supSearchEl = document.getElementById('supSearchInput');

    function drawList() {
      const q = (supSearchEl?.value || '').trim().toLowerCase();
      const visible = threads.filter((x) => {
        if (statusFilter !== 'all' && x.status !== statusFilter) return false;
        if (q && !`${x.subject} ${x.customerName} ${x.customerPhone || ''} ${x.assignedDriverName || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
      listEl.innerHTML = visible.length ? visible.map((th) => `
        <button type="button" class="adm-chat-item ${th.id === activeId ? 'active' : ''}" data-sup-id="${esc(th.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="font-size:13.5px;color:#fff;">${esc(th.subject)}</strong>
            ${th.unreadAdmin ? `<span class="badge badge-pending">${esc(th.unreadAdmin)} جديد</span>` : `<span class="badge badge-${th.status === 'open' ? 'contacted' : 'confirmed'}">${esc(ST_LABELS[th.status] || th.status)}</span>`}
          </div>
          <div style="font-size:12px;color:var(--muted);margin-top:4px;">${esc(th.customerName)} · ${esc(CAT_LABELS[th.category] || th.category)}</div>
          ${th.handoffAt ? '<div style="font-size:11.5px;color:var(--gold);margin-top:3px;">محوّلة من المساعد الذكي</div>' : ''}
          ${th.assignedDriverName ? `<div style="font-size:11.5px;color:var(--gold);margin-top:3px;">السائق: ${esc(th.assignedDriverName)}</div>` : ''}
        </button>
      `).join('') : '<div style="padding:18px;color:var(--muted);text-align:center;">لا توجد محادثات دعم في هذا التصنيف.</div>';

      listEl.querySelectorAll('[data-sup-id]').forEach((b) => {
        b.addEventListener('click', () => loadThread(b.dataset.supId));
      });
    }

    async function loadThread(id) {
      activeId = id;
      drawList();
      if (!id) return;
      const data = await api(`/api/admin/support/threads/${encodeURIComponent(id)}/messages`);
      const th = data.thread;
      const msgs = data.messages || [];
      const rowInList = threads.find((x) => x.id === id);
      if (rowInList) rowInList.unreadAdmin = 0;

      paneEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--border-soft);">
          <div>
            <strong style="font-size:15px;color:#fff;">${esc(th.subject)}</strong>
            <div style="font-size:12px;color:var(--muted);">${esc(th.customer_name)} ${th.customer_phone ? `· <span dir="ltr">${esc(th.customer_phone)}</span>` : ''}</div>
            ${th.handoff_at ? `<div style="font-size:11.5px;color:var(--gold);margin-top:3px;">محوّلة من المساعد الذكي${th.handoff_reason ? `: ${esc(th.handoff_reason)}` : ''}</div>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${drivers.length ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="supAssignDriverBtn">${th.assigned_driver_name ? `السائق: ${esc(th.assigned_driver_name)}` : 'توجيه لسائق'}</button>` : ''}
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="supStatusBtn">${esc(ST_LABELS[th.status] || th.status)}</button>
            <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" id="supDelThreadBtn">حذف</button>
          </div>
        </div>
        <div class="adm-chat-msgs" id="supMsgsScroll">
          ${msgs.map((m) => `
            <div class="adm-chat-msg from-${esc(m.senderRole)}">
              <div class="adm-chat-meta">
                <strong>${esc(m.senderName)} (${m.senderRole === 'customer' ? 'العميل' : m.senderRole === 'ai' ? 'المساعد الذكي' : m.senderRole === 'system' ? 'تنبيه' : m.senderRole === 'driver' ? 'السائق' : 'الدعم'})</strong>
                <span>${esc(fmtDate(m.createdAt))}</span>
              </div>
              <div style="white-space:pre-line;">${esc(m.body)}</div>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-canned="تم استلام رسالتك وجارٍ تنسيق السائق والسيارة فوراً.">رد جاهز: تم الاستلام</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-canned="السائق في طريقه إليك الآن وسيتواصل معك قبل الوصول بـ 15 دقيقة.">رد جاهز: السائق في الطريق</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-canned="تم تأكيد استقبال المطار بلوحة الاسم وخدمة المطار.">رد جاهز: استقبال المطار</button>
        </div>
        <form id="supReplyForm" style="display:flex;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border-soft);">
          <input id="supReplyInput" class="adm-input" placeholder="اكتب ردك للعميل..." required>
          <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
        </form>
      `;

      const scroller = document.getElementById('supMsgsScroll');
      scroller.scrollTop = scroller.scrollHeight;

      paneEl.querySelectorAll('[data-canned]').forEach((cb) => {
        cb.addEventListener('click', () => {
          const inp = document.getElementById('supReplyInput');
          if (inp) { inp.value = cb.dataset.canned; inp.focus(); }
        });
      });

      document.getElementById('supDelThreadBtn')?.addEventListener('click', async () => {
        const ok = await window.AdmUI.confirm({ title: 'حذف المحادثة', message: 'هل تريد حذف هذه المحادثة بالكامل؟', confirmText: 'حذف', cancelText: 'إلغاء', danger: true });
        if (!ok) return;
        await api(`/api/admin/support/threads/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showToast('تم حذف المحادثة', 'warning');
        renderSupportChats(mode);
      });

      document.getElementById('supReplyForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const txt = document.getElementById('supReplyInput').value.trim();
        if (!txt) return;
        await api(`/api/admin/support/threads/${encodeURIComponent(id)}/messages`, {
          method: 'POST',
          body: JSON.stringify({ message: txt })
        });
        showToast('تم إرسال الرد');
        loadThread(id);
      });

      document.getElementById('supAssignDriverBtn')?.addEventListener('click', async () => {
        const chosen = await window.AdmUI.choice({
          title: 'توجيه المحادثة إلى سائق',
          subtitle: th.subject,
          selected: th.assigned_driver_id || '',
          options: [
            { value: '', label: 'إلغاء توجيه السائق', sub: 'متابعة من الدعم العام فقط' },
            ...drivers.map((d) => ({ value: d.id, label: d.name, sub: d.phone || '', badge: d.driverRankLabel }))
          ]
        });
        if (chosen === null) return;
        await api(`/api/admin/support/threads/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ assignedDriverId: chosen })
        });
        showToast('تم تحديث السائق الموجّه للمحادثة');
        renderSupportChats(mode);
      });

      document.getElementById('supStatusBtn').addEventListener('click', async () => {
        const next = await window.AdmUI.choice({
          title: 'تغيير حالة التذكرة',
          selected: th.status,
          searchable: false,
          options: [
            { value: 'open', label: 'مفتوحة' },
            { value: 'resolved', label: 'تم الحل' },
            { value: 'closed', label: 'مغلقة' }
          ]
        });
        if (!next || next === th.status) return;
        await api(`/api/admin/support/threads/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: next })
        });
        showToast('تم تحديث حالة التذكرة');
        renderSupportChats(mode);
      });
    }

    document.getElementById('supFilterPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sf]');
      if (!btn) return;
      statusFilter = btn.dataset.sf;
      document.querySelectorAll('#supFilterPills .adm-cat-pill').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      drawList();
    });
    supSearchEl?.addEventListener('input', drawList);
    document.getElementById('supRefreshBtn').addEventListener('click', () => renderSupportChats(mode));
    document.getElementById('supModeBtn')?.addEventListener('click', () => renderSupportChats(mode === 'ai' ? 'human' : 'ai'));
    mountSupportAiPanel(document.getElementById('supAiPanel'));
    mountAiModelsPanel(document.getElementById('supAiModelsPanel'));
    drawList();
    if (activeId) await loadThread(activeId);
  }

  // Support assistant settings, shown above the support inbox for staff who can see settings.
  async function mountSupportAiPanel(host) {
    if (!host || state.user?.role === 'driver' || !(hasPerm('settings.view') || hasPerm('settings.edit'))) return;
    let data;
    try { data = await api('/api/admin/support-ai/settings'); } catch { return; }
    if (!host.isConnected) return;
    const s = data.settings || {};
    const defs = data.defaults || {};
    const ro = !data.canEdit;
    host.innerHTML = `
      <details class="adm-panel" id="saiBox" style="margin-bottom:14px;">
        <summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <span><strong style="color:#fff;font-size:15px;">المساعد الذكي للدعم</strong>
          <small style="display:block;color:var(--muted);margin-top:2px;">يرد على العملاء أولاً ويحوّلهم للفريق عند الحاجة</small></span>
          <span class="badge badge-${s.enabled ? 'confirmed' : 'pending'}" id="saiBadge">${s.enabled ? 'يعمل' : 'متوقف'}</span>
        </summary>
        <div style="margin-top:14px;display:grid;gap:12px;">
          <label class="adm-toggle-card">
            <span><strong>تشغيل المساعد الذكي</strong><br><small style="color:var(--muted);">عند الإيقاف تذهب رسائل العملاء للفريق مباشرة.</small></span>
            <span class="adm-switch"><input type="checkbox" id="saiEnabled" ${s.enabled ? 'checked' : ''} ${ro ? 'disabled' : ''}><span class="adm-switch-track" aria-hidden="true"></span></span>
          </label>
          <div class="adm-field" style="margin:0;"><label>رسالة الترحيب</label>
            <textarea id="saiGreeting" class="adm-textarea" rows="2" maxlength="600" ${ro ? 'disabled' : ''}>${esc(s.greeting || '')}</textarea></div>
          <div class="adm-field" style="margin:0;"><label>تعليمات المساعد (الأسلوب والتوجيهات)</label>
            <textarea id="saiInstr" class="adm-textarea" rows="6" maxlength="4000" ${ro ? 'disabled' : ''}>${esc(s.instructions || '')}</textarea>
            <small style="color:var(--muted);display:block;margin-top:6px;line-height:1.7;">قواعد ثابتة دائماً: يعتمد فقط على بيانات الأسطول وخدمة المطار وسياسة الاسترجاع وحجوزات العميل، ولا يخترع أسعاراً، ولا يلغي أو يعدّل حجزاً بنفسه، ويحوّل للفريق عند طلب موظف أو شكوى أو استرجاع أو إذا ما عرف الجواب.</small></div>
          ${ro ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="saiSave">حفظ الإعدادات</button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="saiReset">استرجاع النص الافتراضي</button>
          </div>`}
          <div style="border-top:1px solid var(--border-soft);padding-top:12px;">
            <strong style="font-size:13px;color:#fff;">جرّب المساعد (بالتعليمات المكتوبة أعلاه قبل الحفظ)</strong>
            <form id="saiTestForm" style="display:flex;gap:8px;margin-top:8px;">
              <input id="saiTestInput" class="adm-input" placeholder="مثال: كم سعر الاستقبال في المطار لشخصين؟" maxlength="500">
              <button type="submit" class="adm-btn adm-btn-ghost adm-btn-sm" id="saiTestBtn">تجربة</button>
            </form>
            <div id="saiTestOut" style="margin-top:10px;padding:10px 12px;border:1px solid var(--border-soft);border-radius:6px;white-space:pre-line;font-size:13px;line-height:1.8;color:#e8e9ec;" hidden></div>
          </div>
        </div>
      </details>`;
    window.AdmUI?.enhanceControls?.(host);

    const instrEl = document.getElementById('saiInstr');
    const greetEl = document.getElementById('saiGreeting');
    document.getElementById('saiReset')?.addEventListener('click', () => {
      instrEl.value = defs.instructions || '';
      greetEl.value = defs.greeting || '';
      showToast('تم وضع النص الافتراضي، اضغط حفظ لاعتماده', 'warning');
    });
    document.getElementById('saiSave')?.addEventListener('click', async () => {
      try {
        const r = await api('/api/admin/support-ai/settings', {
          method: 'PUT',
          body: JSON.stringify({ enabled: document.getElementById('saiEnabled').checked, greeting: greetEl.value, instructions: instrEl.value })
        });
        const on = r.settings?.enabled !== false;
        const badge = document.getElementById('saiBadge');
        if (badge) { badge.textContent = on ? 'يعمل' : 'متوقف'; badge.className = `badge badge-${on ? 'confirmed' : 'pending'}`; }
        showToast('تم حفظ إعدادات المساعد الذكي');
      } catch (err) {
        showToast(err.message || 'تعذر الحفظ', 'error');
      }
    });
    document.getElementById('saiTestForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = document.getElementById('saiTestInput').value.trim();
      const out = document.getElementById('saiTestOut');
      const btn = document.getElementById('saiTestBtn');
      if (!q) return;
      btn.disabled = true;
      out.hidden = false;
      out.textContent = 'جاري التجربة...';
      try {
        const r = await api('/api/admin/support-ai/test', { method: 'POST', body: JSON.stringify({ message: q, instructions: instrEl.value }) });
        const H = { none: 'بدون تحويل', suggest: 'يقترح التحويل لموظف', now: 'يحوّل لموظف مباشرة' };
        out.textContent = `${String(r.reply || '').replace(/\*\*/g, '')}\n\n—${H[r.handoff] || r.handoff}${r.reason ? ` (${r.reason})` : ''}${r.source === 'fallback' ? ' · تعذر الاتصال بالذكاء الاصطناعي' : ''}`;
      } catch (err) {
        out.textContent = err.message || 'تعذرت التجربة';
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Gemini model control: per-feature ordered model list, custom models, sampling settings and a test button.
  async function mountAiModelsPanel(host) {
    if (!host || state.user?.role === 'driver' || !(hasPerm('settings.view') || hasPerm('settings.edit'))) return;
    let data;
    try { data = await api('/api/admin/ai-models'); } catch { return; }
    if (!host.isConnected) return;
    const ro = !data.canEdit;
    const cfg = JSON.parse(JSON.stringify(data.config));
    const catalogNote = {};
    (data.catalog || []).forEach((g) => g.models.forEach((m) => { catalogNote[m.id] = m.note; }));
    const noteOf = (id) => catalogNote[id] || 'نموذج مخصص · السرعة والتكلفة غير معروفة، استخدم زر التجربة';

    function pickerOptions() {
      const groups = (data.catalog || []).map((g) => `<optgroup label="${esc(g.group)}">${g.models.map((m) => `<option value="${esc(m.id)}">${esc(m.id)}</option>`).join('')}</optgroup>`);
      if (cfg.customModels.length) groups.push(`<optgroup label="نماذجك المخصصة">${cfg.customModels.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}</optgroup>`);
      return groups.join('');
    }

    function featureCard(f) {
      const c = cfg.features[f.key];
      return `
        <div data-fk="${esc(f.key)}" style="border:1px solid var(--border-soft);border-radius:8px;padding:12px;display:grid;gap:10px;">
          <div><strong style="color:#fff;">${esc(f.label)}</strong><small style="display:block;color:var(--muted);margin-top:2px;">${esc(f.hint)}</small></div>
          <div data-list style="display:grid;gap:6px;">${c.models.length ? c.models.map((m, i) => `
            <div style="display:flex;align-items:center;gap:6px;background:#0d0d0d;border:1px solid var(--border-soft);border-radius:6px;padding:6px 8px;">
              <span style="color:var(--gold);font-size:12px;min-width:18px;">${i + 1}</span>
              <span style="flex:1;min-width:0;"><code dir="ltr" style="color:#fff;font-size:12.5px;">${esc(m)}</code><small style="display:block;color:var(--muted);font-size:11.5px;line-height:1.5;">${esc(noteOf(m))}</small></span>
              ${ro ? '' : `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="أعلى">↑</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-act="down" data-i="${i}" ${i === c.models.length - 1 ? 'disabled' : ''} aria-label="أسفل">↓</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-act="test" data-i="${i}">تجربة</button>
              <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-act="del" data-i="${i}" aria-label="حذف">✕</button>`}
            </div>`).join('') : '<div style="color:var(--muted);font-size:12.5px;line-height:1.7;">لا يوجد ترتيب مخصص: يستخدم النظام النماذج الافتراضية (الأسرع أولاً ثم الاحتياطية).</div>'}</div>
          ${ro ? '' : `<div style="display:flex;gap:6px;flex-wrap:wrap;">
            <select data-pick class="adm-input" style="flex:1;min-width:180px;" dir="ltr">${pickerOptions()}</select>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-act="add">+ أضف للقائمة</button>
          </div>`}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;">
            <div class="adm-field" style="margin:0;"><label>الحرارة (0 - 2)</label><input data-f="temperature" class="adm-input" type="number" step="0.05" min="0" max="2" placeholder="افتراضي" value="${c.temperature ?? ''}" ${ro ? 'disabled' : ''}></div>
            <div class="adm-field" style="margin:0;"><label>أقصى طول للرد (tokens)</label><input data-f="maxOutputTokens" class="adm-input" type="number" min="0" max="32768" placeholder="بدون حد" value="${c.maxOutputTokens || ''}" ${ro ? 'disabled' : ''}></div>
            <div class="adm-field" style="margin:0;"><label>مهلة كل نموذج (ثانية)</label><input data-f="timeoutSec" class="adm-input" type="number" min="0" max="90" placeholder="افتراضي" value="${c.timeoutSec || ''}" ${ro ? 'disabled' : ''}></div>
          </div>
          <div data-out style="display:none;padding:9px 11px;border:1px solid var(--border-soft);border-radius:6px;white-space:pre-line;font-size:12.5px;line-height:1.8;color:#e8e9ec;"></div>
        </div>`;
    }

    function draw() {
      host.innerHTML = `
        <details class="adm-panel" id="aimBox" style="margin-bottom:14px;">
          <summary style="cursor:pointer;"><strong style="color:#fff;font-size:15px;">نماذج الذكاء الاصطناعي (Gemini)</strong>
            <small style="display:block;color:var(--muted);margin-top:2px;">اختر النموذج لكل خدمة، رتّب الاحتياطي، وجرّب السرعة</small></summary>
          <div style="margin-top:14px;display:grid;gap:12px;">
            <div style="color:var(--muted);font-size:12.5px;line-height:1.8;">النموذج الأول في القائمة يُجرَّب أولاً، وإذا فشل أو تأخر عن المهلة ينتقل للتالي. ملاحظات السرعة والتكلفة تقريبية، والمقاس منها مكتوب فيه "مقاس". مفتاح Gemini يبقى على الخادم ولا يظهر هنا. تنبيه: تحديد حد صغير لطول الرد (مثل 600 أو 2000) فشل مع gemini-3.5-flash-lite في اختبارنا، فالأفضل تركه فارغاً أو 8000 فأكثر.</div>
            ${(data.features || []).map(featureCard).join('')}
            <div style="border:1px solid var(--border-soft);border-radius:8px;padding:12px;display:grid;gap:8px;">
              <strong style="color:#fff;font-size:13.5px;">نماذج مخصصة</strong>
              <small style="color:var(--muted);line-height:1.7;">أضف أي اسم نموذج (مثل gemini-3.9-pro-preview) بدون تعديل الكود، وبعدها يظهر في القوائم أعلاه.</small>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">${cfg.customModels.map((m) => `<span style="display:inline-flex;align-items:center;gap:6px;background:#0d0d0d;border:1px solid var(--border-soft);border-radius:999px;padding:3px 10px;"><code dir="ltr" style="font-size:12px;">${esc(m)}</code>${ro ? '' : `<button type="button" data-delcustom="${esc(m)}" style="background:none;border:0;color:#f2a8a8;cursor:pointer;" aria-label="حذف">✕</button>`}</span>`).join('') || '<span style="color:var(--muted);font-size:12.5px;">لا توجد نماذج مخصصة.</span>'}</div>
              ${ro ? '' : `<div style="display:flex;gap:6px;"><input id="aimCustomIn" class="adm-input" dir="ltr" placeholder="model-id" maxlength="80"><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="aimCustomAdd">إضافة</button></div>`}
            </div>
            ${ro ? '' : '<div><button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="aimSave">حفظ إعدادات النماذج</button></div>'}
          </div>
        </details>`;
      window.AdmUI?.enhanceControls?.(host);
    }

    const keepOpen = () => document.getElementById('aimBox')?.open;
    function redraw() { const o = keepOpen(); draw(); if (o) document.getElementById('aimBox').open = true; }
    function readInputs() {
      host.querySelectorAll('[data-fk]').forEach((card) => {
        const c = cfg.features[card.dataset.fk];
        card.querySelectorAll('[data-f]').forEach((inp) => {
          const v = inp.value.trim();
          c[inp.dataset.f] = inp.dataset.f === 'temperature' ? (v === '' ? null : Number(v)) : (Number(v) || 0);
        });
      });
    }
    const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/;

    host.addEventListener('click', async (e) => {
      const del = e.target.closest('[data-delcustom]');
      if (del) { readInputs(); cfg.customModels = cfg.customModels.filter((m) => m !== del.dataset.delcustom); redraw(); return; }
      if (e.target.closest('#aimCustomAdd')) {
        const inp = document.getElementById('aimCustomIn');
        const id = inp.value.trim().replace(/^models\//, '');
        if (!MODEL_RE.test(id)) { showToast('اسم النموذج غير صالح (حروف إنجليزية وأرقام ونقطة وشرطة)', 'error'); return; }
        readInputs();
        if (!cfg.customModels.includes(id)) cfg.customModels.push(id);
        redraw();
        return;
      }
      if (e.target.closest('#aimSave')) {
        readInputs();
        try {
          const r = await api('/api/admin/ai-models', { method: 'PUT', body: JSON.stringify(cfg) });
          Object.assign(cfg, r.config);
          showToast('تم حفظ إعدادات النماذج');
          redraw();
        } catch (err) { showToast(err.message || 'تعذر الحفظ', 'error'); }
        return;
      }
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const card = btn.closest('[data-fk]');
      const c = cfg.features[card.dataset.fk];
      const i = Number(btn.dataset.i);
      readInputs();
      const act = btn.dataset.act;
      if (act === 'add') {
        const id = card.querySelector('[data-pick]').value;
        if (c.models.includes(id)) { showToast('النموذج موجود في القائمة', 'warning'); return; }
        if (c.models.length >= 8) { showToast('الحد الأقصى 8 نماذج', 'warning'); return; }
        c.models.push(id); redraw();
      } else if (act === 'del') { c.models.splice(i, 1); redraw(); }
      else if (act === 'up' && i > 0) { [c.models[i - 1], c.models[i]] = [c.models[i], c.models[i - 1]]; redraw(); }
      else if (act === 'down' && i < c.models.length - 1) { [c.models[i + 1], c.models[i]] = [c.models[i], c.models[i + 1]]; redraw(); }
      else if (act === 'test') {
        const out = card.querySelector('[data-out]');
        out.style.display = 'block';
        out.textContent = `جاري تجربة ${c.models[i]} ...`;
        btn.disabled = true;
        try {
          const r = await api('/api/admin/ai-models/test', { method: 'POST', body: JSON.stringify({ model: c.models[i], temperature: c.temperature ?? '', maxOutputTokens: c.maxOutputTokens || 0 }) });
          out.textContent = r.ok
            ? `${c.models[i]} · ${(r.ms / 1000).toFixed(1)} ثانية\n\n${String(r.reply || '').replace(/\*\*/g, '')}`
            : `${c.models[i]} · فشل بعد ${(r.ms / 1000).toFixed(1)} ثانية\n${r.error}`;
        } catch (err) { out.textContent = err.message || 'تعذرت التجربة'; }
        finally { btn.disabled = false; }
      }
    });
    draw();
  }

  async function renderAdvisorChats() {
    const data = await api('/api/admin/advisor-chats');
    const chats = data.chats || [];

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>سجل محادثات المستشار الذكي (${chats.length})</h2>
          <input type="search" id="advSearch" class="adm-input" placeholder="بحث بالعميل أو الموضوع..." style="width:240px;">
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل / الزائر</th><th>موضوع المحادثة</th><th>السيارة المرشحة</th><th>الرسائل</th><th>آخر نشاط</th><th>إجراءات</th></tr></thead>
            <tbody id="advTbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = document.getElementById('advTbody');
    const searchEl = document.getElementById('advSearch');

    function draw() {
      const q = searchEl.value.trim().toLowerCase();
      const rows = chats.filter((c) => !q || `${c.customerName} ${c.customerEmail} ${c.title} ${c.recommendedCar}`.toLowerCase().includes(q));
      tbody.innerHTML = rows.length ? rows.map((c) => `
        <tr>
          <td>
            <strong>${esc(c.customerName || 'زائر')}</strong>
            ${c.customerEmail ? `<div dir="ltr" style="font-size:12px;color:var(--muted);">${esc(c.customerEmail)}</div>` : ''}
          </td>
          <td>${esc(c.title)}</td>
          <td>${c.recommendedCar ? `<span class="adm-role-pill">${esc(c.recommendedCar)}</span>` : '—'}</td>
          <td>${esc(c.messageCount)}</td>
          <td>${esc(fmtDate(c.updatedAt))}</td>
          <td>
            <div style="display:flex;gap:6px;">
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-view-adv="${esc(c.id)}">مراجعة الحوار</button>
              <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-adv="${esc(c.id)}">حذف</button>
            </div>
          </td>
        </tr>
      `).join('') : '<tr><td colspan="6" style="color:var(--muted);">لا توجد محادثات مسجلة في المستشار الذكي بعد.</td></tr>';

      tbody.querySelectorAll('[data-view-adv]').forEach((b) => {
        b.addEventListener('click', async () => {
          const detail = await api(`/api/admin/advisor-chats/${encodeURIComponent(b.dataset.viewAdv)}`);
          const ch = detail.chat;
          const msgs = detail.messages || [];
          openModal(`محادثة المستشار: ${ch.customerName || 'زائر'}`, `
            <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
              ${ch.customerEmail ? `<span dir="ltr">${esc(ch.customerEmail)}</span> · ` : ''}آخر تحديث: ${esc(fmtDate(ch.updatedAt))}
            </div>
            <div class="adm-chat-msgs" style="max-height:420px;background:#070709;border:1px solid var(--border-soft);border-radius:12px;padding:12px;">
              ${msgs.map((m) => `
                <div class="adm-chat-msg from-${esc(m.role)}">
                  <div class="adm-chat-meta">
                    <strong>${m.role === 'user' ? esc(ch.customerName || 'العميل') : 'المستشار الذكي'}</strong>
                    <span>${esc(fmtDate(m.createdAt))}</span>
                  </div>
                  <div style="white-space:pre-line;">${esc(m.text)}</div>
                  ${Array.isArray(m.cars) && m.cars.length ? `<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">${m.cars.map((car) => `<span class="adm-role-pill">${esc(car.name)}</span>`).join('')}</div>` : ''}
                </div>
              `).join('')}
            </div>
          `);
        });
      });

      tbody.querySelectorAll('[data-del-adv]').forEach((b) => {
        b.addEventListener('click', async () => {
          const ok = await window.AdmUI.confirm({
            title: 'حذف محادثة المستشار',
            message: 'هل تريد حذف سجل هذه المحادثة من قاعدة البيانات؟',
            confirmText: 'حذف',
            cancelText: 'إلغاء',
            danger: true
          });
          if (!ok) return;
          await api(`/api/admin/advisor-chats/${encodeURIComponent(b.dataset.delAdv)}`, { method: 'DELETE' });
          showToast('تم حذف سجل المحادثة', 'warning');
          renderAdvisorChats();
        });
      });
    }

    searchEl.addEventListener('input', draw);
    draw();
  }

  async function renderCoupons() {
    const [coupRes, custRes, txRes] = await Promise.all([
      api('/api/admin/coupons'),
      api('/api/admin/customers').catch(() => ({ customers: [] })),
      api('/api/admin/wallet/transactions').catch(() => ({ transactions: [] }))
    ]);
    const coupons = coupRes.coupons || [];
    const customers = custRes.customers || [];
    const txs = txRes.transactions || [];
    const canManage = hasPerm('bookings.manage');
    const activeCnt = coupons.filter((c) => c.active).length;
    const totalUses = coupons.reduce((s, c) => s + (Number(c.used_count) || 0), 0);
    const totalWalletUsd = customers.reduce((s, c) => s + (Number(c.walletBalanceUsd) || 0), 0);

    const isWallet = couponsView === 'wallet';
    const walletHolders = customers.filter((cu) => Number(cu.walletBalanceUsd) > 0).length;
    contentEl.innerHTML = `
      <div class="kpi-grid">
        ${isWallet ? `
        <div class="kpi-card"><div class="kpi-label">إجمالي أرصدة المحافظ</div><div class="kpi-val" dir="ltr">$${esc(totalWalletUsd)}</div><div class="kpi-sub">موزعة على ${esc(walletHolders)} عميل</div></div>
        <div class="kpi-card"><div class="kpi-label">حركات المحفظة</div><div class="kpi-val">${esc(txs.length)}</div><div class="kpi-sub">إيداع يدوي وخصم حجوزات</div></div>
        ` : `
        <div class="kpi-card"><div class="kpi-label">أكواد الخصم</div><div class="kpi-val">${esc(coupons.length)}</div><div class="kpi-sub">${esc(activeCnt)} كوبون نشط</div></div>
        <div class="kpi-card"><div class="kpi-label">إجمالي الاستخدامات</div><div class="kpi-val">${esc(totalUses)}</div><div class="kpi-sub">خصومات مطبقة بالحجوزات</div></div>
        `}
      </div>

      ${isWallet ? '' : `<div class="adm-panel">
        <div class="adm-panel-head">
          <h2>إدارة الكوبونات وأكواد الخصم (${coupons.length})</h2>
          ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addCouponBtn">+ إنشاء كوبون خصم</button>' : ''}
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>الكود</th><th>النوع والقيمة</th><th>الحد الأدنى / الأقصى</th><th>الاستخدام</th><th>الانتهاء</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody>
              ${coupons.length ? coupons.map((c) => `
                <tr>
                  <td><strong dir="ltr" style="color:var(--gold);letter-spacing:.06em;">${esc(c.code)}</strong>${c.note ? `<div style="font-size:11px;color:var(--muted);">${esc(c.note)}</div>` : ''}</td>
                  <td dir="ltr">${c.type === 'percent' ? `${esc(c.value)}%` : `$${esc(c.value)}`}</td>
                  <td dir="ltr">${c.min_order_usd ? `أدنى $${esc(c.min_order_usd)}` : '—'} ${c.max_discount_usd ? `· أقصى $${esc(c.max_discount_usd)}` : ''}</td>
                  <td dir="ltr">${esc(c.used_count || 0)} / ${c.max_uses ? esc(c.max_uses) : '∞'}</td>
                  <td dir="ltr">${c.expires_at ? esc(String(c.expires_at).slice(0, 10)) : 'مفتوح'}</td>
                  <td><span class="badge badge-${c.active ? 'confirmed' : 'cancelled'}">${c.active ? 'نشط' : 'معطّل'}</span></td>
                  <td>
                    ${canManage ? `
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-toggle-coupon="${esc(c.code)}" data-active="${c.active ? '1' : '0'}">${c.active ? 'تعطيل' : 'تفعيل'}</button>
                        <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-coupon="${esc(c.code)}">حذف</button>
                      </div>
                    ` : '—'}
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="7" style="color:var(--muted);">لا توجد كوبونات خصم حتى الآن.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`}

      ${!isWallet ? '' : `<div class="adm-panel">
        <div class="adm-panel-head"><h2>شحن وخصم المحفظة اليدوي للعملاء</h2></div>
        ${canManage ? `
          <form id="manualWalletForm" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:16px;">
            <select id="mwCust" class="adm-select" style="flex:1 1 220px;" required>
              <option value="">اختر العميل...</option>
              ${customers.map((cu) => `<option value="${esc(cu.id)}">${esc(cu.name)} (${esc(cu.email)}) — $${esc(cu.walletBalanceUsd || 0)}</option>`).join('')}
            </select>
            <select id="mwMode" class="adm-select" style="width:140px;">
              <option value="credit">إضافة رصيد (+)</option>
              <option value="debit">خصم رصيد (-)</option>
            </select>
            <input id="mwAmt" type="number" min="1" step="5" class="adm-input" placeholder="المبلغ USD" style="width:120px;" required>
            <input id="mwDesc" class="adm-input" placeholder="البيان / السبب" style="flex:1 1 180px;">
            <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">تنفيذ العملية</button>
          </form>
        ` : ''}
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل</th><th>العملية</th><th>المبلغ</th><th>الرصيد بعدها</th><th>البيان</th><th>بواسطة</th><th>التاريخ</th></tr></thead>
            <tbody>
              ${txs.length ? txs.map((tx) => `
                <tr>
                  <td><strong>${esc(tx.customer_name || tx.customer_id)}</strong><div style="font-size:11px;color:var(--muted);" dir="ltr">${esc(tx.customer_email || '')}</div></td>
                  <td><span class="badge badge-${tx.type === 'credit' ? 'confirmed' : 'pending'}">${tx.type === 'credit' ? 'إضافة' : 'خصم'}</span></td>
                  <td dir="ltr" style="color:${tx.type === 'credit' ? '#34d399' : '#f87171'};font-weight:800;">${tx.type === 'credit' ? '+' : '-'}$${esc(tx.amount_usd)}</td>
                  <td dir="ltr">$${esc(tx.balance_after)}</td>
                  <td>${esc(tx.description || '—')}</td>
                  <td dir="ltr" style="font-size:11.5px;color:var(--muted);">${esc(tx.admin_email || 'النظام')}</td>
                  <td dir="ltr" style="font-size:11.5px;">${esc(fmtDate(tx.created_at))}</td>
                </tr>
              `).join('') : '<tr><td colspan="7" style="color:var(--muted);">لا توجد حركات مالية مسجلة بعد.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`}
    `;

    document.getElementById('addCouponBtn')?.addEventListener('click', () => {
      openModal('إنشاء كوبون خصم جديد', `
        <form id="newCouponForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>كود الخصم (بالإنجليزية)</label><input id="ncCode" class="adm-input" dir="ltr" placeholder="VIP20" style="text-transform:uppercase;" required></div>
            <div class="adm-field">
              <label>نوع الخصم</label>
              <select id="ncType" class="adm-select">
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت (USD)</option>
              </select>
            </div>
            <div class="adm-field"><label>قيمة الخصم</label><input id="ncVal" type="number" min="1" step="1" class="adm-input" placeholder="15" required></div>
            <div class="adm-field"><label>الحد الأدنى للطلب (USD)</label><input id="ncMin" type="number" min="0" step="5" class="adm-input" value="0"></div>
            <div class="adm-field"><label>أقصى خصم (USD — 0 بلا حد)</label><input id="ncMaxDisc" type="number" min="0" step="5" class="adm-input" value="0"></div>
            <div class="adm-field"><label>أقصى عدد استخدامات (0 مفتوح)</label><input id="ncMaxUses" type="number" min="0" step="1" class="adm-input" value="0"></div>
          </div>
          <div class="adm-field"><label>تاريخ الانتهاء (اختياري)</label><input id="ncExp" type="date" class="adm-input" dir="ltr"></div>
          <div class="adm-field"><label>ملاحظة داخلية</label><input id="ncNote" class="adm-input" placeholder="مثال: خصم موسم الشتاء"></div>
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">حفظ وتفعيل الكوبون</button>
        </form>
      `);
      document.getElementById('newCouponForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await api('/api/admin/coupons', {
          method: 'POST',
          body: JSON.stringify({
            code: document.getElementById('ncCode').value,
            type: document.getElementById('ncType').value,
            value: Number(document.getElementById('ncVal').value) || 0,
            minOrderUsd: Number(document.getElementById('ncMin').value) || 0,
            maxDiscountUsd: Number(document.getElementById('ncMaxDisc').value) || 0,
            maxUses: Number(document.getElementById('ncMaxUses').value) || 0,
            expiresAt: document.getElementById('ncExp').value || '',
            note: document.getElementById('ncNote').value || ''
          })
        });
        closeModal();
        showToast('تم إنشاء كوبون الخصم بنجاح');
        renderCoupons();
      });
    });

    contentEl.querySelectorAll('[data-toggle-coupon]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api(`/api/admin/coupons/${encodeURIComponent(btn.dataset.toggleCoupon)}`, {
          method: 'PATCH',
          body: JSON.stringify({ active: btn.dataset.active !== '1' })
        });
        showToast('تم تحديث حالة الكوبون');
        renderCoupons();
      });
    });

    contentEl.querySelectorAll('[data-del-coupon]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await window.AdmUI.confirm({ title: 'حذف الكوبون', message: 'سيتوقف الكوبون فوراً ولن يتمكن العملاء من استخدامه. هل تريد المتابعة؟', confirmText: 'حذف', cancelText: 'إلغاء', danger: true }))) return;
        await api(`/api/admin/coupons/${encodeURIComponent(btn.dataset.delCoupon)}`, { method: 'DELETE' });
        showToast('تم حذف الكوبون');
        renderCoupons();
      });
    });

    document.getElementById('manualWalletForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cid = document.getElementById('mwCust').value;
      const mode = document.getElementById('mwMode').value;
      const amountUsd = Number(document.getElementById('mwAmt').value) || 0;
      const description = document.getElementById('mwDesc').value.trim();
      if (!cid || amountUsd <= 0) return;
      await api(`/api/admin/customers/${encodeURIComponent(cid)}/wallet`, {
        method: 'POST',
        body: JSON.stringify({ mode, amountUsd, description })
      });
      showToast(mode === 'credit' ? `تمت إضافة $${amountUsd} للمحفظة` : `تم خصم $${amountUsd} من المحفظة`);
      renderCoupons();
    });
  }

  // ===== Custom Booking Links (Landing Pages) Manager =====
  const FRM_PAY = {
    bank_transfer: { label: 'تحويل بنكي', icon: '🏦' },
    cash_on_arrival: { label: 'نقداً عند الوصول', icon: '💵' },
    card_on_arrival: { label: 'بطاقة عند الوصول', icon: '💳' }
  };
  const FRM_LOGIN = {
    off: { label: 'بدون تسجيل دخول', desc: 'أي شخص معه الرابط يقدر يحجز مباشرة بدون حساب.' },
    optional: { label: 'اختياري (موصى به)', desc: 'يقدر يحجز كزائر، ولو كان مسجل دخول يتعبأ اسمه وإيميله تلقائياً ويرتبط الحجز بحسابه.' },
    required: { label: 'إجباري', desc: 'لازم يسجل دخول أو ينشئ حساب قبل ما يكمل الحجز — وكل الحجوزات ترتبط بحسابات العملاء.' }
  };

  function frmInjectStyles() {
    if (document.getElementById('frmStyles')) return;
    const st = document.createElement('style');
    st.id = 'frmStyles';
    st.textContent = `
      .frm-toolbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
      .frm-toolbar .adm-input{max-width:280px}
      .frm-list{display:grid;gap:12px}
      .frm-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;padding:16px;border-radius:6px;background:#0a0a0c;border:1px solid var(--border-soft);transition:border-color .2s ease}
      .frm-card:hover{border-color:rgba(238,188,69,.35)}
      .frm-card.off{opacity:.72}
      .frm-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .frm-head strong{font-size:15.5px;color:#fff}
      .frm-url{display:inline-flex;align-items:center;gap:8px;margin-top:6px;padding:5px 10px;border-radius:4px;background:#050506;border:1px solid var(--border-soft);font-size:12.5px;color:#38bdf8;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .frm-stats{display:flex;gap:18px;flex-wrap:wrap;margin-top:10px}
      .frm-stat{display:grid;gap:0}
      .frm-stat b{font-size:17px;color:#fff;font-variant-numeric:tabular-nums}
      .frm-stat small{font-size:11px;color:var(--muted)}
      .frm-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
      .frm-chip{font-size:11px;padding:2px 8px;border-radius:3px;background:#121318;border:1px solid var(--border-soft);color:#c2c7d0}
      .frm-chip.gold{color:var(--gold);border-color:rgba(238,188,69,.35);background:rgba(238,188,69,.08)}
      .frm-chip.red{color:#f87171;border-color:rgba(248,113,113,.35);background:rgba(248,113,113,.08)}
      .frm-actions{display:flex;flex-direction:column;gap:6px;align-items:stretch;min-width:150px}
      .frm-actions-row{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
      .frm-modal-wide{width:min(900px,100%)!important}
      .frm-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid var(--border-soft);margin:-4px 0 16px;scrollbar-width:none}
      .frm-tabs::-webkit-scrollbar{display:none}
      .frm-tab{flex:none;padding:9px 14px;border:0;background:none;color:var(--muted);font:inherit;font-size:13px;font-weight:700;border-bottom:2px solid transparent;cursor:pointer}
      .frm-tab.on{color:var(--gold);border-bottom-color:var(--gold)}
      .frm-pane{display:none;gap:12px}
      .frm-pane.on{display:grid}
      .frm-sub{font-size:12px;font-weight:800;color:var(--gold);margin-top:6px}
      .frm-toggles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .frm-toggles .adm-toggle-card{padding:11px 13px}
      .frm-toggles .t{display:grid;gap:2px}
      .frm-toggles .t strong{font-size:13px}
      .frm-toggles .t small{font-size:11.5px;color:var(--muted)}
      .frm-login-opts{display:grid;gap:8px}
      .frm-login-opt{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:4px;background:#0a0a0a;border:1px solid var(--border-soft);cursor:pointer}
      .frm-login-opt.on{border-color:var(--gold);background:rgba(238,188,69,.07)}
      .frm-login-opt input{margin-top:4px;accent-color:#eebc45}
      .frm-login-opt strong{display:block;font-size:13.5px}
      .frm-login-opt small{font-size:12px;color:var(--muted)}
      .frm-cars{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;max-height:340px;overflow-y:auto;padding:2px}
      .frm-car{position:relative;display:grid;border-radius:4px;overflow:hidden;background:#0a0a0a;border:1px solid var(--border-soft);cursor:pointer}
      .frm-car img{width:100%;height:78px;object-fit:cover;opacity:.75}
      .frm-car span{padding:6px 8px;font-size:11.5px;font-weight:700}
      .frm-car input{position:absolute;top:6px;right:6px;width:18px;height:18px;accent-color:#eebc45}
      .frm-car:has(input:checked){border-color:var(--gold)}
      .frm-car:has(input:checked) img{opacity:1}
      .frm-warn{padding:10px 12px;border-radius:4px;background:rgba(251,146,60,.08);border:1px solid rgba(251,146,60,.35);color:#fdba74;font-size:12.5px}
      .frm-foot{position:sticky;bottom:-22px;margin:8px -22px -22px;padding:12px 22px;background:var(--surface-2);border-top:1px solid var(--border-soft);display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap}
      .frm-sub-table td,.frm-sub-table th{white-space:nowrap}
      @media (max-width:760px){.frm-card{grid-template-columns:1fr}.frm-actions{min-width:0}.frm-actions-row{justify-content:flex-start}.frm-toggles{grid-template-columns:1fr}}
    `;
    document.head.appendChild(st);
  }

  function frmAvailability(f) {
    if (!f.active) return { cls: 'cancelled', label: 'معطّل' };
    if (f.availability && !f.availability.ok) {
      return { cls: 'cancelled', label: /انتهت/.test(f.availability.reason) ? 'منتهي الصلاحية' : 'اكتمل العدد' };
    }
    return { cls: 'confirmed', label: 'يعمل الآن' };
  }

  async function renderForms() {
    frmInjectStyles();
    const [fRes, fleetRes] = await Promise.all([
      api('/api/admin/forms'),
      api('/api/admin/fleet').catch(() => ({ cars: [] }))
    ]);
    const forms = fRes.forms || [];
    const totals = fRes.totals || { views: 0, submissions: 0, live: 0 };
    const defaults = fRes.defaults || {};
    const fleet = (fleetRes.cars || []).filter((c) => !c.hidden);
    const canManage = hasPerm('bookings.manage');
    const origin = location.origin;
    let query = '';
    let filter = 'all';

    const switchHtml = (id, checked, title, desc = '') => `
      <label class="adm-toggle-card" for="${id}">
        <span class="t"><strong>${title}</strong>${desc ? `<small>${desc}</small>` : ''}</span>
        <span class="adm-switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><span class="adm-switch-track"></span></span>
      </label>`;

    const openFormModal = (item = null) => {
      const isEdit = Boolean(item);
      const s = { ...defaults, ...(item?.settings || {}) };
      const pms = item?.paymentMethods || Object.keys(FRM_PAY);
      const allowed = item?.allowedCars || [];
      const suggestSlug = () => `link-${Math.random().toString(36).slice(2, 7)}`;
      openModal(isEdit ? `تعديل رابط الحجز: ${item.title}` : 'إنشاء رابط حجز مخصص', `
        <form id="frmEditor" novalidate>
          <div class="frm-tabs" role="tablist">
            ${[['basic', 'الأساسيات'], ['steps', 'الخطوات والحقول'], ['cars', 'السيارات'], ['pay', 'الدفع'], ['access', 'الدخول والإشعارات'], ['limits', 'الصلاحية']]
              .map(([k, l], i) => `<button type="button" class="frm-tab ${i === 0 ? 'on' : ''}" data-frm-tab="${k}">${l}</button>`).join('')}
          </div>

          <section class="frm-pane on" data-frm-pane="basic">
            <div class="adm-form-grid">
              <div class="adm-field"><label>عنوان الصفحة *</label><input id="fTitle" class="adm-input" maxlength="140" value="${esc(item?.title || '')}" placeholder="مثال: حجز خاص — عائلة أبو محمد"></div>
              <div class="adm-field"><label>الرابط المخصص (بالإنجليزية) *</label>
                <div style="display:flex;gap:6px;"><input id="fSlug" dir="ltr" class="adm-input" maxlength="60" value="${esc(item?.slug || '')}" placeholder="vip-family"><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="fSlugGen" title="توليد رابط عشوائي">🎲</button></div>
                <small style="color:var(--muted);font-size:11px;" dir="ltr">${esc(origin)}/f/<b id="fSlugPrev" style="color:var(--gold);">${esc(item?.slug || '…')}</b></small>
              </div>
              <div class="adm-field"><label>اسم العميل / الجهة (يظهر في الصفحة)</label><input id="fClient" class="adm-input" maxlength="120" value="${esc(s.clientLabel)}" placeholder="مثال: الأستاذ خالد"></div>
              <div class="adm-field"><label>الشارة أعلى العنوان</label><input id="fBadge" class="adm-input" maxlength="60" value="${esc(item?.badge || 'VIP BOOKING')}"></div>
            </div>
            <div class="adm-field"><label>الوصف تحت العنوان</label><input id="fSub" class="adm-input" maxlength="300" value="${esc(item?.subtitle || '')}" placeholder="احجز سيارتك مع سائق خاص بخطوات سريعة"></div>
            <div class="adm-field"><label>ميزة مميزة (شريط أخضر)</label><input id="fNote" class="adm-input" maxlength="300" value="${esc(item?.heroNote || '')}" placeholder="شامل المياه والواي فاي داخل السيارة"></div>
            <div class="adm-form-grid">
              <div class="adm-field"><label>لون الهوية</label><input id="fColor" type="color" class="adm-input" style="height:40px;padding:4px;" value="${esc(item?.accentColor || '#eebc45')}"></div>
              <div class="adm-field"><label>ملاحظة داخلية (للفريق فقط)</label><input id="fInternal" class="adm-input" maxlength="600" value="${esc(s.internalNote)}" placeholder="مثال: عميل من حملة إنستقرام"></div>
            </div>
            ${switchHtml('fActive', item ? item.active : true, 'الرابط مفعّل', 'إيقافه يعرض للعميل رسالة أن الرابط غير متاح.')}
          </section>

          <section class="frm-pane" data-frm-pane="steps">
            <div class="frm-sub">الخطوات</div>
            <div class="frm-toggles">
              ${switchHtml('fStepParty', s.stepParty, 'عدد الأشخاص والشنط', 'مع تنبيه تلقائي لو العدد أكبر من سعة السيارة')}
              ${switchHtml('fStepAddress', s.stepAddress, 'عنوان السكن', 'المنطقة + الفندق/العنوان + رابط الخريطة')}
              ${switchHtml('fStepFlight', s.stepFlight, 'تذكرة الطيران', 'رقم الرحلة مع التحقق التلقائي + رفع التذكرة')}
              ${switchHtml('fShowPrices', s.showPrices, 'إظهار الأسعار', 'السعر اليومي والتقدير المبدئي للعميل')}
            </div>
            <div class="frm-sub">الحقول الإلزامية</div>
            <div class="frm-toggles">
              ${switchHtml('fAddrReq', s.addressRequired, 'العنوان إلزامي')}
              ${switchHtml('fEmailReq', s.emailRequired, 'البريد الإلكتروني إلزامي')}
              ${switchHtml('fFlightReq', s.flightRequired, 'رقم الرحلة إلزامي')}
              ${switchHtml('fTicketUp', s.allowTicketUpload, 'السماح برفع صورة التذكرة', 'JPG / PNG / PDF حتى 6MB')}
              ${switchHtml('fTicketReq', s.ticketUploadRequired, 'رفع التذكرة إلزامي')}
              ${switchHtml('fAirport', item ? item.showAirportOption : true, 'عرض خيار استقبال VIP بالمطار')}
              ${switchHtml('fTerms', s.requireTerms, 'الموافقة على سياسة الإلغاء إلزامية')}
            </div>
            <div class="frm-sub">الحدود</div>
            <div class="adm-form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
              <div class="adm-field"><label>أقصى عدد أشخاص</label><input id="fMaxPax" type="number" min="1" max="60" class="adm-input" value="${esc(s.maxPassengers)}"></div>
              <div class="adm-field"><label>أقصى عدد شنط</label><input id="fMaxBag" type="number" min="0" max="80" class="adm-input" value="${esc(s.maxLuggage)}"></div>
              <div class="adm-field"><label>أقل مدة قبل الوصول (أيام)</label><input id="fLead" type="number" min="0" max="60" class="adm-input" value="${esc(s.minLeadDays)}"></div>
            </div>
            <div class="frm-sub">تعبئة مسبقة لبيانات العميل (اختياري)</div>
            <div class="adm-form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
              <div class="adm-field"><label>الاسم</label><input id="fPreName" class="adm-input" maxlength="120" value="${esc(s.prefillName)}"></div>
              <div class="adm-field"><label>الجوال</label><input id="fPrePhone" dir="ltr" class="adm-input" maxlength="24" value="${esc(s.prefillPhone)}" placeholder="+966…"></div>
              <div class="adm-field"><label>البريد</label><input id="fPreEmail" dir="ltr" type="email" class="adm-input" maxlength="140" value="${esc(s.prefillEmail)}"></div>
            </div>
          </section>

          <section class="frm-pane" data-frm-pane="cars">
            <div class="adm-form-grid">
              <div class="adm-field"><label>السيارة المختارة مسبقاً</label>
                <select id="fDefCar" class="adm-select" data-native-select>
                  <option value="">بدون — العميل يختار</option>
                  ${fleet.map((c) => `<option value="${esc(c.id)}" ${item?.defaultCar === c.id || item?.defaultCar === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                </select>
              </div>
              <div style="align-self:end;">${switchHtml('fLockCar', s.lockCar, 'تثبيت هذه السيارة', 'تُخفى خطوة الاختيار ويحجز العميل السيارة مباشرة')}</div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div class="frm-sub" style="margin:0;">السيارات المعروضة <span style="color:var(--muted);font-weight:600;">(بدون تحديد = كل الأسطول)</span></div>
              <div style="display:flex;gap:6px;"><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-frm-cars="all">تحديد الكل</button><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-frm-cars="none">إلغاء الكل</button></div>
            </div>
            <div class="frm-cars">
              ${fleet.map((c) => `
                <label class="frm-car"><input type="checkbox" data-frm-car="${esc(c.id)}" ${allowed.includes(c.id) || allowed.includes(c.name) ? 'checked' : ''}>
                  <img src="${esc(c.image || '')}" alt="" loading="lazy"><span>${esc(c.name)}${Number(c.dailyRateUsd) > 0 ? ` · $${esc(c.dailyRateUsd)}` : ''}</span></label>`).join('')}
            </div>
          </section>

          <section class="frm-pane" data-frm-pane="pay">
            <div class="frm-sub">طرق الدفع المتاحة</div>
            <div class="frm-toggles" style="grid-template-columns:repeat(3,minmax(0,1fr));">
              ${Object.entries(FRM_PAY).map(([k, m]) => switchHtml(`fPay_${k}`, pms.includes(k), `${m.icon} ${m.label}`)).join('')}
            </div>
            <div class="adm-field"><label>بيانات التحويل البنكي (تظهر للعميل عند اختيار التحويل وبعد الإرسال)</label>
              <textarea id="fBank" class="adm-input" rows="5" maxlength="800" placeholder="اسم البنك: …&#10;اسم المستفيد: …&#10;IBAN: …">${esc(s.bankDetails)}</textarea></div>
            <div class="adm-form-grid">
              <div class="adm-field"><label>ملاحظة الدفع النقدي</label><input id="fCashNote" class="adm-input" maxlength="240" value="${esc(s.cashNote)}" placeholder="نقبل الجنيه المصري أو الدولار"></div>
              <div class="adm-field"><label>ملاحظة الدفع بالبطاقة</label><input id="fCardNote" class="adm-input" maxlength="240" value="${esc(s.cardNote)}" placeholder="Visa / Mastercard"></div>
            </div>
          </section>

          <section class="frm-pane" data-frm-pane="access">
            <div class="frm-sub">تسجيل الدخول للعميل</div>
            ${fRes.customerAuthEnabled === false ? '<div class="frm-warn">نظام حسابات العملاء متوقف من إعدادات الموقع، لذلك كل الروابط تعمل حالياً بدون تسجيل دخول.</div>' : ''}
            <div class="frm-login-opts">
              ${Object.entries(FRM_LOGIN).map(([k, m]) => `
                <label class="frm-login-opt ${s.loginMode === k ? 'on' : ''}"><input type="radio" name="fLogin" value="${k}" ${s.loginMode === k ? 'checked' : ''}><span><strong>${m.label}</strong><small>${m.desc}</small></span></label>`).join('')}
            </div>
            <div class="frm-sub">إشعارات الطلبات الجديدة</div>
            ${switchHtml('fNotifyAll', s.notifyAllAdmins, 'إشعار داخل اللوحة لكل المسؤولين', 'بالإضافة لإعدادات الإشعارات العامة لكل عضو')}
            <div class="adm-field"><label>إيميلات إضافية للإشعار (حتى 5، مفصولة بفاصلة)</label><input id="fNotifyEmails" dir="ltr" class="adm-input" value="${esc(s.notifyEmails)}" placeholder="ops@88eg.xyz, manager@…"></div>
            <div class="frm-sub">صفحة النجاح والتواصل</div>
            <div class="adm-form-grid">
              <div class="adm-field"><label>رقم واتساب للتواصل</label><input id="fWa" dir="ltr" class="adm-input" maxlength="20" value="${esc(s.whatsapp)}" placeholder="+201xxxxxxxxx"></div>
              <div class="adm-field"><label>رسالة بعد إرسال الطلب</label><input id="fSuccess" class="adm-input" maxlength="400" value="${esc(s.successMessage)}" placeholder="شكراً لثقتك! بنتواصل معك خلال ساعة."></div>
            </div>
          </section>

          <section class="frm-pane" data-frm-pane="limits">
            <div class="adm-form-grid">
              <div class="adm-field"><label>تاريخ انتهاء الرابط</label><input id="fExpires" type="date" dir="ltr" class="adm-input" value="${esc(s.expiresAt)}"><small style="color:var(--muted);font-size:11px;">اتركه فارغاً لرابط دائم.</small></div>
              <div class="adm-field"><label>أقصى عدد طلبات</label><input id="fMaxSubs" type="number" min="0" class="adm-input" value="${esc(s.maxSubmissions)}"><small style="color:var(--muted);font-size:11px;">0 = بدون حد. مثال: 1 لرابط يُستخدم مرة واحدة لعميل محدد.</small></div>
            </div>
          </section>

          <div class="frm-foot">
            <span id="frmErr" style="color:#f87171;font-size:12.5px;"></span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="adm-btn adm-btn-ghost" id="frmCancel">إلغاء</button>
              <button type="submit" class="adm-btn adm-btn-primary" id="frmSave">${isEdit ? 'حفظ التعديلات' : 'إنشاء الرابط'}</button>
            </div>
          </div>
        </form>
      `);
      document.querySelector('#admModalBody')?.closest('.adm-modal')?.classList.add('frm-modal-wide');
      const modalRoot = document.getElementById('frmEditor');
      const q = (id) => document.getElementById(id);

      modalRoot.querySelectorAll('[data-frm-tab]').forEach((t) => t.addEventListener('click', () => {
        modalRoot.querySelectorAll('[data-frm-tab]').forEach((x) => x.classList.toggle('on', x === t));
        modalRoot.querySelectorAll('[data-frm-pane]').forEach((p) => p.classList.toggle('on', p.dataset.frmPane === t.dataset.frmTab));
      }));
      const slugEl = q('fSlug');
      const syncSlug = () => {
        slugEl.value = slugEl.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '');
        q('fSlugPrev').textContent = slugEl.value || '…';
      };
      slugEl.addEventListener('input', syncSlug);
      q('fSlugGen').addEventListener('click', () => { slugEl.value = suggestSlug(); syncSlug(); });
      if (!isEdit && !slugEl.value) { slugEl.value = suggestSlug(); syncSlug(); }
      modalRoot.querySelectorAll('[data-frm-cars]').forEach((b) => b.addEventListener('click', () => {
        modalRoot.querySelectorAll('[data-frm-car]').forEach((c) => { c.checked = b.dataset.frmCars === 'all'; });
      }));
      modalRoot.querySelectorAll('input[name="fLogin"]').forEach((r) => r.addEventListener('change', () => {
        modalRoot.querySelectorAll('.frm-login-opt').forEach((o) => o.classList.toggle('on', o.querySelector('input').checked));
      }));
      q('frmCancel').addEventListener('click', closeModal);

      modalRoot.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = q('frmErr');
        errEl.textContent = '';
        const paymentMethods = Object.keys(FRM_PAY).filter((k) => q(`fPay_${k}`).checked);
        if (!paymentMethods.length) { errEl.textContent = 'فعّل طريقة دفع واحدة على الأقل.'; return; }
        if (!q('fTitle').value.trim()) { errEl.textContent = 'اكتب عنوان الصفحة (تبويب الأساسيات).'; return; }
        const payload = {
          title: q('fTitle').value,
          slug: slugEl.value,
          badge: q('fBadge').value,
          subtitle: q('fSub').value,
          heroNote: q('fNote').value,
          accentColor: q('fColor').value,
          active: q('fActive').checked,
          defaultCar: q('fDefCar').value,
          allowedCars: [...modalRoot.querySelectorAll('[data-frm-car]:checked')].map((x) => x.dataset.frmCar),
          paymentMethods,
          showAirportOption: q('fAirport').checked,
          settings: {
            clientLabel: q('fClient').value,
            internalNote: q('fInternal').value,
            stepParty: q('fStepParty').checked,
            stepAddress: q('fStepAddress').checked,
            stepFlight: q('fStepFlight').checked,
            showPrices: q('fShowPrices').checked,
            addressRequired: q('fAddrReq').checked,
            emailRequired: q('fEmailReq').checked,
            flightRequired: q('fFlightReq').checked,
            allowTicketUpload: q('fTicketUp').checked,
            ticketUploadRequired: q('fTicketReq').checked,
            requireTerms: q('fTerms').checked,
            maxPassengers: Number(q('fMaxPax').value),
            maxLuggage: Number(q('fMaxBag').value),
            minLeadDays: Number(q('fLead').value),
            prefillName: q('fPreName').value,
            prefillPhone: q('fPrePhone').value,
            prefillEmail: q('fPreEmail').value,
            lockCar: q('fLockCar').checked,
            bankDetails: q('fBank').value,
            cashNote: q('fCashNote').value,
            cardNote: q('fCardNote').value,
            loginMode: modalRoot.querySelector('input[name="fLogin"]:checked')?.value || 'optional',
            notifyAllAdmins: q('fNotifyAll').checked,
            notifyEmails: q('fNotifyEmails').value,
            whatsapp: q('fWa').value,
            successMessage: q('fSuccess').value,
            expiresAt: q('fExpires').value,
            maxSubmissions: Number(q('fMaxSubs').value) || 0
          }
        };
        const saveBtn = q('frmSave');
        saveBtn.disabled = true;
        try {
          const r = isEdit
            ? await api(`/api/admin/forms/${encodeURIComponent(item.id)}`, { method: 'PUT', body: JSON.stringify(payload) })
            : await api('/api/admin/forms', { method: 'POST', body: JSON.stringify(payload) });
          closeModal();
          showToast(isEdit ? 'تم حفظ رابط الحجز' : 'تم إنشاء رابط الحجز — انسخه وأرسله للعميل');
          if (!isEdit && r.form?.slug) navigator.clipboard?.writeText(`${origin}/f/${r.form.slug}`).catch(() => {});
          renderForms();
        } catch (err) {
          errEl.textContent = err.message;
          saveBtn.disabled = false;
        }
      });
    };

    const openSubmissions = async (f) => {
      openModal(`طلبات الرابط: ${f.title}`, '<div style="padding:20px;color:var(--muted);">جارٍ التحميل…</div>');
      document.querySelector('#admModalBody')?.closest('.adm-modal')?.classList.add('frm-modal-wide');
      let subs = [];
      try { subs = (await api(`/api/admin/forms/${encodeURIComponent(f.id)}/submissions`)).submissions || []; } catch (err) {
        modalBody.innerHTML = `<div style="color:var(--danger);">${esc(err.message)}</div>`;
        return;
      }
      modalBody.innerHTML = subs.length ? `
        <div class="adm-table-wrap">
          <table class="adm-table frm-sub-table">
            <thead><tr><th>الطلب</th><th>العميل</th><th>السيارة</th><th>التواريخ</th><th>الرحلة</th><th>الدفع</th><th>الحالة</th></tr></thead>
            <tbody>
              ${subs.map((s) => `
                <tr>
                  <td><b dir="ltr">#${esc(s.shortId)}</b><br><small style="color:var(--muted);">${esc(fmtDate(s.createdAt))}</small></td>
                  <td>${esc(s.name)}${s.linkedAccount ? ' <span title="مرتبط بحساب عميل" style="color:var(--gold);">●</span>' : ''}<br><small dir="ltr" style="color:var(--muted);">${esc(s.phone)}</small></td>
                  <td>${esc(s.carName)}<br><small style="color:var(--muted);">${esc(s.passengers)} أشخاص · ${esc(s.luggage)} شنط</small></td>
                  <td dir="ltr" style="font-size:12px;">${esc(s.arrivalDate)} → ${esc(s.departureDate)}<br><small style="color:var(--muted);">${esc(s.durationDays)} يوم</small></td>
                  <td dir="ltr">${esc(s.flightNumber || '—')}${s.ticketFile ? `<br><a href="/api/admin/forms/uploads/${esc(s.ticketFile)}" target="_blank" rel="noopener" style="font-size:12px;">📎 التذكرة</a>` : ''}</td>
                  <td>${esc(s.paymentLabel)}${s.priceUsd > 0 ? `<br><small style="color:var(--gold);">$${esc(s.priceUsd)}</small>` : ''}</td>
                  <td>${statusBadge(s.status)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:12px;"><button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="frmGoBookings">إدارة الطلبات من قسم الحجوزات</button></div>
      ` : '<div style="padding:28px;text-align:center;color:var(--muted);">لا توجد طلبات من هذا الرابط بعد.</div>';
      document.getElementById('frmGoBookings')?.addEventListener('click', () => { closeModal(); switchTab('bookings'); });
    };

    const paint = () => {
      const list = forms.filter((f) => {
        const a = frmAvailability(f);
        if (filter === 'live' && a.cls !== 'confirmed') return false;
        if (filter === 'off' && a.cls === 'confirmed') return false;
        if (!query) return true;
        return `${f.title} ${f.slug} ${f.settings?.clientLabel || ''}`.toLowerCase().includes(query);
      });
      const conv = totals.views > 0 ? Math.round((totals.submissions / totals.views) * 1000) / 10 : 0;
      contentEl.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">روابط تعمل الآن</div><div class="kpi-val">${esc(totals.live)}</div><div class="kpi-sub">من أصل ${esc(forms.length)} رابط</div></div>
          <div class="kpi-card"><div class="kpi-label">زيارات الروابط</div><div class="kpi-val">${esc(totals.views)}</div><div class="kpi-sub">عدد مرات فتح صفحات الحجز</div></div>
          <div class="kpi-card"><div class="kpi-label">طلبات الحجز</div><div class="kpi-val">${esc(totals.submissions)}</div><div class="kpi-sub">وصلت عبر الروابط المخصصة</div></div>
          <div class="kpi-card"><div class="kpi-label">معدل التحويل</div><div class="kpi-val">${esc(conv)}%</div><div class="kpi-sub">طلبات ÷ زيارات</div></div>
        </div>
        <div class="adm-panel" style="margin-top:14px;">
          <div class="adm-panel-head">
            <div>
              <h2>روابط الحجز المخصصة</h2>
              <small style="color:var(--muted);">أنشئ رابطاً خاصاً لكل عميل أو حملة: صفحة حجز كاملة (السيارة ← التواريخ ← الأفراد ← السكن ← الطيران ← الدفع ← الملخص) مع إشعار فوري للفريق.</small>
            </div>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addFormBtn">+ رابط حجز جديد</button>' : ''}
          </div>
          <div class="frm-toolbar">
            <input type="search" id="frmSearch" class="adm-input" placeholder="بحث بالاسم أو الرابط أو العميل…" value="${esc(query)}">
            <div style="display:flex;gap:6px;">
              ${[['all', 'الكل'], ['live', 'تعمل'], ['off', 'متوقفة']].map(([k, l]) => `<button type="button" class="adm-btn adm-btn-sm ${filter === k ? 'adm-btn-primary' : 'adm-btn-ghost'}" data-frm-filter="${k}">${l}</button>`).join('')}
            </div>
          </div>
          <div class="frm-list">
            ${list.length ? list.map((f) => {
              const url = `${origin}/f/${f.slug}`;
              const a = frmAvailability(f);
              const s = f.settings || {};
              const steps = ['السيارة', 'التواريخ', s.stepParty && 'الأفراد', s.stepAddress && 'السكن', s.stepFlight && 'الطيران', 'الدفع'].filter(Boolean);
              return `
                <article class="frm-card ${a.cls === 'confirmed' ? '' : 'off'}">
                  <div style="min-width:0;">
                    <div class="frm-head">
                      <strong>${esc(f.title)}</strong>
                      <span class="badge badge-${a.cls}">${a.label}</span>
                      ${s.clientLabel ? `<span class="frm-chip gold">👤 ${esc(s.clientLabel)}</span>` : ''}
                    </div>
                    <div class="frm-url" dir="ltr" title="${esc(url)}">${esc(url)}</div>
                    <div class="frm-stats">
                      <div class="frm-stat"><b>${esc(f.viewsCount)}</b><small>زيارة</small></div>
                      <div class="frm-stat"><b>${esc(f.submissionsCount)}${s.maxSubmissions ? `<small style="font-size:12px;color:var(--muted);">/${esc(s.maxSubmissions)}</small>` : ''}</b><small>طلب</small></div>
                      <div class="frm-stat"><b>${esc(f.conversionRate)}%</b><small>تحويل</small></div>
                      <div class="frm-stat"><b style="font-size:13px;">${f.lastSubmissionAt ? esc(fmtDate(f.lastSubmissionAt)) : '—'}</b><small>آخر طلب</small></div>
                    </div>
                    <div class="frm-chips">
                      <span class="frm-chip ${s.loginMode === 'required' ? 'gold' : ''}">🔐 ${esc(FRM_LOGIN[s.loginMode]?.label.replace(' (موصى به)', '') || '')}</span>
                      <span class="frm-chip">${steps.length} خطوات: ${esc(steps.join(' · '))}</span>
                      ${(f.paymentMethods || []).map((p) => `<span class="frm-chip">${FRM_PAY[p]?.icon || ''} ${esc(FRM_PAY[p]?.label || p)}</span>`).join('')}
                      ${s.lockCar && f.defaultCar ? `<span class="frm-chip gold">🚘 سيارة مثبتة</span>` : f.allowedCars?.length ? `<span class="frm-chip">🚘 ${f.allowedCars.length} سيارات</span>` : ''}
                      ${s.expiresAt ? `<span class="frm-chip ${a.label === 'منتهي الصلاحية' ? 'red' : ''}">⏳ حتى ${esc(s.expiresAt)}</span>` : ''}
                      ${s.internalNote ? `<span class="frm-chip" title="${esc(s.internalNote)}">📝 ملاحظة</span>` : ''}
                    </div>
                  </div>
                  <div class="frm-actions">
                    <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-frm-copy="${esc(url)}">نسخ الرابط</button>
                    <div class="frm-actions-row">
                      <a class="adm-btn adm-btn-ghost adm-btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${f.title}\n${url}`)}" title="مشاركة عبر واتساب">واتساب</a>
                      <a class="adm-btn adm-btn-ghost adm-btn-sm" target="_blank" rel="noopener" href="/f/${esc(f.slug)}?preview=1">معاينة</a>
                      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-frm-subs="${esc(f.id)}">الطلبات (${esc(f.submissionsCount)})</button>
                    </div>
                    ${canManage ? `
                      <div class="frm-actions-row">
                        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-frm-edit="${esc(f.id)}">تعديل</button>
                        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-frm-dup="${esc(f.id)}">نسخة</button>
                        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-frm-toggle="${esc(f.id)}">${f.active ? 'إيقاف' : 'تفعيل'}</button>
                        <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-frm-del="${esc(f.id)}">حذف</button>
                      </div>` : ''}
                  </div>
                </article>`;
            }).join('') : `<div style="padding:36px;text-align:center;color:var(--muted);">${forms.length ? 'لا توجد نتائج مطابقة.' : 'لا توجد روابط حجز بعد — اضغط «+ رابط حجز جديد» وأرسل الرابط لعميلك.'}</div>`}
          </div>
        </div>`;

      const byId = (id) => forms.find((x) => x.id === id);
      document.getElementById('addFormBtn')?.addEventListener('click', () => openFormModal());
      const search = document.getElementById('frmSearch');
      search?.addEventListener('input', () => {
        query = search.value.trim().toLowerCase();
        const pos = search.selectionStart;
        paint();
        const s2 = document.getElementById('frmSearch');
        s2?.focus();
        try { s2?.setSelectionRange(pos, pos); } catch {}
      });
      contentEl.querySelectorAll('[data-frm-filter]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.frmFilter; paint(); }));
      contentEl.querySelectorAll('[data-frm-copy]').forEach((b) => b.addEventListener('click', () => {
        navigator.clipboard?.writeText(b.dataset.frmCopy).then(() => showToast('تم نسخ الرابط')).catch(() => showToast('تعذر النسخ', 'error'));
      }));
      contentEl.querySelectorAll('[data-frm-edit]').forEach((b) => b.addEventListener('click', () => { const f = byId(b.dataset.frmEdit); if (f) openFormModal(f); }));
      contentEl.querySelectorAll('[data-frm-subs]').forEach((b) => b.addEventListener('click', () => { const f = byId(b.dataset.frmSubs); if (f) openSubmissions(f); }));
      contentEl.querySelectorAll('[data-frm-dup]').forEach((b) => b.addEventListener('click', async () => {
        try {
          await api(`/api/admin/forms/${encodeURIComponent(b.dataset.frmDup)}/duplicate`, { method: 'POST', body: '{}' });
          showToast('تم إنشاء نسخة (متوقفة) — عدّلها ثم فعّلها');
          renderForms();
        } catch (err) { showToast(err.message, 'error'); }
      }));
      contentEl.querySelectorAll('[data-frm-toggle]').forEach((b) => b.addEventListener('click', async () => {
        const f = byId(b.dataset.frmToggle);
        if (!f) return;
        try {
          await api(`/api/admin/forms/${encodeURIComponent(f.id)}`, { method: 'PUT', body: JSON.stringify({ active: !f.active }) });
          showToast(f.active ? 'تم إيقاف الرابط' : 'تم تفعيل الرابط');
          renderForms();
        } catch (err) { showToast(err.message, 'error'); }
      }));
      contentEl.querySelectorAll('[data-frm-del]').forEach((b) => b.addEventListener('click', async () => {
        const f = byId(b.dataset.frmDel);
        const ok = window.AdmUI?.confirm
          ? await window.AdmUI.confirm({ title: 'حذف رابط الحجز', message: `سيتوقف الرابط «${f?.title || ''}» نهائياً. الحجوزات التي وصلت منه تبقى محفوظة في قسم الحجوزات.`, confirmText: 'حذف', danger: true })
          : window.confirm('حذف رابط الحجز؟');
        if (!ok) return;
        try {
          await api(`/api/admin/forms/${encodeURIComponent(b.dataset.frmDel)}`, { method: 'DELETE' });
          showToast('تم حذف الرابط');
          renderForms();
        } catch (err) { showToast(err.message, 'error'); }
      }));
      window.AdmUI?.enhanceControls(contentEl);
    };

    paint();
  }

  // ===== Developer-Only Team Notifications Configuration =====
  // ===== Team notifications (bell) — each item carries the customer it is about =====
  const NOTIF_ICONS = {
    new_booking: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    booking_message: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    booking_status: '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
    refund_request: '<svg viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
    driver_update: '<svg viewBox="0 0 24 24"><path d="M5 17h14l-1.5-6.5A2 2 0 0 0 15.6 9H8.4a2 2 0 0 0-1.9 1.5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/></svg>',
    inbound_email: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/></svg>',
    new_customer: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>'
  };
  const NOTIF_LABELS = {
    new_booking: 'حجز جديد', booking_message: 'رسالة عميل', booking_status: 'حالة حجز', refund_request: 'طلب استرجاع',
    driver_update: 'تحديث سائق', inbound_email: 'بريد وارد', new_customer: 'عميل جديد'
  };

  function relTime(iso) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'الآن';
    if (s < 3600) return `قبل ${Math.floor(s / 60)} د`;
    if (s < 86400) return `قبل ${Math.floor(s / 3600)} س`;
    if (s < 7 * 86400) return `قبل ${Math.floor(s / 86400)} يوم`;
    return fmtDate(iso);
  }

  function customerAvatar(c, eventType) {
    const name = String(c?.name || '').trim();
    let h = 0;
    for (const ch of name || eventType) h = (h * 31 + ch.charCodeAt(0)) % 360;
    // Arabic letters read better alone (two isolated letters look like a typo); Latin names get two.
    const initials = !name ? '' : /[؀-ۿ]/.test(name.charAt(0))
      ? name.charAt(0)
      : name.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
    const inner = c?.avatarUrl
      ? `<img src="${esc(c.avatarUrl)}" alt="" referrerpolicy="no-referrer" loading="lazy">`
      : (initials ? `<span class="ini">${esc(initials)}</span>` : (NOTIF_ICONS[eventType] || NOTIF_ICONS.new_booking));
    return `<div class="adm-notif-av" style="--h:${h}">${inner}<span class="ev ev-${esc(eventType)}">${NOTIF_ICONS[eventType] || NOTIF_ICONS.new_booking}</span></div>`;
  }

  function customerBadges(c, eventType) {
    if (!c) return '';
    const out = [];
    if (c.vip) out.push('<span class="nb vip">VIP</span>');
    if (c.returning) out.push(`<span class="nb ret">عميل عائد · ${Number(c.bookingsCount) || 0}</span>`);
    else if (eventType === 'new_booking') out.push('<span class="nb first">أول حجز</span>');
    out.push(c.registered ? '<span class="nb acc">حساب مسجل</span>' : '<span class="nb guest">بدون حساب</span>');
    if (c.spendUsd > 0 && (c.returning || c.vip)) out.push(`<span class="nb spend" dir="ltr">$${Number(c.spendUsd).toLocaleString('en-US')}</span>`);
    return out.join('');
  }

  // Opens what a notification points at: the booking, the customer profile, or the tab.
  async function openNotificationTarget({ linkTab, refId, customerId }) {
    if (linkTab === 'bookings' && refId && isTabAvailable('bookings')) {
      if (state.bookingsUi) Object.assign(state.bookingsUi, { q: '', st: 'all', drv: 'all', pill: 'all' });
      await switchTab('bookings');
      const btn = contentEl.querySelector(`[data-view-booking="${CSS.escape(refId)}"]`);
      if (btn) { btn.closest('tr')?.scrollIntoView({ block: 'center' }); btn.click(); }
      else showToast('هذا الحجز لم يعد موجوداً في القائمة.', 'warning');
      return;
    }
    if ((linkTab === 'customers' || customerId) && isTabAvailable('customers') && (customerId || refId)) {
      await openCustomerProfile(customerId || refId);
      return;
    }
    if (isTabAvailable(linkTab)) switchTab(linkTab);
  }

  async function openCustomerProfile(customerId) {
    await switchTab('customers');
    const btn = contentEl.querySelector(`[data-manage-cust="${CSS.escape(customerId)}"]`);
    if (btn) { btn.closest('tr')?.scrollIntoView({ block: 'center' }); btn.click(); }
    else showToast('لم يتم العثور على حساب العميل.', 'warning');
  }

  function initAdminNotificationsBell() {
    const wrap = document.getElementById('admNotifWrap');
    const bellBtn = document.getElementById('admNotifBellBtn');
    const badge = document.getElementById('admNotifBadge');
    const panel = document.getElementById('admNotifDropdown');
    const listEl = document.getElementById('admNotifList');
    const subEl = document.getElementById('admNotifSub');
    const markAllBtn = document.getElementById('admNotifMarkAllBtn');
    const filtersEl = document.getElementById('admNotifFilters');
    if (!bellBtn || !panel || !listEl) return;

    let items = [];
    let unread = 0;
    let lastUnread = -1;
    let filter = 'all';
    let seen = null; // ids already shown, so only truly new items raise a toast

    const isOpen = () => !panel.hidden;
    const setOpen = (open) => {
      panel.hidden = !open;
      bellBtn.setAttribute('aria-expanded', String(open));
      wrap?.classList.toggle('open', open);
      if (open) draw();
    };

    function setBadge() {
      if (!badge) return;
      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.hidden = unread <= 0;
      bellBtn.classList.toggle('has-unread', unread > 0);
    }

    function visibleItems() {
      if (filter === 'unread') return items.filter((n) => !n.isRead);
      if (filter === 'booking') return items.filter((n) => n.linkTab === 'bookings');
      if (filter === 'customer') return items.filter((n) => n.customer || n.eventType === 'new_customer');
      return items;
    }

    function draw() {
      if (subEl) subEl.textContent = unread ? `${unread} غير مقروء` : 'كل شيء مقروء';
      filtersEl?.querySelectorAll('[data-nf]').forEach((b) => b.classList.toggle('on', b.dataset.nf === filter));
      const list = visibleItems();
      listEl.innerHTML = list.length ? list.map((n) => {
        const c = n.customer;
        const phone = String(c?.phone || '').replace(/\D/g, '');
        const openLabel = n.linkTab === 'bookings' ? 'فتح الحجز' : n.linkTab === 'customers' ? 'ملف العميل' : 'فتح';
        return `
          <article class="adm-notif-item ${n.isRead ? '' : 'unread'}" data-nid="${esc(n.id)}" tabindex="0">
            ${customerAvatar(c, n.eventType)}
            <div class="adm-notif-main">
              <div class="adm-notif-top"><span class="kind">${esc(NOTIF_LABELS[n.eventType] || 'إشعار')}</span><time datetime="${esc(n.createdAt)}" title="${esc(fmtDate(n.createdAt))}">${esc(relTime(n.createdAt))}</time></div>
              <strong class="ttl">${esc(n.title)}</strong>
              ${c ? `<div class="adm-notif-cust"><b>${esc(c.name)}</b>${customerBadges(c, n.eventType)}</div>` : ''}
              ${n.body ? `<p>${esc(n.body)}</p>` : ''}
              ${n.actor?.name && !String(n.body || '').includes(n.actor.name) ? `<small class="by">بواسطة ${esc(n.actor.name)}</small>` : ''}
              <div class="adm-notif-actions">
                <button type="button" data-n-open>${openLabel}</button>
                ${c?.customerId && hasPerm('users.view') && isTabAvailable('customers') && n.linkTab !== 'customers' ? '<button type="button" data-n-cust>ملف العميل</button>' : ''}
                ${phone.length >= 7 ? `<a href="https://wa.me/${esc(phone)}" target="_blank" rel="noopener" data-n-wa>واتساب</a>` : ''}
              </div>
            </div>
          </article>`;
      }).join('') : `<div class="adm-notif-empty">${filter === 'unread' ? 'لا يوجد إشعارات غير مقروءة 🎉' : 'لا توجد إشعارات هنا بعد.'}</div>`;
    }

    async function markRead(body) {
      try {
        const r = await api('/api/admin/notifications/read', { method: 'POST', body: JSON.stringify(body) });
        if (typeof r?.unreadCount === 'number') { unread = r.unreadCount; setBadge(); }
      } catch {}
    }

    async function poll() {
      try {
        const raw = await fetch('/api/admin/notifications?limit=50', { cache: 'no-store' });
        if (raw.status === 401) { redirectToLogin(); return; }
        const res = raw.ok ? await raw.json() : null;
        if (!res?.ok) return;
        items = res.notifications || [];
        unread = Number(res.unreadCount || 0);
        setBadge();
        if (seen) {
          const fresh = items.filter((n) => !n.isRead && !seen.has(n.id));
          if (fresh.length === 1) {
            const n = fresh[0];
            showToast(`${NOTIF_LABELS[n.eventType] || 'إشعار جديد'}: ${n.title}${n.customer?.name && !n.title.includes(n.customer.name) ? ` — ${n.customer.name}` : ''}`);
          } else if (fresh.length > 1) {
            showToast(`${fresh.length} إشعارات جديدة`);
          }
        }
        seen = new Set(items.map((n) => n.id));
        if (unread !== lastUnread) document.dispatchEvent(new CustomEvent('ee:notif', { detail: { unread, previous: lastUnread } }));
        lastUnread = unread;
        if (isOpen()) draw();
      } catch {}
    }
    state.pollNotifications = poll;
    // Opening a booking marks every notification about it as read.
    state.markNotificationsRead = (refId) => {
      if (!refId || !items.some((n) => n.refId === refId && !n.isRead)) return;
      items.forEach((n) => { if (n.refId === refId) n.isRead = true; });
      markRead({ refId });
    };

    listEl.addEventListener('click', async (e) => {
      const art = e.target.closest('[data-nid]');
      if (!art) return;
      const n = items.find((x) => x.id === art.dataset.nid);
      if (!n) return;
      if (e.target.closest('[data-n-wa]')) { if (!n.isRead) { n.isRead = true; markRead({ id: n.id }); } return; }
      setOpen(false);
      if (!n.isRead) { n.isRead = true; markRead({ id: n.id }); }
      if (e.target.closest('[data-n-cust]')) { await openCustomerProfile(n.customer.customerId); return; }
      await openNotificationTarget({ linkTab: n.linkTab, refId: n.refId, customerId: n.linkTab === 'customers' ? n.refId : '' });
    });
    listEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.matches('[data-nid]')) return;
      e.preventDefault();
      e.target.querySelector('[data-n-open]')?.click();
    });
    filtersEl?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-nf]');
      if (!b) return;
      filter = b.dataset.nf;
      draw();
    });

    bellBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!isOpen());
      if (isOpen()) poll();
    });
    document.addEventListener('click', (e) => {
      if (isOpen() && !wrap?.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) { setOpen(false); bellBtn.focus(); }
    });
    markAllBtn?.addEventListener('click', async () => {
      items.forEach((n) => { n.isRead = true; });
      unread = 0;
      setBadge();
      draw();
      await markRead({});
    });
    // Relative times stay fresh while the panel is open.
    setInterval(() => { if (isOpen()) listEl.querySelectorAll('time[datetime]').forEach((t) => { t.textContent = relTime(t.getAttribute('datetime')); }); }, 30000);

    poll();
    setInterval(() => { if (!document.hidden) poll(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  }

  // ===== Public site profile: company platforms + the team roster on the home page =====
  // Platform kinds: [type, label, value kind, placeholder]. "custom" takes any https link with its own name.
  const SP_TYPES = [
    ['whatsapp', 'واتساب', 'number', '2010xxxxxxxx'],
    ['phone', 'اتصال هاتفي', 'number', '2010xxxxxxxx'],
    ['email', 'بريد إلكتروني', 'email', 'info@example.com'],
    ['instagram', 'إنستغرام', 'url', 'https://www.instagram.com/…'],
    ['tiktok', 'تيك توك', 'url', 'https://www.tiktok.com/@…'],
    ['snapchat', 'سناب شات', 'url', 'https://www.snapchat.com/add/…'],
    ['x', 'X (تويتر)', 'url', '@username أو https://x.com/username'],
    ['facebook', 'فيسبوك', 'url', 'https://www.facebook.com/…'],
    ['youtube', 'يوتيوب', 'url', 'https://www.youtube.com/@…'],
    ['linkedin', 'لينكدإن', 'url', 'https://www.linkedin.com/…'],
    ['telegram', 'تيليجرام', 'url', 'https://t.me/…'],
    ['threads', 'ثريدز', 'url', 'https://www.threads.net/@…'],
    ['pinterest', 'بنترست', 'url', 'https://www.pinterest.com/…'],
    ['maps', 'خرائط / موقع', 'url', 'https://maps.google.com/…'],
    ['website', 'موقع إلكتروني', 'url', 'https://…'],
    ['custom', 'منصة أخرى (اسم مخصص)', 'url', 'https://…']
  ];
  const SP_TYPE = Object.fromEntries(SP_TYPES.map(([k, l, kind, ph]) => [k, { label: l, kind, ph }]));

  function downscaleImage(file, max = 480) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذّر قراءة الصورة.')); };
      img.src = url;
    });
  }

  async function renderSiteProfile() {
    const data = await api('/api/admin/site-profile');
    const canEdit = hasPerm('settings.edit');
    const p = JSON.parse(JSON.stringify(data.profile));
    p.roster = p.roster || [];
    p.platforms = p.platforms || [];
    p.roster.forEach((m) => { m.links = m.links || []; });
    let dirty = false;
    const dis = canEdit ? '' : 'disabled';
    const digits = (v) => String(v || '').replace(/\D/g, '');
    const fmtPhone = (v) => { const d = digits(v); return d ? `00 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`.trim() : ''; };
    const newId = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const typeLabel = (x) => (x.label || '').trim() || SP_TYPE[x.type]?.label || 'رابط';

    // One editable row per platform/link. `ref` addresses its list: "platforms" or "roster.<i>".
    const rowHtml = (x, idx, len, ref) => {
      const t = SP_TYPE[x.type] || SP_TYPE.custom;
      return `
        <div class="sp-link${x.visible === false ? ' is-hidden' : ''}" data-ref="${ref}" data-k="${idx}">
          <select class="adm-select" data-f="type" aria-label="نوع المنصة" ${dis}>${SP_TYPES.map(([k, l]) => `<option value="${k}" ${x.type === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <input class="adm-input" data-f="label" maxlength="40" value="${esc(x.label || '')}" placeholder="الاسم الظاهر (اختياري)" aria-label="الاسم الظاهر" ${dis}>
          <input class="adm-input" data-f="value" dir="ltr" ${t.kind === 'number' ? 'inputmode="tel"' : t.kind === 'email' ? 'type="email"' : 'type="url"'} value="${esc(x.value || '')}" placeholder="${esc(t.ph)}" aria-label="القيمة" ${dis}>
          <label class="cal-check" title="إظهار في الموقع"><input type="checkbox" data-f="visible" ${x.visible !== false ? 'checked' : ''} ${dis}> ظاهر</label>
          ${canEdit ? `
            <span class="sp-member-tools">
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-act="up" ${idx === 0 ? 'disabled' : ''} aria-label="تقديم">↑</button>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-act="down" ${idx === len - 1 ? 'disabled' : ''} aria-label="تأخير">↓</button>
              <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-act="del" aria-label="حذف">✕</button>
            </span>` : ''}
        </div>`;
    };
    const listOf = (ref) => (ref === 'platforms' ? p.platforms : p.roster[Number(ref.split('.')[1])].links);

    contentEl.innerHTML = `
      <div class="sp-shell">
        <div class="sp-main">
          <div class="adm-panel">
            <div class="adm-panel-head">
              <div><h2>منصات وحسابات الشركة</h2><small style="color:var(--muted);">أضف أي منصة: النوع، اسم ظاهر اختياري، والقيمة. تظهر بالترتيب أسفل الموقع. الروابط لازم تبدأ بـ https:// والأرقام بكود الدولة.</small></div>
              <span class="mem-tag ${p.customized ? 'is-custom' : ''}">${p.customized ? 'معدّلة' : 'القيم الأصلية'}</span>
            </div>
            <div class="sp-links" id="spPlatforms"></div>
            ${canEdit ? '<div><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="spAddPlatform">+ إضافة منصة</button></div>' : ''}
            <div class="adm-form-grid">
              <div class="adm-field"><label>رقم زر الواتساب العائم</label><input class="adm-input" dir="ltr" inputmode="tel" data-sp="fabWhatsapp" placeholder="2010xxxxxxxx" value="${esc(p.fabWhatsapp)}" ${dis}></div>
              <div class="adm-field"><label>رابط خرائط Google والتقييمات</label><input class="adm-input" dir="ltr" type="url" data-sp="mapsUrl" placeholder="https://www.google.com/maps/…" value="${esc(p.mapsUrl)}" ${dis}></div>
              <div class="adm-field"><label>تقييم Google</label><input class="adm-input" dir="ltr" data-sp="reviews.rating" placeholder="4.8" value="${esc(p.reviews?.rating)}" ${dis}></div>
              <div class="adm-field"><label>عدد المراجعات</label><input class="adm-input" dir="ltr" inputmode="numeric" data-sp="reviews.count" placeholder="78" value="${esc(p.reviews?.count)}" ${dis}></div>
            </div>
            <label class="cal-check"><input type="checkbox" data-sp="showFooterSocial" ${p.showFooterSocial !== false ? 'checked' : ''} ${dis}> إظهار أيقونات المنصات أسفل الموقع</label>
          </div>

          <div class="adm-panel">
            <div class="adm-panel-head">
              <div><h2>فريق التواصل في الصفحة الرئيسية</h2><small style="color:var(--muted);">البطاقات اللي يشوفها العميل في قسم "تواصل معنا". لكل شخص قائمة أزرار مفتوحة: أضف أي منصة ورتّبها.</small></div>
              ${canEdit ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="spAddMember">+ إضافة شخص</button>' : ''}
            </div>
            <div class="adm-form-grid">
              <div class="adm-field"><label>عنوان القسم</label><input class="adm-input" data-sp="rosterTitle" value="${esc(p.rosterTitle)}" ${dis}></div>
              <div class="adm-field"><label>الوصف</label><input class="adm-input" data-sp="rosterLead" value="${esc(p.rosterLead)}" ${dis}></div>
            </div>
            <div class="sp-roster" id="spRoster"></div>
          </div>
        </div>
        <aside class="sp-preview">
          <div class="sp-preview-label">معاينة كما يراها العميل</div>
          <div id="spPreview"></div>
        </aside>
      </div>
      ${canEdit ? `
        <div class="sp-savebar">
          <span class="mem-sub" id="spState">لا توجد تغييرات</span>
          ${p.customized ? '<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="spReset">استعادة القيم الأصلية</button>' : ''}
          <button type="button" class="adm-btn adm-btn-primary" id="spSave">حفظ ونشر على الموقع</button>
        </div>` : ''}
    `;

    const platEl = document.getElementById('spPlatforms');
    const rosterEl = document.getElementById('spRoster');
    const previewEl = document.getElementById('spPreview');
    const stateEl = document.getElementById('spState');
    const markDirty = () => { dirty = true; if (stateEl) { stateEl.textContent = 'تغييرات غير محفوظة'; stateEl.classList.add('is-dirty'); } drawPreview(); };

    function drawPlatforms() {
      platEl.innerHTML = p.platforms.length
        ? p.platforms.map((x, i) => rowHtml(x, i, p.platforms.length, 'platforms')).join('')
        : '<div class="mem-note">ما أضفت أي منصة بعد. اضغط "+ إضافة منصة".</div>';
    }
    function drawRoster() {
      rosterEl.innerHTML = p.roster.length ? p.roster.map((m, i) => `
        <article class="sp-member${m.visible === false ? ' is-hidden' : ''}" data-i="${i}">
          <div class="sp-member-av">
            ${m.avatar ? `<img src="${esc(m.avatar)}" alt="">` : `<span>${esc((m.name || '؟').replace(/^م\.\s*/, '').charAt(0))}</span>`}
            ${canEdit ? `<label class="sp-av-btn" title="تغيير الصورة"><input type="file" accept="image/jpeg,image/png,image/webp" data-sp-avatar="${i}" hidden>تغيير</label>` : ''}
            ${canEdit && m.avatar ? `<button type="button" class="sp-av-btn" data-sp-av-clear="${i}">إزالة</button>` : ''}
          </div>
          <div class="sp-member-fields">
            <div class="adm-form-grid">
              <div class="adm-field"><label>الاسم</label><input class="adm-input" data-m="name" value="${esc(m.name)}" ${dis} required></div>
              <div class="adm-field"><label>المسمى (اختياري)</label><input class="adm-input" data-m="role" value="${esc(m.role)}" placeholder="مدير العمليات" ${dis}></div>
              <div class="adm-field"><label>الرقم المعروض على البطاقة</label><input class="adm-input" dir="ltr" inputmode="tel" data-m="phone" value="${esc(m.phone)}" ${dis}></div>
            </div>
            <div class="sp-sub-head"><strong>الأزرار والمنصات (${m.links.length})</strong>${canEdit ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-sp-add-link="${i}">+ إضافة</button>` : ''}</div>
            <div class="sp-links">${m.links.length ? m.links.map((x, k) => rowHtml(x, k, m.links.length, `roster.${i}`)).join('') : '<div class="mem-sub">بدون أزرار.</div>'}</div>
            <div class="sp-member-foot">
              <label class="cal-check"><input type="checkbox" data-m="visible" ${m.visible !== false ? 'checked' : ''} ${dis}> ظاهر في الموقع</label>
              <label class="cal-check"><input type="checkbox" data-m="bookingContact" ${m.bookingContact !== false ? 'checked' : ''} ${dis}> جهة تواصل للحجز</label>
              ${canEdit ? `
                <span class="sp-member-tools">
                  <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-sp-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="تقديم">↑</button>
                  <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-sp-move="1" ${i === p.roster.length - 1 ? 'disabled' : ''} aria-label="تأخير">↓</button>
                  <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-sp-remove>حذف</button>
                </span>` : ''}
            </div>
          </div>
        </article>`).join('') : '<div class="mem-note">لا يوجد أحد في قسم التواصل. أضف شخصاً واحداً على الأقل.</div>';
    }

    function drawPreview() {
      const visible = p.roster.filter((m) => m.visible !== false && m.name);
      const socials = p.platforms.filter((x) => x.visible !== false && x.value);
      previewEl.innerHTML = `
        <div class="sp-pv">
          <div class="sp-pv-title">${esc(p.rosterTitle || '')}</div>
          <div class="sp-pv-lead">${esc(p.rosterLead || '')}</div>
          ${visible.map((m) => `
            <div class="sp-pv-card">
              <span class="sp-pv-av">${m.avatar ? `<img src="${esc(m.avatar)}" alt="">` : esc((m.name || '').replace(/^م\.\s*/, '').charAt(0))}</span>
              <strong>${esc(m.name)}</strong>
              ${m.role ? `<small>${esc(m.role)}</small>` : ''}
              ${m.phone ? `<div class="sp-pv-num" dir="ltr">${esc(fmtPhone(m.phone))}</div>` : ''}
              <div class="sp-pv-links">${m.links.filter((x) => x.visible !== false && x.value).map((x) => `<span>${esc(typeLabel(x))}</span>`).join('')}</div>
            </div>`).join('') || '<div class="mem-note">لا أحد ظاهر</div>'}
          ${p.reviews?.rating ? `<div class="sp-pv-rate" dir="ltr">★ ${esc(p.reviews.rating)} · ${esc(p.reviews.count || 0)} Google Reviews</div>` : ''}
          ${p.showFooterSocial !== false && socials.length ? `<div class="sp-pv-foot">${socials.map((x) => `<span>${esc(typeLabel(x))}</span>`).join('')}</div>` : ''}
          ${p.fabWhatsapp ? `<div class="sp-pv-fab" dir="ltr">WhatsApp +${esc(digits(p.fabWhatsapp))}</div>` : ''}
        </div>`;
    }

    const setPath = (path, val) => { const [a, b] = path.split('.'); if (b) { p[a] = p[a] || {}; p[a][b] = val; } else p[a] = val; };
    const main = contentEl.querySelector('.sp-main');

    // Typing in any field: platform/link rows first, then plain profile fields, then roster fields.
    // Some browsers (older Safari) fire only "change" on a <select>, so the type is handled for both events.
    main.addEventListener('change', (e) => {
      const el = e.target;
      if (el.tagName === 'SELECT' && el.dataset.f === 'type') main.dispatchEvent(Object.assign(new Event('input', { bubbles: true }), { __sel: el }));
    });
    main.addEventListener('input', (e) => {
      const el = e.__sel || e.target;
      const row = el.closest('.sp-link');
      if (row && el.dataset.f) {
        const x = listOf(row.dataset.ref)[Number(row.dataset.k)];
        x[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
        if (el.dataset.f === 'type') {
          const t = SP_TYPE[x.type] || SP_TYPE.custom;
          const val = row.querySelector('[data-f="value"]');
          val.placeholder = t.ph;
          val.type = t.kind === 'email' ? 'email' : t.kind === 'url' ? 'url' : 'text';
        }
        row.classList.toggle('is-hidden', x.visible === false);
        markDirty();
        return;
      }
      if (el.dataset.sp) { setPath(el.dataset.sp, el.type === 'checkbox' ? el.checked : el.value); markDirty(); return; }
      const card = el.closest('[data-i]');
      if (card && el.dataset.m) {
        const m = p.roster[Number(card.dataset.i)];
        m[el.dataset.m] = el.type === 'checkbox' ? el.checked : el.value;
        card.classList.toggle('is-hidden', m.visible === false);
        markDirty();
      }
    });

    // Row buttons (move / delete) work for both the company list and every person's list.
    main.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]');
      if (act) {
        const row = act.closest('.sp-link');
        const list = listOf(row.dataset.ref);
        const k = Number(row.dataset.k);
        if (act.dataset.act === 'del') list.splice(k, 1);
        else { const j = k + (act.dataset.act === 'up' ? -1 : 1); if (j < 0 || j >= list.length) return; [list[k], list[j]] = [list[j], list[k]]; }
        drawPlatforms(); drawRoster(); markDirty();
        return;
      }
      const addLink = e.target.closest('[data-sp-add-link]');
      if (addLink) {
        const m = p.roster[Number(addLink.dataset.spAddLink)];
        m.links.push({ id: newId(), type: 'whatsapp', label: '', value: '', visible: true });
        drawRoster(); markDirty();
        rosterEl.querySelectorAll(`[data-ref="roster.${addLink.dataset.spAddLink}"]`).item(m.links.length - 1)?.querySelector('[data-f="value"]')?.focus();
        return;
      }
      const clr = e.target.closest('[data-sp-av-clear]');
      if (clr) { p.roster[Number(clr.dataset.spAvClear)].avatar = ''; drawRoster(); markDirty(); return; }
      const card = e.target.closest('[data-i]');
      if (!card) return;
      const i = Number(card.dataset.i);
      const mv = e.target.closest('[data-sp-move]');
      if (mv) {
        const j = i + Number(mv.dataset.spMove);
        [p.roster[i], p.roster[j]] = [p.roster[j], p.roster[i]];
        drawRoster(); markDirty();
        return;
      }
      if (e.target.closest('[data-sp-remove]')) {
        const ok = await window.AdmUI.confirm({ title: 'حذف من الواجهة', message: `حذف ${p.roster[i].name || 'هذا الشخص'} من قسم التواصل؟ (يتطبق بعد الحفظ)`, danger: true });
        if (!ok) return;
        p.roster.splice(i, 1);
        drawRoster(); markDirty();
      }
    });
    rosterEl.addEventListener('change', async (e) => {
      const inp = e.target.closest('[data-sp-avatar]');
      if (!inp || !inp.files?.[0]) return;
      const i = Number(inp.dataset.spAvatar);
      try {
        const dataUrl = await downscaleImage(inp.files[0]);
        const r = await api('/api/admin/site-profile/avatar', { method: 'POST', body: JSON.stringify({ dataUrl }) });
        p.roster[i].avatar = r.url;
        drawRoster(); markDirty();
      } catch (err) { showToast(err.message || 'تعذّر رفع الصورة', 'error'); }
    });
    document.getElementById('spAddPlatform')?.addEventListener('click', () => {
      p.platforms.push({ id: newId(), type: 'instagram', label: '', value: '', visible: true });
      drawPlatforms(); markDirty();
      platEl.lastElementChild?.querySelector('[data-f="value"]')?.focus();
    });
    document.getElementById('spAddMember')?.addEventListener('click', () => {
      p.roster.push({ id: newId(), name: '', role: '', phone: '', avatar: '', visible: true, bookingContact: true, links: [] });
      drawRoster(); markDirty();
      rosterEl.lastElementChild?.querySelector('[data-m="name"]')?.focus();
    });

    // Checks one value against its kind before saving; returns an error text or ''.
    // Same rules as the server: "@name", "name" and "x.com/name" become full https links for known networks.
    const SOCIAL_BASE = {
      x: 'https://x.com/', instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/@', snapchat: 'https://www.snapchat.com/add/',
      facebook: 'https://www.facebook.com/', youtube: 'https://www.youtube.com/@', linkedin: 'https://www.linkedin.com/in/',
      telegram: 'https://t.me/', threads: 'https://www.threads.net/@', pinterest: 'https://www.pinterest.com/'
    };
    function fullUrl(type, raw) {
      let s = String(raw || '').trim().replace(/\s+/g, '');
      if (!s) return '';
      if (/^http:\/\//i.test(s)) s = `https://${s.slice(7)}`;
      if (/^https:\/\//i.test(s)) return s;
      if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[\/?#].*)?$/i.test(s)) return `https://${s}`;
      const handle = s.replace(/^@+/, '');
      return SOCIAL_BASE[type] && /^[\w.\-]{1,60}$/.test(handle) ? SOCIAL_BASE[type] + handle : s;
    }
    function badValue(x) {
      if ((SP_TYPE[x.type] || SP_TYPE.custom).kind === 'url') x.value = fullUrl(x.type, x.value);
      const v = String(x.value || '').trim();
      if (!v) return '';
      const kind = (SP_TYPE[x.type] || SP_TYPE.custom).kind;
      if (kind === 'url' && !/^https:\/\/[^\s"'<>]+$/i.test(v)) return `رابط "${typeLabel(x)}" لازم يبدأ بـ https://`;
      if (kind === 'email' && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v)) return `بريد "${typeLabel(x)}" غير صالح`;
      if (kind === 'number' && digits(v).length < 6) return `رقم "${typeLabel(x)}" قصير جداً`;
      return '';
    }
    document.getElementById('spSave')?.addEventListener('click', async () => {
      if (p.roster.some((m) => !String(m.name || '').trim())) { showToast('في شخص بدون اسم في قسم التواصل', 'error'); return; }
      // Rows left empty are dropped instead of blocking the save.
      p.platforms = p.platforms.filter((x) => String(x.value || '').trim());
      p.roster.forEach((m) => { m.links = m.links.filter((x) => String(x.value || '').trim()); });
      const err = [...p.platforms, ...p.roster.flatMap((m) => m.links)].map(badValue).find(Boolean)
        || (p.mapsUrl && !/^https:\/\//i.test(p.mapsUrl.trim()) ? 'رابط الخرائط لازم يبدأ بـ https://' : '');
      if (err) { drawPlatforms(); drawRoster(); showToast(err, 'error'); return; }
      const r = await api('/api/admin/site-profile', { method: 'PUT', body: JSON.stringify(p) });
      dirty = false;
      showToast('تم الحفظ — التغييرات ظاهرة في الموقع الآن');
      if (r.profile) renderSiteProfile();
    });
    document.getElementById('spReset')?.addEventListener('click', async () => {
      const ok = await window.AdmUI.confirm({ title: 'استعادة القيم الأصلية', message: 'ترجع الحسابات وفريق التواصل لما كان مكتوب في الموقع أصلاً. الصور المرفوعة تبقى محفوظة لكن ما تُستخدم.', danger: true });
      if (!ok) return;
      await api('/api/admin/site-profile', { method: 'DELETE' });
      showToast('رجعت القيم الأصلية', 'warning');
      renderSiteProfile();
    });

    drawPlatforms();
    drawRoster();
    drawPreview();
  }

  // ===== Tasks calendar: bookings (by pickup date) + internal team tasks, one month at a time =====
  // Local dates throughout: toISOString() would shift Cairo's "today" to yesterday before 2–3 am.
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const CAL_WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
  const TEAM_TASK_KINDS = {
    task: { label: 'مهمة', color: '#38bdf8' },
    maintenance: { label: 'صيانة سيارة', color: '#f59e0b' },
    meeting: { label: 'اجتماع', color: '#a78bfa' },
    reminder: { label: 'تذكير', color: '#34d399' }
  };
  const DRIVER_STATUS_LABELS = { assigned: 'تم الإسناد', en_route: 'في الطريق', arrived: 'وصل للموقع', in_progress: 'جارية', completed: 'مكتملة' };
  const calState = { month: null, selected: '', showBookings: true, showTeam: true, driver: 'all' };

  async function renderCalendar() {
    const today = ymd(new Date());
    if (!calState.month) { const n = new Date(); calState.month = new Date(n.getFullYear(), n.getMonth(), 1); }
    if (!calState.selected) calState.selected = today;
    const [sData, tData, dData, uData] = await Promise.all([
      api('/api/admin/schedules').catch(() => ({ tasks: [] })),
      api('/api/admin/team-tasks').catch(() => ({ tasks: [], canManage: false })),
      api('/api/admin/drivers').catch(() => ({ drivers: [] })),
      hasPerm('users.view') ? api('/api/admin/users').catch(() => ({ users: [] })) : Promise.resolve({ users: [] })
    ]);
    const bookings = (sData.tasks || []).filter((t) => t.status !== 'cancelled');
    let teamTasks = tData.tasks || [];
    const canManage = Boolean(tData.canManage);
    const drivers = dData.drivers || [];
    const staff = (uData.users || []).filter((u) => u.active);
    if (!staff.some((u) => u.id === state.user.id)) staff.unshift({ id: state.user.id, name: state.user.name });

    contentEl.innerHTML = `
      <div class="cal-shell">
        <div class="adm-panel cal-head">
          <div class="cal-nav">
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm cal-arrow" data-cal-step="-1" aria-label="الشهر السابق"><svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"></polyline></svg></button>
            <h2 id="calTitle"></h2>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm cal-arrow" data-cal-step="1" aria-label="الشهر التالي"><svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"></polyline></svg></button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="calToday">اليوم</button>
          </div>
          <div class="adm-toolbar">
            <label class="cal-check"><input type="checkbox" id="calShowBookings" ${calState.showBookings ? 'checked' : ''}><span class="cal-dot is-booking"></span>رحلات العملاء</label>
            <label class="cal-check"><input type="checkbox" id="calShowTeam" ${calState.showTeam ? 'checked' : ''}><span class="cal-dot is-team"></span>مهام الفريق</label>
            <select id="calDriver" class="adm-select" style="width:170px;">
              <option value="all">كل السائقين</option>
              <option value="unassigned" ${calState.driver === 'unassigned' ? 'selected' : ''}>رحلات بدون سائق</option>
              ${drivers.map((d) => `<option value="${esc(d.id)}" ${calState.driver === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
            </select>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="calNewTask">+ مهمة للفريق</button>' : ''}
          </div>
        </div>
        <div class="cal-body">
          <div class="adm-panel cal-month">
            <div class="cal-weekdays">${CAL_WEEKDAYS.map((w) => `<div>${w}</div>`).join('')}</div>
            <div class="cal-grid" id="calGrid" role="grid"></div>
          </div>
          <aside class="adm-panel cal-agenda" id="calAgenda" aria-live="polite"></aside>
        </div>
        <div class="adm-panel cal-tray" id="calTray"></div>
      </div>
    `;

    const gridEl = document.getElementById('calGrid');
    const agendaEl = document.getElementById('calAgenda');
    const trayEl = document.getElementById('calTray');

    const bookingDrivers = (b) => [b.driverId, ...(b.extraDrivers || []).map((x) => x.id)].filter(Boolean);
    function visibleBookings() {
      if (!calState.showBookings) return [];
      return bookings.filter((b) => {
        if (calState.driver === 'unassigned') return !bookingDrivers(b).length;
        if (calState.driver !== 'all') return bookingDrivers(b).includes(calState.driver);
        return true;
      });
    }
    function visibleTeam() {
      if (!calState.showTeam) return [];
      if (calState.driver !== 'all' && calState.driver !== 'unassigned') return teamTasks.filter((t) => t.assigneeId === calState.driver);
      return teamTasks;
    }
    function itemsOn(day) {
      const b = visibleBookings().filter((x) => x.pickupDate === day).map((x) => ({ type: 'booking', time: x.pickupTime || '', data: x }));
      const t = visibleTeam().filter((x) => x.dueDate === day).map((x) => ({ type: 'team', time: x.dueTime || '', data: x }));
      return [...b, ...t].sort((a, c) => (a.time || '99').localeCompare(c.time || '99'));
    }
    function chip(it) {
      if (it.type === 'booking') {
        const b = it.data;
        const done = b.driverStatus === 'completed' || b.status === 'completed';
        const noDriver = !bookingDrivers(b).length;
        return `<button type="button" class="cal-chip is-booking${done ? ' is-done' : ''}${noDriver ? ' is-warn' : ''}" data-cal-booking="${esc(b.id)}" title="${esc(`${b.customerName} — ${b.carName || ''}${noDriver ? ' (بدون سائق)' : ''}`)}">
          ${it.time ? `<b dir="ltr">${esc(it.time)}</b>` : ''}<span>${esc(b.customerName)}</span></button>`;
      }
      const t = it.data;
      const k = TEAM_TASK_KINDS[t.kind] || TEAM_TASK_KINDS.task;
      return `<button type="button" class="cal-chip is-team${t.done ? ' is-done' : ''}" style="--k:${k.color}" data-cal-team="${esc(t.id)}" title="${esc(`${k.label}: ${t.title}`)}">
        ${it.time ? `<b dir="ltr">${esc(it.time)}</b>` : ''}<span>${esc(t.title)}</span></button>`;
    }

    function drawGrid() {
      const m = calState.month;
      document.getElementById('calTitle').textContent = m.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
      // Saturday-first: JS getDay() is 0 = Sunday … 6 = Saturday.
      const lead = (m.getDay() + 1) % 7;
      const start = new Date(m.getFullYear(), m.getMonth(), 1 - lead);
      const cells = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        if (i >= 35 && d.getMonth() !== m.getMonth()) break;
        const key = ymd(d);
        const items = itemsOn(key);
        const out = d.getMonth() !== m.getMonth();
        const unassigned = items.filter((x) => x.type === 'booking' && !bookingDrivers(x.data).length && x.data.driverStatus !== 'completed').length;
        cells.push(`
          <div class="cal-cell${out ? ' is-out' : ''}${key === today ? ' is-today' : ''}${key === calState.selected ? ' is-selected' : ''}" role="gridcell" tabindex="0" data-cal-day="${key}" aria-label="${esc(d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }))} — ${items.length} عنصر">
            <div class="cal-cell-top">
              <span class="cal-num">${d.getDate()}</span>
              ${unassigned ? `<span class="cal-flag" title="رحلات بدون سائق">${unassigned}</span>` : ''}
            </div>
            <div class="cal-chips">${items.slice(0, 3).map(chip).join('')}${items.length > 3 ? `<span class="cal-more">+${items.length - 3} أخرى</span>` : ''}</div>
          </div>`);
      }
      gridEl.innerHTML = cells.join('');
    }

    function drawAgenda() {
      const day = calState.selected;
      const d = new Date(`${day}T12:00:00`);
      const items = itemsOn(day);
      agendaEl.innerHTML = `
        <div class="cal-agenda-head">
          <div>
            <strong>${esc(d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }))}</strong>
            <small>${items.length ? `${items.length} عنصر` : 'لا يوجد شيء في هذا اليوم'}${day === today ? ' · اليوم' : ''}</small>
          </div>
          ${canManage ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-cal-add="${day}">+ مهمة</button>` : ''}
        </div>
        <div class="cal-agenda-list">
          ${items.length ? items.map((it) => {
            if (it.type === 'booking') {
              const b = it.data;
              const noDriver = !bookingDrivers(b).length;
              return `
                <article class="cal-item is-booking">
                  <div class="cal-item-time" dir="ltr">${esc(it.time || '—')}</div>
                  <div class="cal-item-main">
                    <strong>${esc(b.customerName)}</strong>
                    <div class="cal-item-meta">${esc(b.carName || 'سيارة غير محددة')}${b.pickupLocation ? ` · ${esc(b.pickupLocation)}` : ''}</div>
                    <div class="cal-item-meta">${noDriver ? '<span class="cal-warn">بدون سائق</span>' : `السائق: ${esc(b.driverName || '—')}`} · ${esc(DRIVER_STATUS_LABELS[b.driverStatus] || '')}</div>
                    <div class="cal-item-actions">
                      <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-cal-booking="${esc(b.id)}">فتح الحجز</button>
                      ${b.customerPhone ? `<a class="adm-btn adm-btn-ghost adm-btn-sm" href="https://wa.me/${esc(String(b.customerPhone).replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب</a>` : ''}
                    </div>
                  </div>
                </article>`;
            }
            const t = it.data;
            const k = TEAM_TASK_KINDS[t.kind] || TEAM_TASK_KINDS.task;
            const mine = t.assigneeId === state.user.id;
            return `
              <article class="cal-item is-team${t.done ? ' is-done' : ''}" style="--k:${k.color}">
                <div class="cal-item-time" dir="ltr">${esc(it.time || '—')}</div>
                <div class="cal-item-main">
                  <strong>${esc(t.title)}</strong>
                  <div class="cal-item-meta"><span class="cal-kind">${esc(k.label)}</span>${t.assigneeName ? ` · ${esc(t.assigneeName)}` : ' · بدون مسؤول'}</div>
                  ${t.notes ? `<div class="cal-item-notes">${esc(t.notes)}</div>` : ''}
                  <div class="cal-item-actions">
                    ${canManage || mine ? `<button type="button" class="adm-btn ${t.done ? 'adm-btn-ghost' : 'adm-btn-primary'} adm-btn-sm" data-cal-done="${esc(t.id)}">${t.done ? 'إعادة فتح' : 'تم الإنجاز'}</button>` : ''}
                    ${canManage ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-cal-team="${esc(t.id)}">تعديل</button>` : ''}
                  </div>
                </div>
              </article>`;
          }).join('') : `<div class="cal-empty">${canManage ? 'اليوم فاضي. أضف مهمة للفريق أو اختر يوماً آخر.' : 'اختر يوماً آخر من التقويم.'}</div>`}
        </div>`;
    }

    function drawTray() {
      const loose = [
        ...visibleBookings().filter((b) => !b.pickupDate && b.driverStatus !== 'completed' && b.status !== 'completed').map((x) => ({ type: 'booking', time: '', data: x })),
        ...visibleTeam().filter((t) => !t.dueDate && !t.done).map((x) => ({ type: 'team', time: '', data: x }))
      ];
      trayEl.hidden = !loose.length;
      trayEl.innerHTML = loose.length ? `
        <div class="adm-panel-head"><h2>بدون تاريخ (${loose.length})</h2><small style="color:var(--muted);">رحلات ومهام لم يُحدد لها يوم بعد</small></div>
        <div class="cal-chips is-tray">${loose.map(chip).join('')}</div>` : '';
    }

    function drawAll() { drawGrid(); drawAgenda(); drawTray(); }

    function openTeamTaskModal(task = null, presetDate = '') {
      const isEdit = Boolean(task);
      const t = task || { title: '', kind: 'task', dueDate: presetDate || calState.selected, dueTime: '', assigneeId: '', notes: '', done: false };
      openModal(isEdit ? 'تعديل مهمة الفريق' : 'مهمة جديدة للفريق', `
        <form id="teamTaskForm">
          <div class="adm-field"><label>عنوان المهمة</label><input id="ttTitle" class="adm-input" maxlength="140" required value="${esc(t.title)}" placeholder="مثال: صيانة دورية للمرسيدس S500"></div>
          <div class="adm-form-grid">
            <div class="adm-field"><label>النوع</label><select id="ttKind" class="adm-select">${Object.entries(TEAM_TASK_KINDS).map(([k, v]) => `<option value="${k}" ${t.kind === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></div>
            <div class="adm-field"><label>المسؤول</label><select id="ttAssignee" class="adm-select"><option value="">بدون مسؤول</option>${staff.map((u) => `<option value="${esc(u.id)}" ${t.assigneeId === u.id ? 'selected' : ''}>${esc(u.name)}${u.role === 'driver' ? ' (سائق)' : ''}</option>`).join('')}</select></div>
            <div class="adm-field"><label>التاريخ</label><input id="ttDate" type="date" class="adm-input" value="${esc(t.dueDate)}"></div>
            <div class="adm-field"><label>الوقت (اختياري)</label><input id="ttTime" type="time" class="adm-input" value="${esc(t.dueTime)}"></div>
          </div>
          <div class="adm-field"><label>ملاحظات</label><textarea id="ttNotes" class="adm-textarea" rows="3" maxlength="1000">${esc(t.notes)}</textarea></div>
          ${isEdit ? `<label class="cal-check" style="margin-bottom:14px;"><input type="checkbox" id="ttDone" ${t.done ? 'checked' : ''}> تم إنجاز المهمة</label>` : ''}
          <div style="display:flex;gap:8px;">
            <button type="submit" class="adm-btn adm-btn-primary" style="flex:1;">${isEdit ? 'حفظ المهمة' : 'إضافة إلى التقويم'}</button>
            ${isEdit ? '<button type="button" class="adm-btn adm-btn-danger" id="ttDelete">حذف</button>' : ''}
          </div>
        </form>
      `);
      document.getElementById('teamTaskForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          title: document.getElementById('ttTitle').value,
          kind: document.getElementById('ttKind').value,
          assigneeId: document.getElementById('ttAssignee').value,
          dueDate: document.getElementById('ttDate').value,
          dueTime: document.getElementById('ttTime').value,
          notes: document.getElementById('ttNotes').value
        };
        if (isEdit) payload.done = document.getElementById('ttDone').checked;
        const r = await api(isEdit ? `/api/admin/team-tasks/${encodeURIComponent(t.id)}` : '/api/admin/team-tasks', { method: isEdit ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
        teamTasks = isEdit ? teamTasks.map((x) => (x.id === t.id ? r.task : x)) : [...teamTasks, r.task];
        if (r.task.dueDate) {
          calState.selected = r.task.dueDate;
          const due = new Date(`${r.task.dueDate}T12:00:00`);
          calState.month = new Date(due.getFullYear(), due.getMonth(), 1);
        }
        closeModal();
        showToast(isEdit ? 'تم حفظ المهمة' : 'أُضيفت المهمة إلى التقويم');
        drawAll();
      });
      document.getElementById('ttDelete')?.addEventListener('click', async () => {
        const ok = await window.AdmUI.confirm({ title: 'حذف المهمة', message: `حذف "${t.title}" من التقويم؟`, danger: true });
        if (!ok) return;
        await api(`/api/admin/team-tasks/${encodeURIComponent(t.id)}`, { method: 'DELETE' });
        teamTasks = teamTasks.filter((x) => x.id !== t.id);
        closeModal();
        showToast('تم حذف المهمة', 'warning');
        drawAll();
      });
    }

    contentEl.querySelector('.cal-shell').addEventListener('click', async (e) => {
      const step = e.target.closest('[data-cal-step]');
      if (step) {
        const m = calState.month;
        calState.month = new Date(m.getFullYear(), m.getMonth() + Number(step.dataset.calStep), 1);
        drawGrid();
        return;
      }
      const bk = e.target.closest('[data-cal-booking]');
      if (bk) { e.stopPropagation(); openNotificationTarget({ linkTab: 'bookings', refId: bk.dataset.calBooking }); return; }
      const tm = e.target.closest('[data-cal-team]');
      if (tm) {
        e.stopPropagation();
        const t = teamTasks.find((x) => x.id === tm.dataset.calTeam);
        if (!t) return;
        if (canManage) openTeamTaskModal(t);
        else { calState.selected = t.dueDate || calState.selected; drawAll(); }
        return;
      }
      const dn = e.target.closest('[data-cal-done]');
      if (dn) {
        const t = teamTasks.find((x) => x.id === dn.dataset.calDone);
        if (!t) return;
        const r = await api(`/api/admin/team-tasks/${encodeURIComponent(t.id)}`, { method: 'PATCH', body: JSON.stringify({ done: !t.done }) });
        teamTasks = teamTasks.map((x) => (x.id === t.id ? r.task : x));
        drawAll();
        return;
      }
      const add = e.target.closest('[data-cal-add]');
      if (add) { openTeamTaskModal(null, add.dataset.calAdd); return; }
      const cell = e.target.closest('[data-cal-day]');
      if (cell) {
        calState.selected = cell.dataset.calDay;
        if (cell.classList.contains('is-out')) {
          const d = new Date(`${calState.selected}T12:00:00`);
          calState.month = new Date(d.getFullYear(), d.getMonth(), 1);
        }
        drawGrid();
        drawAgenda();
        if (window.matchMedia('(max-width: 1100px)').matches) agendaEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    gridEl.addEventListener('keydown', (e) => {
      const cell = e.target.closest('[data-cal-day]');
      if (!cell) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cell.click(); return; }
      const delta = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
      if (!delta) return;
      e.preventDefault();
      const d = new Date(`${cell.dataset.calDay}T12:00:00`);
      d.setDate(d.getDate() + delta);
      calState.selected = ymd(d);
      if (d.getMonth() !== calState.month.getMonth() || d.getFullYear() !== calState.month.getFullYear()) calState.month = new Date(d.getFullYear(), d.getMonth(), 1);
      drawGrid();
      drawAgenda();
      gridEl.querySelector(`[data-cal-day="${calState.selected}"]`)?.focus();
    });
    document.getElementById('calToday').addEventListener('click', () => {
      const n = new Date();
      calState.month = new Date(n.getFullYear(), n.getMonth(), 1);
      calState.selected = today;
      drawAll();
    });
    document.getElementById('calShowBookings').addEventListener('change', (e) => { calState.showBookings = e.target.checked; drawAll(); });
    document.getElementById('calShowTeam').addEventListener('change', (e) => { calState.showTeam = e.target.checked; drawAll(); });
    document.getElementById('calDriver').addEventListener('change', (e) => { calState.driver = e.target.value; drawAll(); });
    document.getElementById('calNewTask')?.addEventListener('click', () => openTeamTaskModal(null));
    drawAll();
  }

  // ===== Navigation: sidebar sections → in-page sub-tabs =====
  // Every sub-tab key is a hash route (#bookings, #refunds …) so old links keep working.
  const TAB_HANDLERS = {
    overview: { title: 'نظرة اليوم', fn: renderOverview, perm: 'analytics.view' },
    bookings: { title: 'الحجوزات', fn: renderBookings, perm: 'bookings.view' },
    refunds: { title: 'طلبات الاسترجاع', fn: renderRefunds, perm: 'bookings.view' },
    calendar: { title: 'تقويم المهام', fn: renderCalendar, perm: 'schedules.view' },
    schedules: { title: 'جدول التشغيل', fn: renderSchedules, perm: 'schedules.view' },
    flights: { title: 'رحلات الوصول', fn: renderFlights, perm: 'flights.view' },
    customers: { title: 'العملاء', fn: renderCustomers, perm: 'users.view' },
    wallet: { title: 'محافظ العملاء', fn: () => { couponsView = 'wallet'; return renderCoupons(); }, perm: 'bookings.view' },
    support: { title: 'محادثات الدعم', fn: renderSupportChats, perm: 'support.view' },
    inbox: { title: 'البريد', fn: () => { inboxView = 'mail'; return renderInbox(); }, perm: 'bookings.view' },
    advisor_chats: { title: 'محادثات المستشار الذكي', fn: renderAdvisorChats, perm: 'analytics.view' },
    forms: { title: 'روابط الحجز', fn: renderForms, perm: 'bookings.view' },
    coupons: { title: 'الكوبونات', fn: () => { couponsView = 'coupons'; return renderCoupons(); }, perm: 'bookings.view' },
    analytics: { title: 'إحصائيات الزوار', fn: renderAnalytics, perm: 'analytics.view' },
    campaigns: { title: 'حملات البريد', fn: () => { inboxView = 'campaigns'; return renderInbox(); }, perm: 'bookings.manage' },
    fleet: { title: 'السيارات', fn: renderFleet, perm: 'fleet.view' },
    fleet_prices: { title: 'أسعار التأجير', fn: () => { settingsView = 'fleet_prices'; return renderSettings(); }, perm: 'settings.view' },
    pricing: { title: 'تسعير المطار والرسوم', fn: () => { settingsView = 'pricing'; return renderSettings(); }, perm: 'settings.view' },
    locations: { title: 'المواقع والخريطة', fn: renderLocations, perm: 'map.view' },
    users: { title: 'أعضاء الإدارة', fn: () => { usersView = 'admins'; return renderUsers(); }, perm: 'users.view' },
    drivers: { title: 'السائقون وسياراتهم', fn: () => { usersView = 'drivers'; return renderUsers(); }, perm: 'users.view' },
    roles: { title: 'الرتب والصلاحيات', fn: () => { usersView = 'roles'; return renderUsers(); }, perm: 'users.view' },
    settings: { title: 'إعدادات عامة', fn: () => { settingsView = 'general'; return renderSettings(); }, perm: 'settings.view' },
    site_profile: { title: 'التواصل وفريق الواجهة', fn: renderSiteProfile, perm: 'settings.view' },
    settings_pages: { title: 'الصفحات والقائمة', fn: () => { settingsView = 'pages'; return renderSettings(); }, perm: 'settings.view' },
    mail_templates: { title: 'البريد والقوالب', fn: () => { inboxView = 'templates'; return renderInbox(); }, perm: 'settings.view' },
    settings_security: { title: 'بوابة دخول الإدارة', fn: () => { settingsView = 'security'; return renderSettings(); }, perm: 'settings.view' },
    audit: { title: 'سجل التدقيق', fn: renderAudit, perm: 'audit.view' },
    tools: { title: 'التصدير والتقارير', fn: renderTools, perm: 'analytics.view' }
  };

  const NAV_ICON = {
    home: '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect>',
    bookings: '<path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>',
    ops: '<rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>',
    customers: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>',
    comms: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>',
    forms: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>',
    offers: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line>',
    marketing: '<line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line>',
    fleet: '<path d="M5 17h14v-5l-2-5H7L5 12v5z"></path><circle cx="7.5" cy="17.5" r="1.5"></circle><circle cx="16.5" cy="17.5" r="1.5"></circle>',
    pricing: '<line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>',
    team: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
    system: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>'
  };

  // Ordered by how often the team reaches for them: daily work first, configuration last.
  const NAV_SECTIONS = [
    { id: 'home', group: 'اليوم', label: 'الرئيسية', subs: [['overview', 'نظرة اليوم']] },
    { id: 'bookings', group: 'التشغيل', label: 'الحجوزات', subs: [['bookings', 'كل الحجوزات'], ['refunds', 'طلبات الاسترجاع']] },
    { id: 'ops', group: 'التشغيل', label: 'جدول التشغيل', subs: [['calendar', 'التقويم'], ['schedules', 'المهام والسائقين'], ['flights', 'رحلات الوصول']] },
    { id: 'customers', group: 'العملاء', label: 'العملاء', subs: [['customers', 'قائمة العملاء'], ['wallet', 'المحافظ والرصيد']] },
    { id: 'comms', group: 'العملاء', label: 'صندوق التواصل', subs: [['support', 'محادثات الدعم'], ['inbox', 'البريد'], ['advisor_chats', 'المستشار الذكي']] },
    { id: 'forms', group: 'المبيعات', label: 'روابط الحجز', subs: [['forms', 'روابط الحجز']] },
    { id: 'offers', group: 'المبيعات', label: 'العروض', subs: [['coupons', 'الكوبونات']] },
    { id: 'marketing', group: 'المبيعات', label: 'التسويق', subs: [['analytics', 'إحصائيات الزوار'], ['campaigns', 'حملات البريد']] },
    { id: 'fleet', group: 'الأسطول والأسعار', label: 'السيارات', subs: [['fleet', 'السيارات'], ['fleet_prices', 'أسعار التأجير']] },
    { id: 'pricing', group: 'الأسطول والأسعار', label: 'الأسعار والمواقع', subs: [['pricing', 'تسعير المطار والرسوم'], ['locations', 'المواقع والخريطة']] },
    { id: 'team', group: 'الفريق والنظام', label: 'الفريق', subs: [['users', 'الأعضاء'], ['drivers', 'السائقون وسياراتهم'], ['roles', 'الرتب والصلاحيات']] },
    { id: 'system', group: 'الفريق والنظام', label: 'إعدادات الموقع', subs: [['settings', 'عام'], ['site_profile', 'التواصل وفريق الواجهة'], ['settings_pages', 'الصفحات والقائمة'], ['mail_templates', 'البريد والقوالب'], ['settings_security', 'بوابة الدخول'], ['audit', 'سجل التدقيق'], ['tools', 'التصدير']] }
  ];
  // Retired routes that still arrive from bookmarks or old notifications.
  const TAB_ALIASES = { notifications_cfg: 'users', team: 'users' };
  const FOLDABLE_GROUP = 'الفريق والنظام';
  const TAB_SECTION = {};
  NAV_SECTIONS.forEach((sec) => sec.subs.forEach(([t]) => { TAB_SECTION[t] = sec; }));

  const navEl = document.getElementById('admNav');
  const subtabsEl = document.getElementById('admSubtabs');
  const SUB_MEM_KEY = 'ee-admin-last-sub';
  const FOLD_KEY = 'ee-admin-nav-folded';

  function tabAllowed(tab) {
    const h = TAB_HANDLERS[tab];
    if (!h || !state.user) return false;
    if (h.devOnly) return state.user.role === 'developer';
    return !h.perm || hasPerm(h.perm);
  }
  function sectionSubs(sec) { return sec.subs.filter(([t]) => tabAllowed(t)); }
  function readSubMemory() { try { return JSON.parse(sessionStorage.getItem(SUB_MEM_KEY) || '{}') || {}; } catch { return {}; } }
  function sectionTarget(sec) {
    const subs = sectionSubs(sec);
    const mem = readSubMemory()[sec.id];
    return subs.some(([t]) => t === mem) ? mem : subs[0]?.[0];
  }

  const foldKey = () => `${FOLD_KEY}:${state.user?.id || 'anon'}`;
  function readFolds() {
    try {
      const raw = localStorage.getItem(foldKey());
      if (raw) return JSON.parse(raw) || {};
    } catch {}
    // First visit of this member: everything open, except the long "team & system" group as before.
    return { [FOLDABLE_GROUP]: true };
  }

  function buildNav() {
    if (!navEl) return;
    navEl.innerHTML = '';
    let groupEl = null;
    let groupName = null;
    NAV_SECTIONS.forEach((sec) => {
      const subs = sectionSubs(sec);
      if (!subs.length) return;
      if (sec.group !== groupName) {
        groupName = sec.group;
        groupEl = document.createElement('div');
        groupEl.className = 'adm-nav-group';
        groupEl.dataset.group = groupName;
        // Every group folds; the choice is remembered per member (the current page's group is always re-opened by syncNav).
        const head = document.createElement('button');
        head.type = 'button';
        head.className = 'adm-nav-group-label adm-nav-group-toggle';
        head.innerHTML = `<span>${esc(groupName)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
        const gName = groupName;
        const gEl = groupEl;
        const folded = Boolean(readFolds()[gName]);
        gEl.classList.toggle('is-folded', folded);
        head.setAttribute('aria-expanded', String(!folded));
        head.addEventListener('click', () => {
          const now = !gEl.classList.contains('is-folded');
          gEl.classList.toggle('is-folded', now);
          head.setAttribute('aria-expanded', String(!now));
          const m = readFolds();
          m[gName] = now;
          try { localStorage.setItem(foldKey(), JSON.stringify(m)); } catch {}
        });
        groupEl.appendChild(head);
        navEl.appendChild(groupEl);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'adm-nav-btn';
      btn.dataset.section = sec.id;
      btn.dataset.tab = subs[0][0];
      btn.title = sec.label;
      btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${NAV_ICON[sec.id] || ''}</svg><span class="adm-nav-lbl">${esc(sec.label)}</span>`;
      btn.addEventListener('click', () => switchTab(sectionTarget(sec)));
      groupEl.appendChild(btn);
    });
  }

  function syncNav(tab) {
    const sec = TAB_SECTION[tab];
    navEl?.querySelectorAll('.adm-nav-btn').forEach((b) => {
      const on = Boolean(sec) && b.dataset.section === sec.id;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      if (on) {
        const g = b.closest('.adm-nav-group.is-folded');
        if (g) { g.classList.remove('is-folded'); g.querySelector('.adm-nav-group-toggle')?.setAttribute('aria-expanded', 'true'); }
      }
    });
    if (!subtabsEl) return;
    const subs = sec ? sectionSubs(sec) : [];
    if (subs.length < 2) { subtabsEl.hidden = true; subtabsEl.innerHTML = ''; return; }
    const mem = readSubMemory();
    mem[sec.id] = tab;
    try { sessionStorage.setItem(SUB_MEM_KEY, JSON.stringify(mem)); } catch {}
    subtabsEl.hidden = false;
    subtabsEl.setAttribute('aria-label', sec.label);
    subtabsEl.innerHTML = subs.map(([t, label]) => `
      <button type="button" class="adm-subtab${t === tab ? ' active' : ''}" role="tab" aria-selected="${t === tab}" data-subtab="${esc(t)}">${esc(label)}</button>
    `).join('');
    subtabsEl.querySelector('.adm-subtab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  subtabsEl?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-subtab]');
    if (b && b.dataset.subtab !== state.activeTab) switchTab(b.dataset.subtab);
  });
  subtabsEl?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const btns = [...subtabsEl.querySelectorAll('[data-subtab]')];
    const i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    // RTL: ArrowLeft moves forward.
    const next = btns[(i + (e.key === 'ArrowLeft' ? 1 : -1) + btns.length) % btns.length];
    next.focus();
    next.click();
  });

  function isTabAvailable(tab) {
    return Boolean(tab && TAB_HANDLERS[tab] && tabAllowed(tab));
  }

  const SKELETON_HTML = `
    <div class="adm-skeleton" aria-busy="true" aria-label="جارٍ التحميل">
      <div class="adm-skel-row">${'<div class="adm-skel adm-skel-kpi"></div>'.repeat(4)}</div>
      <div class="adm-skel adm-skel-panel"></div>
      <div class="adm-skel adm-skel-panel adm-skel-short"></div>
    </div>`;

  let tabSeq = 0;
  async function switchTab(tab, opts = {}) {
    if (admLeafletMap) {
      admLeafletMap.remove();
      admLeafletMap = null;
    }
    tab = TAB_ALIASES[tab] || tab;
    if (!isTabAvailable(tab)) tab = isTabAvailable('overview') ? 'overview' : (Object.keys(TAB_HANDLERS).find(isTabAvailable) || 'overview');
    const seq = ++tabSeq;
    state.activeTab = tab;
    sidebarEl.classList.remove('open');
    document.body.classList.remove('adm-menu-open');
    syncNav(tab);
    if (!opts.fromHistory && location.hash.slice(1) !== tab) {
      try { history[opts.replace ? 'replaceState' : 'pushState'](null, '', `#${tab}`); } catch {}
    }
    const handler = TAB_HANDLERS[tab];
    titleEl.textContent = handler.title;
    document.title = `${handler.title} · Eighty Eight`;
    contentEl.innerHTML = SKELETON_HTML;
    if (!opts.keepScroll) window.scrollTo({ top: 0 });
    try {
      await handler.fn();
      if (seq !== tabSeq) return;
      window.AdmUI?.enhanceControls(contentEl);
    } catch (err) {
      if (seq !== tabSeq) return;
      contentEl.innerHTML = `
        <div class="adm-panel adm-error-panel">
          <strong>تعذّر تحميل هذا القسم</strong>
          <span>${esc(err.message)}</span>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-retry-tab>إعادة المحاولة</button>
        </div>`;
      contentEl.querySelector('[data-retry-tab]')?.addEventListener('click', () => switchTab(tab, { replace: true }));
    }
    document.dispatchEvent(new CustomEvent('ee:tab', { detail: { tab } }));
  }

  window.addEventListener('popstate', () => {
    const tab = location.hash.slice(1);
    if (isTabAvailable(tab) && tab !== state.activeTab) switchTab(tab, { fromHistory: true });
  });

  document.getElementById('admQuickRefresh')?.addEventListener('click', () => {
    switchTab(state.activeTab || 'overview');
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    window.location.replace('/account?next=/admin');
  });

  // ===== Web Push (this device): enable / status / test, with the iPhone home-screen guide =====
  function initPush() {
    const strip = document.getElementById('admPushStrip');
    if (!strip) return;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    const supported = window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    let devices = [];
    let current = null; // this browser's PushSubscription, if any
    let busy = false;

    const b64ToBytes = (s) => {
      const pad = '='.repeat((4 - (s.length % 4)) % 4);
      const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
      return Uint8Array.from(raw, (c) => c.charCodeAt(0));
    };
    const tailOf = (sub) => String(sub?.endpoint || '').slice(-24);
    const mine = () => (current ? devices.find((d) => d.tail === tailOf(current)) : null);

    async function refresh() {
      try { devices = (await api('/api/admin/push/config')).devices || []; } catch { devices = []; }
      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        current = reg ? await reg.pushManager.getSubscription() : null;
      } catch { current = null; }
      // Subscribed in the browser but the server lost it (e.g. removed as dead): register it again silently.
      if (current && Notification.permission === 'granted' && !mine()) {
        try { await api('/api/admin/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: current.toJSON() }) }); devices = (await api('/api/admin/push/config')).devices || []; } catch {}
      }
      draw();
    }

    function draw() {
      strip.hidden = false;
      let html;
      if (isIos && !standalone) {
        html = `
          <div class="adm-push-row"><strong>إشعارات على الآيفون</strong></div>
          <ol class="adm-push-guide">
            <li>افتح هذي الصفحة في <b>Safari</b> (مو من داخل تطبيق ثاني).</li>
            <li>اضغط زر المشاركة <span aria-hidden="true">⬆︎</span> ثم <b>«إضافة إلى الشاشة الرئيسية»</b>.</li>
            <li>افتح لوحة الإدارة من <b>أيقونة 88 على الشاشة الرئيسية</b> (مو من Safari)، وبيطلع لك زر التفعيل هنا.</li>
          </ol>
          <small>يحتاج iOS 16.4 أو أحدث.</small>`;
      } else if (!window.isSecureContext) {
        html = '<div class="adm-push-row"><strong>الإشعارات تحتاج اتصال آمن (HTTPS).</strong></div><small>افتح اللوحة من الرابط الرسمي للموقع.</small>';
      } else if (!supported) {
        html = '<div class="adm-push-row"><strong>هذا المتصفح لا يدعم الإشعارات.</strong></div><small>جرّب Chrome أو Edge أو Firefox، أو Safari على iOS 16.4+ من الشاشة الرئيسية.</small>';
      } else if (Notification.permission === 'denied') {
        html = '<div class="adm-push-row"><strong>الإشعارات محظورة لهذا الموقع.</strong></div><small>فعّلها من إعدادات المتصفح (أو إعدادات الجهاز ← الإشعارات ← هذا التطبيق) ثم حدّث الصفحة.</small>';
      } else if (current && mine()) {
        const others = devices.filter((d) => d.id !== mine().id).length;
        html = `
          <div class="adm-push-row"><strong class="adm-push-ok">الإشعارات مفعّلة على هذا الجهاز ✓</strong>${others ? `<small>و${others} جهاز آخر</small>` : ''}</div>
          <div class="adm-push-actions">
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-push="test" ${busy ? 'disabled' : ''}>إرسال إشعار تجريبي</button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-push="off" ${busy ? 'disabled' : ''}>إيقاف على هذا الجهاز</button>
          </div>`;
      } else {
        html = `
          <div class="adm-push-row"><strong>وصّل التنبيهات لجوالك</strong><small>تجيك الحجوزات والدعم حتى لو اللوحة مقفلة.</small></div>
          <div class="adm-push-actions"><button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-push="on" ${busy ? 'disabled' : ''}>تفعيل الإشعارات</button></div>`;
      }
      strip.innerHTML = html;
    }

    async function enable() {
      // requestPermission has to be the first thing in the tap handler; iOS ignores it otherwise.
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { showToast(perm === 'denied' ? 'ما انسمح بالإشعارات' : 'ما تم اختيار شي', 'warning'); draw(); return; }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const cfg = await api('/api/admin/push/config');
      if (!cfg.publicKey) throw new Error('الإشعارات غير جاهزة على السيرفر.');
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.publicKey) });
      await api('/api/admin/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
      showToast('تم تفعيل الإشعارات على هذا الجهاز');
    }

    strip.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-push]');
      if (!b || busy) return;
      busy = true;
      try {
        if (b.dataset.push === 'on') await enable();
        else if (b.dataset.push === 'off') {
          const sub = current;
          if (sub) { await api('/api/admin/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe().catch(() => {}); }
          showToast('تم إيقاف الإشعارات على هذا الجهاز', 'warning');
        } else if (b.dataset.push === 'test') {
          const r = await api('/api/admin/push/test', { method: 'POST', body: '{}' });
          if (r.sent) showToast('أُرسل إشعار تجريبي — لازم يوصلك الحين');
          else if (r.removed) { showToast('انتهى اشتراك هذا الجهاز، فعّل الإشعارات من جديد', 'error'); }
          else showToast('ما قدرنا نوصل للجهاز. جرّب بعد شوي.', 'error');
        }
      } catch (err) {
        showToast(err.message || 'تعذّر تنفيذ الطلب', 'error');
      } finally {
        busy = false;
        await refresh();
      }
    });

    // A tap on a notification while the panel is open: jump to what it points at.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data?.type === 'ee-push-open' && e.data.tab) openNotificationTarget({ linkTab: e.data.tab, refId: e.data.ref || '' });
      });
    }

    if (supported && !(isIos && !standalone)) {
      navigator.serviceWorker.register('/sw.js').catch(() => {}).finally(refresh);
    } else draw();
  }

  async function init() {
    try {
      const me = await api('/api/auth/me');
      state.user = me.user;
      state.roles = me.roles || [];
      state.driverRanks = me.driverRanks || [];
      document.getElementById('userNameBadge').textContent = state.user.name;
      const avaEl = document.getElementById('userAvatarInitial');
      if (avaEl) avaEl.textContent = String(state.user.name || 'E').trim().charAt(0).toUpperCase();
      document.getElementById('userRoleBadge').textContent = state.user.driverRankLabel || state.user.roleLabel;

      buildNav();
      initAdminNotificationsBell();
      initPush();
      const hashTab = location.hash.slice(1);
      const fallbackTab = state.user.role === 'driver' ? 'schedules' : 'overview';
      document.dispatchEvent(new CustomEvent('ee:ready', { detail: { user: state.user } }));
      await switchTab(isTabAvailable(hashTab) ? hashTab : fallbackTab, { replace: true });
      // Opened from a push notification: go straight to what it is about.
      const pq = new URLSearchParams(location.search);
      if (pq.get('push')) {
        history.replaceState(null, '', location.pathname + location.hash);
        if (pq.get('tab')) openNotificationTarget({ linkTab: pq.get('tab'), refId: pq.get('ref') || '' });
      }
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        contentEl.innerHTML = `<div class="adm-panel" style="color:var(--danger);">${esc(err.message)}</div>`;
      }
    }
  }

  window.EEAdmin = { initPush, switchTab, isTabAvailable, state, api, hasPerm, esc, fmtDate, statusBadge, openModal, closeModal, showToast, TAB_HANDLERS, NAV_SECTIONS, sectionSubs, sectionTarget };

  init();
})();
