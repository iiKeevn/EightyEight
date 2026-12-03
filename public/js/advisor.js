(async function initSmartAdvisor() {
  const badgeEl = document.getElementById('advisorModeBadge');
  const msgsEl = document.getElementById('advisorMessages');
  const form = document.getElementById('advisorForm');
  const input = document.getElementById('advisorInput');
  const sendBtn = document.getElementById('advisorSendBtn');
  const chipsWrap = document.getElementById('advisorQuickChips');
  const resetBtn = document.getElementById('advisorResetBtn');
  const newChatBtn = document.getElementById('advisorNewChatBtn');
  const chatsListEl = document.getElementById('advisorChatsList');
  const summaryRowsEl = document.getElementById('tripSummaryRows');
  const summaryCtaEl = document.getElementById('advisorSummaryCta');
  if (!form || !msgsEl || !input) return;

  let history = [];
  let activeChatId = null;
  let busy = false;
  const defaultChipsHtml = chipsWrap ? chipsWrap.innerHTML : '';

  async function refreshStatus() {
    try {
      const res = await fetch('/api/advisor/status', { cache: 'no-store' });
      const d = await res.json().catch(() => ({}));
      if (res.ok && badgeEl) {
        const rem = d?.quota?.remaining;
        const lim = d?.quota?.limit;
        badgeEl.textContent = (typeof rem === 'number')
          ? `المستشار الذكي · المتبقي ${rem} من ${lim} رسالة`
          : window.EEI18N.t('مستشار EIGHTY EIGHT الذكي — متاح 24/7');
      }
    } catch (_) {
      if (badgeEl) badgeEl.textContent = 'مستشار EIGHTY EIGHT الذكي';
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  const t = window.EETrip
    ? window.EETrip.text
    : (ar, en, fr) => {
        const l = window.EEI18N?.getLang() || 'ar';
        return l === 'en' ? (en || ar) : l === 'fr' ? (fr || en || ar) : ar;
      };

  function inlineReply(text) {
    const escaped = escapeHtml(text)
      .replace(/`([^`\n]+)`/g, '<strong>$1</strong>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

    return escaped
      .split(/(<[^>]+>)/g)
      .map((part, idx) => {
        if (idx % 2 === 1) return part;
        return part.replace(/EIGHTY\s+EIGHT/gi, '<strong class="en">EIGHTY EIGHT</strong>');
      })
      .join('');
  }

  function formatReplyText(raw) {
    const blocks = [];
    let type = null;
    let lines = [];

    function flush() {
      if (!lines.length) return;
      if (type === 'p') {
        blocks.push(`<p>${lines.join('<br>')}</p>`);
      } else if (type === 'ul' || type === 'ol') {
        const items = lines.map((line) => `<li>${line}</li>`).join('');
        blocks.push(`<${type}>${items}</${type}>`);
      }
      lines = [];
      type = null;
    }

    const cleaned = String(raw || '')
      .replace(/\r\n/g, '\n')
      .replace(/([^\n]{165,}?)([.!؟])\s+(?=\S)/g, '$1$2\n\n')
      .trim();

    for (const rawLine of cleaned.split('\n')) {
      const value = rawLine.trim();
      if (!value) {
        flush();
        continue;
      }
      const heading = value.match(/^#{1,6}\s+(.+)$/) || value.match(/^\*\*([^*]{3,65})\*\*\s*[:：]?$/);
      if (heading) {
        flush();
        blocks.push(`<h3>${inlineReply(heading[1])}</h3>`);
        continue;
      }
      const item = value.match(/^(?:[-*•]\s+|(\d+)[.)]\s+)(.+)$/);
      const nextType = item ? (item[1] ? 'ol' : 'ul') : 'p';
      if (nextType !== type) flush();
      type = nextType;
      lines.push(inlineReply(item ? item[2] : value));
    }
    flush();
    return blocks.join('');
  }

  function messageFrame(role) {
    const row = document.createElement('div');
    row.className = `msg-row ${role} new-message`;
    if (role === 'assistant') {
      const avatar = document.createElement('span');
      avatar.className = 'advisor-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.src = '/assets/advisor-bot.png';
      img.alt = '';
      img.decoding = 'async';
      img.onerror = function () {
        this.onerror = null;
        this.src = '/assets/advisor-bot.svg';
      };
      avatar.append(img);
      row.append(avatar);
    }
    const content = document.createElement('div');
    content.className = 'msg-content';
    row.append(content);
    return { row, content };
  }

  function updateQuickChips(followUps = []) {
    if (!chipsWrap) return;
    if (!Array.isArray(followUps) || !followUps.length) {
      chipsWrap.innerHTML = defaultChipsHtml;
      window.EEI18N?.applyPageLanguage();
      return;
    }
    chipsWrap.innerHTML = followUps
      .slice(0, 4)
      .map((prompt) => `<button type="button" class="chip-btn" data-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`)
      .join('');
  }

  function welcome() {
    const greeting = t(
      'أهلاً بك في **EIGHTY EIGHT** بالقاهرة.\nأخبرني بعدد المسافرين، موعد وصولك، أو إذا كنت تحتاج **سيارة بالسائق** أو **استقبال كمفورت بالمطار** وسأرتب لك الخيار الأنسب.',
      'Welcome to **EIGHTY EIGHT** in Cairo.\nTell me how many travelers are in your group, your arrival date, or if you need a **chauffeur car** or **Airport Comfort** meet & assist.',
      'Bienvenue chez **EIGHTY EIGHT** au Caire.\nIndiquez-moi le nombre de voyageurs, votre date d’arrivée, ou si vous souhaitez une **voiture avec chauffeur** ou l’accueil **Confort Aéroport**.'
    );
    return appendMessage('assistant', formatReplyText(greeting));
  }

  function resizeInput() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(110, Math.max(46, input.scrollHeight))}px`;
  }

  function updateTripSummary(tripCtx, cars = [], ctaUrl = '/booking') {
    if (!summaryRowsEl) return;
    const rows = [];
    if (tripCtx?.origin) rows.push(['نقطة القدوم', tripCtx.origin + (tripCtx.arrivalMode ? ` (${tripCtx.arrivalMode})` : '')]);
    if (tripCtx?.passengers) rows.push(['عدد الركاب', `${tripCtx.passengers} ${tripCtx.passengers === 1 ? 'فرد' : tripCtx.passengers === 2 ? 'فردان' : 'أفراد'}`]);
    if (tripCtx?.luggage) rows.push(['الحقائب', `${tripCtx.luggage} قطع`]);
    if (tripCtx?.days) rows.push(['مدة البرنامج', `${tripCtx.days} ${tripCtx.days === 1 ? 'يوم' : tripCtx.days === 2 ? 'يومان' : 'أيام'}`]);
    if (cars?.length) rows.push(['السيارة المقترحة', cars[0].name]);
    if (tripCtx?.comfortEstimate) rows.push(['خدمة كمفورت', tripCtx.comfortEstimate]);
    if (tripCtx?.destinations?.length) rows.push(['المعالم المختارة', tripCtx.destinations.slice(0, 3).join(' · ')]);

    if (!rows.length) {
      summaryRowsEl.innerHTML = '<div class="ts-row"><span>الحالة:</span><strong>بانتظار تفاصيل رحلتك</strong></div>';
    } else {
      summaryRowsEl.innerHTML = rows
        .map(([k, v]) => `<div class="ts-row"><span>${escapeHtml(k)}:</span><strong>${escapeHtml(v)}</strong></div>`)
        .join('');
    }
    if (summaryCtaEl && ctaUrl) {
      summaryCtaEl.href = ctaUrl;
      const curLang = window.EEI18N?.getLang() || 'ar';
      if (cars?.length) {
        summaryCtaEl.lastChild.textContent = curLang === 'en'
          ? `Book Now (${cars[0].name})`
          : curLang === 'fr'
            ? `Réserver (${cars[0].name})`
            : `احجز الآن (${cars[0].name})`;
      } else {
        summaryCtaEl.lastChild.textContent = window.EEI18N ? window.EEI18N.t('الانتقال للحجز المباشر') : 'الانتقال للحجز المباشر';
      }
    }
  }

  const CAIRO_MAP_KEYWORDS = [
    { id: 'cairo-airport-t3', keys: ['مطار القاهرة', 'صالة 3', 'airport', 'terminal 3'] },
    { id: 'grand-egyptian-museum', keys: ['المتحف الكبير', 'المتحف المصري الكبير', 'gem', 'grand egyptian museum'] },
    { id: 'giza-pyramids', keys: ['الأهرامات', 'الاهرامات', 'أهرامات الجيزة', 'pyramids', 'giza'] },
    { id: 'khan-el-khalili', keys: ['خان الخليلي', 'الحسين', 'المعز', 'khan el khalili', 'khan el-khalili'] },
    { id: 'saladin-citadel', keys: ['القلعة', 'قلعة صلاح الدين', 'citadel'] },
    { id: 'zamalek', keys: ['الزمالك', 'zamalek'] },
    { id: 'new-cairo', keys: ['التجمع', 'القاهرة الجديدة', 'new cairo'] },
    { id: 'cfc-mall', keys: ['كايرو فيستيفال', 'cairo festival'] },
    { id: 'arkan-plaza', keys: ['أركان', 'الشيخ زايد', 'arkan', 'sheikh zayed'] },
    { id: 'ahl-misr-walkway', keys: ['ممشى أهل مصر', 'ahl misr'] },
    { id: 'cairo-tower', keys: ['برج القاهرة', 'cairo tower'] },
    { id: 'nile-cruise', keys: ['كروز', 'نيلية', 'nile cruise'] },
    { id: 'maadi', keys: ['المعادي', 'maadi'] },
    { id: 'baron-palace', keys: ['قصر البارون', 'مصر الجديدة', 'baron palace', 'heliopolis'] },
    { id: 'al-azhar-park', keys: ['حديقة الأزهر', 'azhar park'] }
  ];

  function buildCairoMapHref(textBody) {
    const lower = String(textBody || '').toLowerCase();
    if (!lower) return null;
    const matched = [];
    for (const entry of CAIRO_MAP_KEYWORDS) {
      if (entry.keys.some((k) => lower.includes(k))) {
        if (!matched.includes(entry.id)) matched.push(entry.id);
      }
    }
    if (!matched.length) return null;
    if (matched.length === 1) {
      const anchor = matched[0] === 'cairo-airport-t3' ? 'zamalek' : 'cairo-airport-t3';
      matched.unshift(anchor);
    }
    return `/cairo-map?stops=${encodeURIComponent(matched.slice(0, 6).join(','))}`;
  }

  function appendMessage(role, htmlBody, cars = [], service = 'car') {
    const { row, content } = messageFrame(role);
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.dir = 'auto';
    bubble.innerHTML = htmlBody;
    content.append(bubble);

    if (role === 'assistant') {
      Array.from(bubble.children).forEach((block, index) => {
        block.style.setProperty('--reply-delay', Math.min(index, 5) * 45 + 'ms');
      });
    }

    if (role === 'assistant') {
      const mapHref = buildCairoMapHref(bubble.textContent || '');
      if (mapHref) {
        const mapAction = document.createElement('div');
        mapAction.style.marginTop = '10px';
        mapAction.innerHTML = `<a href="${escapeHtml(mapHref)}" class="btn-copy" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon><line x1="8" y1="2" x2="8" y2="18"></line><line x1="16" y1="6" x2="16" y2="22"></line></svg><span>${t('اعرض هذا المسار على خريطة القاهرة', 'View this route on Cairo Map', 'Voir cet itinéraire sur la carte')}</span></a>`;
        content.append(mapAction);
      }
    }

    if (role === 'assistant' && Array.isArray(cars) && cars.length) {
      const carsGrid = document.createElement('div');
      carsGrid.className = 'advisor-cars-grid';
      cars.forEach((car) => {
        const href = `/booking?service=${encodeURIComponent(service || 'car')}&car=${encodeURIComponent(car.name)}`;
        const card = document.createElement('a');
        card.href = href;
        card.className = 'advisor-car-mini';
        card.innerHTML = `
          <img src="${escapeHtml(car.image)}" alt="${escapeHtml(window.EEI18N.t(car.name))}">
          <div style="min-width:0;flex:1;">
            <strong style="display:block;color:var(--white);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(window.EEI18N.t(car.name))}</strong>
            <span style="display:block;color:var(--ice);font-size:11.5px;margin-top:2px;">${Number(car.seats) || 4} ${t('ركاب · اختر للحجز', 'seats · Select to book', 'places · Choisir')}</span>
          </div>
        `;
        carsGrid.appendChild(card);
      });
      content.append(carsGrid);
    }

    msgsEl.appendChild(row);
    msgsEl.scrollTop = msgsEl.scrollHeight;
    return row;
  }

  function appendTyping() {
    const { row, content } = messageFrame('assistant');
    row.classList.add('advisor-typing');
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.setAttribute('role', 'status');
    const label = document.createElement('span');
    label.textContent = t('جاري كتابة الرد', 'Typing reply', 'Réponse en cours');
    const dots = document.createElement('span');
    dots.className = 'typing-dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.append(...Array.from({ length: 3 }, () => document.createElement('i')));
    bubble.append(label, dots);
    content.append(bubble);
    msgsEl.appendChild(row);
    msgsEl.scrollTop = msgsEl.scrollHeight;
    return row;
  }

  async function askAdvisor(question) {
    const clean = String(question || '').trim().slice(0, 500);
    if (!clean || busy) return;
    busy = true;
    if (sendBtn) sendBtn.disabled = true;
    if (resetBtn) resetBtn.disabled = true;

    appendMessage('user', `<p>${escapeHtml(clean)}</p>`);
    input.value = '';
    resizeInput();
    const typingEl = appendTyping();

    try {
      const lang = window.EEI18N?.getLang() || 'ar';
      const currency = window.EEI18N?.getCurrency() || 'USD';
      const res = await fetch('/api/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: clean, history, lang, currency, chatId: activeChatId })
      });
      const json = await res.json();
      typingEl.remove();

      if (res.status === 429) {
        appendMessage('assistant', formatReplyText(json.error || 'يرجى الانتظار قليلاً قبل إرسال استفسار جديد حفاظاً على جودة الخدمة.'));
      } else if (!res.ok || !json.reply) {
        const extra = json.requiresLogin ? '<p><a href="/account" class="btn btn-primary" style="display:inline-flex;margin-top:8px;text-decoration:none;height:38px;padding:0 16px;font-size:13px;">تسجيل الدخول (+10 رسائل إضافية)</a></p>' : '';
        appendMessage('assistant', formatReplyText(json.error || 'تعذر الحصول على رد حالياً، يرجى المحاولة مجدداً.') + extra);
      } else {
        refreshStatus();
        if (json.chatId) activeChatId = json.chatId;
        appendMessage(
          'assistant',
          formatReplyText(json.reply),
          json.recommendedCars || [],
          json.recommendedService || 'car'
        );
        updateTripSummary(json.tripContext, json.recommendedCars || [], json.ctaUrl);
        if (Array.isArray(json.followUps) && json.followUps.length) {
          updateQuickChips(json.followUps);
        }
        history.push({ role: 'user', text: clean });
        history.push({ role: 'assistant', text: json.reply });
        if (history.length > 12) history = history.slice(-12);
        loadChatsList();
      }
    } catch (_) {
      typingEl.remove();
      appendMessage('assistant', formatReplyText('تعذر الاتصال بالخادم حالياً — يرجى إعادة المحاولة بعد لحظات.'));
    } finally {
      busy = false;
      if (sendBtn) sendBtn.disabled = false;
      if (resetBtn) resetBtn.disabled = false;
      input.focus();
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    askAdvisor(input.value);
  });

  input.addEventListener('input', resizeInput);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      askAdvisor(input.value);
    }
  });

  if (chipsWrap) {
    chipsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-prompt]');
      if (!btn) return;
      const curLang = window.EEI18N?.getLang() || 'ar';
      askAdvisor(curLang !== 'ar' ? btn.textContent.trim() : btn.dataset.prompt);
    });
  }

  async function loadChatsList() {
    if (!chatsListEl) return [];
    try {
      const res = await fetch('/api/advisor/chats', { cache: 'no-store' });
      const data = await res.json();
      const chats = data.chats || [];
      chatsListEl.innerHTML = chats.length ? chats.map((c) => `
        <div class="advisor-chat-nav-wrap ${c.id === activeChatId ? 'active' : ''}">
          <button type="button" class="advisor-chat-nav-item" data-open-chat="${escapeHtml(c.id)}">
            <strong>${escapeHtml(c.title)}</strong>
            <span>${escapeHtml(c.recommendedCar || `${c.messageCount || 0} رسالة`)}</span>
          </button>
          <button type="button" class="advisor-chat-del" data-del-chat="${escapeHtml(c.id)}" aria-label="حذف المحادثة">
            <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      `).join('') : '<div style="font-size:12px;color:var(--titanium-dim);text-align:center;padding:18px 8px;">لا توجد محادثات سابقة بعد.</div>';

      chatsListEl.querySelectorAll('[data-open-chat]').forEach((b) => {
        b.addEventListener('click', () => openSavedChat(b.dataset.openChat));
      });
      chatsListEl.querySelectorAll('[data-del-chat]').forEach((b) => {
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = b.dataset.delChat;
          await fetch(`/api/advisor/chats/${encodeURIComponent(id)}`, { method: 'DELETE' });
          if (activeChatId === id) {
            startNewChat(false);
          }
          loadChatsList();
        });
      });
      return chats;
    } catch {
      return [];
    }
  }

  async function openSavedChat(id) {
    if (busy || !id) return;
    try {
      const res = await fetch(`/api/advisor/chats/${encodeURIComponent(id)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      activeChatId = id;
      history = [];
      msgsEl.replaceChildren();
      const list = data.messages || [];
      if (!list.length) {
        welcome();
      } else {
        list.forEach((m) => {
          if (m.role === 'user') {
            appendMessage('user', `<p>${escapeHtml(m.text)}</p>`);
          } else {
            appendMessage('assistant', formatReplyText(m.text), m.cars || [], 'car');
          }
          history.push({ role: m.role, text: m.text });
        });
        if (history.length > 12) history = history.slice(-12);
      }
      loadChatsList();
    } catch {}
  }

  function startNewChat(refreshList = true) {
    if (busy) return;
    activeChatId = null;
    history = [];
    updateTripSummary(null, [], '/booking');
    updateQuickChips([]);
    msgsEl.replaceChildren();
    welcome();
    if (refreshList) loadChatsList();
    input.focus();
  }

  if (resetBtn) resetBtn.addEventListener('click', () => startNewChat(true));
  if (newChatBtn) newChatBtn.addEventListener('click', () => startNewChat(true));

  document.addEventListener('ee:lang-change', () => {
    window.EEI18N?.applyPageLanguage();
  });

  await refreshStatus();
  const existingChats = await loadChatsList();
  const initialQ = new URLSearchParams(window.location.search).get('q');
  if (initialQ && initialQ.trim()) {
    welcome();
    await askAdvisor(initialQ.trim());
  } else if (existingChats.length > 0) {
    await openSavedChat(existingChats[0].id);
  } else {
    welcome();
  }
})();
