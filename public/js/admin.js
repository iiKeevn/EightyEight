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
    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    modalBody.innerHTML = '';
  }

  document.getElementById('admModalClose').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.getElementById('admOpenMenu').addEventListener('click', () => sidebarEl.classList.add('open'));
  document.getElementById('admCloseMenu').addEventListener('click', () => sidebarEl.classList.remove('open'));

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(opts.headers || {})
      }
    });
    if (res.status === 401) {
      window.location.replace('/account?next=/admin');
      throw new Error('Unauthorized');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'حدث خطأ غير متوقع');
    return data;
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

  function renderTrafficChart(trend) {
    const rows = Array.isArray(trend) && trend.length ? trend : [];
    if (!rows.length) return '<div style="color:var(--muted);padding:16px;">لا توجد بيانات كافية للرسم البياني بعد.</div>';
    const W = 720;
    const H = 210;
    const padX = 28;
    const padY = 18;
    const views = (row) => Number(row.pageViews ?? row.visits ?? 0);
    const maxV = Math.max(1, ...rows.map((r) => Math.max(views(r), Number(r.visitEntries || 0), Number(r.uniqueVisitors || 0))));
    const stepX = rows.length > 1 ? (W - padX * 2) / (rows.length - 1) : 0;
    const pt = (i, val) => {
      const x = padX + i * stepX;
      const y = H - padY - ((val / maxV) * (H - padY * 2));
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    };
    const ePts = rows.map((r, i) => pt(i, Number(r.visitEntries || 0)));
    const uPts = rows.map((r, i) => pt(i, Number(r.uniqueVisitors || 0)));
    const vPts = rows.map((r, i) => pt(i, views(r)));
    const ePath = ePts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
    const eArea = `${ePath} L${ePts[ePts.length - 1][0]},${H - padY} L${ePts[0][0]},${H - padY} Z`;
    const uPath = uPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
    const vPath = vPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
    return `
      <div class="adm-chart-wrap" id="admDualChartWrap">
        <div class="adm-chart-tooltip" id="admChartTooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="group" aria-label="مشاهدات الصفحات ومرات الزيارة والزوار الفريدون">
          <defs>
            <linearGradient id="eeGoldArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#eebc45" stop-opacity="0.28"/>
              <stop offset="100%" stop-color="#eebc45" stop-opacity="0"/>
            </linearGradient>
          </defs>
          ${[0.25, 0.5, 0.75, 1].map((f) => {
            const y = Math.round(H - padY - f * (H - padY * 2));
            const lbl = Math.round(f * maxV);
            return `<line x1="${padX}" y1="${y}" x2="${W - padX}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 4"/><text x="${padX - 4}" y="${y + 3}" text-anchor="end" fill="#6b7280" font-size="9">${lbl}</text>`;
          }).join('')}
          <path d="${eArea}" fill="url(#eeGoldArea)" />
          <path d="${vPath}" fill="none" stroke="#34d399" stroke-width="5" stroke-linejoin="round" />
          <path d="${ePath}" fill="none" stroke="#eebc45" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="${uPath}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 3" stroke-linecap="round" />
          ${ePts.map((p, i) => `
            <rect class="adm-chart-dot" x="${p[0] - Math.max(10, stepX / 2)}" y="${padY - 6}" width="${Math.max(20, stepX)}" height="${H - 2 * padY + 12}" fill="transparent" tabindex="0" aria-label="${esc(rows[i].day)}: ${views(rows[i])} مشاهدة، ${esc(rows[i].visitEntries || 0)} زيارة، ${esc(rows[i].uniqueVisitors || 0)} زائر فريد" data-day="${esc(rows[i].day)}" data-views="${views(rows[i])}" data-entries="${esc(rows[i].visitEntries || 0)}" data-uniq="${esc(rows[i].uniqueVisitors || 0)}"></rect>
            ${i % 2 === 0 || i === rows.length - 1 ? `<text x="${p[0]}" y="${H - 2}" text-anchor="middle" fill="#8e95a3" font-size="10">${esc(rows[i].day.slice(5))}</text>` : ''}
          `).join('')}
        </svg>
      </div>
    `;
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
    const [data, analytics] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/analytics').catch(() => null)
    ]);
    const b = data.bookings || {};
    const t = analytics?.totals || {};
    const topCountries = (analytics?.topCountries || []).slice(0, 5);
    const maxCountryEntries = Math.max(1, ...(topCountries.map((c) => Number(c.visitEntries || c.visits || 0))));

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">الزوار الفريدون</div><div class="kpi-val">${esc(t.uniqueVisitors || 0)}</div><div class="kpi-sub">اليوم: ${esc(t.todayUnique || 0)} متصفحًا فريدًا</div></div>
        <div class="kpi-card"><div class="kpi-label">مرات الزيارة</div><div class="kpi-val">${esc(t.visitEntries || 0)}</div><div class="kpi-sub">اليوم: ${esc(t.todayVisitEntries || 0)} | مشاهدات: ${esc(t.allVisits || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">إجمالي الحجوزات</div><div class="kpi-val">${esc(b.total || 0)}</div><div class="kpi-sub">قيد المراجعة: ${esc(b.pending || 0)} | مؤكد: ${esc(b.confirmed || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">أكثر دولة دخولاً</div><div class="kpi-val" style="font-size:21px;">${topCountries[0] ? `${renderCountryFlag(topCountries[0].countryCode)} ${esc(topCountries[0].countryName)}` : '—'}</div><div class="kpi-sub">${topCountries[0] ? `${esc(topCountries[0].visitEntries || topCountries[0].visits)} مرة زيارة · ${esc(topCountries[0].uniqueVisitors)} زائر` : 'في انتظار الزيارات'}</div></div>
      </div>

      <div class="adm-analytics-grid" style="margin-bottom:18px;">
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head">
            <h2>حركة الموقع (آخر 14 يومًا)</h2>
            <div class="adm-chart-legend">
              <span><i style="background:#34d399;"></i>مشاهدات الصفحات</span>
              <span><i style="background:#eebc45;"></i>مرات الزيارة</span>
              <span><i style="background:#38bdf8;"></i>الزوار الفريدون</span>
            </div>
          </div>
          ${renderTrafficChart(analytics?.dailyTrend || [])}
        </div>
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>توزيع حالات الحجوزات</h2></div>
          ${renderDonutSvg([
            { label: 'قيد المراجعة', value: Number(b.pending || 0), color: '#fbbf24' },
            { label: 'تم التواصل', value: Number(b.contacted || 0), color: '#38bdf8' },
            { label: 'مؤكد', value: Number(b.confirmed || 0), color: '#34d399' },
            { label: 'ملغى', value: Number(b.cancelled || 0), color: '#f87171' }
          ], b.total || 0, 'إجمالي الحجوزات')}
        </div>
      </div>

      ${topCountries.length ? `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>أكثر الدول زيارة (آخر 30 يوم)</h2>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="jumpAnalyticsBtn">الخريطة التفاعلية والرسومات</button>
        </div>
        <div class="adm-rank-list">
          ${topCountries.map((c) => {
            const entries = Number(c.visitEntries || c.visits || 0);
            return `
            <div class="adm-rank-item">
              <div class="adm-rank-top">
                <span class="adm-rank-name">${renderCountryFlag(c.countryCode)}<span>${esc(c.countryName)}</span></span>
                <span style="color:var(--gold);font-weight:800;">${esc(entries)} مرة زيارة (${esc(c.uniqueVisitors)} زائر فريد)</span>
              </div>
              <div class="adm-progress"><i style="width:${Math.max(4, Math.round((entries / maxCountryEntries) * 100))}%"></i></div>
            </div>
          `;
          }).join('')}
        </div>
      </div>
      ` : ''}

      <div class="adm-panel">
        <div class="adm-panel-head"><h2>أحدث طلبات الحجز</h2></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل</th><th>الجوال</th><th>الحالة</th><th>التاريخ</th></tr></thead>
            <tbody>
              ${(data.recentBookings || []).length ? data.recentBookings.map((r) => `
                <tr>
                  <td><strong>${esc(r.name)}</strong></td>
                  <td dir="ltr">${esc(r.phone || '—')}</td>
                  <td>${statusBadge(r.status)}</td>
                  <td>${esc(fmtDate(r.createdAt))}</td>
                </tr>
              `).join('') : '<tr><td colspan="4" style="color:var(--muted);">لا توجد طلبات حجز مسجلة بعد.</td></tr>'}
            </tbody>
          </table>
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

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">الزوار الفريدون</div><div class="kpi-val">${esc(t.uniqueVisitors || 0)}</div><div class="kpi-sub">اليوم: ${esc(t.todayUnique || 0)} متصفحًا فريدًا</div></div>
        <div class="kpi-card"><div class="kpi-label">مرات الزيارة</div><div class="kpi-val">${esc(t.visitEntries || 0)}</div><div class="kpi-sub">اليوم: ${esc(t.todayVisitEntries || 0)} · تكرار: ${esc(repeatPct)}%</div></div>
        <div class="kpi-card"><div class="kpi-label">مشاهدات الصفحات (الإجمالي)</div><div class="kpi-val">${esc(t.allVisits || 0)}</div><div class="kpi-sub">اليوم: ${esc(t.todayVisits || 0)} · ${esc(pagesPerVisit)} صفحة/زيارة</div></div>
        <div class="kpi-card"><div class="kpi-label">العملاء المسجلون</div><div class="kpi-val">${esc(t.customersCount || 0)}</div><div class="kpi-sub">حسابات بوابة العملاء · 7 أيام: ${esc(t.weekVisits || 0)}</div></div>
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>الخريطة التفاعلية للدول وأماكن الدخول</h2>
          <div style="font-size:12px;color:var(--muted);">مرّر الماوس على أي نقطة ذهبية لعرض تفاصيل الدولة والزوار</div>
        </div>
        ${renderWorldMapSvg(worldCountries)}
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>حركة الموقع (آخر 14 يومًا)</h2>
          <div class="adm-chart-legend">
            <span><i style="background:#34d399;"></i>مشاهدات الصفحات</span>
            <span><i style="background:#eebc45;"></i>مرات الزيارة</span>
            <span><i style="background:#38bdf8;"></i>الزوار الفريدون</span>
          </div>
        </div>
        ${renderTrafficChart(trend)}
        <p style="margin:8px 0 0;color:var(--muted);font-size:12px;">كل صفحة معروضة تُحسب مشاهدة. تبدأ زيارة جديدة بعد 30 دقيقة من الخمول، ويُحسب المتصفح مرة واحدة ضمن الفترة المحددة.</p>
      </div>

      <div class="adm-analytics-grid">
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>أكثر الدول دخولاً (آخر 30 يوم)</h2></div>
          <div class="adm-rank-list">
            ${countries.length ? countries.map((c) => {
              const entries = Number(c.visitEntries || c.visits || 0);
              return `
              <div class="adm-rank-item">
                <div class="adm-rank-top">
                  <span class="adm-rank-name">${renderCountryFlag(c.countryCode)}<span>${esc(c.countryName)}</span></span>
                  <span style="color:var(--gold);font-weight:800;">${esc(entries)} زيارة · ${esc(c.uniqueVisitors)} زائر · ${esc(c.visits || 0)} مشاهدة</span>
                </div>
                <div class="adm-progress"><i style="width:${Math.max(4, Math.round((entries / maxCountry) * 100))}%"></i></div>
              </div>
            `;
            }).join('') : '<p style="color:var(--muted);margin:0;">لا توجد بيانات دول بعد.</p>'}
          </div>
        </div>

        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>الأجهزة وأكثر الصفحات</h2></div>
          <div style="margin-bottom:18px;">
            ${renderDonutSvg([
              { label: 'جوال', value: Number(devs.mobile || 0), color: '#eebc45' },
              { label: 'كمبيوتر', value: Number(devs.desktop || 0), color: '#38bdf8' },
              { label: 'تابلت', value: Number(devs.tablet || 0), color: '#34d399' }
            ], Number(devs.mobile || 0) + Number(devs.desktop || 0) + Number(devs.tablet || 0), 'المشاهدات')}
          </div>
          <div class="adm-rank-list">
            ${pages.length ? pages.map((p) => `
              <div class="adm-rank-item">
                <div class="adm-rank-top">
                  <code dir="ltr">${esc(p.path)}</code>
                  <span style="color:var(--gold);font-weight:800;">${esc(p.visits)} مشاهدة · ${esc(p.uniqueVisitors)} زائر</span>
                </div>
                <div class="adm-progress"><i style="width:${Math.max(4, Math.round((p.visits / maxPage) * 100))}%"></i></div>
              </div>
            `).join('') : '<p style="color:var(--muted);margin:0;">لا توجد بيانات صفحات بعد.</p>'}
          </div>
        </div>
      </div>

      <div class="adm-panel" style="margin-top:18px;">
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
    wireWorldMapTooltips(worldCountries);
    wireChartTooltips();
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
      confirmed: state.bookings.filter((b) => b.status === 'confirmed').length,
      assigned: state.bookings.filter((b) => Boolean(b.driverId)).length
    };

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
              <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-bk-qst="all">الكل (${counts.total})</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-bk-qst="pending">قيد المراجعة (${counts.pending})</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-bk-qst="confirmed">مؤكد (${counts.confirmed})</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-bk-qst="unassigned">بدون سائق (${state.bookings.filter((b) => !b.driverId).length})</button>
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

    function openBookingModal(item = null) {
      const isEdit = Boolean(item);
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
                ${state.drivers.map((d) => `<option value="${esc(d.id)}" ${item?.driverId === d.id ? 'selected' : ''}>${esc(d.name)} — ${esc(d.driverRankLabel)}</option>`).join('')}
              </select>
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
      const rows = state.bookings.filter((b) => {
        if (stFilter !== 'all' && b.status !== stFilter) return false;
        if (drvFilter === 'unassigned' && b.driverId) return false;
        if (drvFilter !== 'all' && drvFilter !== 'unassigned' && b.driverId !== drvFilter) return false;
        if (!q) return true;
        const text = `${b.details?.name || ''} ${b.details?.phone || ''} ${b.carName || ''} ${b.driverName || ''} ${b.details?.details || ''}`.toLowerCase();
        return text.includes(q);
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
      const headers = ['ID', 'Name', 'Phone', 'Car', 'Driver', 'Date', 'Time', 'PriceUSD', 'Status', 'CreatedAt', 'Notes'];
      const lines = [headers.join(',')].concat(state.bookings.map((b) => [
        b.id,
        `"${String(b.details?.name || '').replace(/"/g, '""')}"`,
        `"${String(b.details?.phone || '').replace(/"/g, '""')}"`,
        `"${String(b.carName || '').replace(/"/g, '""')}"`,
        `"${String(b.driverName || '').replace(/"/g, '""')}"`,
        `"${String(b.pickupDate || '').replace(/"/g, '""')}"`,
        `"${String(b.pickupTime || '').replace(/"/g, '""')}"`,
        b.priceUsd || 0,
        b.status,
        b.createdAt,
        `"${String(b.staffNotes || '').replace(/"/g, '""')}"`
      ].join(',')));
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `eightyeight-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    });
    draw();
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
        <div class="kpi-card"><div class="kpi-label">إجمالي السيارات</div><div class="kpi-val">${esc(totalCars)}</div><div class="kpi-sub">سيارات الأسطول المسجلة</div></div>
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
                    <img id="prev_${sl.key}" src="${esc(sl.url || '/assets/logo.png')}" alt="${esc(sl.label)}">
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
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isEdit ? 'حفظ تخصيصات السيارة' : 'إضافة السيارة للأسطول'}</button>
        </form>
      `);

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
        if (q && !`${c.name} ${c.categoryLabel || c.category} ${c.year || ''} ${c.supplierName || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });

      gridEl.innerHTML = rows.length ? rows.map((c) => `
        <article class="adm-fleet-card ${c.hidden ? 'is-hidden' : ''}">
          <div class="adm-fleet-media">
            <img src="${esc(c.image || '/assets/logo.png')}" alt="${esc(c.name)}" loading="lazy" onerror="this.src='/assets/logo.png'">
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
            ${canEdit ? `
              <div class="adm-fleet-actions">
                <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-edit-car="${esc(c.id)}">تعديل</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-toggle-car="${esc(c.id)}">${c.hidden ? 'إظهار' : 'إخفاء'}</button>
                <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-car="${esc(c.id)}">حذف</button>
              </div>
            ` : ''}
          </div>
        </article>
      `).join('') : '<div class="adm-panel" style="grid-column:1/-1;text-align:center;color:var(--muted);">لا توجد سيارات مطابقة للبحث أو التصنيف المحدد.</div>';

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
          <h2>حالة الطيران والكاش (${esc(data.cacheEntries)} مسار مخزن)</h2>
          ${canManage ? '<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" id="clearFlightCacheBtn">تفريغ كاش الطيران</button>' : ''}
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

    contentEl.innerHTML = `
      <form id="settingsForm">
        <div class="adm-settings-tabs" role="tablist" aria-label="أقسام الإعدادات والضبط">
          <button type="button" class="adm-settings-tab active" data-st-tab="site">الموقع والوحدات</button>
          <button type="button" class="adm-settings-tab" data-st-tab="login">بوابة دخول الإدارة /login</button>
          <button type="button" class="adm-settings-tab" data-st-tab="navbar">شريط التنقل (Navbar)</button>
          <button type="button" class="adm-settings-tab" data-st-tab="comfort">أسعار السيارات والمطار</button>
        </div>

        <section class="adm-settings-pane active" data-st-pane="site">
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>وضع الصيانة العام والبنر التنويهي</h2></div>
            <div style="display:grid;gap:12px;">
              ${toggleCard('sSiteMaint', 'تفعيل وضع الصيانة الشامل للموقع بالكامل', 'يغلق كل صفحات الزوار برسالة الصيانة مع إبقاء لوحة /admin و /login متاحة للمشرفين', s.siteMaintenanceMode === 'true', 'adm-danger-card')}
              <div class="adm-field">
                <label for="fMaintMsg">رسالة الصيانة عند تعطيل أي صفحة أو تفعيل الوضع الشامل</label>
                <input id="fMaintMsg" class="adm-input" value="${esc(s.maintenanceMessage || '')}" placeholder="هذه الخدمة متوقفة مؤقتاً للصيانة والتحديث من الإدارة." ${canEdit ? '' : 'disabled'}>
              </div>
              ${toggleCard('sBannerOn', 'إظهار شريط الإعلان العلوي في جميع صفحات الموقع', 'شريط رفيع يظهر أسفل شريط التنقل مع إمكانية إغلاقه من الزائر', s.announcementBannerEnabled === 'true')}
              <div class="adm-field" style="margin-bottom:0;">
                <label for="sNote">نص الإعلان أو التنويه العام</label>
                <input id="sNote" class="adm-input" value="${esc(s.announcement || '')}" placeholder="مثال: خدمة استقبال مطار القاهرة متوفرة على مدار الساعة 24/7" ${canEdit ? '' : 'disabled'}>
              </div>
            </div>
          </div>

          <div class="adm-panel">
            <div class="adm-panel-head"><h2>التحكم في نظام الحجز</h2></div>
            <div class="adm-form-grid" style="margin-bottom:14px;">
              ${bookingToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
            <div class="adm-field" style="margin-bottom:0;">
              <label for="sBookMsg">رسالة الإيقاف المؤقت (تظهر عند تعطيل نظام الحجز)</label>
              <input id="sBookMsg" class="adm-input" value="${esc(s.bookingDisabledMessage || '')}" placeholder="مثال: نظام الحجز متوقف مؤقتاً للتحديث، يرجى المحاولة لاحقاً." ${canEdit ? '' : 'disabled'}>
            </div>
          </div>

          <div class="adm-panel">
            <div class="adm-panel-head"><h2>حدود استخدام المستشار الذكي (AI Advisor)</h2></div>
            <div class="adm-form-grid">
              <div class="adm-field">
                <label for="sAdvGuestLimit">الحد الأقصى للزوار (بدون حساب)</label>
                <input id="sAdvGuestLimit" type="number" min="0" max="500" class="adm-input" value="${esc(s.advisorGuestLimit ?? 5)}" ${canEdit ? '' : 'disabled'}>
              </div>
              <div class="adm-field">
                <label for="sAdvAccountBonus">الرسائل الإضافية عند تسجيل الدخول بالحساب</label>
                <input id="sAdvAccountBonus" type="number" min="0" max="500" class="adm-input" value="${esc(s.advisorAccountBonus ?? 10)}" ${canEdit ? '' : 'disabled'}>
              </div>
            </div>
          </div>

          <div class="adm-panel">
            <div class="adm-panel-head"><h2>التحكم في صفحات وأنظمة الموقع</h2></div>
            <div class="adm-form-grid">
              ${featureToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
          </div>
        </section>

        <section class="adm-settings-pane" data-st-pane="login">
          <div class="adm-panel">
            <div class="adm-panel-head">
              <h2>إدارة وتحكم بوابة دخول المشرفين (/login)</h2>
              <a href="/login?preview=1" target="_blank" rel="noopener" class="adm-btn adm-btn-ghost adm-btn-sm">معاينة /login ↗</a>
            </div>
            <div style="display:grid;gap:12px;margin-bottom:16px;">
              ${loginToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
            <div class="adm-form-grid">
              <div class="adm-field">
                <label for="lTitle">العنوان الرئيسي لصفحة الدخول</label>
                <input id="lTitle" class="adm-input" value="${esc(s.adminLoginTitle || '')}" placeholder="بوابة الإدارة والتحكم" ${canEdit ? '' : 'disabled'}>
              </div>
              <div class="adm-field">
                <label for="lSubtitle">الوصف الفرعي أسفل الشعار</label>
                <input id="lSubtitle" class="adm-input" value="${esc(s.adminLoginSubtitle || '')}" placeholder="دخول المشرفين وفريق التشغيل عبر Google أو البريد الإلكتروني" ${canEdit ? '' : 'disabled'}>
              </div>
            </div>
            <div class="adm-form-grid">
              <div class="adm-field" style="margin-bottom:0;">
                <label for="lNotice">تنويه إداري داخل بطاقة الدخول (اختياري)</label>
                <input id="lNotice" class="adm-input" value="${esc(s.adminLoginNotice || '')}" placeholder="اتركه فارغاً لعدم إظهار أي تنويه" ${canEdit ? '' : 'disabled'}>
              </div>
              <div class="adm-field" style="margin-bottom:0;">
                <label for="lEmergKey">مفتاح الطوارئ لتجاوز إغلاق البوابة (?key=...)</label>
                <input id="lEmergKey" class="adm-input" dir="ltr" value="${esc(s.adminLoginEmergencyKey || '')}" placeholder="مثال: ee-rescue-2026 (اتركه فارغاً لتعطيل التجاوز)" ${canEdit ? '' : 'disabled'}>
              </div>
            </div>
          </div>
        </section>

        <section class="adm-settings-pane" data-st-pane="navbar">
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>التحكم الكامل في شريط التنقل للعملاء (Navbar)</h2></div>
            ${canEdit ? `
              <div class="adm-quick-bar">
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="navAllOnBtn">إظهار جميع العناصر</button>
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="navMinimalBtn">الوضع المختصر (الرئيسية والأسطول فقط)</button>
              </div>
            ` : ''}
            <div class="adm-form-grid">
              ${navToggles.map(([id, t, sub, chk]) => toggleCard(id, t, sub, chk)).join('')}
            </div>
          </div>
        </section>

        <section class="adm-settings-pane" data-st-pane="comfort">
          <div class="adm-panel">
            <div class="adm-panel-head"><h2>تسعير خدمة المطار (الاستقبال القياسي + مميزة VIP)</h2></div>
            <h3 style="font-size:13.5px;color:var(--gold);margin:0 0 10px;">1) الفئة الأولى: الاستقبال القياسي (الإنهاء الفوري)</h3>
            <div class="adm-form-grid">
              <div class="adm-field"><label for="sSingle">سعر الاستقبال القياسي (فرد واحد USD)</label><input id="sSingle" type="number" class="adm-input" value="${esc(p.singleUsd ?? 20)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sCouple">سعر الاستقبال القياسي (فردين USD)</label><input id="sCouple" type="number" class="adm-input" value="${esc(p.coupleUsd ?? 35)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sGroup">سعر الاستقبال القياسي (3+ أفراد للفرد USD)</label><input id="sGroup" type="number" class="adm-input" value="${esc(p.groupPerPersonUsd ?? 15)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sVisa">رسوم الفيزا الاختيارية (USD)</label><input id="sVisa" type="number" class="adm-input" value="${esc(c.visaFeeUsd ?? 30)}" ${canEdit ? '' : 'disabled'}></div>
            </div>
            <h3 style="font-size:13.5px;color:var(--gold);margin:14px 0 10px;">2) الفئة الثانية: مميزة VIP (صالة كبار الشخصيات)</h3>
            <div class="adm-form-grid">
              <div class="adm-field"><label for="sVipSingle">سعر مميزة VIP (فرد واحد USD)</label><input id="sVipSingle" type="number" class="adm-input" value="${esc(c.tiers?.vip?.singleUsd ?? 45)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sVipCouple">سعر مميزة VIP (فردين USD)</label><input id="sVipCouple" type="number" class="adm-input" value="${esc(c.tiers?.vip?.coupleUsd ?? 80)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sVipGroup">سعر مميزة VIP (3+ أفراد للفرد USD)</label><input id="sVipGroup" type="number" class="adm-input" value="${esc(c.tiers?.vip?.groupPerPersonUsd ?? 35)}" ${canEdit ? '' : 'disabled'}></div>
            </div>
            <div class="adm-field" style="margin-bottom:0;"><label for="sRule">شرط حجز خدمة المطار</label><input id="sRule" class="adm-input" value="${esc(c.bookingRule || '')}" ${canEdit ? '' : 'disabled'}></div>
          </div>

          <div class="adm-panel">
            <div class="adm-panel-head">
              <h2>قواعد التسعير الديناميكية والخصومات التلقائية</h2>
              ${canEdit ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="savePricingRulesBtn">حفظ قواعد التسعير</button>' : ''}
            </div>
            <div class="adm-form-grid">
              <div class="adm-field"><label for="prExtraStop">رسوم المحطة الإضافية (USD)</label><input id="prExtraStop" type="number" min="0" step="1" class="adm-input" value="${esc(pr.extraStopUsd ?? 15)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="prWeeklyDisc">خصم الإيجار الأسبوعي 7+ أيام (%)</label><input id="prWeeklyDisc" type="number" min="0" max="80" step="1" class="adm-input" value="${esc(pr.weeklyDiscountPct ?? 10)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="prWeekendMult">نسبة نهاية الأسبوع (%)</label><input id="prWeekendMult" type="number" min="0" max="100" step="1" class="adm-input" value="${esc(pr.weekendMultiplierPct ?? 0)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="prDeposit">التأمين الافتراضي للاستئجار (USD)</label><input id="prDeposit" type="number" min="0" step="25" class="adm-input" value="${esc(pr.defaultDepositUsd ?? 300)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="prSelfDriveDisc">خصم الاستئجار بدون سائق (%)</label><input id="prSelfDriveDisc" type="number" min="0" max="70" step="1" class="adm-input" value="${esc(pr.selfDriveDiscountPct ?? 15)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="prDriverAddon">إضافة السائق اليومية (USD)</label><input id="prDriverAddon" type="number" min="0" step="5" class="adm-input" value="${esc(pr.driverDailyAddonUsd ?? 25)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="prHourlyFactor">نسبة الساعة من السعر اليومي (%)</label><input id="prHourlyFactor" type="number" min="5" max="100" step="1" class="adm-input" value="${esc(pr.hourlyRateFactorPct ?? 20)}" ${canEdit ? '' : 'disabled'}></div>
            </div>
          </div>

          <div class="adm-panel">
            <div class="adm-panel-head">
              <h2>تحديد سعر كل سيارة ونظام التأجير (USD / اليوم)</h2>
              ${canEdit ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="saveFleetPricesBtn">حفظ أسعار السيارات</button>' : ''}
            </div>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>السيارة</th><th>الفئة</th><th>السعر اليومي (USD)</th><th>نظام الاستئجار</th><th>سعر بدون سائق</th><th>التأمين (USD)</th><th>وسم السعر</th></tr></thead>
                <tbody>
                  ${fleetCars.map((car) => `
                    <tr>
                      <td><strong>${esc(car.name)}</strong> <small style="color:var(--muted);">(${esc(car.year)})</small></td>
                      <td>${esc(car.categoryLabel || car.category)}</td>
                      <td><input type="number" min="0" step="5" class="adm-input" data-car-rate="${esc(car.id)}" value="${esc(car.dailyRateUsd ?? 0)}" style="width:95px;" ${canEdit ? '' : 'disabled'}></td>
                      <td>
                        <select class="adm-select" data-car-rmode="${esc(car.id)}" style="width:155px;" ${canEdit ? '' : 'disabled'}>
                          <option value="chauffeur_only" ${(car.rentalMode || 'chauffeur_only') === 'chauffeur_only' ? 'selected' : ''}>بسائق فقط</option>
                          <option value="self_drive_allowed" ${car.rentalMode === 'self_drive_allowed' ? 'selected' : ''}>بدون سائق / بسائق</option>
                          <option value="rental_special" ${car.rentalMode === 'rental_special' ? 'selected' : ''}>تأجير بآلية خاصة</option>
                        </select>
                      </td>
                      <td><input type="number" min="0" step="5" class="adm-input" data-car-srate="${esc(car.id)}" value="${esc(car.selfDriveRateUsd ?? 0)}" style="width:95px;" ${canEdit ? '' : 'disabled'}></td>
                      <td><input type="number" min="0" step="25" class="adm-input" data-car-dep="${esc(car.id)}" value="${esc(car.depositUsd ?? 0)}" style="width:95px;" ${canEdit ? '' : 'disabled'}></td>
                      <td><input type="text" class="adm-input" data-car-label="${esc(car.id)}" value="${esc(car.priceLabel || '')}" placeholder="تسعير VIP" ${canEdit ? '' : 'disabled'}></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        ${canEdit ? `
          <div class="adm-save-bar">
            <span style="font-size:13px;color:var(--muted);font-weight:700;">تشمل عملية الحفظ جميع التبويبات دفعة واحدة وتطبق فوراً على الموقع.</span>
            <button type="submit" class="adm-btn adm-btn-primary">حفظ جميع الإعدادات</button>
          </div>
        ` : ''}
      </form>
    `;

    contentEl.querySelectorAll('[data-st-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.stTab;
        contentEl.querySelectorAll('[data-st-tab]').forEach((b) => b.classList.toggle('active', b === tabBtn));
        contentEl.querySelectorAll('[data-st-pane]').forEach((pane) => pane.classList.toggle('active', pane.dataset.stPane === target));
      });
    });

    if (canEdit) {
      document.getElementById('savePricingRulesBtn')?.addEventListener('click', async () => {
        await api('/api/admin/pricing-rules', {
          method: 'PUT',
          body: JSON.stringify({
            extraStopUsd: Number(document.getElementById('prExtraStop').value) || 0,
            weeklyDiscountPct: Number(document.getElementById('prWeeklyDisc').value) || 0,
            weekendMultiplierPct: Number(document.getElementById('prWeekendMult').value) || 0,
            defaultDepositUsd: Number(document.getElementById('prDeposit').value) || 0,
            selfDriveDiscountPct: Number(document.getElementById('prSelfDriveDisc').value) || 0,
            driverDailyAddonUsd: Number(document.getElementById('prDriverAddon').value) || 0,
            hourlyRateFactorPct: Number(document.getElementById('prHourlyFactor').value) || 20
          })
        });
        showToast('تم حفظ قواعد التسعير الديناميكية بنجاح');
      });

      document.getElementById('saveFleetPricesBtn')?.addEventListener('click', async () => {
        const prices = Array.from(document.querySelectorAll('[data-car-rate]')).map((inp) => {
          const id = inp.dataset.carRate;
          const lblEl = document.querySelector(`[data-car-label="${id}"]`);
          const rmodeEl = document.querySelector(`[data-car-rmode="${id}"]`);
          const srateEl = document.querySelector(`[data-car-srate="${id}"]`);
          const depEl = document.querySelector(`[data-car-dep="${id}"]`);
          return {
            id,
            dailyRateUsd: Number(inp.value) || 0,
            priceLabel: lblEl ? lblEl.value : '',
            rentalMode: rmodeEl ? rmodeEl.value : 'chauffeur_only',
            selfDriveRateUsd: srateEl ? Number(srateEl.value) || 0 : 0,
            depositUsd: depEl ? Number(depEl.value) || 0 : 0
          };
        });
        await api('/api/admin/fleet/prices', { method: 'PUT', body: JSON.stringify({ prices }) });
        showToast('تم حفظ أسعار وآليات التأجير لجميع السيارات بنجاح');
      });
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

      document.getElementById('settingsForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await api('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({
            comfort: {
              singleUsd: Number(document.getElementById('sSingle').value),
              coupleUsd: Number(document.getElementById('sCouple').value),
              groupPerPersonUsd: Number(document.getElementById('sGroup').value),
              vipSingleUsd: Number(document.getElementById('sVipSingle').value),
              vipCoupleUsd: Number(document.getElementById('sVipCouple').value),
              vipGroupPerPersonUsd: Number(document.getElementById('sVipGroup').value),
              visaFeeUsd: Number(document.getElementById('sVisa').value),
              bookingRule: document.getElementById('sRule').value
            },
            siteSettings: {
              siteMaintenanceMode: document.getElementById('sSiteMaint').checked ? 'true' : 'false',
              maintenanceMessage: document.getElementById('fMaintMsg').value,
              announcementBannerEnabled: document.getElementById('sBannerOn').checked ? 'true' : 'false',
              announcement: document.getElementById('sNote').value,
              bookingSystemEnabled: document.getElementById('sBookSystem').checked ? 'true' : 'false',
              onlineBookingEnabled: document.getElementById('sBookOnline').checked ? 'true' : 'false',
              whatsappBookingEnabled: document.getElementById('sBookWa').checked ? 'true' : 'false',
              bookingPageEnabled: document.getElementById('fBookingPage').checked ? 'true' : 'false',
              bookingDisabledMessage: document.getElementById('sBookMsg').value,
              advisorGuestLimit: String(Math.max(0, Number(document.getElementById('sAdvGuestLimit')?.value ?? 5) || 0)),
              advisorAccountBonus: String(Math.max(0, Number(document.getElementById('sAdvAccountBonus')?.value ?? 10) || 0)),
              customerAuthEnabled: document.getElementById('fCustAuth').checked ? 'true' : 'false',
              customerRegistrationEnabled: document.getElementById('fCustReg').checked ? 'true' : 'false',
              supportEnabled: document.getElementById('fSupport').checked ? 'true' : 'false',
              advisorEnabled: document.getElementById('fAdvisor').checked ? 'true' : 'false',
              cairoMapEnabled: document.getElementById('fCairoMap').checked ? 'true' : 'false',
              travelPageEnabled: document.getElementById('fTravel').checked ? 'true' : 'false',
              fleetPageEnabled: document.getElementById('fFleet').checked ? 'true' : 'false',
              comfortPageEnabled: document.getElementById('fComfort').checked ? 'true' : 'false',
              refundPolicyEnabled: document.getElementById('fRefund').checked ? 'true' : 'false',
              adminLoginPageEnabled: document.getElementById('lPageOn').checked ? 'true' : 'false',
              adminLoginStandalone: document.getElementById('lStandalone').checked ? 'true' : 'false',
              adminLoginAllowPassword: document.getElementById('lPassOn').checked ? 'true' : 'false',
              adminLoginAllowOtp: document.getElementById('lOtpOn').checked ? 'true' : 'false',
              adminLoginAllowGoogle: document.getElementById('lGoogleOn').checked ? 'true' : 'false',
              adminLoginTitle: document.getElementById('lTitle').value.trim(),
              adminLoginSubtitle: document.getElementById('lSubtitle').value.trim(),
              adminLoginNotice: document.getElementById('lNotice').value.trim(),
              adminLoginEmergencyKey: document.getElementById('lEmergKey').value.trim(),
              navShowHome: document.getElementById('nHome').checked ? 'true' : 'false',
              navShowFleet: document.getElementById('nFleet').checked ? 'true' : 'false',
              navShowComfort: document.getElementById('nComfort').checked ? 'true' : 'false',
              navShowTravel: document.getElementById('nTravel').checked ? 'true' : 'false',
              navShowMap: document.getElementById('nMap').checked ? 'true' : 'false',
              navShowAdvisor: document.getElementById('nAdvisor').checked ? 'true' : 'false',
              navShowAccount: document.getElementById('nAccount').checked ? 'true' : 'false',
              navShowLang: document.getElementById('nLang').checked ? 'true' : 'false',
              navShowCurrency: document.getElementById('nCurrency').checked ? 'true' : 'false',
              navShowBookBtn: document.getElementById('nBookBtn').checked ? 'true' : 'false'
            }
          })
        });
        showToast('تم حفظ جميع الإعدادات بنجاح');
      });
    }
  }

  async function renderUsers() {
    const [data, fData] = await Promise.all([
      api('/api/admin/users'),
      api('/api/admin/fleet').catch(() => ({ cars: [] }))
    ]);
    const canManage = hasPerm('users.manage');
    let roles = data.roles || [];
    let ranks = data.driverRanks || state.driverRanks || [];
    const allPermissions = data.allPermissions || [];
    const cars = fData.cars || [];

    const permGroups = {};
    allPermissions.forEach((p) => {
      if (!permGroups[p.group]) permGroups[p.group] = [];
      permGroups[p.group].push(p);
    });

    const adminsList = (data.users || []).filter((u) => u.role !== 'driver');
    const driversList = (data.users || []).filter((u) => u.role === 'driver');
    const adminRolesOnly = roles.filter((r) => r.id !== 'driver');

    contentEl.innerHTML = `
      <div class="adm-settings-tabs" id="usersSubTabs">
        <button type="button" class="adm-settings-tab active" data-utab="admins">الإداريين والمشرفين (${adminsList.length})</button>
        <button type="button" class="adm-settings-tab" data-utab="drivers">إدارة السائقين (${driversList.length})</button>
        <button type="button" class="adm-settings-tab" data-utab="roles">إدارة الرتب الإدارية (${adminRolesOnly.length})</button>
        <button type="button" class="adm-settings-tab" data-utab="ranks">تخصيص رتب السائقين (${ranks.length})</button>
      </div>

      <section class="adm-settings-pane active" data-upane="admins">
        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>الإداريين والمشرفين (${adminsList.length})</h2>
            <div class="adm-toolbar">
              <input type="search" id="usrSearch" class="adm-input" placeholder="ابحث بالاسم أو البريد أو الرتبة..." style="width:220px;">
              ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addAdminBtn">+ إضافة إداري جديد</button>' : ''}
            </div>
          </div>
          <div class="adm-table-wrap">
            <table class="adm-table" id="usrTable">
              <thead><tr><th>الاسم</th><th>البريد الإلكتروني</th><th>الرتبة الإدارية (تغيير سريع)</th><th>الحالة</th><th>آخر دخول</th><th>إجراءات</th></tr></thead>
              <tbody>
                ${adminsList.length ? adminsList.map((u) => `
                  <tr data-usr-row="${esc(`${u.name} ${u.email} ${u.roleLabel}`.toLowerCase())}">
                    <td><strong>${esc(u.name)}</strong>${u.phone ? `<div dir="ltr" style="font-size:11.5px;color:var(--muted);">${esc(u.phone)}</div>` : ''}</td>
                    <td dir="ltr">${esc(u.email)}</td>
                    <td>
                      ${canManage && u.role !== 'developer' ? `
                        <select class="adm-select" data-quick-role="${esc(u.id)}" style="width:170px;height:34px;font-size:12px;">
                          ${adminRolesOnly.filter((r) => r.id !== 'developer' || state.user.role === 'developer').map((r) => `<option value="${esc(r.id)}" ${u.role === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
                        </select>
                      ` : `<span class="adm-role-pill" style="border-color:${esc(u.roleColor || '#eebc45')}55;color:${esc(u.roleColor || '#eebc45')};">${esc(u.roleLabel)}</span>`}
                    </td>
                    <td>${u.active ? '<span class="badge badge-confirmed">نشط</span>' : '<span class="badge badge-cancelled">معطل</span>'}</td>
                    <td>${esc(fmtDate(u.last_login_at))}</td>
                    <td>
                      ${canManage ? `
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-user="${esc(u.id)}">تعديل</button>
                          ${u.id !== state.user.id && u.role !== 'developer' ? `<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-user="${esc(u.id)}">حذف</button>` : ''}
                        </div>
                      ` : '—'}
                    </td>
                  </tr>
                `).join('') : '<tr><td colspan="6" style="color:var(--muted);">لا يوجد إداريون مضافون.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="adm-settings-pane" data-upane="drivers">
        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>إدارة السائقين المعتمدين (${driversList.length})</h2>
            <div class="adm-toolbar">
              <input type="search" id="drvSearch" class="adm-input" placeholder="ابحث عن سائق..." style="width:210px;">
              ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addDriverBtn">+ إضافة سائق جديد</button>' : ''}
            </div>
          </div>
          <div class="adm-table-wrap">
            <table class="adm-table" id="drvTable">
              <thead><tr><th>السائق</th><th>البريد الإلكتروني</th><th>رتبة السائق (تغيير سريع)</th><th>الجوال والسيارة</th><th>الحالة</th><th>إجراءات</th></tr></thead>
              <tbody>
                ${driversList.length ? driversList.map((u) => {
                  const carName = cars.find((c) => c.id === u.assignedCarId)?.name || 'غير محددة';
                  return `
                  <tr data-drv-row="${esc(`${u.name} ${u.email} ${u.driverRankLabel} ${u.phone}`.toLowerCase())}">
                    <td><strong>${esc(u.name)}</strong></td>
                    <td dir="ltr">${esc(u.email)}</td>
                    <td>
                      ${canManage ? `
                        <select class="adm-select" data-quick-rank="${esc(u.id)}" style="width:170px;height:34px;font-size:12px;">
                          ${ranks.map((rk) => `<option value="${esc(rk.id)}" ${u.driverRank === rk.id ? 'selected' : ''}>${esc(rk.label)}</option>`).join('')}
                        </select>
                      ` : `<span class="adm-driver-rank">${esc(u.driverRankLabel || 'سائق معتمد')}</span>`}
                    </td>
                    <td>
                      <div dir="ltr" style="font-size:12px;">${esc(u.phone || '—')}</div>
                      <div style="font-size:11.5px;color:var(--gold);">${esc(carName)}</div>
                    </td>
                    <td>${u.active ? '<span class="badge badge-confirmed">نشط</span>' : '<span class="badge badge-cancelled">معطل</span>'}</td>
                    <td>
                      ${canManage ? `
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-dm-driver="${esc(u.id)}">رسالة DM</button>
                          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-user="${esc(u.id)}">تعديل</button>
                          <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-user="${esc(u.id)}">حذف</button>
                        </div>
                      ` : '—'}
                    </td>
                  </tr>
                `;
                }).join('') : '<tr><td colspan="6" style="color:var(--muted);">لا يوجد سائقون مسجلون بعد.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="adm-settings-pane" data-upane="roles">
        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>إدارة الرتب والصلاحيات الكاملة (RBAC)</h2>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addRoleBtn">+ إنشاء رتبة جديدة</button>' : ''}
          </div>
          <div style="display:grid;gap:12px;" id="rolesCardsWrap">
            ${adminRolesOnly.map((r) => `
              <div style="padding:14px 16px;background:#090909;border:1px solid rgba(255,255,255,.08);border-inline-start:3px solid ${esc(r.color || '#eebc45')};border-radius:4px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong style="font-size:15px;color:#fff;">${esc(r.label)}</strong>
                    <code dir="ltr" style="font-size:11.5px;color:var(--muted);">${esc(r.id)}</code>
                    ${r.builtin ? '<span class="badge badge-contacted">أساسية</span>' : '<span class="badge badge-confirmed">مخصصة</span>'}
                  </div>
                  <div style="font-size:12px;color:var(--muted);margin-top:5px;">
                    ${(r.permissions || []).includes('*') ? 'جميع الصلاحيات بالكامل (*)' : `${(r.permissions || []).length} صلاحية مفعّلة`}
                  </div>
                </div>
                ${canManage ? `
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-role="${esc(r.id)}">تخصيص الصلاحيات</button>
                    ${r.id !== 'developer' && r.id !== 'super_admin' ? `<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-role="${esc(r.id)}">حذف</button>` : ''}
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="adm-settings-pane" data-upane="ranks">
        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>تخصيص رتب السائقين</h2>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addRankBtn">+ إضافة رتبة سائق</button>' : ''}
          </div>
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>الأولوية</th><th>اسم الرتبة</th><th>المعرّف</th><th>ملاحظات / مزايا</th><th>تحكم</th></tr></thead>
              <tbody>
                ${ranks.map((rk) => `
                  <tr>
                    <td><strong>#${esc(rk.priority || 1)}</strong></td>
                    <td><span class="adm-driver-rank" style="border-color:${esc(rk.color || '#eebc45')}66;color:${esc(rk.color || '#eebc45')};">${esc(rk.label)}</span></td>
                    <td dir="ltr"><code>${esc(rk.id)}</code></td>
                    <td>${esc(rk.notes || '—')}</td>
                    <td>
                      ${canManage ? `
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-rank="${esc(rk.id)}">تعديل</button>
                          <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-rank="${esc(rk.id)}">حذف</button>
                        </div>
                      ` : '—'}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;

    contentEl.querySelectorAll('[data-utab]').forEach((b) => {
      b.addEventListener('click', () => {
        const tgt = b.dataset.utab;
        contentEl.querySelectorAll('[data-utab]').forEach((x) => x.classList.toggle('active', x === b));
        contentEl.querySelectorAll('[data-upane]').forEach((p) => p.classList.toggle('active', p.dataset.upane === tgt));
      });
    });

    document.getElementById('usrSearch')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll('#usrTable tbody tr').forEach((tr) => {
        tr.style.display = !q || (tr.dataset.usrRow || '').includes(q) ? '' : 'none';
      });
    });

    document.getElementById('drvSearch')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll('#drvTable tbody tr').forEach((tr) => {
        tr.style.display = !q || (tr.dataset.drvRow || '').includes(q) ? '' : 'none';
      });
    });

    document.querySelectorAll('[data-quick-role]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await api(`/api/admin/users/${encodeURIComponent(sel.dataset.quickRole)}`, {
          method: 'PATCH',
          body: JSON.stringify({ role: sel.value })
        });
        showToast('تم تحديث رتبة العضو بنجاح');
        renderUsers();
      });
    });

    document.querySelectorAll('[data-quick-rank]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await api(`/api/admin/users/${encodeURIComponent(sel.dataset.quickRank)}`, {
          method: 'PATCH',
          body: JSON.stringify({ role: 'driver', driverRank: sel.value })
        });
        showToast('تم تحديث رتبة السائق بنجاح');
        renderUsers();
      });
    });

    function openRoleModal(role = null) {
      const isEdit = Boolean(role);
      const isSuper = role?.id === 'super_admin';
      const activePerms = new Set(role?.permissions || []);
      openModal(isEdit ? `تخصيص الرتبة: ${role.label}` : 'إنشاء رتبة إدارية جديدة', `
        <form id="roleEditorForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>معرّف الرتبة (بالإنجليزية)</label><input id="reId" class="adm-input" dir="ltr" value="${esc(role?.id || '')}" ${isEdit ? 'disabled' : 'required'} placeholder="vip_coordinator"></div>
            <div class="adm-field"><label>اسم الرتبة بالعربي</label><input id="reLabel" class="adm-input" value="${esc(role?.label || '')}" required placeholder="منسق كبار الشخصيات"></div>
            <div class="adm-field"><label>لون الشارة (Hex)</label><input id="reColor" class="adm-input" dir="ltr" value="${esc(role?.color || '#eebc45')}"></div>
          </div>
          ${isSuper ? '<div class="adm-panel" style="color:var(--gold);font-size:13px;">رتبة المدير العام تمتلك جميع الصلاحيات تلقائياً (*).</div>' : `
            <div style="display:grid;gap:12px;max-height:320px;overflow-y:auto;margin-bottom:14px;">
              ${Object.entries(permGroups).map(([grp, items]) => `
                <div style="padding:10px 12px;background:#090909;border:1px solid var(--border-soft);border-radius:4px;">
                  <strong style="display:block;font-size:12.5px;color:var(--gold);margin-bottom:8px;">${esc(grp)}</strong>
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:6px;">
                    ${items.map((pm) => `
                      <label style="display:flex;align-items:center;gap:7px;font-size:12.5px;cursor:pointer;">
                        <input type="checkbox" class="re-perm-cb" value="${esc(pm.id)}" ${activePerms.has(pm.id) ? 'checked' : ''}>
                        <span>${esc(pm.label)}</span>
                      </label>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          `}
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">حفظ الرتبة والصلاحيات</button>
        </form>
      `);
      document.getElementById('roleEditorForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const rid = document.getElementById('reId').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const permissions = isSuper ? ['*'] : [...document.querySelectorAll('.re-perm-cb:checked')].map((x) => x.value);
        await api(`/api/admin/rbac/roles/${encodeURIComponent(rid)}`, {
          method: 'PUT',
          body: JSON.stringify({
            label: document.getElementById('reLabel').value,
            color: document.getElementById('reColor').value,
            permissions
          })
        });
        closeModal();
        showToast('تم حفظ الرتبة والصلاحيات');
        renderUsers();
      });
    }

    function openRankModal(rank = null) {
      const isEdit = Boolean(rank);
      openModal(isEdit ? `تعديل رتبة السائق: ${rank.label}` : 'إضافة رتبة سائق جديدة', `
        <form id="rankEditorForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>المعرّف (بالإنجليزية)</label><input id="rkId" class="adm-input" dir="ltr" value="${esc(rank?.id || '')}" ${isEdit ? 'disabled' : 'required'} placeholder="royal_captain"></div>
            <div class="adm-field"><label>اسم الرتبة</label><input id="rkLabel" class="adm-input" value="${esc(rank?.label || '')}" required placeholder="كابتن ملكي VIP"></div>
            <div class="adm-field"><label>لون الشارة (Hex)</label><input id="rkColor" class="adm-input" dir="ltr" value="${esc(rank?.color || '#eebc45')}"></div>
            <div class="adm-field"><label>ترتيب الأولوية (1 = الأعلى)</label><input id="rkPrio" type="number" min="1" max="99" class="adm-input" value="${esc(rank?.priority || 3)}"></div>
          </div>
          <div class="adm-field"><label>ملاحظات ومزايا الرتبة</label><input id="rkNotes" class="adm-input" value="${esc(rank?.notes || '')}" placeholder="مثال: أولوية رحلات المطار ومرسيدس S500"></div>
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">حفظ رتبة السائق</button>
        </form>
      `);
      document.getElementById('rankEditorForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const rkid = document.getElementById('rkId').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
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

    document.getElementById('addRoleBtn')?.addEventListener('click', () => openRoleModal(null));
    document.querySelectorAll('[data-edit-role]').forEach((b) => b.addEventListener('click', () => openRoleModal(roles.find((r) => r.id === b.dataset.editRole))));
    document.querySelectorAll('[data-del-role]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await window.AdmUI.confirm({ title: 'حذف الرتبة', message: 'هل تريد حذف هذه الرتبة المخصصة؟', danger: true });
      if (!ok) return;
      await api(`/api/admin/rbac/roles/${encodeURIComponent(b.dataset.delRole)}`, { method: 'DELETE' });
      showToast('تم حذف الرتبة', 'warning');
      renderUsers();
    }));

    document.getElementById('addRankBtn')?.addEventListener('click', () => openRankModal(null));
    document.querySelectorAll('[data-edit-rank]').forEach((b) => b.addEventListener('click', () => openRankModal(ranks.find((r) => r.id === b.dataset.editRank))));
    document.querySelectorAll('[data-del-rank]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await window.AdmUI.confirm({ title: 'حذف رتبة السائق', message: 'هل تريد حذف رتبة السائق هذه؟', danger: true });
      if (!ok) return;
      await api(`/api/admin/rbac/driver-ranks/${encodeURIComponent(b.dataset.delRank)}`, { method: 'DELETE' });
      showToast('تم حذف رتبة السائق', 'warning');
      renderUsers();
    }));

    function openUserModal(user = null, presetRole = '') {
      const isEdit = Boolean(user);
      const effectiveRole = user?.role || presetRole || 'booking_agent';
      openModal(isEdit ? `تعديل العضو: ${user.name}` : (presetRole === 'driver' ? 'إضافة سائق جديد' : 'إضافة إداري جديد'), `
        <form id="userForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>الاسم الكامل</label><input id="uName" class="adm-input" value="${esc(user?.name || '')}" required></div>
            ${!isEdit ? `<div class="adm-field"><label>البريد الإلكتروني</label><input id="uEmail" type="email" dir="ltr" class="adm-input" required></div>` : `<div class="adm-field"><label>البريد الإلكتروني</label><input class="adm-input" dir="ltr" value="${esc(user.email)}" disabled></div>`}
            <div class="adm-field">
              <label>الدور / الصلاحية</label>
              <select id="uRole" class="adm-select">
                ${roles.filter((r) => presetRole === 'driver' ? r.id === 'driver' : (presetRole === 'admin' ? r.id !== 'driver' : true)).map((r) => `<option value="${esc(r.id)}" ${effectiveRole === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
              </select>
            </div>
            <div class="adm-field">
              <label>رتبة السائق (للسائقين والتشغيل)</label>
              <select id="uDriverRank" class="adm-select">
                <option value="">بدون رتبة سائق</option>
                ${ranks.map((rk) => `<option value="${esc(rk.id)}" ${user?.driverRank === rk.id ? 'selected' : ''}>${esc(rk.label)}</option>`).join('')}
              </select>
            </div>
            <div class="adm-field">
              <label>رقم الجوال</label>
              <input id="uPhone" dir="ltr" class="adm-input" placeholder="+2010..." value="${esc(user?.phone || '')}">
            </div>
            <div class="adm-field">
              <label>السيارة المخصّصة (اختياري)</label>
              <select id="uAssignedCar" class="adm-select">
                <option value="">غير محددة</option>
                ${cars.map((c) => `<option value="${esc(c.id)}" ${user?.assignedCarId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="adm-field">
            <label>${isEdit ? 'كلمة مرور جديدة (اختياري - 8 أحرف على الأقل)' : 'كلمة المرور (8 أحرف على الأقل)'}</label>
            <input id="uPass" type="password" dir="ltr" class="adm-input" ${isEdit ? '' : 'required'}>
          </div>
          ${isEdit ? `
            <label class="adm-toggle-card" style="margin-bottom:16px;">
              <span><strong>تفعيل الحساب</strong><br><small style="color:var(--muted);">السماح للعضو بالدخول واستلام المهام</small></span>
              <span class="adm-switch">
                <input type="checkbox" id="uActive" ${user.active ? 'checked' : ''}>
                <span class="adm-switch-track" aria-hidden="true"></span>
              </span>
            </label>
          ` : ''}
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isEdit ? 'حفظ التعديلات' : 'إنشاء الحساب'}</button>
        </form>
      `);
      document.getElementById('userForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const common = {
          name: document.getElementById('uName').value,
          role: document.getElementById('uRole').value,
          driverRank: document.getElementById('uDriverRank').value,
          phone: document.getElementById('uPhone').value,
          assignedCarId: document.getElementById('uAssignedCar').value
        };
        if (isEdit) {
          await api(`/api/admin/users/${encodeURIComponent(user.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              ...common,
              active: document.getElementById('uActive').checked,
              password: document.getElementById('uPass').value || undefined
            })
          });
          showToast('تم تحديث بيانات العضو بنجاح');
        } else {
          await api('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify({
              ...common,
              email: document.getElementById('uEmail').value,
              password: document.getElementById('uPass').value
            })
          });
          showToast('تم إنشاء الحساب بنجاح');
        }
        closeModal();
        renderUsers();
      });
    }

    if (canManage) {
      document.getElementById('addAdminBtn')?.addEventListener('click', () => openUserModal(null, 'admin'));
      document.getElementById('addDriverBtn')?.addEventListener('click', () => openUserModal(null, 'driver'));
      contentEl.querySelectorAll('[data-dm-driver]').forEach((b) => {
        b.addEventListener('click', () => {
          const drv = data.users.find((x) => x.id === b.dataset.dmDriver);
          if (!drv) return;
          openModal(`رسالة مباشرة (DM) إلى السائق: ${drv.name}`, `
            <form id="dmDriverForm">
              <div class="adm-field"><label>الموضوع</label><input id="dmDrvSub" class="adm-input" value="توجيه مباشر من الإدارة" required></div>
              <div class="adm-field"><label>نص الرسالة</label><textarea id="dmDrvMsg" class="adm-textarea" rows="3" placeholder="اكتب رسالتك المباشرة للسائق..." required></textarea></div>
              <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">إرسال الرسالة المباشرة</button>
            </form>
          `);
          document.getElementById('dmDriverForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            await api('/api/admin/support/dm', {
              method: 'POST',
              body: JSON.stringify({
                driverId: drv.id,
                subject: document.getElementById('dmDrvSub').value,
                message: document.getElementById('dmDrvMsg').value
              })
            });
            closeModal();
            showToast(`تم إرسال رسالة DM إلى ${drv.name}`);
          });
        });
      });
      contentEl.querySelectorAll('[data-edit-user]').forEach((b) => {
        b.addEventListener('click', () => openUserModal(data.users.find((x) => x.id === b.dataset.editUser)));
      });
      contentEl.querySelectorAll('[data-del-user]').forEach((b) => {
        b.addEventListener('click', async () => {
          const ok = await window.AdmUI.confirm({
            title: 'حذف حساب إداري',
            message: 'هل تريد حذف هذا الحساب وصلاحياته نهائياً؟',
            confirmText: 'حذف الحساب',
            cancelText: 'إلغاء',
            danger: true
          });
          if (!ok) return;
          await api(`/api/admin/users/${encodeURIComponent(b.dataset.delUser)}`, { method: 'DELETE' });
          showToast('تم حذف الحساب', 'warning');
          renderUsers();
        });
      });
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
              ? `<div><span class="badge badge-contacted" style="margin-top:3px;">سائق: ${esc(c.driverRankLabel || 'سائق معتمد')}</span></div>`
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
          openModal(`تحكم كامل بالعميل: ${cust.name}`, `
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
        const logoBlock = showLogo ? `<div style="margin-bottom:10px;"><img src="/assets/logo.png" alt="EIGHTY EIGHT" style="height:32px;width:auto;"></div>` : '';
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
    showMailList();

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
          logoUrl: '/assets/logo.png',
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
            showLogo: true, logoUrl: '/assets/logo.png', logoWidth: 44, logoRadius: 6,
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
          const logoSrc = resolveAssetUrl(b.logoUrl || '/assets/logo.png', forPreview);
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
            <div class="adm-field" style="margin:0;"><label>رابط الشعار (Logo URL)</label><input id="ebHLogoUrl" dir="ltr" class="adm-input" value="${esc(b.logoUrl || '/assets/logo.png')}"></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <label class="adm-btn adm-btn-ghost adm-btn-sm" style="cursor:pointer;">رفع شعار<input type="file" id="ebHLogoFile" accept="image/*" style="display:none;"></label>
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-eb-logo-pre="/assets/logo.png">شعار 88</button>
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

      document.getElementById('cmBackToInbox')?.addEventListener('click', () => { activeFolder = 'inbox'; showMailList(); });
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
    const todayStr = new Date().toISOString().slice(0, 10);
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    let viewMode = 'table';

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
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="schViewToggleBtn">عرض كبطاقات</button>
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
                ${drivers.map((d) => `<option value="${esc(d.id)}" ${t.driverId === d.id ? 'selected' : ''}>${esc(d.name)} (${esc(d.driverRankLabel)})</option>`).join('')}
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
      viewToggleBtn.textContent = viewMode === 'table' ? 'عرض كبطاقات' : 'عرض كجدول كامل';
      draw();
    });
    draw();
  }

  async function renderSupportChats() {
    const [tData, dData] = await Promise.all([
      api('/api/admin/support/threads'),
      state.user?.role === 'driver' ? Promise.resolve({ drivers: [] }) : api('/api/admin/drivers').catch(() => ({ drivers: [] }))
    ]);
    const threads = tData.threads || [];
    const drivers = dData.drivers || [];
    let activeId = threads[0]?.id || null;
    let statusFilter = 'all';

    const CAT_LABELS = { general: 'دعم عام', driver: 'تنسيق السائق', booking: 'متابعة حجز', vip: 'خدمة VIP' };
    const ST_LABELS = { open: 'مفتوحة', resolved: 'تم الحل', closed: 'مغلقة' };

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>مركز محادثات الدعم والسائقين (${threads.length})</h2>
          <div class="adm-toolbar">
            <input type="search" id="supSearchInput" class="adm-input" placeholder="ابحث في المحادثات..." style="width:200px;">
            <a href="/support" target="_blank" class="adm-btn adm-btn-ghost adm-btn-sm">صفحة الدعم الكاملة</a>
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
                <strong>${esc(m.senderName)} (${m.senderRole === 'customer' ? 'العميل' : m.senderRole === 'ai' ? 'المستشار الذكي AI' : m.senderRole === 'driver' ? 'السائق' : 'الدعم'})</strong>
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
        renderSupportChats();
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
        renderSupportChats();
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
        renderSupportChats();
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
    document.getElementById('supRefreshBtn').addEventListener('click', renderSupportChats);
    drawList();
    if (activeId) await loadThread(activeId);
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

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">أكواد الخصم</div><div class="kpi-val">${esc(coupons.length)}</div><div class="kpi-sub">${esc(activeCnt)} كوبون نشط</div></div>
        <div class="kpi-card"><div class="kpi-label">إجمالي الاستخدامات</div><div class="kpi-val">${esc(totalUses)}</div><div class="kpi-sub">خصومات مطبقة بالحجوزات</div></div>
        <div class="kpi-card"><div class="kpi-label">إجمالي أرصدة المحافظ</div><div class="kpi-val" dir="ltr">$${esc(totalWalletUsd)}</div><div class="kpi-sub">موزعة على ${esc(customers.length)} عميل</div></div>
        <div class="kpi-card"><div class="kpi-label">حركات المحفظة</div><div class="kpi-val">${esc(txs.length)}</div><div class="kpi-sub">إيداع يدوي وخصم حجوزات</div></div>
      </div>

      <div class="adm-panel">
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
      </div>

      <div class="adm-panel">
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
      </div>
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

  const TAB_HANDLERS = {
    overview: { title: 'نظرة عامة', fn: renderOverview },
    analytics: { title: 'إحصائيات الزوار والخريطة العالمية', fn: renderAnalytics },
    bookings: { title: 'إدارة الحجوزات والتحكم الكامل', fn: renderBookings },
    schedules: { title: 'الجداول ومهام السائقين', fn: renderSchedules },
    support: { title: 'محادثات الدعم والسائقين', fn: renderSupportChats },
    advisor_chats: { title: 'محادثات المستشار الذكي', fn: renderAdvisorChats },
    refunds: { title: 'طلبات الاسترجاع', fn: renderRefunds },
    coupons: { title: 'الكوبونات والمحفظة اليدوية', fn: renderCoupons },
    inbox: { title: 'البريد والقوالب (@88eg.xyz)', fn: renderInbox },
    fleet: { title: 'إدارة وتخصيص الأسطول', fn: renderFleet },
    locations: { title: 'خريطة القاهرة', fn: renderLocations },
    flights: { title: 'الطيران والكاش', fn: renderFlights },
    settings: { title: 'الإعدادات والأسعار', fn: renderSettings },
    users: { title: 'الفريق والرتب والسائقين', fn: renderUsers },
    customers: { title: 'إدارة بيانات العملاء', fn: renderCustomers },
    tools: { title: 'أدوات النظام والتقارير', fn: renderTools },
    audit: { title: 'سجل التدقيق', fn: renderAudit }
  };

  async function switchTab(tab) {
    if (admLeafletMap) {
      admLeafletMap.remove();
      admLeafletMap = null;
    }
    state.activeTab = tab;
    sidebarEl.classList.remove('open');
    document.querySelectorAll('.adm-nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    const handler = TAB_HANDLERS[tab] || TAB_HANDLERS.overview;
    titleEl.textContent = handler.title;
    contentEl.innerHTML = '<div class="adm-panel">جارٍ التحميل...</div>';
    try {
      await handler.fn();
      window.AdmUI?.enhanceControls(contentEl);
    } catch (err) {
      contentEl.innerHTML = `<div class="adm-panel" style="color:var(--danger);">${esc(err.message)}</div>`;
    }
  }

  document.getElementById('admQuickRefresh')?.addEventListener('click', () => {
    switchTab(state.activeTab || 'overview');
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    window.location.replace('/account?next=/admin');
  });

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

      document.querySelectorAll('.adm-nav-btn').forEach((btn) => {
        const perm = btn.dataset.perm;
        if (perm && !hasPerm(perm)) {
          btn.hidden = true;
        } else {
          btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        }
      });
      await switchTab(state.user.role === 'driver' ? 'schedules' : 'overview');
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        contentEl.innerHTML = `<div class="adm-panel" style="color:var(--danger);">${esc(err.message)}</div>`;
      }
    }
  }

  init();
})();
