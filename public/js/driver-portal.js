(async function initDriverPortal() {
  const root = document.getElementById('drvRoot');
  const titleEl = document.getElementById('drvTitle');
  const subEl = document.getElementById('drvSub');
  const availEl = document.getElementById('drvAvailSelect');
  const logoutBtn = document.getElementById('drvLogoutBtn');
  const toastEl = document.getElementById('admToast');

  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function showToast(msg, type = 'ok') {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.className = `adm-toast show ${type === 'danger' ? 'err' : 'ok'}`;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), 3200);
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

  const ST_LABELS = {
    assigned: 'تم التكليف',
    en_route: 'في الطريق للعميل',
    arrived: 'وصلت لموقع العميل',
    in_progress: 'الرحلة جارية',
    completed: 'مكتملة'
  };

  let activeTab = 'tasks'; // tasks | chats | vehicle
  let activeFilter = 'active';
  let adminDriverFilter = '';
  let meData = null;
  let isAdminPortal = false;
  let driversList = [];
  let tasks = [];
  let chats = [];
  let activeChatId = '';
  let activeMessages = [];
  const openTaskChats = {};
  const taskChatCache = {};
  const taskCustAvatar = {};
  let prevTaskCount = -1;
  let prevChatCount = -1;

  async function loadTaskChat(taskId, shouldRender = true) {
    try {
      const r = await api(`/api/booking-requests/${encodeURIComponent(taskId)}/messages`);
      taskChatCache[taskId] = r.messages || [];
      if (r.customerAvatarUrl) taskCustAvatar[taskId] = r.customerAvatarUrl;
      if (shouldRender) render();
    } catch {}
  }
  let lastSnapshot = '';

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
      showToast('يوجد تحديث جديد في مهامك أو رسائلك المباشرة!');
    }
    prevTaskCount = tasks.length;
    prevChatCount = chats.length;
    titleEl.textContent = `مرحباً ${meData.name}`;
    subEl.textContent = `${meData.rankLabel} · ${meData.email}`;
    availEl.value = meData.availability || 'available';
    if (!activeChatId && chats.length) {
      activeChatId = chats[0].id;
    }
    if (activeTab === 'chats' && activeChatId) {
      await loadChatMessages(activeChatId, false);
    }
    const openChatIds = Object.keys(openTaskChats).filter((id) => openTaskChats[id]);
    if (openChatIds.length) {
      await Promise.all(openChatIds.map((id) => loadTaskChat(id, false)));
    }
    const nextSnapshot = JSON.stringify({
      av: meData?.availability,
      car: meData?.assignedCar?.id,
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

  function render() {
    const activeTasks = tasks.filter((t) => t.driverStatus !== 'completed');
    const doneTasks = tasks.filter((t) => t.driverStatus === 'completed');
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayTasks = tasks.filter((t) => t.pickupDate === todayStr);
    const car = meData?.assignedCar;
    const shown = activeFilter === 'completed' ? doneTasks : activeFilter === 'all' ? tasks : activeTasks;

    root.innerHTML = `
      ${isAdminPortal ? `
        <div style="margin-bottom:14px;padding:12px 16px;border-radius:5px;border:1px solid rgba(238,188,69,.38);background:rgba(238,188,69,.08);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <strong style="color:var(--gold);font-size:13.5px;">وضع التحكم الإداري الكامل على منصة السائقين</strong>
            <div style="font-size:12px;color:var(--titanium);">يمكنك استعراض جميع رحلات السائقين، تغيير الحالات، ومراسلة العملاء مباشرة.</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="drvAdminFilterSel" class="adm-select" style="width:auto;height:36px;">
              <option value="">جميع السائقين (${tasks.length})</option>
              ${driversList.map((d) => `<option value="${esc(d.id)}" ${adminDriverFilter === d.id ? 'selected' : ''}>${esc(d.name)} — ${esc(d.rankLabel)}</option>`).join('')}
            </select>
            <a href="/admin" class="adm-btn adm-btn-ghost adm-btn-sm">لوحة الإدارة</a>
          </div>
        </div>
      ` : ''}
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">المهام النشطة</div><div class="kpi-val">${activeTasks.length}</div><div class="kpi-sub">بانتظار التنفيذ أو جارية</div></div>
        <div class="kpi-card"><div class="kpi-label">رحلات اليوم</div><div class="kpi-val">${todayTasks.length}</div><div class="kpi-sub" dir="ltr">${todayStr}</div></div>
        <div class="kpi-card"><div class="kpi-label">المحادثات والـ DM</div><div class="kpi-val">${chats.length}</div><div class="kpi-sub">رسائل العملاء والإدارة</div></div>
        <div class="kpi-card"><div class="kpi-label">السيارة المسندة</div><div class="kpi-val" style="font-size:15px;">${esc(car?.name || 'غير محددة')}</div><div class="kpi-sub">${car?.ownershipType === 'sourced' ? `مورد: ${esc(car.supplierName || 'خارجي')}` : esc(meData?.rankLabel || '')}</div></div>
      </div>

      <div class="adm-settings-tabs" style="margin-bottom:16px;">
        <button type="button" class="adm-settings-tab ${activeTab === 'tasks' ? 'active' : ''}" data-drv-tab="tasks">مهامي ورحلاتي (${activeTasks.length})</button>
        <button type="button" class="adm-settings-tab ${activeTab === 'chats' ? 'active' : ''}" data-drv-tab="chats">المحادثات والرسائل المباشرة DM (${chats.length})</button>
        <button type="button" class="adm-settings-tab ${activeTab === 'vehicle' ? 'active' : ''}" data-drv-tab="vehicle">المركبة وملف السائق</button>
      </div>

      ${activeTab === 'tasks' ? `
        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>جدول مهامي ورحلاتي (${shown.length})</h2>
            <div class="adm-cat-pills">
              <button type="button" class="adm-cat-pill ${activeFilter === 'active' ? 'active' : ''}" data-df="active">النشطة (${activeTasks.length})</button>
              <button type="button" class="adm-cat-pill ${activeFilter === 'completed' ? 'active' : ''}" data-df="completed">المكتملة (${doneTasks.length})</button>
              <button type="button" class="adm-cat-pill ${activeFilter === 'all' ? 'active' : ''}" data-df="all">الكل (${tasks.length})</button>
            </div>
          </div>

          <div style="display:grid;gap:14px;">
            ${shown.length ? shown.map((t) => {
              const steps = ['assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'];
              const curIdx = Math.max(0, steps.indexOf(t.driverStatus));
              const pct = Math.round((curIdx / (steps.length - 1)) * 100);
              return `
                <div style="padding:16px;border-radius:5px;border:1px solid rgba(238,188,69,.22);background:#090909;display:grid;gap:10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                    <div>
                      <strong style="font-size:15.5px;color:#fff;">${esc(t.customerName)}</strong>
                      <span style="margin-inline-start:8px;font-size:12px;color:var(--gold);" dir="ltr">#${esc(String(t.id).slice(0, 8))}</span>
                      ${t.driverName ? `<span style="margin-inline-start:8px;font-size:11.5px;color:#38bdf8;">(${esc(t.driverName)})</span>` : ''}
                    </div>
                    <span class="badge badge-${t.driverStatus === 'completed' ? 'confirmed' : t.driverStatus === 'in_progress' ? 'contacted' : 'pending'}">${esc(ST_LABELS[t.driverStatus] || t.driverStatus)}</span>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;font-size:13px;color:var(--titanium);">
                    <div><strong>السيارة:</strong> ${esc(t.carName || '—')}${t.extraCars?.length ? ` (+${esc(t.extraCars.join(', '))})` : ''}</div>
                    <div><strong>الموعد:</strong> <bdi dir="ltr">${esc(t.pickupDate || '—')} ${esc(t.pickupTime || '')}</bdi></div>
                    <div><strong>الجوال:</strong> ${t.customerPhone ? `<a href="tel:${esc(t.customerPhone)}" dir="ltr" style="color:var(--gold);text-decoration:none;">${esc(t.customerPhone)}</a>` : '—'}</div>
                    <div><strong>الركاب / الشنط:</strong> ${esc(t.passengers || '—')} / ${esc(t.luggage || '0')}</div>
                    ${t.flightTicket ? `<div><strong>الرحلة:</strong> <bdi dir="ltr">${esc(t.flightTicket)}</bdi></div>` : ''}
                    ${t.pickupLocation ? `<div><strong>نقطة الاستلام:</strong> ${esc(t.pickupLocation)}</div>` : ''}
                    ${t.dropoffLocation ? `<div><strong>الوجهة:</strong> ${esc(t.dropoffLocation)}</div>` : ''}
                  </div>
                  ${t.staffNotes ? `<pre style="margin:0;padding:10px;background:#060606;border:1px solid rgba(255,255,255,.07);border-radius:4px;font-family:inherit;font-size:12px;color:#d2d7e0;white-space:pre-wrap;">${esc(t.staffNotes)}</pre>` : ''}
                  <div style="margin:4px 0 6px;">
                    <div style="height:4px;background:#161616;border-radius:2px;overflow:hidden;margin-bottom:6px;">
                      <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#eebc45,#34d399);transition:width .35s ease;"></div>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);">
                      ${steps.map((s, i) => `<span style="${i <= curIdx ? 'color:#eebc45;font-weight:800;' : ''}">${esc(ST_LABELS[s])}</span>`).join('')}
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding-top:6px;border-top:1px solid rgba(255,255,255,.06);">
                    ${['en_route', 'arrived', 'in_progress', 'completed'].map((st) => `
                      <button type="button" class="adm-btn ${t.driverStatus === st ? 'adm-btn-primary' : 'adm-btn-ghost'} adm-btn-sm" data-task-id="${esc(t.id)}" data-task-st="${st}">${esc(ST_LABELS[st])}</button>
                    `).join('')}
                    <button type="button" class="adm-btn ${openTaskChats[t.id] ? 'adm-btn-primary' : 'adm-btn-ghost'} adm-btn-sm" data-task-chat-toggle="${esc(t.id)}">محادثة العميل</button>
                    <input type="text" class="adm-input" placeholder="ملاحظة سريعة للإدارة..." data-task-note="${esc(t.id)}" style="flex:1;min-width:170px;height:34px;">
                  </div>
                  ${openTaskChats[t.id] ? `
                    <div style="margin-top:6px;padding:12px;border-radius:5px;border:1px solid rgba(56,189,248,.28);background:#07090d;display:grid;gap:8px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:12.5px;color:#38bdf8;">محادثة مباشرة مع العميل (${esc(t.customerName)})</strong>
                        <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-task-chat-refresh="${esc(t.id)}" style="font-size:11px;padding:3px 8px;">تحديث</button>
                      </div>
                      <div style="max-height:200px;overflow-y:auto;display:grid;gap:6px;padding:8px;background:#050507;border:1px solid rgba(255,255,255,.06);border-radius:4px;">
                        ${(taskChatCache[t.id] && taskChatCache[t.id].length) ? taskChatCache[t.id].map((m) => {
                          const isDriver = m.sender_role === 'driver';
                          const isCust = m.sender_role === 'customer';
                          const isStaff = m.sender_role === 'staff';
                          const isSys = m.sender_role === 'system';
                          if (isSys) return `<div style="text-align:center;font-size:11px;color:var(--muted);">${esc(m.message)}</div>`;
                          const isSelf = isAdminPortal ? isStaff : isDriver; // Self on LEFT (justify-self:end in RTL), others on RIGHT (justify-self:start)
                          const isBrandSender = /EIGHTY\s*EIGHT|العمليات|الكونسيرج/i.test(String(m.sender_name || ''));
                          const isEmblem = isStaff || isDriver;
                          const avSrc = isStaff
                            ? (isBrandSender ? '/assets/logo-square-512.png?v=20261203-v11' : '/assets/avatar-admin.png?v=20261203-v11')
                            : isDriver
                              ? '/assets/avatar-driver.png?v=20261203-v11'
                              : (taskCustAvatar[t.id] || '/assets/avatar-customer.png?v=20261203-v11');
                          const avHtml = isEmblem
                            ? `<img src="${esc(avSrc)}" alt="${esc(m.sender_name)}" style="width:30px;height:30px;object-fit:contain;background:transparent;flex:0 0 30px;">`
                            : `<img src="${esc(avSrc)}" alt="${esc(m.sender_name)}" onerror="this.src='/assets/avatar-customer.png?v=20261203-v11'" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid rgba(238,188,69,.55);background:#050506;flex:0 0 28px;">`;
                          return `<div style="justify-self:${isSelf ? 'end' : 'start'};max-width:86%;display:flex;align-items:flex-end;gap:7px;flex-direction:${isSelf ? 'row-reverse' : 'row'};">${avHtml}<div style="padding:7px 10px;border-radius:6px;background:${isDriver ? 'rgba(56,189,248,.12)' : (isCust ? 'rgba(238,188,69,.12)' : '#121318')};border:1px solid ${isDriver ? 'rgba(56,189,248,.32)' : (isCust ? 'rgba(238,188,69,.28)' : 'var(--border-soft)')};"><div style="font-size:10.5px;color:${isDriver ? '#38bdf8' : (isCust ? '#eebc45' : '#34d399')};font-weight:700;">${esc(m.sender_name)}</div><div style="font-size:12.5px;color:#fff;white-space:pre-wrap;">${esc(m.message)}</div></div></div>`;
                        }).join('') : '<div style="font-size:12px;color:var(--muted);text-align:center;padding:8px;">لا توجد رسائل مع العميل بعد. اكتب رسالة للبدء.</div>'}
                      </div>
                      <form data-task-chat-form="${esc(t.id)}" style="display:flex;gap:8px;">
                        <input type="text" class="adm-input" data-task-chat-inp="${esc(t.id)}" placeholder="اكتب رسالة للعميل تظهر له في صفحة الحجز..." style="flex:1;height:36px;" required>
                        <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
                      </form>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('') : '<div style="padding:24px;text-align:center;color:var(--muted);">لا توجد مهام في هذا القسم حالياً.</div>'}
          </div>
        </div>
      ` : activeTab === 'chats' ? `
        <div class="adm-panel">
          <div class="adm-panel-head">
            <h2>المحادثات المباشرة والرسائل (DM)</h2>
            <button type="button" class="adm-btn adm-btn-primary adm-btn-sm" id="drvNewOpsDmBtn">+ رسالة مباشرة للإدارة</button>
          </div>
          <div id="drvNewOpsFormWrap" style="display:none;margin-bottom:14px;padding:12px;border:1px solid rgba(238,188,69,.28);border-radius:4px;background:#080808;">
            <form id="drvNewOpsForm" style="display:grid;gap:8px;">
              <input id="drvOpsSub" class="adm-input" placeholder="موضوع الرسالة للإدارة..." required>
              <textarea id="drvOpsMsg" class="adm-textarea" rows="2" placeholder="اكتب رسالتك لفريق العمليات..." required></textarea>
              <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال الآن</button>
            </form>
          </div>
          <div class="adm-chat-split">
            <div class="adm-chat-list">
              ${chats.length ? chats.map((c) => `
                <button type="button" class="adm-chat-item ${c.id === activeChatId ? 'active' : ''}" data-drv-chat="${esc(c.id)}">
                  <strong style="display:block;font-size:13px;color:#fff;">${esc(c.subject)}</strong>
                  <div style="font-size:11.5px;color:var(--muted);margin-top:3px;">${esc(c.customerName)} · ${esc(String(c.updatedAt || '').slice(11, 16))}</div>
                </button>
              `).join('') : '<div style="padding:16px;color:var(--muted);font-size:12.5px;">لا توجد محادثات موجهة إليك حالياً.</div>'}
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;min-height:320px;">
              <div class="adm-chat-msgs" id="drvChatMsgs" style="flex:1;max-height:360px;overflow-y:auto;display:grid;gap:8px;align-content:start;">
                ${activeChatId ? (activeMessages.length ? activeMessages.map((m) => {
                  const isSelf = m.senderRole === 'driver';
                  const isSupport = m.senderRole === 'support' || m.senderRole === 'ai';
                  const isEmblem = isSupport || isSelf;
                  const avSrc = isSupport
                    ? '/assets/logo-square-512.png?v=20261203-v11'
                    : isSelf
                      ? '/assets/avatar-driver.png?v=20261203-v11'
                      : '/assets/avatar-customer.png?v=20261203-v11';
                  const av = isEmblem
                    ? `<img src="${avSrc}" alt="${esc(m.senderName)}" style="width:30px;height:30px;object-fit:contain;background:transparent;flex:0 0 30px;">`
                    : `<img src="${avSrc}" alt="${esc(m.senderName)}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid rgba(238,188,69,.55);background:#050506;flex:0 0 28px;">`;
                  return `
                    <div style="justify-self:${isSelf ? 'end' : 'start'};max-width:86%;display:flex;align-items:flex-end;gap:7px;flex-direction:${isSelf ? 'row-reverse' : 'row'};">
                      ${av}
                      <div class="adm-chat-msg from-${esc(m.senderRole)}" style="margin:0;">
                        <div class="adm-chat-meta"><strong>${esc(m.senderName)} (${m.senderRole === 'driver' ? 'أنت' : m.senderRole === 'ai' ? 'المستشار الذكي AI' : m.senderRole === 'support' ? 'الإدارة' : 'العميل'})</strong></div>
                        <div>${esc(m.body).replace(/\n/g, '<br>')}</div>
                      </div>
                    </div>
                  `;
                }).join('') : '<div style="color:var(--muted);padding:16px;">لا توجد رسائل بعد.</div>') : '<div style="color:var(--muted);padding:16px;">اختر محادثة من القائمة لعرضها والرد عليها.</div>'}
              </div>
              ${activeChatId ? `
                <form id="drvChatReplyForm" style="display:flex;gap:8px;">
                  <button type="button" id="drvTagAiBtn" class="adm-btn adm-btn-ghost adm-btn-sm" dir="ltr">@AI</button>
                  <input id="drvChatReplyInp" class="adm-input" placeholder="اكتب ردك المباشر أو @AI..." style="flex:1;" required>
                  <button type="submit" class="adm-btn adm-btn-primary adm-btn-sm">إرسال</button>
                </form>
              ` : ''}
            </div>
          </div>
        </div>
      ` : `
        <div class="adm-panel">
          <div class="adm-panel-head"><h2>ملف السائق والمركبة المسندة</h2><span class="badge badge-confirmed">${esc(meData.rankLabel)}</span></div>
          <div style="display:grid;gap:10px;font-size:13.5px;">
            <div><strong>الاسم:</strong> ${esc(meData.name)}</div>
            <div><strong>البريد الإلكتروني:</strong> <bdi dir="ltr">${esc(meData.email)}</bdi></div>
            <div><strong>الجوال:</strong> <bdi dir="ltr">${esc(meData.phone || 'غير مضاف')}</bdi></div>
            <div><strong>السيارة المسندة:</strong> ${car ? `${esc(car.name)} (${esc(car.year || '2025')})` : 'غير محددة حالياً'}</div>
            ${car?.ownershipType === 'sourced' ? `
              <div style="padding:12px;border:1px solid rgba(56,189,248,.3);border-radius:4px;background:rgba(56,189,248,.05);">
                <strong>تفاصيل المورد (سيارة إيجار):</strong> ${esc(car.supplierName || '—')} ${car.supplierPhone ? `(<bdi dir="ltr">${esc(car.supplierPhone)}</bdi>)` : ''}<br>
                <small style="color:var(--muted);">${esc(car.sourcingNotes || '')}</small>
              </div>
            ` : ''}
          </div>
        </div>
      `}
    `;

    root.querySelectorAll('[data-drv-tab]').forEach((b) => {
      b.addEventListener('click', async () => {
        activeTab = b.dataset.drvTab;
        if (activeTab === 'chats' && activeChatId) await loadChatMessages(activeChatId, false);
        render();
      });
    });

    document.getElementById('drvAdminFilterSel')?.addEventListener('change', async (e) => {
      adminDriverFilter = e.target.value || '';
      await loadAll();
    });

    root.querySelectorAll('[data-df]').forEach((b) => {
      b.addEventListener('click', () => { activeFilter = b.dataset.df; render(); });
    });

    root.querySelectorAll('[data-task-id]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.dataset.taskId;
        const driverStatus = b.dataset.taskSt;
        const noteEl = root.querySelector(`[data-task-note="${id}"]`);
        await api(`/api/driver/tasks/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ driverStatus, note: noteEl?.value?.trim() || '' })
        });
        showToast(`تم تحديث حالة المهمة إلى: ${ST_LABELS[driverStatus]}`);
        await loadAll();
      });
    });

    root.querySelectorAll('[data-task-chat-toggle]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.dataset.taskChatToggle;
        openTaskChats[id] = !openTaskChats[id];
        if (openTaskChats[id]) await loadTaskChat(id, false);
        render();
      });
    });

    root.querySelectorAll('[data-task-chat-refresh]').forEach((b) => {
      b.addEventListener('click', async () => {
        await loadTaskChat(b.dataset.taskChatRefresh, true);
      });
    });

    root.querySelectorAll('[data-task-chat-form]').forEach((f) => {
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = f.dataset.taskChatForm;
        const inp = root.querySelector(`[data-task-chat-inp="${id}"]`);
        const message = inp?.value?.trim();
        if (!message) return;
        inp.disabled = true;
        try {
          await api(`/api/booking-requests/${encodeURIComponent(id)}/messages`, {
            method: 'POST',
            body: JSON.stringify({ message })
          });
          inp.value = '';
          await loadTaskChat(id, true);
        } finally {
          inp.disabled = false;
        }
      });
    });

    root.querySelectorAll('[data-drv-chat]').forEach((b) => {
      b.addEventListener('click', () => loadChatMessages(b.dataset.drvChat, true));
    });

    document.getElementById('drvNewOpsDmBtn')?.addEventListener('click', () => {
      const w = document.getElementById('drvNewOpsFormWrap');
      if (w) w.style.display = w.style.display === 'none' ? 'block' : 'none';
    });

    document.getElementById('drvNewOpsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api('/api/driver/chats/ops', {
        method: 'POST',
        body: JSON.stringify({
          subject: document.getElementById('drvOpsSub').value,
          message: document.getElementById('drvOpsMsg').value
        })
      });
      activeChatId = res.id;
      showToast('تم إرسال الرسالة المباشرة للإدارة');
      await loadAll();
      await loadChatMessages(res.id, true);
    });

    document.getElementById('drvTagAiBtn')?.addEventListener('click', () => {
      const inp = document.getElementById('drvChatReplyInp');
      if (!inp) return;
      if (!/@ai\b/i.test(inp.value)) inp.value = `@AI ${inp.value}`.trimStart();
      inp.focus();
    });

    document.getElementById('drvChatReplyForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('drvChatReplyInp');
      const msg = inp?.value?.trim();
      if (!msg || !activeChatId) return;
      inp.disabled = true;
      await api(`/api/driver/chats/${encodeURIComponent(activeChatId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: msg })
      });
      await loadChatMessages(activeChatId, true);
    });

    const scrollBox = document.getElementById('drvChatMsgs');
    if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;
  }

  availEl?.addEventListener('change', async () => {
    await api('/api/driver/availability', {
      method: 'PATCH',
      body: JSON.stringify({ availability: availEl.value })
    });
    showToast('تم تحديث حالة توفر السائق');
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
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    loadAll(true).catch(() => {});
  }, 10000);
})();
