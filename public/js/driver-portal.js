(async function initDriverPortal() {
  const root = document.getElementById('drvRoot');
  const titleEl = document.getElementById('drvTitle');
  const subEl = document.getElementById('drvSub');
  const availEl = document.getElementById('drvAvailSelect');
  const logoutBtn = document.getElementById('drvLogoutBtn');
  const toastEl = document.getElementById('admToast');

  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // A toast may carry one action (e.g. undo) that stays clickable while it shows.
  function showToast(msg, type = 'ok', action = null) {
    if (!toastEl) return;
    toastEl.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="drv-toast-act">${esc(action.label)}</button>` : ''}`;
    toastEl.className = `adm-toast show ${type === 'danger' ? 'err' : 'ok'}${action ? ' has-action' : ''}`;
    if (action) toastEl.querySelector('.drv-toast-act').onclick = () => { toastEl.classList.remove('show'); action.run(); };
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), action ? 6500 : 3200);
  }

  async function api(url, opts = {}) {
    const r = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { window.location.href = '/account?next=/driver'; throw new Error('unauthorized'); }
    if (!r.ok) throw new Error(d.error || 'خطأ في الخادم');
    return d;
  }

  // Local calendar dates: toISOString() would make Cairo's "today" yesterday until 2–3 am.
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const digits = (v) => String(v || '').replace(/\D/g, '');

  const STEPS = ['assigned', 'en_route', 'arrived', 'in_progress', 'completed'];
  const ST_LABELS = {
    assigned: 'تم التكليف',
    en_route: 'في الطريق للعميل',
    arrived: 'وصلت لموقع العميل',
    in_progress: 'الرحلة جارية',
    completed: 'مكتملة'
  };
  // The one action a driver takes next, worded as what they just did.
  const NEXT_ACTION = {
    assigned: { to: 'en_route', label: 'انطلقت للعميل' },
    en_route: { to: 'arrived', label: 'وصلت للموقع' },
    arrived: { to: 'in_progress', label: 'العميل ركب — بدأت الرحلة' },
    in_progress: { to: 'completed', label: 'أنهيت الرحلة' }
  };

  const QUICK_NOTES = ['وصلت وأنتظر العميل', 'العميل متأخر', 'زحمة — تأخير 10 دقائق', 'العميل ما يرد على الجوال'];
  const store = { get: (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let activeTab = store.get('ee-drv-tab', 'tasks'); // tasks | chats | vehicle
  if (!['tasks', 'chats', 'vehicle'].includes(activeTab)) activeTab = 'tasks';
  let activeFilter = 'active';
  const openCards = {};
  let rendered = false;
  let adminDriverFilter = '';
  let meData = null;
  let isAdminPortal = false;
  let driversList = [];
  let tasks = [];
  let chats = [];
  let activeChatId = '';
  let activeMessages = [];
  const openTaskChats = {};
  const openNotes = {};
  const taskChatCache = {};
  const taskCustAvatar = {};
  let prevTaskCount = -1;
  let prevChatCount = -1;
  let lastSnapshot = '';

  async function loadTaskChat(taskId, shouldRender = true) {
    try {
      const r = await api(`/api/booking-requests/${encodeURIComponent(taskId)}/messages`);
      taskChatCache[taskId] = r.messages || [];
      if (r.customerAvatarUrl) taskCustAvatar[taskId] = r.customerAvatarUrl;
      if (shouldRender) render();
    } catch {}
  }

  function playDriverPing() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1180, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch {}
  }

  async function loadAll(silent = false) {
    const tq = adminDriverFilter ? `?driverId=${encodeURIComponent(adminDriverFilter)}` : '';
    const [mRes, tRes, cRes] = await Promise.all([
      api('/api/driver/me'),
      api(`/api/driver/tasks${tq}`),
      api('/api/driver/chats').catch(() => ({ threads: [] }))
    ]);
    meData = mRes.driver;
    isAdminPortal = Boolean(mRes.isAdmin);
    driversList = Array.isArray(mRes.driversList) ? mRes.driversList : [];
    tasks = tRes.tasks || [];
    chats = cRes.threads || [];
    if (silent && ((prevTaskCount >= 0 && tasks.length > prevTaskCount) || (prevChatCount >= 0 && chats.length > prevChatCount))) {
      playDriverPing();
      showToast('يوجد تحديث جديد في مهامك أو رسائلك!');
    }
    prevTaskCount = tasks.length;
    prevChatCount = chats.length;
    titleEl.textContent = `مرحباً ${meData.name}`;
    subEl.textContent = meData.rankLabel || '';
    availEl.value = meData.availability || 'available';
    if (!activeChatId && chats.length) activeChatId = chats[0].id;
    if (activeTab === 'chats' && activeChatId) await loadChatMessages(activeChatId, false);
    const openChatIds = Object.keys(openTaskChats).filter((id) => openTaskChats[id]);
    if (openChatIds.length) await Promise.all(openChatIds.map((id) => loadTaskChat(id, false)));
    const nextSnapshot = JSON.stringify({
      av: meData?.availability,
      car: meData?.assignedCar?.id,
      cars: meData?.cars,
      veh: meData?.vehicle,
      tasks,
      chats,
      msgs: activeMessages,
      taskChats: openChatIds.map((id) => [id, taskChatCache[id] || []])
    });
    if (silent && nextSnapshot === lastSnapshot) return;
    lastSnapshot = nextSnapshot;
    render();
  }

  async function loadChatMessages(id, doRender = true) {
    activeChatId = id;
    try {
      const d = await api(`/api/driver/chats/${encodeURIComponent(id)}/messages`);
      activeMessages = d.messages || [];
    } catch {
      activeMessages = [];
    }
    if (doRender) render();
  }

  const sortKey = (t) => `${t.pickupDate || '9999-99-99'} ${t.pickupTime || '99:99'}`;
  const mapsLink = (place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place} Cairo`)}`;

  function dayLabel(date, today, tomorrow) {
    if (!date) return 'بدون تاريخ';
    if (date === today) return 'اليوم';
    if (date === tomorrow) return 'غداً';
    try { return new Date(`${date}T12:00:00`).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }); } catch { return date; }
  }

  function quickLinks(t) {
    const cls = 'adm-btn adm-btn-ghost adm-btn-sm drv-act';
    // The map the driver needs now goes first and is highlighted: pickup until the customer is aboard, then the destination.
    const toDrop = t.driverStatus === 'in_progress';
    const pick = t.pickupLocation ? `<a class="${cls}${toDrop ? '' : ' is-key'}" href="${esc(mapsLink(t.pickupLocation))}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>الاستلام</a>` : '';
    const drop = t.dropoffLocation ? `<a class="${cls}${toDrop ? ' is-key' : ''}" href="${esc(mapsLink(t.dropoffLocation))}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>الوجهة</a>` : '';
    return `
      ${toDrop ? drop + pick : pick + drop}
      ${t.customerPhone ? `<a class="${cls}" href="tel:${esc(t.customerPhone)}"><svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.13.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.45c.9.34 1.84.57 2.8.7A2 2 0 0 1 22 16.9z"/></svg>اتصال</a>` : ''}
      ${t.customerPhone ? `<a class="${cls}" href="https://wa.me/${esc(digits(t.customerPhone))}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M12 2.5A9.5 9.5 0 0 0 3.8 16.7L2.5 21.5l4.9-1.3A9.5 9.5 0 1 0 12 2.5z"/></svg>واتساب</a>` : ''}`;
  }

  function progress(t) {
    const cur = Math.max(0, STEPS.indexOf(t.driverStatus));
    return `
      <ol class="drv-steps" aria-label="مراحل الرحلة">
        ${STEPS.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"><span></span><small>${esc(ST_LABELS[s])}</small></li>`).join('')}
      </ol>`;
  }

  function nextBtn(t, big = false) {
    const n = NEXT_ACTION[t.driverStatus] || (STEPS.includes(t.driverStatus) ? null : NEXT_ACTION.assigned);
    if (!n) return '<span class="drv-done-tag">الرحلة مكتملة ✓</span>';
    return `<button type="button" class="adm-btn adm-btn-primary drv-next${big ? ' is-big' : ''}" data-task-id="${esc(t.id)}" data-task-st="${n.to}">${esc(n.label)}</button>`;
  }

  function taskCard(t, hero = false) {
    const chatOpen = openTaskChats[t.id];
    const done = t.driverStatus === 'completed';
    // Secondary cards stay compact (time, customer, route, next step) until tapped.
    const full = hero || openCards[t.id] || chatOpen || openNotes[t.id];
    if (!full) {
      return `
      <article class="drv-task is-compact${done ? ' is-done' : ''}" data-card="${esc(t.id)}">
        <div class="drv-task-head" data-card-open="${esc(t.id)}" role="button" tabindex="0" aria-expanded="false" aria-label="عرض تفاصيل رحلة ${esc(t.customerName)}">
          <div class="drv-task-time" dir="ltr">${esc(t.pickupTime || '--:--')}</div>
          <div class="drv-task-who">
            <strong>${esc(t.customerName)}</strong>
            <small>${esc([t.pickupLocation, t.dropoffLocation].filter(Boolean).join(' ← ') || t.carName || '')}${isAdminPortal && t.driverName ? ` · ${esc(t.driverName)}` : ''}</small>
          </div>
          <span class="badge badge-${done ? 'confirmed' : t.driverStatus === 'in_progress' ? 'contacted' : 'pending'}">${esc(ST_LABELS[t.driverStatus] || t.driverStatus)}</span>
          <svg class="drv-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </div>
      </article>`;
    }
    return `
      <article class="drv-task${hero ? ' is-hero' : ' is-open'}${done ? ' is-done' : ''}" data-card="${esc(t.id)}">
        <div class="drv-task-head"${hero ? '' : ` data-card-open="${esc(t.id)}" role="button" tabindex="0" aria-expanded="true"`}>
          <div class="drv-task-time" dir="ltr">${esc(t.pickupTime || '--:--')}</div>
          <div class="drv-task-who">
            <strong>${esc(t.customerName)}</strong>
            <small>${esc(t.carName || 'سيارة غير محددة')}${t.extraCars?.length ? ` +${t.extraCars.length}` : ''}${isAdminPortal && t.driverName ? ` · ${esc(t.driverName)}` : ''}</small>
          </div>
          <span class="badge badge-${t.driverStatus === 'completed' ? 'confirmed' : t.driverStatus === 'in_progress' ? 'contacted' : 'pending'}">${esc(ST_LABELS[t.driverStatus] || t.driverStatus)}</span>
          ${hero ? '' : '<svg class="drv-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'}
        </div>
        ${(t.pickupLocation || t.dropoffLocation) ? `<div class="drv-route"><span>${esc(t.pickupLocation || '—')}</span><i aria-hidden="true">←</i><span>${esc(t.dropoffLocation || '—')}</span></div>` : ''}
        <div class="drv-facts">
          ${t.flightTicket ? `<span>رحلة <bdi dir="ltr">${esc(t.flightTicket)}</bdi></span>` : ''}
          ${t.passengers ? `<span>${esc(t.passengers)} ركاب</span>` : ''}
          ${t.luggage ? `<span>${esc(t.luggage)} شنط</span>` : ''}
          <span dir="ltr">#${esc(String(t.id).slice(0, 8))}</span>
        </div>
        ${t.detailsText ? `<div class="drv-details" data-expand title="اضغط لعرض التفاصيل كاملة">${esc(t.detailsText)}</div>` : ''}
        ${t.staffNotes ? `<pre class="drv-notes">${esc(t.staffNotes)}</pre>` : ''}
        ${progress(t)}
        <div class="drv-task-actions">
          ${nextBtn(t, hero)}
          ${quickLinks(t)}
          <button type="button" class="adm-btn ${openNotes[t.id] ? 'adm-btn-primary' : 'adm-btn-ghost'} adm-btn-sm" data-note-toggle="${esc(t.id)}">ملاحظة</button>
          <button type="button" class="adm-btn ${chatOpen ? 'adm-btn-primary' : 'adm-btn-ghost'} adm-btn-sm" data-task-chat-toggle="${esc(t.id)}">محادثة العميل</button>
        </div>
        ${openNotes[t.id] ? `
          <div class="drv-note-box">
            <div class="drv-quick-notes" aria-label="ملاحظات سريعة">
              ${QUICK_NOTES.map((n) => `<button type="button" class="drv-chip" data-quick-note="${esc(t.id)}" data-note="${esc(n)}">${esc(n)}</button>`).join('')}
            </div>
            <form class="drv-note-form" data-note-form="${esc(t.id)}">
              <input type="text" class="adm-input" data-task-note="${esc(t.id)}" maxlength="300" placeholder="أو اكتب ملاحظتك للإدارة..." required>
              <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
            </form>
          </div>` : ''}
        ${chatOpen ? `
          <div class="drv-chat">
            <div class="drv-chat-head"><strong>محادثة مع ${esc(t.customerName)}</strong><button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-task-chat-refresh="${esc(t.id)}">تحديث</button></div>
            <div class="drv-chat-msgs">
              ${(taskChatCache[t.id] && taskChatCache[t.id].length) ? taskChatCache[t.id].map((m) => {
                if (m.sender_role === 'system') return `<div class="drv-chat-sys">${esc(m.message)}</div>`;
                const isSelf = isAdminPortal ? m.sender_role === 'staff' : m.sender_role === 'driver';
                return `<div class="drv-bubble ${isSelf ? 'is-self' : ''} from-${esc(m.sender_role)}"><b>${esc(m.sender_name)}</b><span>${esc(m.message)}</span></div>`;
              }).join('') : '<div class="drv-chat-sys">لا توجد رسائل بعد. اكتب رسالة للبدء.</div>'}
            </div>
            <form data-task-chat-form="${esc(t.id)}" class="drv-note-form">
              <input type="text" class="adm-input" data-task-chat-inp="${esc(t.id)}" placeholder="رسالة تظهر للعميل في صفحة الحجز..." required>
              <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
            </form>
          </div>` : ''}
      </article>`;
  }

  function renderTasks() {
    const today = ymd(new Date());
    const tomorrow = ymd(new Date(Date.now() + 86400000));
    const active = tasks.filter((t) => t.driverStatus !== 'completed').sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const done = tasks.filter((t) => t.driverStatus === 'completed').sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
    // Next trip: one already under way, else the earliest upcoming (past dates still open come first).
    const next = active.find((t) => ['en_route', 'arrived', 'in_progress'].includes(t.driverStatus)) || active.find((t) => t.pickupDate) || active[0];
    const shown = activeFilter === 'completed' ? done : active.filter((t) => t !== next);
    const groups = [];
    shown.forEach((t) => {
      const lbl = activeFilter === 'completed' ? dayLabel(t.pickupDate, today, tomorrow)
        : (!t.pickupDate ? 'بدون تاريخ' : t.pickupDate < today ? 'متأخرة' : t.pickupDate === today ? 'اليوم' : t.pickupDate === tomorrow ? 'غداً' : 'لاحقاً');
      let g = groups.find((x) => x.label === lbl);
      if (!g) { g = { label: lbl, items: [] }; groups.push(g); }
      g.items.push(t);
    });

    return `
      ${next && activeFilter !== 'completed' ? `
        <div class="drv-hero-kicker">${['en_route', 'arrived', 'in_progress'].includes(next.driverStatus) ? 'رحلتك الحالية' : `رحلتك القادمة · ${esc(dayLabel(next.pickupDate, today, tomorrow))}`}</div>
        ${taskCard(next, true)}
      ` : ''}

      <div class="drv-filter">
        <button type="button" class="adm-cat-pill ${activeFilter === 'active' ? 'active' : ''}" data-df="active">النشطة (${active.length})</button>
        <button type="button" class="adm-cat-pill ${activeFilter === 'completed' ? 'active' : ''}" data-df="completed">المكتملة (${done.length})</button>
      </div>

      ${groups.length ? groups.map((g) => `
        <h3 class="drv-group">${esc(g.label)} <small>${g.items.length}</small></h3>
        <div class="drv-list">${g.items.map(taskCard).join('')}</div>
      `).join('') : `<div class="drv-empty">${activeFilter === 'completed' ? 'ما في رحلات مكتملة بعد.' : (next ? 'ما في رحلات أخرى غير القادمة.' : 'ما عندك رحلات حالياً. بنبلغك أول ما تُسند لك رحلة.')}</div>`}`;
  }

  function renderVehicle() {
    // Every car assigned to this driver; older servers only send the single main car.
    const list = (meData?.cars && meData.cars.length) ? meData.cars
      : (meData?.assignedCar ? [{ ...meData.assignedCar, vehicle: meData.vehicle || {} }] : []);
    return `
      <div class="adm-panel drv-vehicle">
        ${list.length ? list.map((car, k) => {
          const v = car.vehicle || {};
          return `
          <div class="drv-vehicle-card">
            ${car.image ? `<img src="${esc(car.image)}" alt="${esc(car.name)}">` : ''}
            <div>
              <span class="drv-hero-kicker">${list.length > 1 ? (k === 0 ? 'سيارتك الأساسية' : `سيارتك ${k + 1}`) : 'سيارتك الخاصة'}</span>
              <h2>${esc(car.name)}</h2>
              <div class="drv-vehicle-facts">
                <div><span>رقم اللوحة</span><b dir="auto">${v.plate ? EEPlate.show(v.plate, { size: 'lg' }) : 'غير مسجل'}</b></div>
                <div><span>اللون</span><b>${esc(v.color || '—')}</b></div>
                <div><span>سنة الصنع</span><b dir="ltr">${esc(v.year || car.year || '—')}</b></div>
              </div>
              ${v.notes ? `<p class="drv-details">${esc(v.notes)}</p>` : ''}
            </div>
          </div>
          ${car.ownershipType === 'sourced' ? `
            <div class="drv-supplier">
              <strong>سيارة من مورد:</strong> ${esc(car.supplierName || '—')} ${car.supplierPhone ? `(<a href="tel:${esc(car.supplierPhone)}" dir="ltr">${esc(car.supplierPhone)}</a>)` : ''}
              ${car.sourcingNotes ? `<br><small>${esc(car.sourcingNotes)}</small>` : ''}
            </div>` : ''}`;
        }).join('') : '<div class="drv-empty">ما في سيارة خاصة مسندة لك حالياً. تواصل مع الإدارة لو هذا غلط.</div>'}
        <div class="drv-profile">
          <div><span>الاسم</span><b>${esc(meData.name)}</b></div>
          ${meData.rankLabel ? `<div><span>الرتبة</span><b>${esc(meData.rankLabel)}</b></div>` : ''}
          <div><span>الجوال</span><b dir="ltr">${esc(meData.phone || 'غير مضاف')}</b></div>
          <div><span>البريد</span><b dir="ltr">${esc(meData.email)}</b></div>
        </div>
      </div>`;
  }

  function renderChats() {
    return `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <h2>الرسائل</h2>
          <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="drvNewOpsDmBtn">+ رسالة للإدارة</button>
        </div>
        <div id="drvNewOpsFormWrap" class="drv-ops-form" hidden>
          <form id="drvNewOpsForm">
            <input id="drvOpsSub" class="adm-input" placeholder="موضوع الرسالة..." required>
            <textarea id="drvOpsMsg" class="adm-textarea" rows="2" placeholder="اكتب رسالتك لفريق العمليات..." required></textarea>
            <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال الآن</button>
          </form>
        </div>
        <div class="drv-inbox">
          <div class="drv-inbox-list">
            ${chats.length ? chats.map((c) => `
              <button type="button" class="drv-inbox-item ${c.id === activeChatId ? 'active' : ''}" data-drv-chat="${esc(c.id)}">
                <strong>${esc(c.subject)}</strong>
                <small>${esc(c.customerName)} · <bdi dir="ltr">${esc(String(c.updatedAt || '').slice(11, 16))}</bdi></small>
              </button>
            `).join('') : '<div class="drv-empty">ما في محادثات موجهة لك حالياً.</div>'}
          </div>
          <div class="drv-inbox-thread">
            <div class="drv-chat-msgs is-thread" id="drvChatMsgs">
              ${activeChatId ? (activeMessages.length ? activeMessages.map((m) => {
                const isSelf = m.senderRole === 'driver';
                return `
                  <div class="drv-bubble ${isSelf ? 'is-self' : ''} from-${esc(m.senderRole)}">
                    <b>${esc(m.senderName)} (${isSelf ? 'أنت' : m.senderRole === 'ai' ? 'المستشار الذكي' : m.senderRole === 'support' ? 'الإدارة' : 'العميل'})</b>
                    <span>${esc(m.body).replace(/\n/g, '<br>')}</span>
                  </div>`;
              }).join('') : '<div class="drv-chat-sys">لا توجد رسائل بعد.</div>') : '<div class="drv-chat-sys">اختر محادثة من القائمة.</div>'}
            </div>
            ${activeChatId ? `
              <form id="drvChatReplyForm" class="drv-note-form">
                <button type="button" id="drvTagAiBtn" class="adm-btn adm-btn-ghost adm-btn-sm" dir="ltr">@AI</button>
                <input id="drvChatReplyInp" class="adm-input" placeholder="اكتب ردك أو @AI..." required>
                <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
              </form>` : ''}
          </div>
        </div>
      </div>`;
  }

  function render() {
    const activeCount = tasks.filter((t) => t.driverStatus !== 'completed').length;
    const today = ymd(new Date());
    const todayCount = tasks.filter((t) => t.pickupDate === today && t.driverStatus !== 'completed').length;
    const car = meData?.assignedCar;

    root.innerHTML = `
      ${isAdminPortal ? `
        <div class="drv-admin-bar">
          <div><strong>وضع الإدارة</strong><small>تشوف رحلات كل السائقين وتقدر تغيّر حالاتها.</small></div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="drvAdminFilterSel" class="adm-select" style="width:auto;height:36px;">
              <option value="">جميع السائقين</option>
              ${driversList.map((d) => `<option value="${esc(d.id)}" ${adminDriverFilter === d.id ? 'selected' : ''}>${esc(d.name)}${d.rankLabel ? ' — ' + esc(d.rankLabel) : ''}</option>`).join('')}
            </select>
            <a href="/admin" class="adm-btn adm-btn-ghost adm-btn-sm">لوحة الإدارة</a>
          </div>
        </div>` : ''}

      <div class="drv-stats">
        <div><b>${todayCount}</b><span>رحلات اليوم</span></div>
        <div><b>${activeCount}</b><span>نشطة</span></div>
        <div><b>${chats.length}</b><span>محادثات</span></div>
        <div class="is-car"><b>${esc(car?.name || '—')}${(meData?.cars?.length || 0) > 1 ? ` <small>+${meData.cars.length - 1}</small>` : ''}</b><span>${meData?.vehicle?.plate ? EEPlate.show(meData.vehicle.plate, { size: 'sm' }) : 'سيارتك'}</span></div>
      </div>

      <nav class="drv-tabs" role="tablist">
        <button type="button" class="${activeTab === 'tasks' ? 'active' : ''}" data-drv-tab="tasks">رحلاتي <small>${activeCount}</small></button>
        <button type="button" class="${activeTab === 'chats' ? 'active' : ''}" data-drv-tab="chats">الرسائل <small>${chats.length}</small></button>
        <button type="button" class="${activeTab === 'vehicle' ? 'active' : ''}" data-drv-tab="vehicle">سيارتي وملفي</button>
      </nav>

      ${activeTab === 'tasks' ? renderTasks() : activeTab === 'chats' ? renderChats() : renderVehicle()}
    `;

    root.querySelectorAll('.drv-chat-msgs').forEach((b) => { b.scrollTop = b.scrollHeight; });
    // Cards animate in on first paint only; later refreshes swap content without replaying it.
    if (!rendered) { rendered = true; setTimeout(() => root.classList.add('drv-ready'), 400); }
  }

  async function setAvailability(value, quiet = false) {
    if (!meData || meData.availability === value) return;
    meData.availability = value;
    availEl.value = value;
    await api('/api/driver/availability', { method: 'PATCH', body: JSON.stringify({ availability: value }) });
    if (!quiet) showToast('تم تحديث حالتك');
  }

  // Status changes show at once; the server call follows and is rolled back if it fails.
  async function setStatus(id, driverStatus, { undoable = true } = {}) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    if (driverStatus === 'completed') {
      const ok = window.AdmUI?.confirm
        ? await window.AdmUI.confirm({ title: 'إنهاء الرحلة', message: `تأكيد أن رحلة ${t.customerName || 'العميل'} انتهت؟`, confirmText: 'نعم، انتهت' })
        : window.confirm('تأكيد إنهاء الرحلة؟');
      if (!ok) return;
    }
    const before = t.driverStatus;
    t.driverStatus = driverStatus;
    render();
    try {
      await api(`/api/driver/tasks/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ driverStatus }) });
    } catch (err) {
      t.driverStatus = before;
      render();
      throw err;
    }
    showToast(`تم: ${ST_LABELS[driverStatus]}`, 'ok', undoable ? { label: 'تراجع', run: () => setStatus(id, before, { undoable: false }).catch((e) => showToast(e.message, 'danger')) } : null);
    // Keep the availability badge honest without an extra tap: busy while on a trip, free once the last one ends.
    if (!isAdminPortal && meData?.availability !== 'off_duty') {
      const onTrip = tasks.some((x) => ['en_route', 'arrived', 'in_progress'].includes(x.driverStatus));
      setAvailability(onTrip ? 'busy' : 'available', true).catch(() => {});
    }
    loadAll(true).catch(() => {});
  }

  // One delegated listener survives every re-render.
  root.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('[data-drv-tab]');
    if (tabBtn) {
      activeTab = tabBtn.dataset.drvTab;
      store.set('ee-drv-tab', activeTab);
      if (activeTab === 'chats' && activeChatId) await loadChatMessages(activeChatId, false);
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const qn = e.target.closest('[data-quick-note]');
    if (qn) {
      qn.disabled = true;
      await sendNote(qn.dataset.quickNote, qn.dataset.note).catch((err) => { showToast(err.message, 'danger'); qn.disabled = false; });
      return;
    }
    const co = e.target.closest('[data-card-open]');
    if (co && !e.target.closest('a,button')) {
      const id = co.dataset.cardOpen;
      openCards[id] = !(openCards[id] || openTaskChats[id] || openNotes[id]);
      if (!openCards[id]) { openTaskChats[id] = false; openNotes[id] = false; }
      render();
      return;
    }
    const ex = e.target.closest('[data-expand]');
    if (ex) { ex.classList.toggle('is-open'); return; }
    const df = e.target.closest('[data-df]');
    if (df) { activeFilter = df.dataset.df; render(); return; }
    const st = e.target.closest('[data-task-st]');
    if (st) {
      st.disabled = true;
      try { await setStatus(st.dataset.taskId, st.dataset.taskSt); } catch (err) { showToast(err.message, 'danger'); st.disabled = false; }
      return;
    }
    const nt = e.target.closest('[data-note-toggle]');
    if (nt) {
      openNotes[nt.dataset.noteToggle] = !openNotes[nt.dataset.noteToggle];
      render();
      root.querySelector(`[data-task-note="${CSS.escape(nt.dataset.noteToggle)}"]`)?.focus();
      return;
    }
    const ct = e.target.closest('[data-task-chat-toggle]');
    if (ct) {
      const id = ct.dataset.taskChatToggle;
      openTaskChats[id] = !openTaskChats[id];
      if (openTaskChats[id]) await loadTaskChat(id, false);
      render();
      return;
    }
    const cr = e.target.closest('[data-task-chat-refresh]');
    if (cr) { await loadTaskChat(cr.dataset.taskChatRefresh, true); return; }
    const ch = e.target.closest('[data-drv-chat]');
    if (ch) { loadChatMessages(ch.dataset.drvChat, true); return; }
    if (e.target.closest('#drvNewOpsDmBtn')) {
      const w = document.getElementById('drvNewOpsFormWrap');
      if (w) { w.hidden = !w.hidden; if (!w.hidden) document.getElementById('drvOpsSub')?.focus(); }
      return;
    }
    if (e.target.closest('#drvTagAiBtn')) {
      const inp = document.getElementById('drvChatReplyInp');
      if (inp && !/@ai\b/i.test(inp.value)) inp.value = `@AI ${inp.value}`.trimStart();
      inp?.focus();
    }
  });

  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-card-open]')) { e.preventDefault(); e.target.click(); }
  });

  async function sendNote(id, note) {
    await api(`/api/driver/tasks/${encodeURIComponent(id)}/note`, { method: 'POST', body: JSON.stringify({ note }) });
    openNotes[id] = false;
    showToast('وصلت ملاحظتك للإدارة');
    await loadAll();
  }

  root.addEventListener('change', async (e) => {
    if (e.target.id === 'drvAdminFilterSel') {
      adminDriverFilter = e.target.value || '';
      await loadAll();
    }
  });

  root.addEventListener('submit', async (e) => {
    const form = e.target;
    e.preventDefault();
    try {
      if (form.dataset.noteForm) {
        const inp = form.querySelector('input');
        await sendNote(form.dataset.noteForm, inp.value.trim());
      } else if (form.dataset.taskChatForm) {
        const id = form.dataset.taskChatForm;
        const inp = form.querySelector('input');
        const message = inp.value.trim();
        if (!message) return;
        inp.disabled = true;
        try {
          await api(`/api/booking-requests/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify({ message }) });
          await loadTaskChat(id, true);
        } finally { inp.disabled = false; }
      } else if (form.id === 'drvNewOpsForm') {
        const res = await api('/api/driver/chats/ops', {
          method: 'POST',
          body: JSON.stringify({ subject: document.getElementById('drvOpsSub').value, message: document.getElementById('drvOpsMsg').value })
        });
        activeChatId = res.id;
        showToast('تم إرسال الرسالة للإدارة');
        await loadAll();
        await loadChatMessages(res.id, true);
      } else if (form.id === 'drvChatReplyForm') {
        const inp = document.getElementById('drvChatReplyInp');
        const msg = inp?.value?.trim();
        if (!msg || !activeChatId) return;
        inp.disabled = true;
        await api(`/api/driver/chats/${encodeURIComponent(activeChatId)}/messages`, { method: 'POST', body: JSON.stringify({ message: msg }) });
        await loadChatMessages(activeChatId, true);
      }
    } catch (err) {
      showToast(err.message || 'تعذّر الإرسال', 'danger');
    }
  });

  availEl?.addEventListener('change', async () => {
    try {
      await api('/api/driver/availability', { method: 'PATCH', body: JSON.stringify({ availability: availEl.value }) });
      if (meData) meData.availability = availEl.value;
      showToast('تم تحديث حالتك');
    } catch (err) { showToast(err.message, 'danger'); }
  });

  logoutBtn?.addEventListener('click', async () => {
    await Promise.all([
      fetch('/api/driver/auth/logout', { method: 'POST' }).catch(() => {}),
      fetch('/api/customer/auth/logout', { method: 'POST' }).catch(() => {})
    ]);
    window.location.href = '/account';
  });

  loadAll(false).catch(() => {});
  setInterval(() => {
    if (document.hidden) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (Object.values(openNotes).some(Boolean)) return;
    loadAll(true).catch(() => {});
  }, 10000);
})();
