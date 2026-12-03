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
    on_the_way: 'في الطريق للعميل',
    arrived: 'وصلت لموقع العميل',
    in_progress: 'الرحلة جارية',
    completed: 'مكتملة'
  };

  let activeTab = 'tasks'; // tasks | chats | vehicle
  let activeFilter = 'active';
  let meData = null;
  let tasks = [];
  let chats = [];
  let activeChatId = '';
  let activeMessages = [];
  let prevTaskCount = -1;
  let prevChatCount = -1;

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
    const [mRes, tRes, cRes] = await Promise.all([
      api('/api/driver/me'),
      api('/api/driver/tasks'),
      api('/api/driver/chats').catch(() => ({ threads: [] }))
    ]);
    meData = mRes.driver;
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
                    ${['on_the_way', 'arrived', 'in_progress', 'completed'].map((st) => `
                      <button type="button" class="adm-btn ${t.driverStatus === st ? 'adm-btn-primary' : 'adm-btn-ghost'} adm-btn-sm" data-task-id="${esc(t.id)}" data-task-st="${st}">${esc(ST_LABELS[st])}</button>
                    `).join('')}
                    <input type="text" class="adm-input" placeholder="ملاحظة سريعة للإدارة..." data-task-note="${esc(t.id)}" style="flex:1;min-width:170px;height:34px;">
                  </div>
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
              <div class="adm-chat-msgs" id="drvChatMsgs" style="flex:1;max-height:360px;overflow-y:auto;">
                ${activeChatId ? (activeMessages.length ? activeMessages.map((m) => `
                  <div class="adm-chat-msg from-${esc(m.senderRole)}">
                    <div class="adm-chat-meta"><strong>${esc(m.senderName)} (${m.senderRole === 'driver' ? 'أنت' : m.senderRole === 'ai' ? 'المستشار الذكي AI' : m.senderRole === 'support' ? 'الإدارة' : 'العميل'})</strong></div>
                    <div>${esc(m.body).replace(/\n/g, '<br>')}</div>
                  </div>
                `).join('') : '<div style="color:var(--muted);padding:16px;">لا توجد رسائل بعد.</div>') : '<div style="color:var(--muted);padding:16px;">اختر محادثة من القائمة لعرضها والرد عليها.</div>'}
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
  }, 6000);
})();
