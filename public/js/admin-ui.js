(function initAdmUI() {
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function ensureAlertStack() {
    let stack = document.getElementById('admAlertsStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'admAlertsStack';
      stack.className = 'adm-alerts-stack';
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    return stack;
  }

  const ALERT_ICONS = {
    success: '<svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
    error: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
    warning: '<svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'
  };

  function alert(optsOrMsg, fallbackType = 'info') {
    const opts = typeof optsOrMsg === 'string'
      ? { message: optsOrMsg, type: fallbackType }
      : (optsOrMsg || {});
    const type = ALERT_ICONS[opts.type] ? opts.type : 'info';
    const title = opts.title || (type === 'success' ? 'تم التنفيذ' : type === 'error' ? 'تنبيه خطأ' : type === 'warning' ? 'تحذير' : 'إشعار النظام');
    const message = opts.message || '';
    const duration = Number(opts.duration) > 0 ? Number(opts.duration) : 3400;

    const stack = ensureAlertStack();
    const card = document.createElement('div');
    card.className = `adm-alert-card is-${type}`;
    card.setAttribute('role', 'status');
    card.innerHTML = `
      <span class="adm-alert-ico">${ALERT_ICONS[type]}</span>
      <div class="adm-alert-body">
        <div class="adm-alert-title">${esc(title)}</div>
        ${message ? `<div class="adm-alert-msg">${esc(message)}</div>` : ''}
      </div>
      <button type="button" class="adm-alert-close" aria-label="إغلاق">
        <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>
      <span class="adm-alert-bar" style="animation-duration:${duration}ms;"></span>
    `;

    const dismiss = () => {
      if (!card.isConnected || card.classList.contains('leaving')) return;
      card.classList.add('leaving');
      setTimeout(() => card.remove(), 220);
    };

    card.querySelector('.adm-alert-close').addEventListener('click', dismiss);
    stack.prepend(card);
    if (stack.children.length > 4) {
      stack.lastElementChild?.remove();
    }
    setTimeout(dismiss, duration);
  }

  function confirm(opts = {}) {
    return new Promise((resolve) => {
      const {
        title = 'تأكيد الإجراء',
        message = 'هل أنت متأكد من المتابعة؟',
        confirmText = 'تأكيد',
        cancelText = 'إلغاء',
        danger = false
      } = opts;

      const backdrop = document.createElement('div');
      backdrop.className = 'adm-dialog-backdrop open';
      backdrop.setAttribute('role', 'alertdialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.innerHTML = `
        <div class="adm-dialog-card adm-confirm-card">
          <div class="adm-dialog-ico ${danger ? 'is-danger' : 'is-gold'}">
            ${danger
              ? '<svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>'
              : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>'
            }
          </div>
          <h3 class="adm-dialog-title">${esc(title)}</h3>
          <p class="adm-dialog-msg">${esc(message)}</p>
          <div class="adm-dialog-actions">
            <button type="button" class="adm-btn ${danger ? 'adm-btn-danger' : 'adm-btn-primary'}" data-confirm-yes>${esc(confirmText)}</button>
            <button type="button" class="adm-btn adm-btn-ghost" data-confirm-no>${esc(cancelText)}</button>
          </div>
        </div>
      `;

      const cleanup = (result) => {
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
        resolve(result);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') cleanup(false);
      };

      document.addEventListener('keydown', onKey);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) cleanup(false);
      });
      backdrop.querySelector('[data-confirm-yes]').addEventListener('click', () => cleanup(true));
      backdrop.querySelector('[data-confirm-no]').addEventListener('click', () => cleanup(false));
      document.body.appendChild(backdrop);
      backdrop.querySelector('[data-confirm-no]')?.focus();
    });
  }

  function choice(opts = {}) {
    return new Promise((resolve) => {
      const {
        title = 'اختر من القائمة',
        subtitle = '',
        options = [],
        selected = '',
        searchable = options.length > 5
      } = opts;

      const backdrop = document.createElement('div');
      backdrop.className = 'adm-dialog-backdrop open';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.innerHTML = `
        <div class="adm-dialog-card adm-choice-card">
          <div class="adm-modal-head" style="margin-bottom:10px;">
            <div>
              <h3 style="margin:0;font-size:17px;color:var(--gold);">${esc(title)}</h3>
              ${subtitle ? `<p style="margin:4px 0 0;font-size:12.5px;color:var(--muted);">${esc(subtitle)}</p>` : ''}
            </div>
            <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-choice-close>إغلاق</button>
          </div>
          ${searchable ? '<input type="search" class="adm-input adm-choice-search" placeholder="ابحث في الخيارات..." style="margin-bottom:10px;">' : ''}
          <div class="adm-choice-list" role="listbox"></div>
        </div>
      `;

      const listEl = backdrop.querySelector('.adm-choice-list');
      const searchEl = backdrop.querySelector('.adm-choice-search');

      const cleanup = (val) => {
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
        resolve(val);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') cleanup(null);
      };

      function draw(q = '') {
        const term = q.trim().toLowerCase();
        const filtered = options.filter((o) => {
          if (!term) return true;
          return `${o.label || ''} ${o.sub || ''} ${o.badge || ''}`.toLowerCase().includes(term);
        });
        listEl.innerHTML = filtered.length ? filtered.map((o) => {
          const isSel = String(o.value) === String(selected);
          return `
            <button type="button" class="adm-choice-item ${isSel ? 'active' : ''}" data-val="${esc(o.value)}" role="option" aria-selected="${isSel ? 'true' : 'false'}">
              <div class="adm-choice-main">
                <strong>${esc(o.label)}</strong>
                ${o.sub ? `<span>${esc(o.sub)}</span>` : ''}
              </div>
              <div class="adm-choice-right">
                ${o.badge ? `<span class="adm-role-pill">${esc(o.badge)}</span>` : ''}
                ${isSel ? '<svg class="adm-choice-check" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
              </div>
            </button>
          `;
        }).join('') : '<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px;">لا توجد خيارات مطابقة.</div>';

        listEl.querySelectorAll('.adm-choice-item').forEach((btn) => {
          btn.addEventListener('click', () => cleanup(btn.dataset.val));
        });
      }

      draw('');
      searchEl?.addEventListener('input', () => draw(searchEl.value));
      document.addEventListener('keydown', onKey);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) cleanup(null);
      });
      backdrop.querySelector('[data-choice-close]').addEventListener('click', () => cleanup(null));
      document.body.appendChild(backdrop);
      if (searchEl) searchEl.focus();
    });
  }

  let globalSelectBound = false;

  function enhanceNumberInput(input) {
    if (!input || input.dataset.admStepperReady) return;
    input.dataset.admStepperReady = '1';

    const wrap = document.createElement('div');
    wrap.className = 'adm-stepper';

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'adm-stepper-btn';
    decBtn.setAttribute('aria-label', 'إنقاص');
    decBtn.disabled = input.disabled;
    decBtn.innerHTML = '<svg viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"></line></svg>';

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'adm-stepper-btn';
    incBtn.setAttribute('aria-label', 'زيادة');
    incBtn.disabled = input.disabled;
    incBtn.innerHTML = '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';

    const parent = input.parentNode;
    parent.insertBefore(wrap, input);
    wrap.append(decBtn, input, incBtn);

    function stepBy(dir) {
      if (input.disabled) return;
      const rawStep = input.getAttribute('step');
      const step = !rawStep || rawStep === 'any' ? (Math.abs(Number(input.value)) < 5 ? 0.1 : 1) : (Number(rawStep) || 1);
      const min = input.hasAttribute('min') ? Number(input.getAttribute('min')) : -Infinity;
      const max = input.hasAttribute('max') ? Number(input.getAttribute('max')) : Infinity;
      const cur = Number(input.value) || 0;
      let next = Number((cur + dir * step).toFixed(4));
      if (Number.isFinite(min)) next = Math.max(min, next);
      if (Number.isFinite(max)) next = Math.min(max, next);
      input.value = String(next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    decBtn.addEventListener('click', () => stepBy(-1));
    incBtn.addEventListener('click', () => stepBy(1));
  }

  function enhanceSelectEl(sel) {
    if (!sel || sel.dataset.admSelectReady) return;
    sel.dataset.admSelectReady = '1';
    sel.classList.add('adm-native-hidden');

    const wrap = document.createElement('div');
    wrap.className = 'adm-cselect';
    if (sel.style.width) {
      wrap.style.width = sel.style.width;
      sel.style.width = '';
    }

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'adm-cselect-btn';
    trigger.disabled = sel.disabled;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = `
      <span class="adm-cselect-val"></span>
      <svg class="adm-cselect-chev" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
    `;

    const menu = document.createElement('div');
    menu.className = 'adm-cselect-menu';
    menu.setAttribute('role', 'listbox');

    sel.parentNode.insertBefore(wrap, sel.nextSibling);
    wrap.append(trigger, menu);

    const valEl = trigger.querySelector('.adm-cselect-val');

    function sync() {
      const activeOpt = sel.options[sel.selectedIndex] || sel.options[0];
      valEl.textContent = activeOpt ? activeOpt.textContent : '—';
      menu.innerHTML = '';
      Array.from(sel.options).forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `adm-cselect-opt ${opt.value === sel.value ? 'active' : ''}`;
        b.textContent = opt.textContent;
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', opt.value === sel.value ? 'true' : 'false');
        b.addEventListener('click', () => {
          sel.value = opt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          closeMenu(true);
          sync();
        });
        menu.appendChild(b);
      });
    }

    sel.addEventListener('change', sync);
    if ('MutationObserver' in window) {
      new MutationObserver(sync).observe(sel, { childList: true });
    }

    // While open, the menu lives at the end of <body> with fixed positioning, so tables,
    // cards and modals with overflow (or animated transforms) can never clip it.
    // It opens below the trigger, or above when there is no room below.
    function placeMenu() {
      if (!wrap.classList.contains('open')) return;
      const r = trigger.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || (!r.width && !r.height)) { closeMenu(); return; }
      const gap = 6;
      const below = window.innerHeight - r.bottom - gap - 8;
      const above = r.top - gap - 8;
      menu.style.maxHeight = '240px';
      const natural = Math.min(240, menu.scrollHeight + 2);
      const up = below < Math.min(natural, 160) && above > below;
      const maxH = Math.max(110, Math.min(240, up ? above : below));
      // Measure at its natural width (inherited rules stretch it to 100% of the viewport otherwise).
      // `important`: a site-wide rule forces min-width:100% on list boxes.
      const setImp = (prop, val) => menu.style.setProperty(prop, val, 'important');
      setImp('left', '0px');
      setImp('right', 'auto');
      setImp('width', 'max-content');
      setImp('min-width', `${r.width}px`);
      setImp('max-width', 'min(380px, calc(100vw - 16px))');
      menu.style.maxHeight = `${maxH}px`;
      const w = menu.offsetWidth;
      const rtl = getComputedStyle(wrap).direction === 'rtl';
      let left = rtl ? r.right - w : r.left;
      left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
      const h = Math.min(menu.offsetHeight, maxH);
      setImp('left', `${left}px`);
      setImp('top', `${up ? r.top - gap - h : r.bottom + gap}px`);
      menu.classList.toggle('up', up);
    }
    function openMenu() {
      document.querySelectorAll('.adm-cselect.open').forEach((w) => { if (w !== wrap) w._admClose?.(); });
      wrap.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      menu.dir = getComputedStyle(wrap).direction;
      menu.classList.add('adm-cselect-menu--float');
      document.body.appendChild(menu);
      placeMenu();
      menu.querySelector('.adm-cselect-opt.active')?.scrollIntoView({ block: 'nearest' });
    }
    function closeMenu(focusBack) {
      if (!wrap.classList.contains('open')) return;
      wrap.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
      menu.classList.remove('adm-cselect-menu--float', 'up');
      menu.removeAttribute('style');
      wrap.appendChild(menu);
      if (focusBack) trigger.focus({ preventScroll: true });
    }
    wrap._admPlace = placeMenu;
    wrap._admClose = closeMenu;
    wrap._admMenu = menu;

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sel.disabled) return;
      if (wrap.classList.contains('open')) closeMenu();
      else openMenu();
    });

    if (!globalSelectBound) {
      globalSelectBound = true;
      const openWraps = () => [...document.querySelectorAll('.adm-cselect.open')];
      const replaceOpen = (e) => {
        openWraps().forEach((w) => {
          if (e && e.target instanceof Node && w._admMenu?.contains(e.target)) return; // scrolling inside the list itself
          w._admPlace?.();
        });
      };
      window.addEventListener('scroll', replaceOpen, true);
      window.addEventListener('resize', replaceOpen);
      document.addEventListener('click', (e) => {
        openWraps().forEach((w) => {
          if (w.contains(e.target) || w._admMenu?.contains(e.target)) return;
          w._admClose?.();
        });
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') openWraps().forEach((w) => w._admClose?.(true));
      });
      // A re-render that removes an open select must not leave its list floating on the page.
      if ('MutationObserver' in window) {
        new MutationObserver(() => {
          openWraps().forEach((w) => { if (!w.isConnected) w._admClose?.(); });
          document.querySelectorAll('body > .adm-cselect-menu--float').forEach((m) => {
            if (!openWraps().some((w) => w._admMenu === m)) m.remove();
          });
        }).observe(document.body, { childList: true, subtree: true });
      }
    }

    sync();
  }

  function enhanceControls(root = document) {
    if (!root) return;
    root.querySelectorAll('input[type="number"]').forEach(enhanceNumberInput);
    root.querySelectorAll('select:not([data-native-select])').forEach(enhanceSelectEl);
  }

  if ('MutationObserver' in window) {
    const startObs = () => {
      enhanceControls(document);
      let obsT = null;
      new MutationObserver(() => {
        clearTimeout(obsT);
        obsT = setTimeout(() => enhanceControls(document), 30);
      }).observe(document.body, { childList: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObs);
    else startObs();
  }

  window.AdmUI = {
    alert,
    confirm,
    choice,
    enhanceControls
  };
})();
