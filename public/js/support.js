(() => {
  const $ = (id) => document.getElementById(id);
  const gateEl = $('scGate');
  const offEl = $('scOff');
  const cardEl = $('scCard');
  const noteEl = $('scNote');
  const msgsEl = $('scMsgs');
  const chipsEl = $('scChips');
  const formEl = $('scForm');
  const inputEl = $('scInput');
  const sendEl = $('scSend');
  const whoEl = $('scWho');
  const statusEl = $('scStatus');
  const dotEl = $('scDot');
  const avatarEl = $('scAvatar');
  const humanBtn = $('scHumanBtn');
  const sheetEl = $('scSheet');
  const sheetList = $('scSheetList');

  const ICON_AI = '<svg viewBox="0 0 24 24"><path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.3l5-.7z"></path></svg>';
  const ICON_TEAM = '<svg viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path></svg>';
  const CHIPS = [
    { label: 'حالة حجزي', text: 'وش حالة حجزي؟' },
    { label: 'أسعار السيارات', text: 'كم أسعار السيارات مع السائق؟' },
    { label: 'خدمة المطار', text: 'كيف خدمة الاستقبال في مطار القاهرة وكم سعرها؟' },
    { label: 'سياسة الاسترجاع', text: 'وش سياسة الإلغاء والاسترجاع؟' }
  ];

  const state = {
    aiEnabled: true,
    greeting: '',
    thread: null,
    messages: [],
    busy: false,
    offerHandoff: false,
    pollTimer: null,
    lastSig: ''
  };

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fmtTime = (iso) => {
    try { return new Date(iso).toLocaleString((window.EEI18N && window.EEI18N.getLang() === 'en') ? 'en-GB' : 'ar-EG', { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' }); } catch { return ''; }
  };

  // Escape first, then allow **bold**, "- " bullets and site paths like /booking.
  function renderRich(text) {
    const lines = esc(text).split(/\r?\n/);
    let html = '';
    let inList = false;
    for (const raw of lines) {
      const line = raw.trim();
      const bullet = /^[-•]\s+/.test(line);
      if (bullet && !inList) { html += '<ul>'; inList = true; }
      if (!bullet && inList) { html += '</ul>'; inList = false; }
      const body = (bullet ? line.replace(/^[-•]\s+/, '') : line)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[\s(])(\/(?:booking|fleet|comfort|refund-policy|account|advisor|support)\b[\w\-?=&]*)/g, '$1<a href="$2">$2</a>');
      if (bullet) html += `<li>${body}</li>`;
      else if (body) html += `${body}<br>`;
    }
    if (inList) html += '</ul>';
    return html.replace(/(<br>)+$/, '');
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, { credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'تعذر تنفيذ الطلب، حاول مرة ثانية.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const isHuman = () => !state.aiEnabled || state.thread?.mode === 'human';
  const isClosed = () => state.thread && state.thread.status !== 'open';

  function renderHeader() {
    const human = isHuman();
    avatarEl.innerHTML = human ? ICON_TEAM : ICON_AI;
    whoEl.textContent = human ? 'فريق الدعم' : 'المساعد الذكي';
    dotEl.classList.toggle('human', human);
    if (isClosed()) statusEl.textContent = state.thread.status === 'resolved' ? 'تم حل المحادثة · اكتب لو تحتاج شي' : 'المحادثة مغلقة';
    else if (!human) statusEl.textContent = 'متصل · يرد فوراً';
    else if (state.thread?.assignedDriverName) statusEl.textContent = `مع ${state.thread.assignedDriverName}`;
    else statusEl.textContent = state.thread ? 'تم التحويل للفريق · بيرد عليك موظف هنا' : 'اكتب رسالتك وبيرد عليك موظف';
    humanBtn.hidden = human || !state.aiEnabled;
    noteEl.hidden = !state.aiEnabled;
  }

  function renderChips() {
    const show = state.aiEnabled && !isHuman() && state.messages.filter((m) => m.senderRole === 'customer').length < 2;
    chipsEl.hidden = !show;
    if (!show) return;
    chipsEl.innerHTML = CHIPS.map((c) => `<button type="button" class="sc-chip" data-chip="${esc(c.text)}">${esc(c.label)}</button>`).join('')
      + '<button type="button" class="sc-chip alt" data-human="1">كلّم موظف</button>';
  }

  function msgHtml(m) {
    if (m.senderRole === 'system') return `<div class="sc-sys">${esc(m.body)}</div>`;
    const mine = m.senderRole === 'customer';
    const ai = m.senderRole === 'ai';
    const name = mine ? '' : `<span class="sc-msg-name">${esc(ai ? 'المساعد الذكي' : m.senderName || 'فريق الدعم')}</span>`;
    return `<div class="sc-msg ${mine ? 'me' : 'them'} ${ai ? 'ai' : ''}">${name}<div>${renderRich(m.body)}</div>${m.createdAt ? `<span class="sc-msg-time">${esc(fmtTime(m.createdAt))}</span>` : ''}</div>`;
  }

  function renderMessages({ typing = false, pending = '' } = {}) {
    const greet = state.aiEnabled
      ? state.greeting
      : 'أهلاً بك في دعم EIGHTY EIGHT. اكتب رسالتك وبيرد عليك موظف من الفريق هنا بأقرب وقت.';
    // Greeting heads every conversation that started with the assistant (or a blank one).
    let html = !state.thread || !state.messages.length || state.thread.mode === 'ai' || state.thread.handoffAt
      ? msgHtml({ senderRole: state.aiEnabled ? 'ai' : 'support', senderName: 'فريق الدعم', body: greet })
      : '';
    html += state.messages.map(msgHtml).join('');
    if (pending) html += msgHtml({ senderRole: 'customer', body: pending });
    if (typing) html += '<div class="sc-typing" aria-label="يكتب الآن"><i></i><i></i><i></i></div>';
    if (state.offerHandoff && !isHuman() && !typing) {
      html += '<div class="sc-offer"><span>تبي أحد من الفريق يكمل معك؟</span><button type="button" class="sc-chip" data-human="1">حوّلني لموظف</button></div>';
    }
    msgsEl.innerHTML = html;
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function renderAll() {
    renderHeader();
    renderChips();
    renderMessages();
    sendEl.disabled = state.busy;
  }

  function applyState(data) {
    if (data.thread !== undefined) state.thread = data.thread;
    if (Array.isArray(data.messages)) state.messages = data.messages;
    state.lastSig = signature();
  }

  const signature = () => `${state.thread?.id || ''}|${state.thread?.mode || ''}|${state.thread?.status || ''}|${state.messages.length}|${state.messages[state.messages.length - 1]?.id || ''}`;

  async function loadState(threadParam = '') {
    const q = threadParam ? `?thread=${encodeURIComponent(threadParam)}` : '';
    const data = await api(`/api/support/ai/state${q}`);
    state.aiEnabled = data.aiEnabled !== false;
    state.greeting = data.greeting || '';
    return data;
  }

  async function send(text) {
    const clean = String(text || '').trim();
    if (!clean || state.busy) return;
    state.busy = true;
    state.offerHandoff = false;
    sendEl.disabled = true;
    inputEl.value = '';
    autoGrow();
    chipsEl.hidden = true;
    renderMessages({ typing: !isHuman(), pending: clean });
    try {
      const data = await api('/api/support/ai/message', {
        method: 'POST',
        body: JSON.stringify({ threadId: state.thread && state.thread.status !== 'closed' ? state.thread.id : '', message: clean })
      });
      applyState(data);
      state.offerHandoff = data.handoff === 'suggest';
    } catch (err) {
      inputEl.value = clean;
      autoGrow();
      window.EEUI?.showToast?.(err.message);
    } finally {
      state.busy = false;
      renderAll();
      startPolling();
    }
  }

  async function handoff() {
    if (state.busy) return;
    if (!state.thread) {
      // Nothing to hand over yet: open the conversation with the request itself.
      await send('أبي أكلم موظف من فريق الدعم');
      return;
    }
    state.busy = true;
    try {
      const data = await api('/api/support/ai/handoff', { method: 'POST', body: JSON.stringify({ threadId: state.thread.id }) });
      applyState(data);
      state.offerHandoff = false;
      window.EEUI?.showToast?.('تم تحويلك لفريق الدعم');
    } catch (err) {
      window.EEUI?.showToast?.(err.message);
    } finally {
      state.busy = false;
      renderAll();
      startPolling();
    }
  }

  function startPolling() {
    clearInterval(state.pollTimer);
    if (!state.thread) return;
    state.pollTimer = setInterval(async () => {
      if (document.hidden || state.busy || !state.thread) return;
      try {
        const data = await loadState(state.thread.id);
        if (!data.thread || data.thread.id !== state.thread?.id) return;
        const before = state.lastSig;
        state.thread = data.thread;
        state.messages = data.messages || [];
        if (signature() !== before) { state.lastSig = signature(); renderAll(); }
      } catch {}
    }, isHuman() ? 7000 : 15000);
  }

  async function openSheet() {
    sheetEl.hidden = false;
    sheetList.innerHTML = '<div style="padding:20px;text-align:center;color:#9aa0ab;">جاري التحميل...</div>';
    try {
      const data = await api('/api/support/threads');
      const threads = data.threads || [];
      const ST = { open: ['مفتوحة', ''], resolved: ['تم الحل', 'ok'], closed: ['مغلقة', 'muted'] };
      sheetList.innerHTML = threads.length ? threads.map((t) => {
        const [lbl, cls] = ST[t.status] || ['مفتوحة', ''];
        const badge = t.unreadCustomer ? `<span class="sc-badge new">${Number(t.unreadCustomer)} جديد</span>` : `<span class="sc-badge ${cls}">${lbl}</span>`;
        return `<button type="button" class="sc-th ${t.id === state.thread?.id ? 'active' : ''}" data-tid="${esc(t.id)}">
          <span class="sc-th-top"><b>${esc(t.subject)}</b>${badge}</span>
          <small><span>${t.assignedDriverName ? `السائق: ${esc(t.assignedDriverName)}` : 'مركز الدعم'}</span><span>${esc(fmtTime(t.updatedAt))}</span></small>
        </button>`;
      }).join('') : '<div style="padding:22px;text-align:center;color:#9aa0ab;font-size:13px;">ما عندك محادثات سابقة.</div>';
    } catch (err) {
      sheetList.innerHTML = `<div style="padding:20px;text-align:center;color:#f2a8a8;">${esc(err.message)}</div>`;
    }
  }
  const closeSheet = () => { sheetEl.hidden = true; };

  async function openThread(id) {
    closeSheet();
    try {
      const data = await loadState(id);
      state.offerHandoff = false;
      applyState({ thread: data.thread || null, messages: data.messages || [] });
      renderAll();
      startPolling();
    } catch (err) {
      window.EEUI?.showToast?.(err.message);
    }
  }

  function newConversation() {
    clearInterval(state.pollTimer);
    state.thread = null;
    state.messages = [];
    state.offerHandoff = false;
    state.lastSig = '';
    renderAll();
    inputEl.focus();
  }

  function autoGrow() {
    inputEl.style.height = 'auto';
    inputEl.style.height = `${Math.min(inputEl.scrollHeight, 140)}px`;
  }

  formEl.addEventListener('submit', (e) => { e.preventDefault(); send(inputEl.value); });
  inputEl.addEventListener('input', autoGrow);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(hover: hover)').matches) {
      e.preventDefault();
      send(inputEl.value);
    }
  });
  document.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chip]');
    if (chip) { send(chip.dataset.chip); return; }
    if (e.target.closest('[data-human]')) { handoff(); return; }
    const th = e.target.closest('[data-tid]');
    if (th) openThread(th.dataset.tid);
  });
  humanBtn.addEventListener('click', handoff);
  $('scNewBtn').addEventListener('click', newConversation);
  $('scHistoryBtn').addEventListener('click', openSheet);
  $('scSheetClose').addEventListener('click', closeSheet);
  sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl) closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheetEl.hidden) closeSheet(); });

  (async () => {
    try {
      const wanted = new URLSearchParams(location.search).get('thread') || '';
      const data = await loadState(wanted);
      if (data.supportEnabled === false) { offEl.hidden = false; return; }
      if (!data.authenticated) { gateEl.hidden = false; return; }
      applyState({ thread: data.thread || null, messages: data.messages || [] });
      cardEl.hidden = false;
      renderAll();
      startPolling();
    } catch {
      gateEl.hidden = false;
    }
  })();
})();
