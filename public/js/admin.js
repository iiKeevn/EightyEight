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
    const c = String(code || '').toLowerCase();
    if (!/^[a-z]{2}$/.test(c) || c === 'xx') return '';
    return `<img class="adm-rank-flag" src="https://flagcdn.com/w40/${esc(c)}.png" alt="${esc(c.toUpperCase())}">`;
  }

  async function renderOverview() {
    const [data, analytics] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/analytics').catch(() => null)
    ]);
    const b = data.bookings || {};
    const t = analytics?.totals || {};
    const topCountries = (analytics?.topCountries || []).slice(0, 5);
    const maxCountryVisits = Math.max(1, ...(topCountries.map((c) => c.visits)));

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">زيارات الموقع (الإجمالي)</div><div class="kpi-val">${esc(t.allVisits || 0)}</div><div class="kpi-sub">اليوم: ${esc(t.todayVisits || 0)} | فريدون: ${esc(t.uniqueVisitors || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">إجمالي الحجوزات</div><div class="kpi-val">${esc(b.total || 0)}</div><div class="kpi-sub">قيد المراجعة: ${esc(b.pending || 0)} | مؤكد: ${esc(b.confirmed || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">العملاء المسجلون</div><div class="kpi-val">${esc(t.customersCount || 0)}</div><div class="kpi-sub">سيارات الأسطول: ${esc(data.fleetCount)}</div></div>
        <div class="kpi-card"><div class="kpi-label">أكثر دولة دخولاً</div><div class="kpi-val" style="font-size:22px;">${topCountries[0] ? `${renderCountryFlag(topCountries[0].countryCode)} ${esc(topCountries[0].countryName)}` : '—'}</div><div class="kpi-sub">${topCountries[0] ? `${esc(topCountries[0].visits)} زيارة` : 'في انتظار الزيارات'}</div></div>
      </div>

      ${topCountries.length ? `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>أكثر الدول زيارة (آخر 30 يوم)</h2>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="jumpAnalyticsBtn">عرض الإحصائيات الكاملة</button>
        </div>
        <div class="adm-rank-list">
          ${topCountries.map((c) => `
            <div class="adm-rank-item">
              <div class="adm-rank-top">
                <span class="adm-rank-name">${renderCountryFlag(c.countryCode)}<span>${esc(c.countryName)}</span></span>
                <span style="color:var(--gold);font-weight:800;">${esc(c.visits)} زيارة (${esc(c.uniqueVisitors)} زائر)</span>
              </div>
              <div class="adm-progress"><i style="width:${Math.max(4, Math.round((c.visits / maxCountryVisits) * 100))}%"></i></div>
            </div>
          `).join('')}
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
  }

  async function renderAnalytics() {
    const data = await api('/api/admin/analytics');
    const t = data.totals || {};
    const trend = data.dailyTrend || [];
    const maxTrend = Math.max(1, ...trend.map((d) => d.visits));
    const countries = data.topCountries || [];
    const maxCountry = Math.max(1, ...countries.map((c) => c.visits));
    const pages = data.topPages || [];
    const maxPage = Math.max(1, ...pages.map((p) => p.visits));
    const devs = data.devices || { mobile: 0, desktop: 0, tablet: 0 };
    const totalDev = Math.max(1, devs.mobile + devs.desktop + devs.tablet);

    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">إجمالي الزيارات</div><div class="kpi-val">${esc(t.allVisits || 0)}</div><div class="kpi-sub">منذ تفعيل التتبع</div></div>
        <div class="kpi-card"><div class="kpi-label">الزوار الفريدون</div><div class="kpi-val">${esc(t.uniqueVisitors || 0)}</div><div class="kpi-sub">زوار اليوم الفريدون: ${esc(t.todayUnique || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">زيارات اليوم</div><div class="kpi-val">${esc(t.todayVisits || 0)}</div><div class="kpi-sub">آخر 7 أيام: ${esc(t.weekVisits || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">العملاء المسجلون</div><div class="kpi-val">${esc(t.customersCount || 0)}</div><div class="kpi-sub">حسابات بوابة العملاء</div></div>
      </div>

      <div class="adm-panel">
        <div class="adm-panel-head"><h2>حركة الزيارات اليومية (آخر 14 يوم)</h2></div>
        <div class="adm-chart">
          ${trend.map((d) => {
            const pct = Math.max(4, Math.round((d.visits / maxTrend) * 100));
            return `
              <div class="adm-bar-col" title="${esc(d.day)}: ${esc(d.visits)} زيارة">
                <span class="adm-bar-val">${esc(d.visits)}</span>
                <div class="adm-bar-fill" style="height:${pct}%;"></div>
                <span class="adm-bar-lbl">${esc(d.day.slice(5))}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="adm-analytics-grid">
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>أكثر الدول دخولاً (آخر 30 يوم)</h2></div>
          <div class="adm-rank-list">
            ${countries.length ? countries.map((c) => `
              <div class="adm-rank-item">
                <div class="adm-rank-top">
                  <span class="adm-rank-name">${renderCountryFlag(c.countryCode)}<span>${esc(c.countryName)}</span></span>
                  <span style="color:var(--gold);font-weight:800;">${esc(c.visits)} زيارة · ${esc(c.uniqueVisitors)} زائر</span>
                </div>
                <div class="adm-progress"><i style="width:${Math.max(4, Math.round((c.visits / maxCountry) * 100))}%"></i></div>
              </div>
            `).join('') : '<p style="color:var(--muted);margin:0;">لا توجد بيانات دول بعد.</p>'}
          </div>
        </div>

        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>أكثر الصفحات زيارة والأجهزة</h2></div>
          <div class="adm-rank-list" style="margin-bottom:18px;">
            ${pages.length ? pages.map((p) => `
              <div class="adm-rank-item">
                <div class="adm-rank-top">
                  <code dir="ltr">${esc(p.path)}</code>
                  <span style="color:var(--gold);font-weight:800;">${esc(p.visits)}</span>
                </div>
                <div class="adm-progress"><i style="width:${Math.max(4, Math.round((p.visits / maxPage) * 100))}%"></i></div>
              </div>
            `).join('') : '<p style="color:var(--muted);margin:0;">لا توجد بيانات صفحات بعد.</p>'}
          </div>
          <div class="adm-dev-pills">
            <div class="adm-dev-box"><strong>${Math.round((devs.mobile / totalDev) * 100)}%</strong><span>جوال (${esc(devs.mobile)})</span></div>
            <div class="adm-dev-box"><strong>${Math.round((devs.desktop / totalDev) * 100)}%</strong><span>كمبيوتر (${esc(devs.desktop)})</span></div>
            <div class="adm-dev-box"><strong>${Math.round((devs.tablet / totalDev) * 100)}%</strong><span>تابلت (${esc(devs.tablet)})</span></div>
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
          <h2>إدارة الحجوزات والتحكم الكامل (${state.bookings.length})</h2>
          <div class="adm-toolbar">
            <input type="search" id="bookSearch" class="adm-input" placeholder="بحث بالاسم أو الجوال أو السيارة..." style="width:220px;">
            <select id="bookStatusFilter" class="adm-select" style="width:150px;">
              <option value="all">كل الحالات</option>
              <option value="pending">قيد المراجعة</option>
              <option value="contacted">تم التواصل</option>
              <option value="confirmed">مؤكد</option>
              <option value="cancelled">ملغى</option>
            </select>
            <select id="bookDriverFilter" class="adm-select" style="width:165px;">
              <option value="all">كل السائقين</option>
              <option value="unassigned">بدون سائق</option>
              ${state.drivers.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
            </select>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addBookingBtn">حجز يدوي جديد</button>' : ''}
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="exportBookingsCsv">تصدير CSV</button>
          </div>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل</th><th>السيارة والخدمة</th><th>الموعد والمسار</th><th>السائق والتنفيذ</th><th>السعر والحالة</th><th>تحكم</th></tr></thead>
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
      openModal(isEdit ? `التحكم الكامل بالحجز: ${item.details?.name || ''}` : 'إنشاء حجز يدوي جديد', `
        ${isEdit && item.details?.details ? `<pre style="white-space:pre-wrap;background:#09090b;padding:13px;border-radius:11px;border:1px solid var(--border-soft);font-size:12.5px;line-height:1.7;margin:0 0 14px;">${esc(item.details.details)}</pre>` : ''}
        <form id="bookingEditForm">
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
                <option value="reception" ${item?.serviceType === 'reception' ? 'selected' : ''}>استقبال كمفورت بالمطار</option>
                <option value="farewell" ${item?.serviceType === 'farewell' ? 'selected' : ''}>توديع كمفورت بالمطار</option>
                <option value="both" ${item?.serviceType === 'both' ? 'selected' : ''}>سيارة + كمفورت المطار</option>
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
                <option value="cancelled" ${item?.status === 'cancelled' ? 'selected' : ''}>ملغى</option>
              </select>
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
            ` : ''}
          </div>
          <div class="adm-field">
            <label>ملاحظات فريق العمل والتشغيل</label>
            <textarea id="editBookNotes" class="adm-textarea" rows="3">${esc(item?.staffNotes || '')}</textarea>
          </div>
          <div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;">
            <button type="submit" class="adm-btn adm-btn-primary">${isEdit ? 'حفظ التغييرات الكاملة' : 'إنشاء الحجز'}</button>
            ${isEdit ? '<button type="button" class="adm-btn adm-btn-danger" id="deleteBookBtn">حذف الطلب</button>' : ''}
          </div>
        </form>
      `);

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
          pickupDate: document.getElementById('bkDate').value,
          pickupTime: document.getElementById('bkTime').value,
          pickupLocation: document.getElementById('bkPickup').value,
          dropoffLocation: document.getElementById('bkDropoff').value,
          status: document.getElementById('editBookStatus').value,
          staffNotes: document.getElementById('editBookNotes').value
        };
        if (isEdit) {
          payload.driverStatus = document.getElementById('bkDriverStatus').value;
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

    document.getElementById('addBookingBtn')?.addEventListener('click', () => openBookingModal());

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
        return `
          <tr>
            <td>
              <strong>${esc(b.details?.name || 'عميل')}</strong>
              <div dir="ltr" style="font-size:12px;color:var(--muted);">${esc(b.details?.phone || '—')}</div>
            </td>
            <td>
              <div class="adm-car-mini">
                ${carObj?.image ? `<img src="${esc(carObj.image)}" alt="">` : ''}
                <div>
                  <strong style="font-size:13px;">${esc(b.carName || 'غير محددة')}</strong>
                  <div style="font-size:11.5px;color:var(--muted);">${esc(b.serviceType === 'both' ? 'سيارة + كمفورت' : b.serviceType === 'reception' ? 'كمفورت استقبال' : b.serviceType === 'farewell' ? 'كمفورت توديع' : 'سيارة بالسائق')}</div>
                </div>
              </div>
            </td>
            <td>
              <div style="font-size:12.5px;font-weight:700;" dir="ltr">${esc(b.pickupDate || fmtDate(b.createdAt))}${b.pickupTime ? ` · ${esc(b.pickupTime)}` : ''}</div>
              ${(b.pickupLocation || b.dropoffLocation) ? `<div style="font-size:11.5px;color:var(--muted);">${esc(b.pickupLocation || '—')} ← ${esc(b.dropoffLocation || '—')}</div>` : ''}
            </td>
            <td>
              <div><strong>${esc(b.driverName || 'لم يُعيّن بعد')}</strong></div>
              <div style="margin-top:4px;">${driverTaskBadge(b.driverStatus)}</div>
            </td>
            <td>
              <div style="font-weight:800;color:var(--gold);margin-bottom:4px;">${b.priceUsd ? `$${esc(b.priceUsd)}` : 'حسب العرض'}</div>
              ${statusBadge(b.status)}
            </td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-view-booking="${esc(b.id)}">تحكم كامل</button>
                ${canManage ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pick-status="${esc(b.id)}">الحالة</button>` : ''}
                ${canManage && state.drivers.length ? `<button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-pick-driver="${esc(b.id)}">السائق</button>` : ''}
                ${b.details?.phone ? `<a class="adm-btn adm-btn-ghost adm-btn-sm" href="https://wa.me/${esc(String(b.details.phone).replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب</a>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('') : '<tr><td colspan="6" style="color:var(--muted);">لا توجد نتائج مطابقة.</td></tr>';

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
      sedan: 'سيدان عملية'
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
      openModal(isEdit ? `تعديل السيارة: ${car.name}` : 'إضافة سيارة جديدة للأسطول', `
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
            <div class="adm-field"><label>عدد الركاب</label><input id="cSeats" type="number" min="1" max="20" class="adm-input" value="${esc(car?.seats ?? 4)}"></div>
            <div class="adm-field"><label>عدد الحقائب</label><input id="cLug" type="number" min="0" max="20" class="adm-input" value="${esc(car?.luggage ?? 3)}"></div>
          </div>
          <div class="adm-field"><label>مسار الصورة</label><input id="cImg" class="adm-input" dir="ltr" value="${esc(car?.image || '/assets/fleet/toyota-fortuner-2025.jpg')}"></div>
          <div class="adm-field"><label>المميزات (مفصولة بفاصلة ,)</label><input id="cHigh" class="adm-input" value="${esc((car?.highlights || []).join(', '))}"></div>
          <div class="adm-field"><label>الوصف التسويقي للسيارة</label><textarea id="cDesc" class="adm-textarea" rows="3">${esc(car?.description || '')}</textarea></div>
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
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isEdit ? 'حفظ تعديلات السيارة' : 'إضافة السيارة للأسطول'}</button>
        </form>
      `);
      document.getElementById('carForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          name: document.getElementById('cName').value,
          category: document.getElementById('cCat').value,
          year: document.getElementById('cYear').value,
          dailyRateUsd: Number(document.getElementById('cRate').value) || 0,
          seats: Number(document.getElementById('cSeats').value) || 4,
          luggage: Number(document.getElementById('cLug').value) || 3,
          image: document.getElementById('cImg').value,
          highlights: document.getElementById('cHigh').value,
          description: document.getElementById('cDesc').value,
          featured: document.getElementById('cFeat').checked,
          hidden: document.getElementById('cHidden').checked
        };
        if (isEdit) {
          await api(`/api/admin/fleet/${encodeURIComponent(car.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
          showToast('تم تحديث بيانات السيارة بنجاح');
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
        if (activeCat !== 'all' && String(c.category || '').toLowerCase() !== activeCat) return false;
        if (q && !`${c.name} ${c.categoryLabel || c.category} ${c.year || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });

      gridEl.innerHTML = rows.length ? rows.map((c) => `
        <article class="adm-fleet-card ${c.hidden ? 'is-hidden' : ''}">
          <div class="adm-fleet-media">
            <img src="${esc(c.image || '/assets/logo.png')}" alt="${esc(c.name)}" loading="lazy" onerror="this.src='/assets/logo.png'">
            <div class="adm-fleet-badges">
              <span class="badge ${c.hidden ? 'badge-cancelled' : 'badge-confirmed'}">${c.hidden ? 'مخفية' : 'ظاهرة'}</span>
              ${c.featured ? '<span class="adm-fleet-feat">مميزة VIP</span>' : ''}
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
    const data = await api('/api/admin/settings');
    const c = data.comfort || {};
    const p = c.pricing || {};
    const s = data.siteSettings || {};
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
      ['fComfort', 'خدمة المسار السريع / كمفورت', '/comfort', s.comfortPageEnabled !== 'false'],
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
      ['nComfort', 'رابط المسار السريع', 'إظهار رابط «المسار السريع» في الناف بار', s.navShowComfort !== 'false'],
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
          <button type="button" class="adm-settings-tab" data-st-tab="comfort">الأسعار والكمفورت</button>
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
            <div class="adm-panel-head"><h2>تسعير خدمة المسار السريع (كمفورت المطار)</h2></div>
            <div class="adm-form-grid">
              <div class="adm-field"><label for="sSingle">سعر كمفورت (فرد واحد USD)</label><input id="sSingle" type="number" class="adm-input" value="${esc(p.singleUsd ?? 20)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sCouple">سعر كمفورت (فردين USD)</label><input id="sCouple" type="number" class="adm-input" value="${esc(p.coupleUsd ?? 35)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sGroup">سعر كمفورت (3+ أفراد للفرد USD)</label><input id="sGroup" type="number" class="adm-input" value="${esc(p.groupPerPersonUsd ?? 15)}" ${canEdit ? '' : 'disabled'}></div>
              <div class="adm-field"><label for="sVisa">رسوم الفيزا الاختيارية (USD)</label><input id="sVisa" type="number" class="adm-input" value="${esc(c.visaFeeUsd ?? 30)}" ${canEdit ? '' : 'disabled'}></div>
            </div>
            <div class="adm-field" style="margin-bottom:0;"><label for="sRule">شرط حجز كمفورت</label><input id="sRule" class="adm-input" value="${esc(c.bookingRule || '')}" ${canEdit ? '' : 'disabled'}></div>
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
    const roles = data.roles || [];
    const ranks = data.driverRanks || state.driverRanks || [];
    const cars = fData.cars || [];

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>فريق الإدارة والسائقون ونظام الرتب (RBAC)</h2>
          ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addUserBtn">إضافة عضو أو سائق جديد</button>' : ''}
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>الاسم</th><th>البريد الإلكتروني</th><th>الرتبة الإدارية</th><th>رتبة السائق / الجوال</th><th>الحالة</th><th>آخر دخول</th><th>إجراءات</th></tr></thead>
            <tbody>
              ${(data.users || []).map((u) => `
                <tr>
                  <td><strong>${esc(u.name)}</strong></td>
                  <td dir="ltr">${esc(u.email)}</td>
                  <td><span class="adm-role-pill">${esc(u.roleLabel)}</span></td>
                  <td>
                    ${u.driverRankLabel ? `<span class="adm-driver-rank">${esc(u.driverRankLabel)}</span>` : '<span style="color:var(--muted);">—</span>'}
                    ${u.phone ? `<div dir="ltr" style="font-size:12px;color:var(--muted);margin-top:3px;">${esc(u.phone)}</div>` : ''}
                  </td>
                  <td>${u.active ? '<span class="badge badge-confirmed">نشط</span>' : '<span class="badge badge-cancelled">معطل</span>'}</td>
                  <td>${esc(fmtDate(u.last_login_at))}</td>
                  <td>
                    ${canManage ? `
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-user="${esc(u.id)}">تعديل</button>
                        ${u.id !== state.user.id ? `<button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-user="${esc(u.id)}">حذف</button>` : ''}
                      </div>
                    ` : '—'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    function openUserModal(user = null) {
      const isEdit = Boolean(user);
      openModal(isEdit ? `تعديل العضو: ${user.name}` : 'إضافة عضو أو سائق جديد', `
        <form id="userForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>الاسم الكامل</label><input id="uName" class="adm-input" value="${esc(user?.name || '')}" required></div>
            ${!isEdit ? `<div class="adm-field"><label>البريد الإلكتروني</label><input id="uEmail" type="email" dir="ltr" class="adm-input" required></div>` : `<div class="adm-field"><label>البريد الإلكتروني</label><input class="adm-input" dir="ltr" value="${esc(user.email)}" disabled></div>`}
            <div class="adm-field">
              <label>الدور / الصلاحية</label>
              <select id="uRole" class="adm-select">
                ${roles.map((r) => `<option value="${esc(r.id)}" ${user?.role === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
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
      document.getElementById('addUserBtn').addEventListener('click', () => openUserModal());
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

  function renderAccount() {
    contentEl.innerHTML = `
      <div class="adm-panel" style="max-width:480px;">
        <div class="adm-panel-head"><h2>تغيير كلمة المرور الشخصية</h2></div>
        <form id="changePassForm">
          <div class="adm-field"><label>كلمة المرور الحالية</label><input id="cpCurr" type="password" dir="ltr" class="adm-input" required></div>
          <div class="adm-field"><label>كلمة المرور الجديدة (8 أحرف على الأقل)</label><input id="cpNew" type="password" dir="ltr" class="adm-input" required></div>
          <button type="submit" class="adm-btn adm-btn-primary">تحديث كلمة المرور</button>
        </form>
      </div>
    `;
    document.getElementById('changePassForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await api('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: document.getElementById('cpCurr').value,
          newPassword: document.getElementById('cpNew').value
        })
      });
      showToast('تم تغيير كلمة المرور بنجاح');
      e.target.reset();
    });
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
    const data = await api('/api/admin/inbox');
    const emails = data.emails || [];
    const sentEmails = data.sentEmails || [];
    const canManage = hasPerm('bookings.manage');
    const LABELS = { unread: 'غير مقروء', read: 'مقروء', replied: 'تم الرد' };
    const CLS = { unread: 'pending', read: 'contacted', replied: 'confirmed' };

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>البريد الإلكتروني (@88eg.xyz)</h2>
          <div class="adm-toolbar">
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm active" id="tabInboxIn">الوارد (${emails.length})</button>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="tabInboxOut">المرسل (${sentEmails.length})</button>
            ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="composeMailBtn">إرسال رسالة جديدة</button>' : ''}
          </div>
        </div>
        <div id="inboxTableWrap" class="adm-table-wrap"></div>
      </div>
    `;

    const wrap = document.getElementById('inboxTableWrap');
    const inBtn = document.getElementById('tabInboxIn');
    const outBtn = document.getElementById('tabInboxOut');

    function showInbound() {
      inBtn.style.borderColor = 'var(--gold)';
      outBtn.style.borderColor = '';
      wrap.innerHTML = `
        <table class="adm-table">
          <thead><tr><th>المرسل</th><th>إلى</th><th>الموضوع</th><th>الحالة</th><th>التاريخ</th><th>إجراء</th></tr></thead>
          <tbody>
            ${emails.length ? emails.map((m) => `
              <tr>
                <td dir="ltr"><strong>${esc(m.from_email)}</strong></td>
                <td dir="ltr">${esc(m.to_email)}</td>
                <td>${esc(m.subject || '—')}</td>
                <td><span class="badge badge-${esc(CLS[m.status] || 'pending')}">${esc(LABELS[m.status] || m.status)}</span></td>
                <td>${esc(fmtDate(m.created_at))}</td>
                <td><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-open-mail="${esc(m.id)}">عرض / رد</button></td>
              </tr>
            `).join('') : '<tr><td colspan="6" style="color:var(--muted);">لا توجد رسائل واردة بعد. فعّل Cloudflare Email Worker على @88eg.xyz لاستقبالها هنا.</td></tr>'}
          </tbody>
        </table>
      `;
      wrap.querySelectorAll('[data-open-mail]').forEach((b) => {
        b.addEventListener('click', () => {
          const m = emails.find((x) => x.id === b.dataset.openMail);
          if (!m) return;
          if (m.status === 'unread' && canManage) {
            api(`/api/admin/inbox/${encodeURIComponent(m.id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'read' }) }).catch(() => {});
          }
          openModal(m.subject || 'رسالة واردة', `
            <p style="font-size:13px;color:var(--muted);margin-top:0;">من: <strong dir="ltr">${esc(m.from_email)}</strong> | إلى: <span dir="ltr">${esc(m.to_email)}</span></p>
            <pre style="white-space:pre-wrap;background:#09090b;padding:14px;border-radius:10px;border:1px solid var(--border-soft);font-size:13px;line-height:1.7;">${esc(m.text_body || '(رسالة فارغة)')}</pre>
            ${m.reply_note ? `<p style="font-size:12.5px;color:var(--ok);">آخر رد مرسل: ${esc(m.reply_note)}</p>` : ''}
            ${canManage ? `
              <form id="mailReplyForm" style="margin-top:14px;">
                <div class="adm-field"><label>إرسال رد إلى العميل</label><textarea id="mailReplyText" class="adm-textarea" rows="3" placeholder="اكتب ردك هنا..." required></textarea></div>
                <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">إرسال الرد</button>
              </form>
            ` : ''}
          `);
          const form = document.getElementById('mailReplyForm');
          if (form) {
            form.addEventListener('submit', async (e) => {
              e.preventDefault();
              await api(`/api/admin/inbox/${encodeURIComponent(m.id)}/reply`, {
                method: 'POST',
                body: JSON.stringify({ replyText: document.getElementById('mailReplyText').value })
              });
              closeModal();
              showToast('تم إرسال الرد بنجاح');
              renderInbox();
            });
          }
        });
      });
    }

    function showSent() {
      outBtn.style.borderColor = 'var(--gold)';
      inBtn.style.borderColor = '';
      wrap.innerHTML = `
        <table class="adm-table">
          <thead><tr><th>من</th><th>إلى</th><th>الموضوع</th><th>المزود / المعرّف</th><th>بواسطة</th><th>التاريخ</th></tr></thead>
          <tbody>
            ${sentEmails.length ? sentEmails.map((s) => `
              <tr>
                <td dir="ltr">${esc(s.from_email)}</td>
                <td dir="ltr"><strong>${esc(s.to_email)}</strong></td>
                <td>${esc(s.subject)}</td>
                <td dir="ltr"><code>${esc(s.provider || 'resend')}${s.provider_id ? ' · ' + esc(String(s.provider_id).slice(0, 12)) : ''}</code></td>
                <td>${esc(s.sent_by || '—')}</td>
                <td>${esc(fmtDate(s.created_at))}</td>
              </tr>
            `).join('') : '<tr><td colspan="6" style="color:var(--muted);">لم يتم إرسال رسائل من لوحة التحكم بعد.</td></tr>'}
          </tbody>
        </table>
      `;
    }

    inBtn.addEventListener('click', showInbound);
    outBtn.addEventListener('click', showSent);
    showInbound();

    const composeBtn = document.getElementById('composeMailBtn');
    if (composeBtn) {
      composeBtn.addEventListener('click', () => {
        openModal('إرسال رسالة بريد جديدة (@88eg.xyz)', `
          <form id="composeMailForm">
            <div class="adm-form-grid">
              <div class="adm-field"><label>اسم المرسل</label><input id="cmFromName" class="adm-input" value="EIGHTY EIGHT" required></div>
              <div class="adm-field">
                <label>إيميل المرسل (@88eg.xyz)</label>
                <div style="display:flex;align-items:center;gap:6px;" dir="ltr">
                  <input id="cmPrefix" class="adm-input" value="info" placeholder="info" required>
                  <span style="color:var(--gold);font-weight:800;white-space:nowrap;">@88eg.xyz</span>
                </div>
              </div>
              <div class="adm-field"><label>إلى (بريد المستلم)</label><input id="cmTo" type="email" dir="ltr" class="adm-input" placeholder="client@gmail.com" required></div>
              <div class="adm-field"><label>الموضوع</label><input id="cmSubject" class="adm-input" placeholder="تأكيد حجزك في القاهرة" required></div>
              <div class="adm-field"><label>نص زر اختياري (CTA)</label><input id="cmCtaLabel" class="adm-input" placeholder="مثال: عرض الحجز"></div>
              <div class="adm-field"><label>رابط الزر (اختياري)</label><input id="cmCtaUrl" dir="ltr" class="adm-input" placeholder="https://88eg.xyz/booking"></div>
            </div>
            <div class="adm-field"><label>نص الرسالة</label><textarea id="cmBody" class="adm-textarea" rows="4" placeholder="مرحباً، يسعدنا تأكيد..." required></textarea></div>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:14px;cursor:pointer;">
              <input type="checkbox" id="cmTemplate" checked> استخدام قالب EIGHTY EIGHT الفاخر (أسود وذهبي)
            </label>

            <div style="margin-bottom:14px;">
              <div style="font-size:12.5px;font-weight:700;color:var(--gold);margin-bottom:6px;">معاينة حية للرسالة كما ستصل للعميل:</div>
              <div id="mailLivePreview" style="border:1px solid var(--border);border-radius:12px;overflow:hidden;background:#070708;"></div>
            </div>

            <button type="submit" id="cmSendBtn" class="adm-btn adm-btn-primary" style="width:100%;">إرسال الرسالة الآن</button>
          </form>
        `);

        const fields = ['cmFromName', 'cmPrefix', 'cmSubject', 'cmBody', 'cmCtaLabel', 'cmCtaUrl', 'cmTemplate'];
        function updatePreview() {
          const fromName = esc(document.getElementById('cmFromName').value.trim() || 'EIGHTY EIGHT');
          const prefix = esc((document.getElementById('cmPrefix').value.trim() || 'info').toLowerCase());
          const subject = esc(document.getElementById('cmSubject').value.trim() || 'موضوع الرسالة');
          const body = esc(document.getElementById('cmBody').value.trim() || 'سيظهر نص رسالتك هنا...').replace(/\n/g, '<br>');
          const ctaL = esc(document.getElementById('cmCtaLabel').value.trim());
          const ctaU = esc(document.getElementById('cmCtaUrl').value.trim());
          const useTpl = document.getElementById('cmTemplate').checked;
          const ctaHtml = ctaL && /^https?:\/\//i.test(ctaU)
            ? `<div style="margin-top:16px;"><span style="display:inline-block;background:linear-gradient(135deg,#ffd36a,#eebc45);color:#171003;font-weight:800;padding:10px 18px;border-radius:9px;font-size:13px;">${ctaL}</span></div>`
            : '';

          document.getElementById('mailLivePreview').innerHTML = useTpl
            ? `<div dir="rtl" style="padding:20px;background:#070708;">
                <div style="background:#0e0e11;border:1px solid rgba(238,188,69,.38);border-radius:12px;padding:20px;">
                  <div style="font-size:15px;font-weight:800;color:#eebc45;margin-bottom:8px;">${fromName}</div>
                  <div style="font-size:17px;font-weight:800;color:#fff;margin-bottom:10px;">${subject}</div>
                  <div style="color:#d2d7e0;font-size:13.5px;line-height:1.75;">${body}</div>
                  ${ctaHtml}
                  <hr style="border:0;border-top:1px solid rgba(255,255,255,.08);margin:16px 0 10px;">
                  <div style="font-size:11.5px;color:#8e95a3;">EIGHTY EIGHT · القاهرة، مصر · <span dir="ltr">${prefix}@88eg.xyz</span></div>
                </div>
              </div>`
            : `<div dir="rtl" style="padding:16px;background:#fff;color:#111;font-size:13.5px;line-height:1.75;">${body}${ctaHtml}</div>`;
        }

        fields.forEach((id) => {
          const el = document.getElementById(id);
          el?.addEventListener('input', updatePreview);
          el?.addEventListener('change', updatePreview);
        });
        updatePreview();

        document.getElementById('composeMailForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const sendBtn = document.getElementById('cmSendBtn');
          sendBtn.disabled = true;
          sendBtn.textContent = 'جارٍ الإرسال...';
          try {
            const res = await api('/api/admin/inbox/send', {
              method: 'POST',
              body: JSON.stringify({
                fromName: document.getElementById('cmFromName').value,
                fromPrefix: document.getElementById('cmPrefix').value,
                to: document.getElementById('cmTo').value,
                subject: document.getElementById('cmSubject').value,
                bodyText: document.getElementById('cmBody').value,
                ctaLabel: document.getElementById('cmCtaLabel').value,
                ctaUrl: document.getElementById('cmCtaUrl').value,
                useTemplate: document.getElementById('cmTemplate').checked
              })
            });
            closeModal();
            showToast(`تم إرسال الرسالة بنجاح (${res.provider || 'sent'})`);
            renderInbox();
          } catch (err) {
            showToast(err.message);
          } finally {
            sendBtn.disabled = false;
            sendBtn.textContent = 'إرسال الرسالة الآن';
          }
        });
      });
    }
  }

  async function renderSchedules() {
    const isDriver = state.user?.role === 'driver';
    const [sData, dData] = await Promise.all([
      api('/api/admin/schedules'),
      api('/api/admin/drivers').catch(() => ({ drivers: [] }))
    ]);
    const tasks = sData.tasks || [];
    const drivers = dData.drivers || [];
    const todayStr = new Date().toISOString().slice(0, 10);
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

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
            <h2>جدول الرحلات وأوقات التشغيل (${tasks.length})</h2>
            <div class="adm-toolbar">
              <select id="schDateFilter" class="adm-select" style="width:165px;">
                <option value="all">كل المواعيد</option>
                <option value="today">اليوم (${esc(todayStr)})</option>
                <option value="tomorrow">غداً (${esc(tomorrowStr)})</option>
                <option value="unscheduled">بدون تاريخ محدد</option>
              </select>
              <select id="schDriverFilter" class="adm-select" style="width:175px;">
                <option value="all">كل السائقين</option>
                <option value="unassigned">بحاجة لتعيين سائق</option>
                ${drivers.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          ${drivers.length ? `
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;">
              ${drivers.map((d) => `
                <div style="padding:10px 14px;border-radius:11px;background:#09090c;border:1px solid var(--border-soft);font-size:12.5px;">
                  <strong>${esc(d.name)}</strong>
                  <span class="adm-driver-rank" style="margin-inline-start:6px;">${esc(d.driverRankLabel)}</span>
                  <div style="color:var(--muted);margin-top:3px;">المهام النشطة: <strong style="color:var(--gold);">${esc(d.activeTasks)}</strong></div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `}

      <div id="schedulesGrid" class="adm-schedule-grid"></div>
    `;

    const grid = document.getElementById('schedulesGrid');
    const dateFilter = document.getElementById('schDateFilter');
    const drvFilter = document.getElementById('schDriverFilter');

    function draw() {
      const df = dateFilter?.value || 'all';
      const drf = drvFilter?.value || 'all';
      const list = tasks.filter((t) => {
        if (df === 'today' && t.pickupDate !== todayStr) return false;
        if (df === 'tomorrow' && t.pickupDate !== tomorrowStr) return false;
        if (df === 'unscheduled' && t.pickupDate) return false;
        if (drf === 'unassigned' && t.driverId) return false;
        if (drf !== 'all' && drf !== 'unassigned' && t.driverId !== drf) return false;
        return true;
      });

      grid.innerHTML = list.length ? list.map((t) => `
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

          <div style="padding:10px 12px;border-radius:10px;background:#070709;border:1px solid var(--border-soft);font-size:13px;line-height:1.7;">
            <div><strong>السيارة:</strong> ${esc(t.carName || 'غير محددة')}</div>
            <div><strong>الموعد:</strong> <span dir="ltr">${esc(t.pickupDate || 'غير محدد')}${t.pickupTime ? ` · ${esc(t.pickupTime)}` : ''}</span></div>
            ${(t.pickupLocation || t.dropoffLocation) ? `<div><strong>المسار:</strong> ${esc(t.pickupLocation || '—')} ← ${esc(t.dropoffLocation || '—')}</div>` : ''}
            ${!isDriver ? `<div><strong>السائق:</strong> ${esc(t.driverName || 'لم يُعيّن')} ${t.driverRankLabel ? `<span class="adm-driver-rank">${esc(t.driverRankLabel)}</span>` : ''}</div>` : ''}
          </div>

          ${t.detailsText ? `<div style="font-size:12px;color:var(--muted);white-space:pre-line;max-height:76px;overflow:hidden;">${esc(t.detailsText.slice(0, 180))}</div>` : ''}

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;">
            ${isDriver || hasPerm('driver.tasks') ? `
              <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" data-task-step="${esc(t.id)}">تحديث حالة التنفيذ</button>
            ` : ''}
            ${!isDriver && hasPerm('bookings.manage') && drivers.length ? `
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-sch-assign="${esc(t.id)}">تعيين سائق</button>
            ` : ''}
            ${t.customerPhone ? `<a class="adm-btn adm-btn-ghost adm-btn-sm" href="https://wa.me/${esc(String(t.customerPhone).replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب العميل</a>` : ''}
          </div>
        </article>
      `).join('') : '<div class="adm-panel" style="grid-column:1/-1;color:var(--muted);text-align:center;">لا توجد مهام أو رحلات مجدولة ضمن هذا الفلتر.</div>';

      grid.querySelectorAll('[data-task-step]').forEach((btn) => {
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

      grid.querySelectorAll('[data-sch-assign]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const t = tasks.find((x) => x.id === btn.dataset.schAssign);
          if (!t) return;
          const chosen = await window.AdmUI.choice({
            title: 'تعيين أو تغيير السائق',
            subtitle: `${t.customerName} — ${t.pickupDate || 'بدون موعد'}`,
            selected: t.driverId || '',
            options: drivers.map((d) => ({
              value: d.id,
              label: d.name,
              sub: `مهام نشطة: ${d.activeTasks}`,
              badge: d.driverRankLabel
            }))
          });
          if (!chosen) return;
          await api(`/api/admin/bookings/${encodeURIComponent(t.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ driverId: chosen })
          });
          showToast('تم تعيين السائق للمهمة');
          renderSchedules();
        });
      });
    }

    dateFilter?.addEventListener('change', draw);
    drvFilter?.addEventListener('change', draw);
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

    const CAT_LABELS = { general: 'دعم عام', driver: 'تنسيق السائق', booking: 'متابعة حجز', vip: 'خدمة VIP' };
    const ST_LABELS = { open: 'مفتوحة', resolved: 'تم الحل', closed: 'مغلقة' };

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>مركز محادثات الدعم والسائقين (${threads.length})</h2>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="supRefreshBtn">تحديث</button>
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

    function drawList() {
      listEl.innerHTML = threads.length ? threads.map((th) => `
        <button type="button" class="adm-chat-item ${th.id === activeId ? 'active' : ''}" data-sup-id="${esc(th.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="font-size:13.5px;color:#fff;">${esc(th.subject)}</strong>
            ${th.unreadAdmin ? `<span class="badge badge-pending">${esc(th.unreadAdmin)} جديد</span>` : `<span class="badge badge-${th.status === 'open' ? 'contacted' : 'confirmed'}">${esc(ST_LABELS[th.status] || th.status)}</span>`}
          </div>
          <div style="font-size:12px;color:var(--muted);margin-top:4px;">${esc(th.customerName)} · ${esc(CAT_LABELS[th.category] || th.category)}</div>
          ${th.assignedDriverName ? `<div style="font-size:11.5px;color:var(--gold);margin-top:3px;">السائق: ${esc(th.assignedDriverName)}</div>` : ''}
        </button>
      `).join('') : '<div style="padding:18px;color:var(--muted);text-align:center;">لا توجد محادثات دعم بعد.</div>';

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
          </div>
        </div>
        <div class="adm-chat-msgs" id="supMsgsScroll">
          ${msgs.map((m) => `
            <div class="adm-chat-msg from-${esc(m.senderRole)}">
              <div class="adm-chat-meta">
                <strong>${esc(m.senderName)} (${m.senderRole === 'customer' ? 'العميل' : m.senderRole === 'driver' ? 'السائق' : 'الدعم'})</strong>
                <span>${esc(fmtDate(m.createdAt))}</span>
              </div>
              <div style="white-space:pre-line;">${esc(m.body)}</div>
            </div>
          `).join('')}
        </div>
        <form id="supReplyForm" style="display:flex;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border-soft);">
          <input id="supReplyInput" class="adm-input" placeholder="اكتب ردك للعميل..." required>
          <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
        </form>
      `;

      const scroller = document.getElementById('supMsgsScroll');
      scroller.scrollTop = scroller.scrollHeight;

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

  const TAB_HANDLERS = {
    overview: { title: 'نظرة عامة', fn: renderOverview },
    analytics: { title: 'إحصائيات الزوار والدول', fn: renderAnalytics },
    bookings: { title: 'إدارة الحجوزات والتحكم الكامل', fn: renderBookings },
    schedules: { title: 'الجداول ومهام السائقين', fn: renderSchedules },
    support: { title: 'محادثات الدعم والسائقين', fn: renderSupportChats },
    advisor_chats: { title: 'محادثات المستشار الذكي', fn: renderAdvisorChats },
    refunds: { title: 'طلبات الاسترجاع', fn: renderRefunds },
    inbox: { title: 'البريد الوارد (@88eg.xyz)', fn: renderInbox },
    fleet: { title: 'إدارة الأسطول', fn: renderFleet },
    locations: { title: 'خريطة القاهرة', fn: renderLocations },
    flights: { title: 'الطيران والكاش', fn: renderFlights },
    settings: { title: 'الإعدادات والأسعار', fn: renderSettings },
    users: { title: 'الفريق والرتب والسائقين', fn: renderUsers },
    audit: { title: 'سجل التدقيق', fn: renderAudit },
    account: { title: 'تغيير كلمة المرور', fn: renderAccount }
  };

  async function switchTab(tab) {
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
