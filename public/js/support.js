(() => {
  const gateEl = document.getElementById('supAuthGate');
  const shellEl = document.getElementById('supShell');
  const listEl = document.getElementById('supThreadsList');
  const msgsEl = document.getElementById('supMessages');
  const titleEl = document.getElementById('supActiveTitle');
  const subEl = document.getElementById('supActiveSub');
  const statusEl = document.getElementById('supActiveStatus');
  const replyForm = document.getElementById('supReplyForm');
  const replyInput = document.getElementById('supReplyInput');
  const newBtn = document.getElementById('supToggleNewBtn');
  const newForm = document.getElementById('supNewForm');
  const newCat = document.getElementById('supNewCat');
  const newDriver = document.getElementById('supNewDriver');
  if (newCat) window.EEUI?.enhanceSelect(newCat);
  const newSubject = document.getElementById('supNewSubject');
  const newMsg = document.getElementById('supNewMsg');

  fetch('/api/support/drivers').then((r) => r.json()).then((d) => {
    if (!newDriver || !Array.isArray(d.drivers)) return;
    d.drivers.forEach((drv) => {
      const opt = document.createElement('option');
      opt.value = drv.id;
      opt.textContent = `${drv.name} (${drv.rankLabel})`;
      newDriver.appendChild(opt);
    });
  }).catch(() => {});

  let threads = [];
  let activeId = '';

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtTime = (iso) => {
    try { return new Date(iso).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' }); } catch { return ''; }
  };

  async function api(url, opts = {}) {
    const res = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'تعذر تنفيذ الطلب');
    return data;
  }

  function renderThreads() {
    if (!threads.length) {
      listEl.innerHTML = '<div style="text-align:center;color:#a1a7b3;font-size:12.5px;padding:28px 12px;">لا توجد محادثات حالياً. اضغط "+ محادثة جديدة" للتواصل معنا.</div>';
      return;
    }
    const stMap = { open: ['مفتوحة', ''], resolved: ['تم الحل', 'ok'], closed: ['مغلقة', 'closed'] };
    listEl.innerHTML = threads.map((t) => {
      const [lbl, cls] = stMap[t.status] || ['مفتوحة', ''];
      return `
        <button type="button" class="sup-thread-item ${t.id === activeId ? 'active' : ''}" data-tid="${esc(t.id)}">
          <div class="sup-thread-top">
            <strong>${esc(t.subject)}</strong>
            <span class="sup-badge ${cls}">${lbl}</span>
          </div>
          <div style="font-size:11.5px;color:#a1a7b3;display:flex;justify-content:space-between;gap:8px;">
            <span>${t.assignedDriverName ? `السائق: ${esc(t.assignedDriverName)}` : 'فريق الدعم'}</span>
            <span>${fmtTime(t.updatedAt)}</span>
          </div>
        </button>
      `;
    }).join('');
  }

  async function loadMessages(id) {
    activeId = id;
    renderThreads();
    try {
      const data = await api(`/api/support/threads/${encodeURIComponent(id)}/messages`);
      const t = data.thread;
      titleEl.textContent = t.subject;
      subEl.textContent = t.assignedDriverName ? `المسؤول: ${t.assignedDriverName}` : 'فريق دعم EIGHTY EIGHT المباشر';
      const stMap = { open: ['مفتوحة', ''], resolved: ['تم الحل', 'ok'], closed: ['مغلقة', 'closed'] };
      const [lbl, cls] = stMap[t.status] || ['مفتوحة', ''];
      statusEl.textContent = lbl;
      statusEl.className = `sup-badge ${cls}`;
      statusEl.hidden = false;

      const msgs = data.messages || [];
      msgsEl.innerHTML = msgs.map((m) => `
        <div class="sup-msg ${m.senderRole === 'customer' ? 'customer' : 'support'}" ${m.senderRole === 'ai' ? 'style="border-color:rgba(238,188,69,.5);background:rgba(238,188,69,.06);"' : ''}>
          <div class="sup-msg-meta">
            <strong ${m.senderRole === 'ai' ? 'style="color:#eebc45;"' : ''}>${esc(m.senderName)}</strong>
            <span>${fmtTime(m.createdAt)}</span>
          </div>
          <div>${esc(m.body).replace(/\n/g, '<br>')}</div>
        </div>
      `).join('');
      msgsEl.scrollTop = msgsEl.scrollHeight;
      replyForm.hidden = t.status === 'closed';
    } catch (err) {
      window.EEUI?.showToast(err.message);
    }
  }

  async function refreshThreads(openFirst = false) {
    try {
      const data = await api('/api/support/threads');
      threads = data.threads || [];
      renderThreads();
      if (openFirst && threads.length && !activeId) {
        await loadMessages(threads[0].id);
      } else if (activeId) {
        await loadMessages(activeId);
      }
    } catch {}
  }

  listEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tid]');
    if (btn) loadMessages(btn.dataset.tid);
  });

  newBtn.addEventListener('click', () => {
    newForm.hidden = !newForm.hidden;
    if (!newForm.hidden) newSubject.focus();
  });

  newForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/api/support/threads', {
        method: 'POST',
        body: JSON.stringify({
          category: newCat?.value || 'general',
          assignedDriverId: newDriver?.value || '',
          subject: newSubject.value.trim(),
          message: newMsg.value.trim()
        })
      });
      newSubject.value = '';
      newMsg.value = '';
      newForm.hidden = true;
      await refreshThreads(false);
      if (r.thread?.id) await loadMessages(r.thread.id);
    } catch (err) {
      window.EEUI?.showToast(err.message);
    }
  });

  replyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeId || !replyInput.value.trim()) return;
    try {
      await api(`/api/support/threads/${encodeURIComponent(activeId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: replyInput.value.trim() })
      });
      replyInput.value = '';
      await loadMessages(activeId);
    } catch (err) {
      window.EEUI?.showToast(err.message);
    }
  });

  (async () => {
    try {
      const me = await api('/api/customer/auth/me');
      if (!me?.authenticated) {
        gateEl.hidden = false;
        return;
      }
      shellEl.hidden = false;
      await refreshThreads(true);
      setInterval(() => { if (!document.hidden && activeId) loadMessages(activeId); }, 8000);
    } catch {
      gateEl.hidden = false;
    }
  })();
})();
