/* EIGHTY EIGHT — Admin shell enhancements
 * Grouped navigation, collapsible sidebar, mobile drawer backdrop,
 * command palette (Ctrl/Cmd + K), nav counters and keyboard shortcuts.
 * Relies on window.EEAdmin exposed by admin.js. */
(function () {
  'use strict';

  const sidebar = document.getElementById('admSidebar');
  const nav = document.getElementById('admNav');
  if (!sidebar || !nav) return;

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.EEAdmin;

  /* ---------- 1. Navigation sections are built by admin.js (NAV_SECTIONS) ---------- */

  /* ---------- 2. Collapsible sidebar (desktop) ---------- */
  const COLLAPSE_KEY = 'ee-admin-sidebar-collapsed';
  const logoRow = sidebar.querySelector('.adm-logo-row');
  const collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'adm-collapse-btn';
  collapseBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
  logoRow?.appendChild(collapseBtn);
  function applyCollapse(on) {
    document.body.classList.toggle('adm-collapsed', on);
    collapseBtn.title = on ? 'توسيع القائمة' : 'طي القائمة';
    collapseBtn.setAttribute('aria-label', collapseBtn.title);
    collapseBtn.setAttribute('aria-expanded', String(!on));
  }
  applyCollapse(localStorage.getItem(COLLAPSE_KEY) === '1');
  collapseBtn.addEventListener('click', () => {
    const on = !document.body.classList.contains('adm-collapsed');
    localStorage.setItem(COLLAPSE_KEY, on ? '1' : '0');
    applyCollapse(on);
  });

  /* ---------- 2b. Sidebar footer with icons (usable when collapsed) ---------- */
  const foot = sidebar.querySelector(':scope > div:last-child');
  if (foot && foot !== nav) {
    foot.classList.add('adm-side-foot');
    const ICONS = {
      driver: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="2.5"></circle><path d="M12 3v6.5M4.5 15.5l5.3-2.2M19.5 15.5l-5.3-2.2"></path></svg>',
      site: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>',
      logout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>'
    };
    [...foot.children].forEach((el) => {
      const key = el.id === 'logoutBtn' ? 'logout' : (el.getAttribute('href') === '/driver' ? 'driver' : 'site');
      const label = el.textContent.trim();
      el.title = label;
      el.removeAttribute('style');
      el.classList.add('adm-side-foot-btn');
      el.innerHTML = `${ICONS[key]}<span>${esc(label)}</span>`;
    });
  }

  /* ---------- 3. Mobile drawer backdrop ---------- */
  const backdrop = document.createElement('div');
  backdrop.className = 'adm-drawer-backdrop';
  document.body.appendChild(backdrop);
  const closeDrawer = () => { sidebar.classList.remove('open'); document.body.classList.remove('adm-menu-open'); };
  backdrop.addEventListener('click', closeDrawer);
  document.getElementById('admOpenMenu')?.addEventListener('click', () => document.body.classList.add('adm-menu-open'));
  document.getElementById('admCloseMenu')?.addEventListener('click', () => document.body.classList.remove('adm-menu-open'));
  const openMenuBtn = document.getElementById('admOpenMenu');
  if (openMenuBtn) {
    openMenuBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg><span>القائمة</span>';
    openMenuBtn.setAttribute('aria-label', 'فتح القائمة');
  }

  /* ---------- 4. Topbar search trigger ---------- */
  const actions = document.querySelector('.adm-topbar-actions');
  const searchBtn = document.createElement('button');
  searchBtn.type = 'button';
  searchBtn.className = 'adm-top-search';
  searchBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg><span>ابحث عن حجز، عميل أو قسم…</span><kbd>Ctrl K</kbd>';
  searchBtn.setAttribute('aria-label', 'بحث سريع');
  actions?.prepend(searchBtn);

  /* ---------- 5. Nav counters (pending bookings) ---------- */
  let bookingsCache = { at: 0, list: [] };
  async function loadBookings(force) {
    const api = A()?.api;
    if (!api || !A().hasPerm('bookings.view')) return [];
    if (!force && Date.now() - bookingsCache.at < 60000) return bookingsCache.list;
    try {
      const d = await api('/api/admin/bookings');
      bookingsCache = { at: Date.now(), list: d.bookings || [] };
    } catch {}
    return bookingsCache.list;
  }
  function setNavBadge(section, count, tone, hint) {
    const b = nav.querySelector(`.adm-nav-btn[data-section="${section}"]`);
    if (!b) return;
    let el = b.querySelector('.adm-nav-count');
    if (!count) { el?.remove(); return; }
    if (!el) { el = document.createElement('span'); el.className = 'adm-nav-count'; b.appendChild(el); }
    el.dataset.tone = tone || 'warn';
    el.textContent = count > 99 ? '99+' : String(count);
    el.title = `${count} ${hint || 'بانتظار المراجعة'}`;
  }
  function refreshCounters(list) {
    setNavBadge('bookings', (list || []).filter((x) => x.status === 'pending').length, 'warn', 'حجز بانتظار المراجعة');
  }
  // Open support threads → "صندوق التواصل" counter.
  async function refreshSupportCounter() {
    const admin = A();
    if (!admin?.isTabAvailable('support')) return;
    try {
      const d = await admin.api('/api/admin/support/threads');
      setNavBadge('comms', (d.threads || []).filter((x) => x.status === 'open').length, 'info', 'محادثة مفتوحة');
    } catch {}
  }

  document.addEventListener('ee:ready', () => {
    loadBookings(true).then(refreshCounters);
    refreshSupportCounter();
    setInterval(() => { if (!document.hidden) refreshSupportCounter(); }, 60000);
  });
  document.addEventListener('ee:tab', (e) => {
    if (e.detail?.tab === 'support') refreshSupportCounter();
    const st = A()?.state;
    if (e.detail?.tab === 'bookings' && st?.bookings) {
      bookingsCache = { at: Date.now(), list: st.bookings };
      refreshCounters(st.bookings);
    }
  });
  document.addEventListener('ee:bookings', () => {
    const st = A()?.state;
    if (!st?.bookings) return;
    bookingsCache = { at: Date.now(), list: st.bookings };
    refreshCounters(st.bookings);
  });
  document.addEventListener('ee:notif', (e) => {
    if (e.detail && e.detail.previous >= 0 && e.detail.unread > e.detail.previous) loadBookings(true).then(refreshCounters);
  });

  /* ---------- 6. Command palette ---------- */
  const STATUS = { pending: 'قيد المراجعة', contacted: 'تم التواصل', confirmed: 'مؤكد', completed: 'مكتمل', cancelled: 'ملغى' };
  const pal = document.createElement('div');
  pal.className = 'adm-palette';
  pal.hidden = true;
  pal.innerHTML = `
    <div class="adm-palette-box" role="dialog" aria-modal="true" aria-label="بحث سريع">
      <div class="adm-palette-input">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
        <input type="text" placeholder="اكتب اسم عميل، جوال، رقم حجز، أو اسم قسم…" autocomplete="off" spellcheck="false" aria-label="بحث">
        <kbd>Esc</kbd>
      </div>
      <div class="adm-palette-list" role="listbox"></div>
      <div class="adm-palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> تنقل</span><span><kbd>Enter</kbd> فتح</span><span><kbd>Esc</kbd> إغلاق</span></div>
    </div>`;
  document.body.appendChild(pal);
  const palInput = pal.querySelector('input');
  const palList = pal.querySelector('.adm-palette-list');
  let palItems = [];
  let palIndex = 0;

  function staticItems() {
    const items = [];
    const admin = A();
    if (admin?.hasPerm('bookings.manage') && admin.isTabAvailable('bookings')) {
      items.push({ group: 'إجراءات سريعة', icon: '+', label: 'إنشاء حجز يدوي', sub: 'الحجوزات', run: async () => { await admin.switchTab('bookings'); document.getElementById('addBookingBtn')?.click(); } });
    }
    if (admin?.hasPerm('bookings.manage') && admin.isTabAvailable('forms')) {
      items.push({ group: 'إجراءات سريعة', icon: '+', label: 'إنشاء رابط حجز مخصص', sub: 'روابط الحجز', run: async () => { await admin.switchTab('forms'); document.getElementById('addFormBtn')?.click(); } });
    }
    if (admin?.isTabAvailable('bookings')) {
      items.push({ group: 'إجراءات سريعة', icon: '!', label: 'الحجوزات بانتظار المراجعة', sub: 'تصفية الحجوزات', run: async () => { await admin.switchTab('bookings'); document.querySelector('[data-bk-qst="pending"]')?.click(); } });
      items.push({ group: 'إجراءات سريعة', icon: '↓', label: 'تصدير الحجوزات CSV', sub: 'الحجوزات', run: async () => { await admin.switchTab('bookings'); document.getElementById('exportBookingsCsv')?.click(); } });
    }
    // Every reachable sub-tab is searchable: "سجل التدقيق" finds it even inside إعدادات الموقع.
    (admin?.NAV_SECTIONS || []).forEach((sec) => {
      const subs = admin.sectionSubs(sec);
      if (!subs.length) return;
      const svg = nav.querySelector(`.adm-nav-btn[data-section="${sec.id}"] svg`)?.outerHTML || '';
      subs.forEach(([tab, label]) => {
        const single = subs.length === 1;
        items.push({ group: 'الأقسام', svg, label: single ? sec.label : label, sub: single ? sec.group : sec.label, run: () => A()?.switchTab(tab) });
      });
    });
    return items;
  }

  function bookingItems(q) {
    if (!q) return [];
    const needle = q.toLowerCase();
    const digits = q.replace(/\D/g, '');
    return bookingsCache.list.filter((b) => {
      const d = b.details || {};
      const text = `${b.id} ${d.name || ''} ${d.email || ''} ${b.carName || ''} ${b.driverName || ''}`.toLowerCase();
      if (text.includes(needle)) return true;
      return digits.length >= 3 && String(d.phone || '').replace(/\D/g, '').includes(digits);
    }).slice(0, 8).map((b) => ({
      group: 'الحجوزات',
      icon: '#',
      label: `${b.details?.name || 'عميل'} — ${b.carName || 'بدون سيارة'}`,
      sub: `${STATUS[b.status] || b.status} · #${String(b.id).slice(0, 8)}${b.pickupDate ? ` · ${b.pickupDate}` : ''}`,
      run: async () => {
        const st = A().state;
        if (st.bookingsUi) Object.assign(st.bookingsUi, { q: '', st: 'all', drv: 'all', pill: 'all' });
        await A().switchTab('bookings');
        const btn = document.querySelector(`[data-view-booking="${CSS.escape(b.id)}"]`);
        if (btn) {
          btn.closest('tr')?.scrollIntoView({ block: 'center' });
          btn.click();
        }
      }
    }));
  }

  function score(item, q) {
    const l = item.label.toLowerCase();
    if (l.startsWith(q)) return 3;
    if (l.includes(q)) return 2;
    if ((item.sub || '').toLowerCase().includes(q)) return 1;
    return 0;
  }

  function renderPalette() {
    const q = palInput.value.trim().toLowerCase();
    let items = staticItems();
    if (q) items = items.map((i) => [i, score(i, q)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([i]) => i);
    palItems = [...items, ...bookingItems(palInput.value.trim())];
    palIndex = Math.min(palIndex, Math.max(0, palItems.length - 1));
    if (!palItems.length) {
      palList.innerHTML = `<div class="adm-palette-empty">لا توجد نتائج لـ «${esc(palInput.value.trim())}»</div>`;
      return;
    }
    let lastGroup = '';
    palList.innerHTML = palItems.map((it, i) => {
      const head = it.group !== lastGroup ? `<div class="adm-palette-group">${esc(it.group)}</div>` : '';
      lastGroup = it.group;
      return `${head}<button type="button" class="adm-palette-item${i === palIndex ? ' is-active' : ''}" role="option" aria-selected="${i === palIndex}" data-i="${i}">
        <span class="adm-palette-ico">${it.svg || esc(it.icon || '›')}</span>
        <span class="adm-palette-txt"><strong>${esc(it.label)}</strong>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
      </button>`;
    }).join('');
  }

  function movePalette(delta) {
    if (!palItems.length) return;
    palIndex = (palIndex + delta + palItems.length) % palItems.length;
    palList.querySelectorAll('.adm-palette-item').forEach((el) => {
      const on = Number(el.dataset.i) === palIndex;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', String(on));
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  }

  let lastFocus = null;
  function openPalette() {
    if (!A()) return;
    lastFocus = document.activeElement;
    pal.hidden = false;
    document.body.classList.add('adm-palette-open');
    palInput.value = '';
    palIndex = 0;
    renderPalette();
    requestAnimationFrame(() => palInput.focus());
    loadBookings(false).then(() => { if (!pal.hidden) renderPalette(); });
  }
  function closePalette() {
    pal.hidden = true;
    document.body.classList.remove('adm-palette-open');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus?.();
  }
  function runPalette(i) {
    const it = palItems[i];
    if (!it) return;
    closePalette();
    Promise.resolve(it.run()).catch(() => {});
  }

  palInput.addEventListener('input', () => { palIndex = 0; renderPalette(); });
  palInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); movePalette(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); movePalette(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); runPalette(palIndex); }
    else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  });
  palList.addEventListener('click', (e) => {
    const btn = e.target.closest('.adm-palette-item');
    if (btn) runPalette(Number(btn.dataset.i));
  });
  palList.addEventListener('mousemove', (e) => {
    const btn = e.target.closest('.adm-palette-item');
    if (btn && Number(btn.dataset.i) !== palIndex) movePalette(Number(btn.dataset.i) - palIndex);
  });
  pal.addEventListener('mousedown', (e) => { if (e.target === pal) closePalette(); });
  searchBtn.addEventListener('click', openPalette);
  document.addEventListener('ee:palette', openPalette);

  /* ---------- 7. Global keyboard shortcuts ---------- */
  const modalBackdrop = document.getElementById('admModalBackdrop');
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) {
      e.preventDefault();
      if (pal.hidden) openPalette(); else closePalette();
      return;
    }
    if (e.key === 'Escape') {
      if (!pal.hidden) return;
      // Let dialogs / open dropdowns from admin-ui.js handle their own Escape first.
      if (document.querySelector('.adm-dialog-backdrop.open, .adm-cselect.open')) return;
      // Never throw away a half-edited modal form because Esc was pressed inside a field.
      if (e.target instanceof Element && e.target.closest('#admModalBody') && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (modalBackdrop?.classList.contains('open')) { A()?.closeModal(); return; }
      if (document.body.classList.contains('adm-menu-open') || sidebar.classList.contains('open')) closeDrawer();
    }
  }, true);
})();
