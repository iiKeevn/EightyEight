(function () {
  const state = {
    user: null,
    roles: [],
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

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  function openModal(title, html) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modalBackdrop.classList.add('open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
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
      window.location.replace('/login');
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
  async function renderOverview() {
    const data = await api('/api/admin/overview');
    const b = data.bookings || {};
    contentEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">إجمالي الحجوزات</div><div class="kpi-val">${esc(b.total || 0)}</div><div class="kpi-sub">قيد المراجعة: ${esc(b.pending || 0)} | مؤكد: ${esc(b.confirmed || 0)}</div></div>
        <div class="kpi-card"><div class="kpi-label">سيارات الأسطول</div><div class="kpi-val">${esc(data.fleetCount)}</div><div class="kpi-sub">محدثة مباشرة من قاعدة البيانات</div></div>
        <div class="kpi-card"><div class="kpi-label">مواقع خريطة القاهرة</div><div class="kpi-val">${esc(data.locationsCount)}</div><div class="kpi-sub">معالم، أحياء، مولات ومطاعم</div></div>
        <div class="kpi-card"><div class="kpi-label">المشرفون النشطون</div><div class="kpi-val">${esc(data.activeUsersCount)}</div><div class="kpi-sub">مسارات كاش الطيران: ${esc(data.cachedRoutesCount)}</div></div>
      </div>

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
  }

  async function renderBookings() {
    const data = await api('/api/admin/bookings');
    state.bookings = data.bookings || [];
    const canManage = hasPerm('bookings.manage');

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>إدارة الحجوزات (${state.bookings.length})</h2>
          <div class="adm-toolbar">
            <input type="search" id="bookSearch" class="adm-input" placeholder="بحث بالاسم أو الجوال..." style="width:220px;">
            <select id="bookStatusFilter" class="adm-select" style="width:150px;">
              <option value="all">كل الحالات</option>
              <option value="pending">قيد المراجعة</option>
              <option value="contacted">تم التواصل</option>
              <option value="confirmed">مؤكد</option>
              <option value="cancelled">ملغى</option>
            </select>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" id="exportBookingsCsv">تصدير CSV</button>
          </div>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>العميل</th><th>الجوال</th><th>الحالة</th><th>الملاحظات</th><th>التاريخ</th><th>إجراءات</th></tr></thead>
            <tbody id="bookingsTbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = document.getElementById('bookingsTbody');
    const searchEl = document.getElementById('bookSearch');
    const filterEl = document.getElementById('bookStatusFilter');

    function draw() {
      const q = searchEl.value.trim().toLowerCase();
      const stFilter = filterEl.value;
      const rows = state.bookings.filter((b) => {
        if (stFilter !== 'all' && b.status !== stFilter) return false;
        if (!q) return true;
        const text = `${b.details?.name || ''} ${b.details?.phone || ''} ${b.details?.details || ''}`.toLowerCase();
        return text.includes(q);
      });
      tbody.innerHTML = rows.length ? rows.map((b) => `
        <tr>
          <td><strong>${esc(b.details?.name || 'عميل')}</strong></td>
          <td dir="ltr">${esc(b.details?.phone || '—')}</td>
          <td>${statusBadge(b.status)}</td>
          <td style="max-width:220px;color:var(--muted);">${esc(b.staffNotes || '—')}</td>
          <td>${esc(fmtDate(b.createdAt))}</td>
          <td>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-view-booking="${esc(b.id)}">التفاصيل</button>
              ${b.details?.phone ? `<a class="adm-btn adm-btn-ghost adm-btn-sm" href="https://wa.me/${esc(String(b.details.phone).replace(/\D/g, ''))}" target="_blank" rel="noopener">واتساب</a>` : ''}
            </div>
          </td>
        </tr>
      `).join('') : '<tr><td colspan="6" style="color:var(--muted);">لا توجد نتائج مطابقة.</td></tr>';

      tbody.querySelectorAll('[data-view-booking]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = state.bookings.find((x) => x.id === btn.dataset.viewBooking);
          if (!item) return;
          openModal(`طلب حجز: ${item.details?.name || ''}`, `
            <p style="font-size:13px;color:var(--muted);margin-top:0;">رقم الطلب: <code>${esc(item.id)}</code></p>
            <pre style="white-space:pre-wrap;background:#09090b;padding:14px;border-radius:10px;border:1px solid var(--border-soft);font-size:13px;line-height:1.7;">${esc(item.details?.details || '')}</pre>
            ${canManage ? `
              <form id="bookingEditForm" style="margin-top:14px;">
                <div class="adm-field">
                  <label>حالة الحجز</label>
                  <select id="editBookStatus" class="adm-select">
                    <option value="pending" ${item.status === 'pending' ? 'selected' : ''}>قيد المراجعة</option>
                    <option value="contacted" ${item.status === 'contacted' ? 'selected' : ''}>تم التواصل</option>
                    <option value="confirmed" ${item.status === 'confirmed' ? 'selected' : ''}>مؤكد</option>
                    <option value="cancelled" ${item.status === 'cancelled' ? 'selected' : ''}>ملغى</option>
                  </select>
                </div>
                <div class="adm-field">
                  <label>ملاحظات فريق العمل الداخلية</label>
                  <textarea id="editBookNotes" class="adm-textarea" rows="3">${esc(item.staffNotes || '')}</textarea>
                </div>
                <div style="display:flex;gap:8px;justify-content:space-between;">
                  <button type="submit" class="adm-btn adm-btn-primary">حفظ التغييرات</button>
                  <button type="button" class="adm-btn adm-btn-danger" id="deleteBookBtn">حذف الطلب</button>
                </div>
              </form>
            ` : ''}
          `);
          const form = document.getElementById('bookingEditForm');
          if (form) {
            form.addEventListener('submit', async (e) => {
              e.preventDefault();
              await api(`/api/admin/bookings/${encodeURIComponent(item.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({
                  status: document.getElementById('editBookStatus').value,
                  staffNotes: document.getElementById('editBookNotes').value
                })
              });
              closeModal();
              showToast('تم تحديث حالة الحجز بنجاح');
              renderBookings();
            });
            document.getElementById('deleteBookBtn').addEventListener('click', async () => {
              if (!confirm('هل أنت متأكد من حذف هذا الحجز نهائياً؟')) return;
              await api(`/api/admin/bookings/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
              closeModal();
              showToast('تم حذف الحجز');
              renderBookings();
            });
          }
        });
      });
    }

    searchEl.addEventListener('input', draw);
    filterEl.addEventListener('change', draw);
    document.getElementById('exportBookingsCsv').addEventListener('click', () => {
      const headers = ['ID', 'Name', 'Phone', 'Status', 'CreatedAt', 'Notes'];
      const lines = [headers.join(',')].concat(state.bookings.map((b) => [
        b.id,
        `"${String(b.details?.name || '').replace(/"/g, '""')}"`,
        `"${String(b.details?.phone || '').replace(/"/g, '""')}"`,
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

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>إدارة الأسطول (${state.fleet.length})</h2>
          <div class="adm-toolbar">
            <input type="search" id="fleetSearch" class="adm-input" placeholder="ابحث عن سيارة..." style="width:220px;">
            ${canEdit ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addCarBtn">إضافة سيارة جديدة</button>' : ''}
          </div>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>السيارة</th><th>الفئة</th><th>السنة</th><th>الركاب / الشنط</th><th>السعر/يوم ($)</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody id="fleetTbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = document.getElementById('fleetTbody');
    const searchEl = document.getElementById('fleetSearch');

    function openCarModal(car = null) {
      const isEdit = Boolean(car);
      openModal(isEdit ? `تعديل: ${car.name}` : 'إضافة سيارة جديدة', `
        <form id="carForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>اسم السيارة</label><input id="cName" class="adm-input" value="${esc(car?.name || '')}" required></div>
            <div class="adm-field"><label>الفئة</label><input id="cCat" class="adm-input" value="${esc(car?.category || 'SUV')}"></div>
            <div class="adm-field"><label>الموديل / السنة</label><input id="cYear" class="adm-input" value="${esc(car?.year || '2025')}"></div>
            <div class="adm-field"><label>السعر اليومي (USD)</label><input id="cRate" type="number" class="adm-input" value="${esc(car?.dailyRateUsd ?? 0)}"></div>
            <div class="adm-field"><label>عدد الركاب</label><input id="cSeats" type="number" class="adm-input" value="${esc(car?.seats ?? 4)}"></div>
            <div class="adm-field"><label>عدد الشنط</label><input id="cLug" type="number" class="adm-input" value="${esc(car?.luggage ?? 3)}"></div>
          </div>
          <div class="adm-field"><label>مسار الصورة</label><input id="cImg" class="adm-input" dir="ltr" value="${esc(car?.image || '/assets/fleet/toyota-fortuner-2025.jpg')}"></div>
          <div class="adm-field"><label>المميزات (مفصولة بفاصلة ,)</label><input id="cHigh" class="adm-input" value="${esc((car?.highlights || []).join(', '))}"></div>
          <div class="adm-field"><label>الوصف</label><textarea id="cDesc" class="adm-textarea" rows="3">${esc(car?.description || '')}</textarea></div>
          <div style="display:flex;gap:18px;margin-bottom:16px;">
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;"><input type="checkbox" id="cFeat" ${car?.featured ? 'checked' : ''}> مميزة في الرئيسية</label>
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;"><input type="checkbox" id="cHidden" ${car?.hidden ? 'checked' : ''}> مخفية عن العملاء</label>
          </div>
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isEdit ? 'حفظ التعديلات' : 'إضافة السيارة'}</button>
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
          showToast('تم تحديث بيانات السيارة');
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

    function draw() {
      const q = searchEl.value.trim().toLowerCase();
      const rows = state.fleet.filter((c) => !q || `${c.name} ${c.category}`.toLowerCase().includes(q));
      tbody.innerHTML = rows.map((c) => `
        <tr>
          <td><strong>${esc(c.name)}</strong></td>
          <td>${esc(c.category)}</td>
          <td>${esc(c.year || '—')}</td>
          <td>${esc(c.seats)} / ${esc(c.luggage)}</td>
          <td>${esc(c.dailyRateUsd ? `$${c.dailyRateUsd}` : 'حسب الطلب')}</td>
          <td>${c.hidden ? '<span class="badge badge-cancelled">مخفية</span>' : '<span class="badge badge-confirmed">ظاهرة</span>'}</td>
          <td>
            ${canEdit ? `
              <div style="display:flex;gap:6px;">
                <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-edit-car="${esc(c.id)}">تعديل</button>
                <button type="button" class="adm-btn adm-btn-danger adm-btn-sm" data-del-car="${esc(c.id)}">حذف</button>
              </div>
            ` : '—'}
          </td>
        </tr>
      `).join('');

      if (canEdit) {
        tbody.querySelectorAll('[data-edit-car]').forEach((b) => {
          b.addEventListener('click', () => openCarModal(state.fleet.find((x) => x.id === b.dataset.editCar)));
        });
        tbody.querySelectorAll('[data-del-car]').forEach((b) => {
          b.addEventListener('click', async () => {
            if (!confirm('حذف هذه السيارة من الأسطول؟')) return;
            await api(`/api/admin/fleet/${encodeURIComponent(b.dataset.delCar)}`, { method: 'DELETE' });
            showToast('تم حذف السيارة');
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
            if (!confirm('حذف هذا الموقع من الخريطة؟')) return;
            await api(`/api/admin/locations/${encodeURIComponent(b.dataset.delLoc)}`, { method: 'DELETE' });
            showToast('تم حذف الموقع');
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

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head"><h2>إعدادات كمفورت والموقع</h2></div>
        <form id="settingsForm">
          <div class="adm-form-grid">
            <div class="adm-field"><label>سعر كمفورت (فرد واحد USD)</label><input id="sSingle" type="number" class="adm-input" value="${esc(p.singleUsd ?? 20)}" ${canEdit ? '' : 'disabled'}></div>
            <div class="adm-field"><label>سعر كمفورت (فردين USD)</label><input id="sCouple" type="number" class="adm-input" value="${esc(p.coupleUsd ?? 35)}" ${canEdit ? '' : 'disabled'}></div>
            <div class="adm-field"><label>سعر كمفورت (3+ أفراد للفرد USD)</label><input id="sGroup" type="number" class="adm-input" value="${esc(p.groupPerPersonUsd ?? 15)}" ${canEdit ? '' : 'disabled'}></div>
            <div class="adm-field"><label>رسوم الفيزا الاختيارية (USD)</label><input id="sVisa" type="number" class="adm-input" value="${esc(c.visaFeeUsd ?? 30)}" ${canEdit ? '' : 'disabled'}></div>
          </div>
          <div class="adm-field"><label>شرط حجز كمفورت</label><input id="sRule" class="adm-input" value="${esc(c.bookingRule || '')}" ${canEdit ? '' : 'disabled'}></div>
          <div class="adm-field"><label>رسالة تنويه إدارية اختيارية</label><input id="sNote" class="adm-input" value="${esc(s.announcement || '')}" placeholder="اتركها فارغة إذا لم توجد" ${canEdit ? '' : 'disabled'}></div>
          ${canEdit ? '<button type="submit" class="adm-btn adm-btn-primary">حفظ الإعدادات</button>' : ''}
        </form>
      </div>
    `;
    if (canEdit) {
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
              announcement: document.getElementById('sNote').value
            }
          })
        });
        showToast('تم حفظ الإعدادات بنجاح');
      });
    }
  }

  async function renderUsers() {
    const data = await api('/api/admin/users');
    const canManage = hasPerm('users.manage');
    const roles = data.roles || [];

    contentEl.innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>فريق الإدارة ونظام الرتب (RBAC)</h2>
          ${canManage ? '<button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="addUserBtn">إضافة مشرف جديد</button>' : ''}
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>الاسم</th><th>البريد الإلكتروني</th><th>الرتبة</th><th>الحالة</th><th>آخر دخول</th><th>إجراءات</th></tr></thead>
            <tbody>
              ${(data.users || []).map((u) => `
                <tr>
                  <td><strong>${esc(u.name)}</strong></td>
                  <td dir="ltr">${esc(u.email)}</td>
                  <td><span class="adm-role-pill">${esc(u.roleLabel)}</span></td>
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
      openModal(isEdit ? `تعديل المشرف: ${user.name}` : 'إضافة مشرف جديد', `
        <form id="userForm">
          <div class="adm-field"><label>الاسم</label><input id="uName" class="adm-input" value="${esc(user?.name || '')}" required></div>
          ${!isEdit ? `<div class="adm-field"><label>البريد الإلكتروني</label><input id="uEmail" type="email" dir="ltr" class="adm-input" required></div>` : ''}
          <div class="adm-field">
            <label>الرتبة</label>
            <select id="uRole" class="adm-select">
              ${roles.map((r) => `<option value="${esc(r.id)}" ${user?.role === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
            </select>
          </div>
          <div class="adm-field">
            <label>${isEdit ? 'كلمة مرور جديدة (اختياري - 8 أحرف على الأقل)' : 'كلمة المرور (8 أحرف على الأقل)'}</label>
            <input id="uPass" type="password" dir="ltr" class="adm-input" ${isEdit ? '' : 'required'}>
          </div>
          ${isEdit ? `<label style="display:flex;align-items:center;gap:6px;margin-bottom:14px;font-size:13px;"><input type="checkbox" id="uActive" ${user.active ? 'checked' : ''}> الحساب نشط</label>` : ''}
          <button type="submit" class="adm-btn adm-btn-primary" style="width:100%;">${isEdit ? 'حفظ التعديلات' : 'إنشاء الحساب'}</button>
        </form>
      `);
      document.getElementById('userForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isEdit) {
          await api(`/api/admin/users/${encodeURIComponent(user.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: document.getElementById('uName').value,
              role: document.getElementById('uRole').value,
              active: document.getElementById('uActive').checked,
              password: document.getElementById('uPass').value || undefined
            })
          });
          showToast('تم تحديث بيانات المشرف');
        } else {
          await api('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify({
              name: document.getElementById('uName').value,
              email: document.getElementById('uEmail').value,
              role: document.getElementById('uRole').value,
              password: document.getElementById('uPass').value
            })
          });
          showToast('تم إنشاء حساب المشرف بنجاح');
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
          if (!confirm('هل تريد حذف هذا الحساب نهائياً؟')) return;
          await api(`/api/admin/users/${encodeURIComponent(b.dataset.delUser)}`, { method: 'DELETE' });
          showToast('تم حذف الحساب');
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

  const TAB_HANDLERS = {
    overview: { title: 'نظرة عامة', fn: renderOverview },
    bookings: { title: 'إدارة الحجوزات', fn: renderBookings },
    refunds: { title: 'طلبات الاسترجاع', fn: renderRefunds },
    fleet: { title: 'إدارة الأسطول', fn: renderFleet },
    locations: { title: 'خريطة القاهرة', fn: renderLocations },
    flights: { title: 'الطيران والكاش', fn: renderFlights },
    settings: { title: 'الإعدادات والأسعار', fn: renderSettings },
    users: { title: 'الفريق والرتب', fn: renderUsers },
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
    } catch (err) {
      contentEl.innerHTML = `<div class="adm-panel" style="color:var(--danger);">${esc(err.message)}</div>`;
    }
  }

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    window.location.replace('/login');
  });

  async function init() {
    try {
      const me = await api('/api/auth/me');
      state.user = me.user;
      state.roles = me.roles || [];
      document.getElementById('userNameBadge').textContent = state.user.name;
      document.getElementById('userRoleBadge').textContent = state.user.roleLabel;

      document.querySelectorAll('.adm-nav-btn').forEach((btn) => {
        const perm = btn.dataset.perm;
        if (perm && !hasPerm(perm)) {
          btn.hidden = true;
        } else {
          btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        }
      });
      await switchTab('overview');
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        contentEl.innerHTML = `<div class="adm-panel" style="color:var(--danger);">${esc(err.message)}</div>`;
      }
    }
  }

  init();
})();
