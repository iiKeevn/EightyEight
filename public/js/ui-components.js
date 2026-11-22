(function initEEUI() {
  const selectRegistry = new WeakMap();
  const dateRegistry = new WeakMap();
  let lastFocused = null;
  let toastTimer = null;

  const ARABIC_MONTHS = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  const ARABIC_DAYS_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  const ARABIC_DAYS_FULL = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  const pad2 = (n) => String(n).padStart(2, '0');
  const toIsoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  function parseIsoDate(str) {
    const m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function formatArabicDate(iso) {
    const d = parseIsoDate(iso);
    if (!d) return '';
    return `${ARABIC_DAYS_FULL[d.getDay()]} ${d.getDate()} ${ARABIC_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function closeAllSelects(exceptWrap = null) {
    document.querySelectorAll('.ee-select.open').forEach((wrap) => {
      if (wrap !== exceptWrap) {
        wrap.classList.remove('open');
        const trigger = wrap.querySelector('.ee-select-trigger');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function fitDatePicker(picker) {
    picker.style.removeProperty('--ee-date-shift');
    const { left, right } = picker.getBoundingClientRect();
    const maxRight = document.documentElement.clientWidth - 8;
    const shift = Math.max(0, 8 - left) - Math.max(0, right - maxRight);
    picker.style.setProperty('--ee-date-shift', shift + 'px');
  }

  function closeAllDates(exceptWrap = null) {
    document.querySelectorAll('.ee-date-wrap.open').forEach((wrap) => {
      if (wrap !== exceptWrap) {
        wrap.classList.remove('open');
      }
    });
  }

  function closeAllSwitchers(exceptWrap = null) {
    document.querySelectorAll('.ee-sw-wrap.open').forEach((wrap) => {
      if (wrap !== exceptWrap) {
        wrap.classList.remove('open');
        wrap.querySelector('.ee-sw-btn')?.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.ee-select')) closeAllSelects();
    if (!e.target.closest('.ee-date-wrap')) closeAllDates();
    if (!e.target.closest('.ee-sw-wrap')) closeAllSwitchers();

    const langOpt = e.target.closest('[data-set-lang]');
    if (langOpt) {
      e.stopPropagation();
      window.EEI18N?.setLang(langOpt.dataset.setLang);
      closeAllSwitchers();
      return;
    }

    const curOpt = e.target.closest('[data-set-cur]');
    if (curOpt) {
      e.stopPropagation();
      window.EEI18N?.setCurrency(curOpt.dataset.setCur);
      closeAllSwitchers();
      return;
    }

    const swBtn = e.target.closest('.ee-sw-btn');
    if (swBtn) {
      e.stopPropagation();
      const wrap = swBtn.closest('.ee-sw-wrap');
      const willOpen = !wrap.classList.contains('open');
      closeAllSelects();
      closeAllDates();
      closeAllSwitchers(wrap);
      wrap.classList.toggle('open', willOpen);
      swBtn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen && swBtn.hasAttribute('data-currency-trigger')) {
        const i18n = window.EEI18N;
        const menu = wrap.querySelector('.ee-sw-menu');
        i18n?.ensureCurrency('JPY').then(() => {
          const focused = menu.contains(document.activeElement);
          if (!focused && wrap.isConnected) menu.innerHTML = currencyOptions(i18n.CURRENCIES, i18n.getCurrency());
        });
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllSelects();
      closeAllDates();
      closeAllSwitchers();
      closeMobileDrawer();
      document.querySelectorAll('.ee-modal-backdrop.open').forEach((m) => closeModal(m.id));
    }
  });

  function buildOptionsList(selectEl, listEl, searchTerm = '') {
    const q = searchTerm.trim().toLowerCase();
    const opts = Array.from(selectEl.options);
    listEl.innerHTML = '';

    let matchedCount = 0;
    opts.forEach((opt) => {
      const label = opt.textContent || '';
      const badge = opt.dataset.badge || '';
      const extra = opt.dataset.search || '';
      if (q && !label.toLowerCase().includes(q) && !badge.toLowerCase().includes(q) && !extra.toLowerCase().includes(q)) return;
      matchedCount += 1;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ee-select-option' + (opt.value === selectEl.value ? ' selected' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', opt.value === selectEl.value ? 'true' : 'false');
      btn.dataset.value = opt.value;

      const textSpan = document.createElement('span');
      textSpan.className = 'ee-opt-label';
      textSpan.textContent = label;
      btn.appendChild(textSpan);

      if (badge) {
        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'ee-opt-badge';
        badgeSpan.textContent = badge;
        btn.appendChild(badgeSpan);
      }

      listEl.appendChild(btn);
    });

    if (matchedCount === 0) {
      const empty = document.createElement('div');
      empty.className = 'ee-select-empty';
      empty.textContent = 'لا توجد نتائج مطابقة';
      listEl.appendChild(empty);
    }
  }

  function syncTrigger(selectEl, triggerValueEl, triggerBadgeEl) {
    const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
    if (!selectedOpt) return;
    triggerValueEl.textContent = selectedOpt.textContent;
    const badge = selectedOpt.dataset.badge || '';
    if (triggerBadgeEl) {
      triggerBadgeEl.textContent = badge;
      triggerBadgeEl.style.display = badge ? 'inline-flex' : 'none';
    }
  }

  function enhanceSelect(selectEl, options = {}) {
    if (!selectEl) return null;
    if (selectRegistry.has(selectEl)) {
      refreshSelect(selectEl);
      return selectRegistry.get(selectEl);
    }

    const { searchable = false, searchPlaceholder = 'ابحث بالاسم...' } = options;

    selectEl.classList.add('ee-native-select');
    selectEl.tabIndex = -1;
    selectEl.setAttribute('aria-hidden', 'true');

    const wrap = document.createElement('div');
    wrap.className = 'ee-select';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ee-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const valueWrap = document.createElement('span');
    valueWrap.className = 'ee-select-value-wrap';

    const triggerValue = document.createElement('span');
    triggerValue.className = 'ee-select-value';

    const triggerBadge = document.createElement('span');
    triggerBadge.className = 'ee-opt-badge';
    triggerBadge.style.display = 'none';

    valueWrap.appendChild(triggerValue);
    valueWrap.appendChild(triggerBadge);

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 24 24');
    chevron.setAttribute('class', 'ee-select-chevron');
    chevron.setAttribute('aria-hidden', 'true');
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    poly.setAttribute('points', '6 9 12 15 18 9');
    chevron.appendChild(poly);

    trigger.appendChild(valueWrap);
    trigger.appendChild(chevron);

    const menu = document.createElement('div');
    menu.className = 'ee-select-menu';
    menu.setAttribute('role', 'listbox');

    let searchInput = null;
    if (searchable) {
      const searchBox = document.createElement('div');
      searchBox.className = 'ee-select-search-wrap';
      searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'ee-select-search';
      searchInput.placeholder = searchPlaceholder;
      searchInput.setAttribute('aria-label', searchPlaceholder);
      searchBox.appendChild(searchInput);
      menu.appendChild(searchBox);
    }

    const listEl = document.createElement('div');
    listEl.className = 'ee-select-options';
    menu.appendChild(listEl);

    selectEl.parentNode.insertBefore(wrap, selectEl.nextSibling);
    wrap.appendChild(trigger);
    wrap.appendChild(menu);

    const state = { wrap, trigger, triggerValue, triggerBadge, menu, listEl, searchInput };
    selectRegistry.set(selectEl, state);

    const refresh = () => {
      syncTrigger(selectEl, triggerValue, triggerBadge);
      buildOptionsList(selectEl, listEl, searchInput ? searchInput.value : '');
    };
    state.refresh = refresh;

    trigger.addEventListener('click', () => {
      const isOpen = wrap.classList.contains('open');
      closeAllSelects(wrap);
      closeAllDates();
      wrap.classList.toggle('open', !isOpen);
      trigger.setAttribute('aria-expanded', String(!isOpen));
      if (!isOpen) {
        if (searchInput) {
          searchInput.value = '';
          buildOptionsList(selectEl, listEl, '');
          requestAnimationFrame(() => searchInput.focus());
        } else {
          buildOptionsList(selectEl, listEl, '');
        }
      }
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!wrap.classList.contains('open')) trigger.click();
      }
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        buildOptionsList(selectEl, listEl, searchInput.value);
      });
    }

    listEl.addEventListener('click', (e) => {
      const optBtn = e.target.closest('.ee-select-option');
      if (!optBtn) return;
      selectEl.value = optBtn.dataset.value;
      refresh();
      closeAllSelects();
      trigger.focus();
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    });

    selectEl.addEventListener('change', refresh);
    refresh();
    return state;
  }

  function refreshSelect(selectEl) {
    const state = selectRegistry.get(selectEl);
    if (state && state.refresh) state.refresh();
  }

  function enhanceDateInput(inputEl, options = {}) {
    if (!inputEl || dateRegistry.has(inputEl)) return dateRegistry.get(inputEl) || null;

    const minDateStr = options.minDate || inputEl.getAttribute('min') || '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    inputEl.type = 'text';
    inputEl.readOnly = true;
    inputEl.classList.add('ee-date-native');
    inputEl.tabIndex = -1;
    inputEl.setAttribute('aria-hidden', 'true');

    const wrap = document.createElement('div');
    wrap.className = 'ee-date-wrap';
    wrap.setAttribute('data-no-i18n', '');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ee-date-trigger';
    trigger.innerHTML = `
      <svg class="ico ico-gold" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
      <span class="ee-date-label"></span>
    `;
    const labelEl = trigger.querySelector('.ee-date-label');

    const pop = document.createElement('div');
    pop.className = 'ee-datepicker';
    pop.innerHTML = `
      <div class="dp-head">
        <button type="button" class="dp-nav dp-prev" aria-label="الشهر السابق">
          <svg viewBox="0 0 24 24" style="width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2.2;"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </button>
        <strong class="dp-title"></strong>
        <button type="button" class="dp-nav dp-next" aria-label="الشهر التالي">
          <svg viewBox="0 0 24 24" style="width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2.2;"><polyline points="15 18 9 12 15 6"></polyline></svg>
        </button>
      </div>
      <div class="dp-quick">
        <button type="button" class="dp-q" data-offset="0">اليوم</button>
        <button type="button" class="dp-q" data-offset="1">غداً</button>
        <button type="button" class="dp-q" data-offset="7">بعد أسبوع</button>
        <button type="button" class="dp-q dp-clear" data-offset="clear">مسح</button>
      </div>
      <div class="dp-weekdays">${ARABIC_DAYS_SHORT.map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="dp-days"></div>
    `;

    const titleEl = pop.querySelector('.dp-title');
    const daysEl = pop.querySelector('.dp-days');
    const parentWrap = inputEl.closest('.ee-input-wrap');
    if (parentWrap) {
      const legacyIcon = parentWrap.querySelector('.ee-input-icon');
      if (legacyIcon) legacyIcon.style.display = 'none';
      parentWrap.insertBefore(wrap, inputEl.nextSibling);
    } else {
      inputEl.parentNode.insertBefore(wrap, inputEl.nextSibling);
    }
    wrap.appendChild(trigger);
    wrap.appendChild(pop);

    let viewDate = parseIsoDate(inputEl.value) || new Date(today.getFullYear(), today.getMonth(), 1);

    function syncLabel() {
      const val = inputEl.value;
      if (val && parseIsoDate(val)) {
        const language = window.EEI18N?.getLang() || 'ar';
        labelEl.textContent = new Intl.DateTimeFormat(language, { dateStyle: 'full', calendar: 'gregory' }).format(parseIsoDate(val));
        labelEl.classList.remove('is-placeholder');
      } else {
        labelEl.textContent = inputEl.getAttribute('placeholder') || 'اختر التاريخ';
        labelEl.classList.add('is-placeholder');
      }
    }

    function renderCal() {
      const year = viewDate.getFullYear();
      const month = viewDate.getMonth();
      const language = window.EEI18N?.getLang() || 'ar';
      const translate = key => window.EEI18N?.t(key) || key;
      const dates = new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', calendar: 'gregory' });
      const weekdays = new Intl.DateTimeFormat(language, { weekday: 'short' });
      const numbers = new Intl.NumberFormat(language);
      const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
      titleEl.textContent = dates.format(viewDate);
      pop.querySelectorAll('.dp-weekdays span').forEach((element, i) => {
        element.textContent = weekdays.format(new Date(2024, 0, 7 + i));
      });
      pop.querySelectorAll('.dp-q').forEach(button => {
        const offset = button.dataset.offset;
        button.textContent = offset === 'clear' ? translate('مسح')
          : offset === '7' ? relative.format(1, 'week') : relative.format(Number(offset), 'day');
      });
      pop.querySelector('.dp-prev').setAttribute('aria-label', relative.format(-1, 'month'));
      pop.querySelector('.dp-next').setAttribute('aria-label', relative.format(1, 'month'));
      const firstDay = new Date(year, month, 1).getDay();
      const totalDays = new Date(year, month + 1, 0).getDate();
      const selectedIso = inputEl.value;
      const todayIso = toIsoDate(today);
      const minD = parseIsoDate(minDateStr);

      let html = '';
      for (let b = 0; b < firstDay; b++) {
        html += '<span class="dp-empty"></span>';
      }
      for (let d = 1; d <= totalDays; d++) {
        const cur = new Date(year, month, d);
        const iso = toIsoDate(cur);
        const isDisabled = minD && cur < minD;
        const cls = [
          'dp-day',
          iso === selectedIso ? 'selected' : '',
          iso === todayIso ? 'today' : '',
          isDisabled ? 'disabled' : ''
        ].filter(Boolean).join(' ');
        html += `<button type="button" class="${cls}" data-iso="${iso}" ${isDisabled ? 'disabled' : ''}>${numbers.format(d)}</button>`;
      }
      daysEl.innerHTML = html;
    }

    function setValue(iso) {
      inputEl.value = iso;
      if (iso) {
        const parsed = parseIsoDate(iso);
        if (parsed) viewDate = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
      }
      syncLabel();
      renderCal();
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function refreshLanguage() {
      syncLabel();
      if (wrap.classList.contains('open')) renderCal();
    }
    document.addEventListener('ee:lang-change', refreshLanguage);

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = wrap.classList.contains('open');
      closeAllSelects();
      closeAllDates(wrap);
      if (!isOpen) {
        const current = parseIsoDate(inputEl.value);
        if (current) viewDate = new Date(current.getFullYear(), current.getMonth(), 1);
        syncLabel();
        renderCal();
      }
      wrap.classList.toggle('open', !isOpen);
      if (!isOpen) fitDatePicker(pop);
    });

    pop.querySelector('.dp-prev').addEventListener('click', (e) => {
      e.stopPropagation();
      viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1);
      renderCal();
    });

    pop.querySelector('.dp-next').addEventListener('click', (e) => {
      e.stopPropagation();
      viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1);
      renderCal();
    });

    pop.querySelector('.dp-quick').addEventListener('click', (e) => {
      const btn = e.target.closest('.dp-q');
      if (!btn) return;
      e.stopPropagation();
      const off = btn.dataset.offset;
      if (off === 'clear') {
        setValue('');
      } else {
        const d = new Date(today);
        d.setDate(d.getDate() + Number(off));
        setValue(toIsoDate(d));
      }
      closeAllDates();
    });

    daysEl.addEventListener('click', (e) => {
      const dayBtn = e.target.closest('.dp-day');
      if (!dayBtn || dayBtn.disabled) return;
      e.stopPropagation();
      setValue(dayBtn.dataset.iso);
      closeAllDates();
    });

    inputEl.addEventListener('change', syncLabel);
    syncLabel();
    renderCal();

    const api = { wrap, trigger, syncLabel, setValue };
    dateRegistry.set(inputEl, api);
    return api;
  }

  const NAV_ITEMS = [
    { href: '/', label: 'الرئيسية', match: (p) => p === '/' },
    { href: '/fleet', label: 'الأسطول', match: (p) => p.includes('fleet') },
    { href: '/comfort', label: 'كمفورت المطار', match: (p) => p.includes('comfort') },
    { href: '/travel-to-cairo', label: 'الوصول للقاهرة', match: (p) => p.includes('travel-to-cairo') || p.includes('flights') },
    { href: '/cairo-map', label: 'خريطة القاهرة', match: (p) => p.includes('cairo-map') },
    { href: '/advisor', label: 'المستشار الذكي', match: (p) => p.includes('advisor') }
  ];

  function closeMobileDrawer() {
    const drawer = document.getElementById('eeMobileDrawer');
    const menu = document.getElementById('eeMenuBtn');
    if (drawer?.classList.contains('open')) menu?.focus();
    drawer?.classList.remove('open');
    if (drawer) drawer.inert = true;
    document.getElementById('eeDrawerBackdrop')?.classList.remove('open');
    menu?.setAttribute('aria-expanded', 'false');
  }

  let navbarBound = false;

  function currencyOptions(currencies, selected) {
    const lang = window.EEI18N?.getLang() || 'ar';
    const names = new Intl.DisplayNames([lang], { type: 'currency' });
    return Object.values(currencies).map(({ code }) => `
      <button type="button" class="ee-sw-opt ${code === selected ? 'active' : ''}" role="menuitem" data-set-cur="${code}">
        <span dir="auto">${names.of(code)}</span><small class="ee-currency-code">${code}</small>
      </button>`).join('');
  }

  function buildSwitchersHtml() {
    const curLang = window.EEI18N?.getLang() || 'ar';
    const curCode = window.EEI18N?.getCurrency() || 'USD';
    const langs = window.EEI18N?.LANGS || {
      ar: { code: 'ar', label: 'AR', name: 'العربية' },
      en: { code: 'en', label: 'EN', name: 'English' }
    };
    const currencies = window.EEI18N?.CURRENCIES || {
      USD: { code: 'USD', label: 'USD · $' },
      SAR: { code: 'SAR', label: 'SAR · ر.س' },
      AED: { code: 'AED', label: 'AED · د.إ' },
      EGP: { code: 'EGP', label: 'EGP · ج.م' },
      KWD: { code: 'KWD', label: 'KWD · د.ك' },
      EUR: { code: 'EUR', label: 'EUR · €' },
      GBP: { code: 'GBP', label: 'GBP · £' }
    };
    const langObj = langs[curLang] || langs.ar;
    return `
      <div class="ee-switchers" data-no-i18n>
        <div class="ee-sw-wrap">
          <button type="button" class="ee-sw-btn" aria-haspopup="menu" aria-expanded="false" aria-label="Language">
            <svg class="ee-sw-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 0 0 18M12 3a13.5 13.5 0 0 1 0 18"></path></svg>
            <span class="en">${langObj.label}</span>
            <svg class="ee-sw-chev" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </button>
          <div class="ee-sw-menu" role="menu">
            ${Object.values(langs).map((l) => `
              <button type="button" class="ee-sw-opt ${l.code === curLang ? 'active' : ''}" role="menuitem" data-set-lang="${l.code}">
                <span>${l.name}</span><small class="en">${l.label}</small>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="ee-sw-wrap">
          <button type="button" class="ee-sw-btn" aria-haspopup="menu" aria-expanded="false" aria-label="Currency" data-currency-trigger>
            <svg class="ee-sw-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M14.8 9A2 2 0 0 0 13 8h-2a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-2a2 2 0 0 1-1.8-1M12 6v2m0 8v2"></path></svg>
            <span class="en">${curCode}</span>
            <svg class="ee-sw-chev" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </button>
          <div class="ee-sw-menu" role="menu">
            ${currencyOptions(currencies, curCode)}
          </div>
        </div>
      </div>
    `;
  }

  function initNavbar() {
    const header = document.getElementById('topbar');
    if (!header) return;
    const pathNow = window.location.pathname || '/';
    const tr = (txt) => (window.EEI18N ? window.EEI18N.t(txt) : txt);

    header.classList.add('ee-topbar');
    header.innerHTML = `
      <a class="brand" href="/" aria-label="EIGHTY EIGHT">
        <img class="brand-logo" src="/assets/logo.png" alt="EIGHTY EIGHT">
      </a>
      <nav class="nav-links" aria-label="التنقل الرئيسي">
        ${NAV_ITEMS.map((item) => `
          <a href="${item.href}" class="${item.match(pathNow) ? 'active' : ''}">${tr(item.label)}</a>
        `).join('')}
      </nav>
      <div class="topbar-actions">
        ${buildSwitchersHtml()}
        <a class="header-cta ${pathNow.includes('booking') ? 'active' : ''}" href="/booking"${pathNow === '/booking' ? ' aria-current="page"' : ''}>
          <span>${tr('احجز الآن')}</span>
        </a>
        <button type="button" class="ee-menu-btn" id="eeMenuBtn" aria-controls="eeMobileDrawer" aria-label="${tr('فتح القائمة')}" aria-expanded="false">
          <svg viewBox="0 0 24 24" style="width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2;"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
        </button>
      </div>
    `;

    let backdrop = document.getElementById('eeDrawerBackdrop');
    let drawer = document.getElementById('eeMobileDrawer');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'eeDrawerBackdrop';
      backdrop.className = 'ee-drawer-backdrop';
      document.body.appendChild(backdrop);
      backdrop.addEventListener('click', closeMobileDrawer);
    }
    if (!drawer) {
      drawer = document.createElement('aside');
      drawer.id = 'eeMobileDrawer';
      drawer.className = 'ee-drawer';
      drawer.setAttribute('aria-label', 'قائمة الجوال');
      document.body.appendChild(drawer);
    }

    closeMobileDrawer();
    drawer.inert = true;
    drawer.innerHTML = `
      <div class="ee-drawer-head">
        <img src="/assets/logo.png" alt="EIGHTY EIGHT" style="height:38px;width:auto;">
        <button type="button" class="ee-drawer-close" id="eeDrawerClose" aria-label="${tr('إغلاق')}">
          <svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
      <nav class="ee-drawer-links">
        ${NAV_ITEMS.map((item) => `
          <a href="${item.href}" class="${item.match(pathNow) ? 'active' : ''}">${tr(item.label)}</a>
        `).join('')}
        <a href="/booking" class="ee-drawer-cta ${pathNow.includes('booking') ? 'active' : ''}">${tr('احجز الآن')}</a>
        <div class="ee-drawer-switchers">${buildSwitchersHtml()}</div>
      </nav>
    `;

    const menuBtn = document.getElementById('eeMenuBtn');
    const closeBtn = document.getElementById('eeDrawerClose');
    menuBtn?.addEventListener('click', () => {
      const opening = !drawer.classList.contains('open');
      drawer.classList.toggle('open', opening);
      backdrop.classList.toggle('open', opening);
      menuBtn.setAttribute('aria-expanded', String(opening));
      drawer.inert = !opening;
      if (opening) closeBtn?.focus();
    });
    closeBtn?.addEventListener('click', closeMobileDrawer);
    drawer.onkeydown = (event) => {
      if (event.key !== 'Tab' || drawer.inert) return;
      const focusable = Array.from(drawer.querySelectorAll('button, a[href]')).filter(element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    if (!navbarBound) {
      navbarBound = true;
      window.addEventListener('resize', () => {
        document.querySelectorAll('.ee-date-wrap.open .ee-datepicker').forEach(fitDatePicker);
        const menu = document.getElementById('eeMenuBtn');
        if (drawer.classList.contains('open') && menu?.getClientRects().length === 0) {
          closeMobileDrawer();
        }
      });
      document.addEventListener('ee:lang-change', () => {
        initNavbar();
        document.querySelectorAll('select').forEach((sel) => refreshSelect(sel));
      });
      document.addEventListener('ee:currency-change', ({ detail: { currency } }) => {
        for (const scope of [header, drawer]) {
          scope.querySelector('[data-currency-trigger] .en').textContent = currency;
          scope.querySelectorAll('[data-set-cur]').forEach((option) => {
            option.classList.toggle('active', option.dataset.setCur === currency);
          });
        }
      });
    }

    let bar = document.getElementById('eeScrollProgress');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'eeScrollProgress';
      bar.className = 'ee-scroll-progress';
      document.body.appendChild(bar);
      const updateBar = () => {
        const doc = document.documentElement;
        const max = Math.max(1, doc.scrollHeight - window.innerHeight);
        bar.style.width = `${Math.min(100, (window.scrollY / max) * 100)}%`;
        header.classList.toggle('scrolled', window.scrollY > 24);
      };
      window.addEventListener('scroll', updateBar, { passive: true });
      updateBar();
    }
  }

  function initAnimations() {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const animTargets = document.querySelectorAll('.reveal, [data-animate], .kpi-card, .hub-card, .luxury-quote-banner');
    animTargets.forEach((el) => {
      if (el.parentElement) {
        const idx = Array.from(el.parentElement.children).indexOf(el);
        el.style.setProperty('--stagger', `${Math.min(idx, 6) * 65}ms`);
      }
    });

    if (reduced || !('IntersectionObserver' in window)) {
      animTargets.forEach((el) => el.classList.add('visible', 'quote-illuminated'));
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            if (entry.target.classList.contains('luxury-quote-banner')) {
              entry.target.classList.add('quote-illuminated');
            }
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.06, rootMargin: '0px 0px -20px 0px' });
      animTargets.forEach((el) => io.observe(el));
    }

    // Smooth KPI number counter + Effect #6 (KPI Border Trace & Icon Pulse)
    document.querySelectorAll('[data-count-to]').forEach((el) => {
      const target = Number(el.dataset.countTo || 0);
      const suffix = el.dataset.countSuffix || '';
      const decimals = Number(el.dataset.countDecimals || 0);
      const card = el.closest('.kpi-card');
      if (!target || reduced) {
        el.textContent = (decimals ? target.toFixed(decimals) : target) + suffix;
        return;
      }
      if (card) card.classList.add('kpi-counting');
      const start = performance.now();
      const duration = 1050;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const cur = target * eased;
        el.textContent = (decimals ? cur.toFixed(decimals) : Math.round(cur)) + suffix;
        if (t < 1) {
          requestAnimationFrame(tick);
        } else if (card) {
          card.classList.remove('kpi-counting');
          card.classList.add('kpi-landed');
        }
      };
      requestAnimationFrame(tick);
    });

    // Effect #2: Luxury Curtain + 88 Emblem + Gold Sweep
    if (!reduced && !document.getElementById('eePageCurtain')) {
      const curtain = document.createElement('div');
      curtain.id = 'eePageCurtain';
      curtain.className = 'ee-page-curtain';
      curtain.setAttribute('aria-hidden', 'true');
      curtain.innerHTML = '<span class="ee-curtain-emblem">88</span><span class="ee-curtain-sweep"></span><span class="ee-curtain-line"></span>';
      document.body.appendChild(curtain);

      window.addEventListener('pageshow', () => curtain.classList.remove('closing'));

      document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const link = e.target.closest('a[href]');
        if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
        const rawHref = link.getAttribute('href') || '';
        if (!rawHref.startsWith('/') || rawHref.startsWith('//')) return;
        const url = new URL(link.href, window.location.origin);
        if (url.origin !== window.location.origin) return;
        if (url.pathname === window.location.pathname && url.search === window.location.search) return;

        e.preventDefault();
        curtain.classList.add('closing');
        setTimeout(() => {
          window.location.href = url.href;
        }, 165);
      });
    }

    // Top 2px Gold Scroll Progress Bar
    if (!document.getElementById('eeScrollProgress')) {
      const bar = document.createElement('div');
      bar.id = 'eeScrollProgress';
      bar.className = 'ee-scroll-progress';
      bar.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bar);
      let scrollTicking = false;
      const syncScrollBar = () => {
        const doc = document.documentElement;
        const max = Math.max(1, doc.scrollHeight - window.innerHeight);
        const pct = Math.min(1, Math.max(0, window.scrollY / max));
        bar.style.setProperty('--scroll-p', pct.toFixed(4));
        scrollTicking = false;
      };
      syncScrollBar();
      window.addEventListener('scroll', () => {
        if (!scrollTicking) {
          scrollTicking = true;
          requestAnimationFrame(syncScrollBar);
        }
      }, { passive: true });
    }

    // Comfort VIP Animated Arrival Timeline
    const perksWrap = document.querySelector('.comfort-perks');
    if (perksWrap && 'IntersectionObserver' in window) {
      const perksIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            perksWrap.classList.add('is-timeline-active');
            perksIo.unobserve(perksWrap);
          }
        });
      }, { threshold: 0.25 });
      perksIo.observe(perksWrap);
    } else if (perksWrap) {
      perksWrap.classList.add('is-timeline-active');
    }

    // Effect #5: Hero Ambient Light Beams & Parallax
    const hero = document.querySelector('.hero');
    if (hero && !hero.querySelector('.ee-hero-beams')) {
      const beams = document.createElement('div');
      beams.className = 'ee-hero-beams';
      beams.setAttribute('aria-hidden', 'true');
      beams.innerHTML = '<i></i><i></i>';
      hero.appendChild(beams);
    }

    if (!reduced && finePointer) {
      // Ambient Gold Showroom Spotlight
      let spotlight = document.getElementById('eeAmbientSpotlight');
      if (!spotlight) {
        spotlight = document.createElement('div');
        spotlight.id = 'eeAmbientSpotlight';
        spotlight.className = 'ee-ambient-spotlight';
        spotlight.setAttribute('aria-hidden', 'true');
        document.body.prepend(spotlight);
      }

      // Effect #1 (3D Card Tilt & Spotlight) + Effect #3 (Magnetic Buttons) + Effect #5 (Hero Parallax)
      let activeTiltCard = null;
      let activeMagBtn = null;

      document.addEventListener('pointermove', (e) => {
        spotlight.style.setProperty('--spot-x', `${e.clientX}px`);
        spotlight.style.setProperty('--spot-y', `${e.clientY}px`);
        const card = e.target.closest('.hub-card, .kpi-card, .car-card, .flight-card, .feature, .country-card, .comfort-card, .calc-box');
        if (activeTiltCard && activeTiltCard !== card) {
          activeTiltCard.classList.remove('is-tilting');
          activeTiltCard.style.removeProperty('--rx');
          activeTiltCard.style.removeProperty('--ry');
        }
        activeTiltCard = card;
        if (card) {
          const rect = card.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          const nx = (x / Math.max(rect.width, 1)) - 0.5;
          const ny = (y / Math.max(rect.height, 1)) - 0.5;
          card.style.setProperty('--mx', `${x}px`);
          card.style.setProperty('--my', `${y}px`);
          card.style.setProperty('--rx', `${(-ny * 2.4).toFixed(2)}deg`);
          card.style.setProperty('--ry', `${(nx * 2.4).toFixed(2)}deg`);
          card.classList.add('is-tilting');
        }

        const magBtn = e.target.closest('.btn-primary, #topbar.ee-topbar .header-cta');
        if (activeMagBtn && activeMagBtn !== magBtn) {
          activeMagBtn.style.removeProperty('--mag-x');
          activeMagBtn.style.removeProperty('--mag-y');
        }
        activeMagBtn = magBtn;
        if (magBtn) {
          const r = magBtn.getBoundingClientRect();
          const mx = ((e.clientX - (r.left + r.width / 2)) / Math.max(r.width, 1)) * 7;
          const my = ((e.clientY - (r.top + r.height / 2)) / Math.max(r.height, 1)) * 7;
          magBtn.style.setProperty('--mag-x', `${mx.toFixed(1)}px`);
          magBtn.style.setProperty('--mag-y', `${my.toFixed(1)}px`);
        }

        if (hero) {
          const hr = hero.getBoundingClientRect();
          if (hr.bottom > 0 && hr.top < window.innerHeight) {
            const hx = ((e.clientX / window.innerWidth) - 0.5) * 16;
            const hy = ((e.clientY / window.innerHeight) - 0.5) * 12;
            hero.style.setProperty('--hero-px', `${hx.toFixed(1)}px`);
            hero.style.setProperty('--hero-py', `${hy.toFixed(1)}px`);
          }
        }
      }, { passive: true });

      // Effect #4: Custom Gold Ring Cursor
      if (!document.getElementById('eeCursorDot')) {
        const dot = document.createElement('div');
        dot.id = 'eeCursorDot';
        dot.className = 'ee-cursor-dot';
        dot.setAttribute('aria-hidden', 'true');
        const ring = document.createElement('div');
        ring.id = 'eeCursorRing';
        ring.className = 'ee-cursor-ring';
        ring.setAttribute('aria-hidden', 'true');
        document.body.append(dot, ring);

        let cx = -100, cy = -100, rx = -100, ry = -100, visible = false, rafId = null;
        const renderCursor = () => {
          rx += (cx - rx) * 0.24;
          ry += (cy - ry) * 0.24;
          dot.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
          ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
          if (Math.abs(cx - rx) > 0.2 || Math.abs(cy - ry) > 0.2) {
            rafId = requestAnimationFrame(renderCursor);
          } else {
            rafId = null;
          }
        };

        document.addEventListener('pointermove', (e) => {
          cx = e.clientX;
          cy = e.clientY;
          if (!visible) {
            visible = true;
            rx = cx;
            ry = cy;
            dot.classList.add('is-visible');
            ring.classList.add('is-visible');
          }
          const interactive = Boolean(
            e.target.closest('a, button, input, select, textarea, summary, label, .car-card, .hub-card, .smart-route-opt, .leaflet-interactive')
          );
          ring.classList.toggle('is-hover', interactive);
          dot.classList.toggle('is-hover', interactive);
          if (!rafId) rafId = requestAnimationFrame(renderCursor);
        }, { passive: true });

        document.addEventListener('pointerleave', () => {
          visible = false;
          dot.classList.remove('is-visible');
          ring.classList.remove('is-visible');
        });
      }
    }

    // Effect #9: Staggered Cascade on Dynamic Grids (#fleetGrid, #flightsList, #countriesGrid)
    if (!reduced && 'MutationObserver' in window) {
      ['fleetGrid', 'flightsList', 'countriesGrid'].forEach((gridId) => {
        const gEl = document.getElementById(gridId);
        if (!gEl) return;
        const tagChildren = () => {
          Array.from(gEl.children).forEach((child, i) => {
            child.style.setProperty('--card-idx', String(Math.min(i, 11)));
            child.classList.remove('ee-cascade-in');
            void child.offsetWidth;
            child.classList.add('ee-cascade-in');
            child.addEventListener('animationend', () => {
              child.classList.remove('ee-cascade-in');
            }, { once: true });
          });
        };
        tagChildren();
        new MutationObserver(tagChildren).observe(gEl, { childList: true });
      });

      // Effect #15: AI Bot Thinking Aura on Advisor Page
      const advMsgs = document.getElementById('advisorMessages');
      const advCard = document.querySelector('.advisor-chat-card');
      if (advMsgs && advCard) {
        const syncThinking = () => {
          advCard.classList.toggle('is-thinking', Boolean(advMsgs.querySelector('.advisor-typing')));
        };
        new MutationObserver(syncThinking).observe(advMsgs, { childList: true });
      }

      // Effect #16: Live VIP Boarding-Pass Ticket Flash & Stamp on Booking Page
      const summaryBox = document.querySelector('.booking-summary');
      if (summaryBox) {
        if (!summaryBox.querySelector('.ee-ticket-stamp')) {
          const stamp = document.createElement('div');
          stamp.className = 'ee-ticket-stamp';
          stamp.innerHTML = `<span class="ee-stamp-dot"></span><span>EIGHTY EIGHT · VIP PASS READY</span>`;
          summaryBox.appendChild(stamp);
        }
        const sumIds = ['summaryService', 'summaryCar', 'summaryDates', 'summaryDays', 'summaryRoute', 'summaryContact'];
        sumIds.forEach((id) => {
          const valEl = document.getElementById(id);
          if (!valEl) return;
          new MutationObserver(() => {
            const row = valEl.closest('.summary-row') || valEl.parentElement;
            if (!row) return;
            row.classList.remove('row-updated');
            void row.offsetWidth;
            row.classList.add('row-updated');
            summaryBox.classList.remove('price-pulsing');
            void summaryBox.offsetWidth;
            summaryBox.classList.add('price-pulsing');
          }).observe(valEl, { childList: true, characterData: true, subtree: true });
        });
      }
    }

    // Effect #11: Welcome Board Live Gold Foil Pulse on Comfort Page
    const wbInput = document.getElementById('welcomeBoardInput');
    const wbPreview = document.querySelector('.welcome-board-preview');
    if (wbInput && wbPreview) {
      let wbTimer = null;
      wbInput.addEventListener('input', () => {
        wbPreview.classList.add('wb-typing');
        clearTimeout(wbTimer);
        wbTimer = setTimeout(() => wbPreview.classList.remove('wb-typing'), 550);
      });
    }

    // Smooth 0.3s Accordion & Expandable Details Animation (FAQ, Packages, PNR)
    document.querySelectorAll('details').forEach((details) => {
      const summary = details.querySelector('summary');
      if (!summary || details.dataset.eeAccordionInit) return;
      details.dataset.eeAccordionInit = '1';

      summary.addEventListener('click', (e) => {
        if (reduced || typeof details.animate !== 'function') return;
        e.preventDefault();

        if (details._eeAnim) details._eeAnim.cancel();
        if (details._eeBodyAnims) details._eeBodyAnims.forEach((a) => a.cancel());

        const bodyEls = Array.from(details.children).filter((el) => el !== summary && !el.classList.contains('tk'));

        if (details.open) {
          const startHeight = details.offsetHeight;
          const endHeight = summary.offsetHeight;
          details.classList.add('is-closing');
          details.style.overflow = 'hidden';

          details._eeBodyAnims = bodyEls.map((el) =>
            el.animate(
              [
                { opacity: 1, transform: 'translateY(0)' },
                { opacity: 0, transform: 'translateY(-6px)' }
              ],
              { duration: 210, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
            )
          );

          const anim = details.animate(
            [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
            { duration: 280, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
          details._eeAnim = anim;
          anim.onfinish = () => {
            details.open = false;
            details.classList.remove('is-closing', 'is-open');
            details.style.height = '';
            details.style.overflow = '';
            details._eeAnim = null;
          };
          anim.oncancel = () => {
            details.classList.remove('is-closing');
            details.style.height = '';
            details.style.overflow = '';
          };
        } else {
          const startHeight = details.offsetHeight;
          details.open = true;
          details.classList.remove('is-closing');
          details.classList.add('is-open');
          const endHeight = details.scrollHeight;
          details.style.overflow = 'hidden';

          details._eeBodyAnims = bodyEls.map((el) =>
            el.animate(
              [
                { opacity: 0, transform: 'translateY(-10px)' },
                { opacity: 1, transform: 'translateY(0)' }
              ],
              { duration: 310, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
            )
          );

          const anim = details.animate(
            [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
            { duration: 310, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
          details._eeAnim = anim;
          anim.onfinish = () => {
            details.style.height = '';
            details.style.overflow = '';
            details._eeAnim = null;
          };
          anim.oncancel = () => {
            details.style.height = '';
            details.style.overflow = '';
          };
        }
      });
    });
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const closeBtn = modal.querySelector('.ee-modal-close');
    if (closeBtn) requestAnimationFrame(() => closeBtn.focus());
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.ee-modal-backdrop.open')) {
      document.body.style.overflow = '';
    }
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
      lastFocused = null;
    }
  }

  document.addEventListener('click', (e) => {
    const backdrop = e.target.closest('.ee-modal-backdrop');
    if (backdrop && e.target === backdrop) {
      closeModal(backdrop.id);
    }
    const closeBtn = e.target.closest('[data-modal-close]');
    if (closeBtn) {
      const m = closeBtn.closest('.ee-modal-backdrop');
      if (m) closeModal(m.id);
    }
  });

  function showToast(message) {
    let toast = document.getElementById('eeToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'eeToast';
      toast.className = 'ee-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.innerHTML = `<svg class="ico ico-gold" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg><span></span><i class="ee-toast-bar" aria-hidden="true"></i>`;
    toast.querySelector('span').textContent = window.EEI18N?.t(message) || message;
    toast.classList.remove('show');
    void toast.offsetWidth;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  window.EEUI = {
    enhanceSelect,
    refreshSelect,
    enhanceDateInput,
    initNavbar,
    initAnimations,
    formatArabicDate,
    openModal,
    closeModal,
    showToast
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initNavbar();
      initAnimations();
    });
  } else {
    initNavbar();
    initAnimations();
  }
})();
