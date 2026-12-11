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
    if (selectEl.nextElementSibling?.classList?.contains('ee-cselect')) {
      selectEl.nextElementSibling.remove();
    }

    const { searchable = false, searchPlaceholder = 'ابحث بالاسم...' } = options;

    selectEl.dataset.eeEnhanced = '1';
    selectEl.dataset.eeSelectReady = '1';
    selectEl.classList.add('ee-native-select');
    selectEl.style.display = '';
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
        const ph = inputEl.getAttribute('placeholder') || 'اختر التاريخ';
        labelEl.textContent = window.EEI18N ? window.EEI18N.t(ph) : ph;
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
        const label = offset === 'clear' ? translate('مسح')
          : offset === '7' ? relative.format(1, 'week') : relative.format(Number(offset), 'day');
        button.textContent = label.charAt(0).toUpperCase() + label.slice(1);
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
      renderCal(); // also when closed, so weekday names and quick buttons never keep the old language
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
    { href: '/', label: 'الرئيسية', match: (p) => p === '/', navKey: 'navShowHome' },
    { href: '/fleet', label: 'الأسطول', match: (p) => p.includes('fleet'), navKey: 'navShowFleet', pageKey: 'fleetPageEnabled' },
    { href: '/comfort', label: 'خدمة المطار', match: (p) => p.includes('comfort'), navKey: 'navShowComfort', pageKey: 'comfortPageEnabled' },
    { href: '/travel-to-cairo', label: 'الوصول للقاهرة', match: (p) => p.includes('travel-to-cairo') || p.includes('flights'), navKey: 'navShowTravel', pageKey: 'travelPageEnabled' },
    { href: '/cairo-map', label: 'خريطة القاهرة', match: (p) => p.includes('cairo-map'), navKey: 'navShowMap', pageKey: 'cairoMapEnabled' },
    { href: '/advisor', label: 'المستشار الذكي', match: (p) => p.includes('advisor'), navKey: 'navShowAdvisor', pageKey: 'advisorEnabled' }
  ];

  function closeMobileDrawer() {
    const drawer = document.getElementById('eeMobileDrawer');
    const menu = document.getElementById('eeMenuBtn');
    if (drawer?.classList.contains('open')) menu?.focus();
    drawer?.classList.remove('open');
    if (drawer) drawer.inert = true;
    document.getElementById('eeDrawerBackdrop')?.classList.remove('open');
    document.documentElement.classList.remove('ee-drawer-open');
    document.body.classList.remove('ee-drawer-open');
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
        <div class="ee-sw-wrap" data-sw="lang">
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
        <div class="ee-sw-wrap" data-sw="currency">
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

  let authMePromise = null;
  function fetchAuthStatus(force = false) {
    if (!authMePromise || force) {
      authMePromise = fetch('/api/customer/auth/me', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    }
    return authMePromise;
  }

  let featureControlsPromise = null;
  function fetchFeatureControls(force = false) {
    if (!featureControlsPromise || force) {
      featureControlsPromise = fetch('/api/feature-controls', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
    }
    return featureControlsPromise;
  }

  function applyControlsToNavbar(header, drawer) {
    fetchFeatureControls().then((ctrl) => {
      if (!ctrl || typeof ctrl !== 'object') return;
      [header, drawer].filter(Boolean).forEach((scope) => {
        scope.querySelectorAll('[data-nav-key]').forEach((el) => {
          const navOff = el.dataset.navKey && ctrl[el.dataset.navKey] === false;
          const pageOff = el.dataset.pageKey && ctrl[el.dataset.pageKey] === false;
          el.hidden = Boolean(navOff || pageOff);
        });
        scope.querySelectorAll('[data-sw="lang"]').forEach((el) => {
          el.hidden = ctrl.navShowLang === false;
        });
        scope.querySelectorAll('[data-sw="currency"]').forEach((el) => {
          el.hidden = ctrl.navShowCurrency === false;
        });
        scope.querySelectorAll('.header-cta, .ee-drawer-cta').forEach((el) => {
          el.hidden = ctrl.navShowBookBtn === false;
        });
      });

      const showAcc = ctrl.customerAuthEnabled !== false && ctrl.navShowAccount !== false;
      const accBtn = header.querySelector('#eeNavAccountBtn');
      if (accBtn) accBtn.hidden = !showAcc;
      const drawerAcc = drawer?.querySelector('.ee-drawer-links a[href="/account"]');
      if (drawerAcc) drawerAcc.hidden = !showAcc;

      const existingBar = document.getElementById('eeAnnounceBar');
      const announceText = String(ctrl.announcement || '').trim();
      const dismissKey = announceText ? `ee_announce_dismissed_${announceText}` : '';
      let isDismissed = false;
      try {
        isDismissed = Boolean(dismissKey && sessionStorage.getItem(dismissKey) === '1');
      } catch {}

      if (ctrl.announcementBannerEnabled === true && announceText && !isDismissed) {
        if (!existingBar && header) {
          const bar = document.createElement('div');
          bar.id = 'eeAnnounceBar';
          bar.className = 'ee-announce-bar';
          bar.setAttribute('role', 'region');
          bar.setAttribute('aria-label', 'تنويه إداري');
          const txt = document.createElement('span');
          txt.textContent = announceText;
          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.className = 'ee-announce-close';
          closeBtn.setAttribute('aria-label', 'إغلاق التنويه');
          closeBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
          closeBtn.addEventListener('click', () => {
            try { sessionStorage.setItem(dismissKey, '1'); } catch {}
            bar.remove();
          });
          bar.append(txt, closeBtn);
          header.insertAdjacentElement('afterend', bar);
        }
      } else if (existingBar) {
        existingBar.remove();
      }
    });
  }

  function applyAuthToNavbar(header, drawer, pathNow, tr) {
    fetchAuthStatus().then((data) => {
      if (!data) return;
      const c = data.authenticated ? data.customer : null;
      if (c) {
        const accBtn = header.querySelector('#eeNavAccountBtn');
        if (accBtn) {
          const lbl = accBtn.querySelector('.ee-acc-nav-lbl');
          if (lbl && c.name) {
            lbl.textContent = c.name.split(/\s+/)[0].slice(0, 14);
          }
          if (c.avatarUrl && !accBtn.querySelector('.ee-nav-avatar')) {
            const ico = accBtn.querySelector('svg');
            if (ico) ico.style.display = 'none';
            const img = document.createElement('img');
            img.className = 'ee-nav-avatar';
            img.src = c.avatarUrl;
            img.alt = '';
            img.onerror = () => {
              img.remove();
              if (ico) ico.style.display = '';
            };
            accBtn.prepend(img);
          }
        }
      }

      const isAdmin = Boolean(c?.isAdmin || data.isAdmin);
      const adminRole = c?.adminRole || data.adminRole || '';
      if (isAdmin) {
        const desktopNav = header.querySelector('.nav-links');
        const drawerNav = drawer?.querySelector('.ee-drawer-links');
        const navItemsToAdd = adminRole === 'driver'
          ? [{ href: '/driver', label: tr('منصة السائقين'), attr: 'data-ee-driver-link' }]
          : [
              { href: '/driver', label: tr('منصة السائقين'), attr: 'data-ee-driver-link' },
              { href: '/admin', label: tr('الإدارة'), attr: 'data-ee-admin-link' }
            ];
        navItemsToAdd.forEach((item) => {
          if (desktopNav && !desktopNav.querySelector(`[${item.attr}]`)) {
            const a = document.createElement('a');
            a.href = item.href;
            a.setAttribute(item.attr, '1');
            if (pathNow.startsWith(item.href)) a.className = 'active';
            a.textContent = item.label;
            desktopNav.appendChild(a);
          }
          if (drawerNav && !drawerNav.querySelector(`[${item.attr}]`)) {
            const a = document.createElement('a');
            a.href = item.href;
            a.setAttribute(item.attr, '1');
            if (pathNow.startsWith(item.href)) a.className = 'active';
            a.textContent = item.label;
            const accLink = drawerNav.querySelector('a[href="/account"]');
            if (accLink) accLink.after(a);
            else drawerNav.prepend(a);
          }
        });
      }
    });
  }

  function initNavbar() {
    const header = document.getElementById('topbar');
    if (!header) return;
    const pathNow = window.location.pathname || '/';
    const tr = (txt) => (window.EEI18N ? window.EEI18N.t(txt) : txt);

    header.classList.add('ee-topbar');
    header.innerHTML = `
      <a class="brand" href="/" aria-label="EIGHTY EIGHT">
        <img class="brand-logo" src="/assets/logo.png?v=20261211" alt="EIGHTY EIGHT">
      </a>
      <nav class="nav-links" aria-label="التنقل الرئيسي">
        ${NAV_ITEMS.map((item) => `
          <a href="${item.href}" data-nav-key="${item.navKey}" data-page-key="${item.pageKey || ''}" class="${item.match(pathNow) ? 'active' : ''}">${tr(item.label)}</a>
        `).join('')}
      </nav>
      <div class="topbar-actions">
        ${buildSwitchersHtml()}
        <a class="ee-sw-btn" id="eeNavAccountBtn" href="/account" style="text-decoration:none;" aria-label="${tr('حسابي')}">
          <svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
          <span class="ee-acc-nav-lbl">${tr('حسابي')}</span>
        </a>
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
        <img src="/assets/logo.png?v=20261211" alt="EIGHTY EIGHT" style="height:38px;width:auto;">
        <button type="button" class="ee-drawer-close" id="eeDrawerClose" aria-label="${tr('إغلاق')}">
          <svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
      <nav class="ee-drawer-links">
        ${NAV_ITEMS.map((item) => `
          <a href="${item.href}" data-nav-key="${item.navKey}" data-page-key="${item.pageKey || ''}" class="${item.match(pathNow) ? 'active' : ''}">${tr(item.label)}</a>
        `).join('')}
        <a href="/account" class="${pathNow.includes('account') ? 'active' : ''}">${tr('حسابي')}</a>
        <a href="/booking" class="ee-drawer-cta ${pathNow.includes('booking') ? 'active' : ''}">${tr('احجز الآن')}</a>
        <div class="ee-drawer-switchers">${buildSwitchersHtml()}</div>
      </nav>
    `;

    applyControlsToNavbar(header, drawer);
    applyAuthToNavbar(header, drawer, pathNow, tr);

    const menuBtn = document.getElementById('eeMenuBtn');
    const closeBtn = document.getElementById('eeDrawerClose');
    menuBtn?.addEventListener('click', () => {
      const opening = !drawer.classList.contains('open');
      drawer.classList.toggle('open', opening);
      backdrop.classList.toggle('open', opening);
      document.documentElement.classList.toggle('ee-drawer-open', opening);
      document.body.classList.toggle('ee-drawer-open', opening);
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

    // Effect #2: Instant Luxury Curtain with Company Logo (zero navigation blocking)
    if (!reduced && !document.getElementById('eePageCurtain')) {
      const curtain = document.createElement('div');
      curtain.id = 'eePageCurtain';
      curtain.className = 'ee-page-curtain';
      curtain.setAttribute('aria-hidden', 'true');
      curtain.innerHTML = '<img class="ee-curtain-logo" src="/assets/logo.png?v=20261211" alt="" decoding="sync"><span class="ee-curtain-sweep"></span><span class="ee-curtain-line"></span>';
      document.body.appendChild(curtain);
      curtain.addEventListener('animationend', () => curtain.remove(), { once: true });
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

      // rAF-Throttled Pointer Handler (Spotlight + Card Border Glow + Magnetic Buttons + Hero Parallax)
      let activeMagBtn = null;
      let pointerRaf = null;
      let lastPointerEv = null;

      const processPointerFrame = () => {
        pointerRaf = null;
        const e = lastPointerEv;
        if (!e) return;

        spotlight.style.setProperty('--spot-x', `${e.clientX}px`);
        spotlight.style.setProperty('--spot-y', `${e.clientY}px`);

        const card = e.target?.closest?.('.hub-card, .kpi-card, .car-card, .flight-card, .feature, .country-card, .comfort-card, .calc-box');
        if (card) {
          const rect = card.getBoundingClientRect();
          card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(0)}px`);
          card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(0)}px`);
        }

        const magBtn = e.target?.closest?.('.btn-primary, #topbar.ee-topbar .header-cta');
        if (activeMagBtn && activeMagBtn !== magBtn) {
          activeMagBtn.style.removeProperty('--mag-x');
          activeMagBtn.style.removeProperty('--mag-y');
        }
        activeMagBtn = magBtn;
        if (magBtn) {
          const r = magBtn.getBoundingClientRect();
          const mx = ((e.clientX - (r.left + r.width / 2)) / Math.max(r.width, 1)) * 5;
          const my = ((e.clientY - (r.top + r.height / 2)) / Math.max(r.height, 1)) * 5;
          magBtn.style.setProperty('--mag-x', `${mx.toFixed(1)}px`);
          magBtn.style.setProperty('--mag-y', `${my.toFixed(1)}px`);
        }

        if (hero && window.scrollY < window.innerHeight * 1.1) {
          const hx = ((e.clientX / window.innerWidth) - 0.5) * 14;
          const hy = ((e.clientY / window.innerHeight) - 0.5) * 10;
          hero.style.setProperty('--hero-px', `${hx.toFixed(1)}px`);
          hero.style.setProperty('--hero-py', `${hy.toFixed(1)}px`);
        }
      };

      document.addEventListener('pointermove', (e) => {
        lastPointerEv = e;
        if (!pointerRaf) pointerRaf = requestAnimationFrame(processPointerFrame);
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

      // Effect #16: Live Summary Row Highlight & Pulse on Booking Page
      const summaryBox = document.querySelector('.booking-summary');
      if (summaryBox) {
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

  const PHONE_COUNTRIES = [
    { iso: 'eg', name: 'مصر', en: 'Egypt', code: '+20' },
    { iso: 'sa', name: 'السعودية', en: 'Saudi Arabia', code: '+966' },
    { iso: 'ae', name: 'الإمارات', en: 'UAE', code: '+971' },
    { iso: 'kw', name: 'الكويت', en: 'Kuwait', code: '+965' },
    { iso: 'qa', name: 'قطر', en: 'Qatar', code: '+974' },
    { iso: 'bh', name: 'البحرين', en: 'Bahrain', code: '+973' },
    { iso: 'om', name: 'عُمان', en: 'Oman', code: '+968' },
    { iso: 'jo', name: 'الأردن', en: 'Jordan', code: '+962' },
    { iso: 'lb', name: 'لبنان', en: 'Lebanon', code: '+961' },
    { iso: 'iq', name: 'العراق', en: 'Iraq', code: '+964' },
    { iso: 'ps', name: 'فلسطين', en: 'Palestine', code: '+970' },
    { iso: 'sy', name: 'سوريا', en: 'Syria', code: '+963' },
    { iso: 'ye', name: 'اليمن', en: 'Yemen', code: '+967' },
    { iso: 'sd', name: 'السودان', en: 'Sudan', code: '+249' },
    { iso: 'ly', name: 'ليبيا', en: 'Libya', code: '+218' },
    { iso: 'tn', name: 'تونس', en: 'Tunisia', code: '+216' },
    { iso: 'dz', name: 'الجزائر', en: 'Algeria', code: '+213' },
    { iso: 'ma', name: 'المغرب', en: 'Morocco', code: '+212' },
    { iso: 'gb', name: 'بريطانيا', en: 'UK', code: '+44' },
    { iso: 'us', name: 'أمريكا / كندا', en: 'USA / Canada', code: '+1' },
    { iso: 'fr', name: 'فرنسا', en: 'France', code: '+33' },
    { iso: 'de', name: 'ألمانيا', en: 'Germany', code: '+49' },
    { iso: 'it', name: 'إيطاليا', en: 'Italy', code: '+39' },
    { iso: 'es', name: 'إسبانيا', en: 'Spain', code: '+34' },
    { iso: 'ch', name: 'سويسرا', en: 'Switzerland', code: '+41' },
    { iso: 'tr', name: 'تركيا', en: 'Turkey', code: '+90' },
    { iso: 'nl', name: 'هولندا', en: 'Netherlands', code: '+31' },
    { iso: 'at', name: 'النمسا', en: 'Austria', code: '+43' },
    { iso: 'be', name: 'بلجيكا', en: 'Belgium', code: '+32' },
    { iso: 'se', name: 'السويد', en: 'Sweden', code: '+46' },
    { iso: 'au', name: 'أستراليا', en: 'Australia', code: '+61' },
    { iso: 'my', name: 'ماليزيا', en: 'Malaysia', code: '+60' },
    { iso: 'id', name: 'إندونيسيا', en: 'Indonesia', code: '+62' },
    { iso: 'in', name: 'الهند', en: 'India', code: '+91' },
    { iso: 'pk', name: 'باكستان', en: 'Pakistan', code: '+92' },
    { iso: 'cn', name: 'الصين', en: 'China', code: '+86' },
    { iso: 'jp', name: 'اليابان', en: 'Japan', code: '+81' },
    { iso: 'kr', name: 'كوريا الجنوبية', en: 'South Korea', code: '+82' }
  ];

  function getFullPhone(input) {
    if (!input) return '';
    const raw = String(input.value || '').trim().replace(/[٠-٩۰-۹]/g, (d) => '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10);
    if (!raw) return '';
    const compact = raw.replace(/[\s().-]/g, '');
    if (compact.startsWith('+') || compact.startsWith('00')) {
      return compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
    }
    const dial = input.dataset.dialCode || '+20';
    const stripped = compact.replace(/^0+/, '');
    return `${dial}${stripped}`;
  }

  function initPhonePickers() {
    document.querySelectorAll('input[data-ee-phone]').forEach((input) => {
      if (input.dataset.eePhoneReady) return;
      input.dataset.eePhoneReady = '1';
      input.dataset.dialCode = input.dataset.dialCode || '+20';
      const initialCountry = PHONE_COUNTRIES.find((c) => c.code === input.dataset.dialCode && (!input.dataset.iso || c.iso === input.dataset.iso))
        || PHONE_COUNTRIES.find((c) => c.code === input.dataset.dialCode)
        || PHONE_COUNTRIES[0];
      input.dataset.iso = initialCountry.iso;

      const oldWrap = input.closest('.ee-input-wrap, .ee-input-icon-wrap');
      const group = document.createElement('div');
      group.className = 'ee-phone-group';

      const ccWrap = document.createElement('div');
      ccWrap.className = 'ee-cc-wrap';
      ccWrap.innerHTML = `
        <button type="button" class="ee-cc-btn" aria-haspopup="listbox" aria-expanded="false">
          <img class="ee-cc-flag" src="/assets/admin-flags/${initialCountry.iso}.png" alt="${initialCountry.iso.toUpperCase()}">
          <span class="en" dir="ltr">${initialCountry.code}</span>
          <svg class="ee-cc-chev" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <div class="ee-cc-menu" role="listbox">
          <input type="search" class="ee-cc-search" placeholder="ابحث عن الدولة أو الرمز (+966)...">
          <div class="ee-cc-list"></div>
        </div>
      `;

      const parent = oldWrap || input.parentNode;
      if (oldWrap) {
        oldWrap.parentNode.insertBefore(group, oldWrap);
        group.appendChild(ccWrap);
        group.appendChild(input);
        const err = oldWrap.querySelector('.inline-error');
        if (err) group.after(err);
        oldWrap.remove();
      } else {
        parent.insertBefore(group, input);
        group.appendChild(ccWrap);
        group.appendChild(input);
      }

      const btn = ccWrap.querySelector('.ee-cc-btn');
      const searchEl = ccWrap.querySelector('.ee-cc-search');
      const listEl = ccWrap.querySelector('.ee-cc-list');

      function renderList(q = '') {
        const isEn = window.EEI18N?.getLang?.() === 'en';
        searchEl.placeholder = isEn ? 'Search country or code (+966)...' : 'ابحث عن الدولة أو الرمز (+966)...';
        const term = q.trim().toLowerCase();
        const items = PHONE_COUNTRIES.filter((c) => !term || `${c.name} ${c.en} ${c.code} ${c.iso}`.toLowerCase().includes(term));
        listEl.innerHTML = items.map((c) => `
          <button type="button" class="ee-cc-opt ${input.dataset.dialCode === c.code && c.iso === (input.dataset.iso || 'eg') ? 'active' : ''}" data-iso="${c.iso}" data-code="${c.code}">
            <span class="ee-cc-opt-main">
              <img class="ee-cc-flag" src="/assets/admin-flags/${c.iso}.png" alt="${c.iso.toUpperCase()}">
              <span>${isEn ? c.en : c.name}</span>
            </span>
            <span class="en" dir="ltr" style="color:var(--ice);font-weight:700;">${c.code}</span>
          </button>
        `).join('') || `<div style="padding:10px;font-size:12px;color:var(--titanium-dim);text-align:center;">${isEn ? 'No results' : 'لا توجد نتائج'}</div>`;

        listEl.querySelectorAll('.ee-cc-opt').forEach((opt) => {
          opt.addEventListener('click', () => {
            input.dataset.dialCode = opt.dataset.code;
            input.dataset.iso = opt.dataset.iso;
            btn.querySelector('.ee-cc-flag').src = `/assets/admin-flags/${opt.dataset.iso}.png`;
            btn.querySelector('.ee-cc-flag').alt = opt.dataset.iso.toUpperCase();
            btn.querySelector('span').textContent = opt.dataset.code;
            ccWrap.classList.remove('open');
            btn.setAttribute('aria-expanded', 'false');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.focus();
          });
        });
      }

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const opening = !ccWrap.classList.contains('open');
        document.querySelectorAll('.ee-cc-wrap.open, .ee-cselect.open').forEach((w) => w.classList.remove('open'));
        ccWrap.classList.toggle('open', opening);
        btn.setAttribute('aria-expanded', String(opening));
        if (opening) {
          searchEl.value = '';
          renderList('');
          setTimeout(() => searchEl.focus(), 20);
        }
      });

      searchEl.addEventListener('click', (e) => e.stopPropagation());
      searchEl.addEventListener('input', () => renderList(searchEl.value));
      document.addEventListener('click', (e) => {
        if (!ccWrap.contains(e.target)) {
          ccWrap.classList.remove('open');
          btn.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  function initCustomSelects(root = document) {
    (root || document).querySelectorAll('select:not([data-native-select]):not(.ee-native-skip)').forEach((sel) => {
      if (
        sel.dataset.eeSelectReady ||
        sel.dataset.eeEnhanced ||
        sel.classList.contains('ee-native-select') ||
        sel.closest('.ee-select-wrap') ||
        sel.closest('.ee-cselect') ||
        sel.nextElementSibling?.classList?.contains('ee-select') ||
        sel.nextElementSibling?.classList?.contains('ee-cselect')
      ) return;
      sel.dataset.eeSelectReady = '1';
      sel.style.display = 'none';

      const wrap = document.createElement('div');
      wrap.className = 'ee-cselect';
      if (sel.style.width) {
        wrap.style.width = sel.style.width;
      }
      const curText = sel.options[sel.selectedIndex]?.textContent || '';
      wrap.innerHTML = `
        <button type="button" class="ee-cselect-btn" aria-haspopup="listbox" aria-expanded="false">
          <span class="ee-cselect-val"></span>
          <svg class="ee-cc-chev" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <div class="ee-cselect-menu" role="listbox"></div>
      `;
      wrap.querySelector('.ee-cselect-val').textContent = curText;
      sel.parentNode.insertBefore(wrap, sel.nextSibling);

      const btn = wrap.querySelector('.ee-cselect-btn');
      const valEl = wrap.querySelector('.ee-cselect-val');
      const menu = wrap.querySelector('.ee-cselect-menu');

      function renderOpts() {
        valEl.textContent = sel.options[sel.selectedIndex]?.textContent || sel.options[0]?.textContent || '—';
        menu.innerHTML = '';
        Array.from(sel.options).forEach((opt) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `ee-cselect-opt ${opt.value === sel.value ? 'active' : ''}`;
          b.textContent = opt.textContent;
          b.addEventListener('click', () => {
            sel.value = opt.value;
            valEl.textContent = opt.textContent;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            wrap.classList.remove('open');
            btn.setAttribute('aria-expanded', 'false');
            renderOpts();
          });
          menu.appendChild(b);
        });
      }
      renderOpts();
      sel.addEventListener('change', renderOpts);
      new MutationObserver(renderOpts).observe(sel, { childList: true });

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const opening = !wrap.classList.contains('open');
        document.querySelectorAll('.ee-cc-wrap.open, .ee-cselect.open').forEach((w) => w.classList.remove('open'));
        wrap.classList.toggle('open', opening);
        btn.setAttribute('aria-expanded', String(opening));
      });
      document.addEventListener('click', (e) => {
        if (!wrap.contains(e.target)) {
          wrap.classList.remove('open');
          btn.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  function escSup(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function initSupportWidget() {
    const p = window.location.pathname || '/';
    if (p.startsWith('/admin') || p.startsWith('/login')) return;
    const [controls, auth] = await Promise.all([fetchFeatureControls(), fetchAuthStatus()]);
    const allowed = controls?.supportEnabled !== false
      && controls?.customerAuthEnabled !== false
      && Boolean(auth?.authenticated && auth?.customer);
    if (!allowed) {
      document.getElementById('eeSupportBtn')?.remove();
      document.getElementById('eeSupportPopover')?.remove();
      return;
    }
    if (document.getElementById('eeSupportBtn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'eeSupportBtn';
    btn.className = 'ee-support-fab';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'محادثات الدعم والسائقين');
    btn.innerHTML = `
      <span class="ee-sup-live" aria-hidden="true"></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path></svg>
      <span>الدعم</span>
      <i class="ee-sup-badge" id="eeSupportBadge" hidden>0</i>
    `;

    const pop = document.createElement('div');
    pop.id = 'eeSupportPopover';
    pop.className = 'ee-support-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'الدعم المباشر والسائقين');
    pop.innerHTML = `
      <div class="ee-sup-head">
        <div class="ee-sup-head-info">
          <span class="ee-sup-head-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path></svg></span>
          <div>
            <strong>مركز الدعم والسائقين</strong>
            <small class="ee-sup-live-txt"><i aria-hidden="true"></i>متاح 24/7</small>
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-shrink:0;">
          <a href="/support" class="ee-sup-link-btn">صفحة الدعم</a>
          <button type="button" class="ee-sup-new-btn" id="eeSupNewBtn">+ جديدة</button>
          <button type="button" class="ee-sup-close" id="eeSupCloseBtn" aria-label="إغلاق">
            <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
      <div class="ee-sup-body" id="eeSupBody"></div>
    `;

    document.body.append(btn, pop);

    const bodyEl = pop.querySelector('#eeSupBody');
    const badgeEl = btn.querySelector('#eeSupportBadge');
    let supView = 'list';
    let activeThreadId = null;
    let pollTimer = null;
    let isOpen = false;
    let cachedCustomerName = '';

    const CAT_LABELS = { general: 'دعم عام', driver: 'تنسيق مع السائق', booking: 'متابعة حجز', vip: 'خدمة VIP' };
    const ST_LABELS = { open: 'مفتوحة', resolved: 'تم الحل', closed: 'مغلقة' };

    async function loadThreads() {
      try {
        const res = await fetch('/api/support/threads', { cache: 'no-store' });
        if (supView !== 'list') return;
        if (res.status === 401 || res.status === 403 || res.status === 503) {
          clearInterval(pollTimer);
          setOpen(false);
          btn.remove();
          pop.remove();
          return;
        }
        const data = await res.json();
        cachedCustomerName = data.customerName || '';
        const unread = Number(data.unreadCount) || 0;
        badgeEl.textContent = unread;
        badgeEl.hidden = unread === 0;

        if (!isOpen || supView !== 'list') return;
        const threads = data.threads || [];
        bodyEl.innerHTML = threads.length ? `
          <div class="ee-sup-list">
            ${threads.map((th) => {
              const dt = th.updatedAt ? new Date(th.updatedAt).toLocaleTimeString((window.EEI18N && window.EEI18N.getLang() === 'en') ? 'en-GB' : 'ar-EG', { hour: '2-digit', minute: '2-digit' }) : '';
              return `
                <button type="button" class="ee-sup-thread" data-th-id="${escSup(th.id)}">
                  <div class="ee-sup-th-top">
                    <strong>${escSup(th.subject)}</strong>
                    <span class="ee-sup-st is-${escSup(th.status)}">${escSup(ST_LABELS[th.status] || th.status)}</span>
                  </div>
                  <div class="ee-sup-th-meta">
                    <span class="ee-sup-cat-tag">${escSup(CAT_LABELS[th.category] || th.category)}</span>
                    ${th.assignedDriverName ? `<span class="ee-sup-drv-tag">السائق: ${escSup(th.assignedDriverName)}</span>` : ''}
                    ${dt ? `<span style="margin-inline-start:auto;">${escSup(dt)}</span>` : ''}
                    ${th.unreadCustomer ? `<span class="ee-sup-unread">${escSup(th.unreadCustomer)} جديد</span>` : ''}
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="ee-sup-empty">
            <span class="ee-sup-empty-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg></span>
            <strong style="display:block;color:var(--white);font-size:14px;margin-bottom:4px;">أهلاً بك في الدعم المباشر</strong>
            <p style="margin:0 0 14px;">تواصل فوراً مع خدمة العملاء أو نسّق مباشرة مع السائق المسؤول عن رحلتك.</p>
            <button type="button" class="btn btn-primary" id="eeSupEmptyStart" style="min-height:42px;padding:0 22px;font-size:13px;width:100%;">ابدأ محادثة جديدة</button>
          </div>
        `;
        bodyEl.querySelector('#eeSupEmptyStart')?.addEventListener('click', openNewForm);
        bodyEl.querySelectorAll('[data-th-id]').forEach((el) => {
          el.addEventListener('click', () => openThread(el.dataset.thId));
        });
      } catch {}
    }

    async function openThread(id) {
      supView = 'thread';
      activeThreadId = id;
      try {
        const res = await fetch(`/api/support/threads/${encodeURIComponent(id)}/messages`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const th = data.thread;
        const msgs = data.messages || [];
        badgeEl.hidden = true;
        bodyEl.innerHTML = `
          <div class="ee-sup-th-bar">
            <button type="button" class="ee-sup-back" id="eeSupBackBtn">← المحادثات</button>
            <div style="text-align:end;">
              <strong style="font-size:12.5px;color:#fff;">${escSup(th.subject)}</strong>
              ${th.assignedDriverName ? `<div style="font-size:11px;color:var(--ice);">السائق: ${escSup(th.assignedDriverName)}</div>` : ''}
            </div>
          </div>
          <div class="ee-sup-msgs" id="eeSupMsgs">
            ${msgs.map((m) => `
              <div class="ee-sup-msg is-${escSup(m.senderRole)}">
                <div class="ee-sup-msg-who">${m.senderRole === 'customer' ? 'أنت' : m.senderRole === 'ai' ? 'المستشار الذكي @AI' : m.senderRole === 'driver' ? `السائق · ${escSup(m.senderName)}` : `الدعم · ${escSup(m.senderName)}`}</div>
                <div>${escSup(m.body)}</div>
              </div>
            `).join('')}
          </div>
          <form class="ee-sup-reply" id="eeSupReplyForm">
            <button type="button" id="eeSupTagAiBtn" class="ee-sup-cat" style="flex-shrink:0;padding:0 9px;height:38px;" dir="ltr" title="إشراك المساعد الذكي">@AI</button>
            <input id="eeSupReplyInput" class="ee-input" placeholder="اكتب رسالتك أو @AI..." maxlength="2000" required>
            <button type="submit" class="btn btn-primary" style="min-height:38px;padding:0 14px;font-size:12.5px;">إرسال</button>
          </form>
        `;
        const msgWrap = bodyEl.querySelector('#eeSupMsgs');
        msgWrap.scrollTop = msgWrap.scrollHeight;
        bodyEl.querySelector('#eeSupBackBtn').addEventListener('click', () => {
          supView = 'list';
          activeThreadId = null;
          loadThreads();
        });
        bodyEl.querySelector('#eeSupTagAiBtn')?.addEventListener('click', () => {
          const inp = bodyEl.querySelector('#eeSupReplyInput');
          if (!inp) return;
          if (!/@ai\b/i.test(inp.value)) inp.value = `@AI ${inp.value}`.trimStart();
          inp.focus();
        });
        bodyEl.querySelector('#eeSupReplyForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const inp = bodyEl.querySelector('#eeSupReplyInput');
          const message = inp.value.trim();
          if (!message) return;
          inp.disabled = true;
          const r = await fetch(`/api/support/threads/${encodeURIComponent(id)}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
          });
          if (r.ok) openThread(id);
          else inp.disabled = false;
        });
      } catch {}
    }

    function openNewForm() {
      supView = 'new';
      activeThreadId = null;
      bodyEl.innerHTML = `
        <div class="ee-sup-th-bar">
          <button type="button" class="ee-sup-back" id="eeSupCancelNew">← رجوع</button>
          <strong style="font-size:13px;color:var(--ice);">محادثة دعم جديدة</strong>
        </div>
        <form id="eeSupCreateForm" class="ee-sup-form">
          <div class="ee-sup-cats" id="eeSupCats">
            <button type="button" class="ee-sup-cat active" data-cat="general">دعم عام</button>
            <button type="button" class="ee-sup-cat" data-cat="driver">رسالة لسائق (DM)</button>
            <button type="button" class="ee-sup-cat" data-cat="booking">حجز حالي</button>
            <button type="button" class="ee-sup-cat" data-cat="vip">خدمة VIP</button>
          </div>
          <select id="eeSupDriverSelect" class="ee-input" style="font-size:12.5px;">
            <option value="">— توجيه لفريق الدعم أو اختر سائقاً مباشراً (DM) —</option>
          </select>
          <input id="eeSupSubject" class="ee-input" placeholder="موضوع المحادثة (مثال: تعديل موعد الاستقبال)" maxlength="140" required>
          <textarea id="eeSupMsg" class="ee-textarea" rows="3" placeholder="اكتب رسالتك أو استفسارك..." maxlength="2000" required></textarea>
          <button type="submit" class="btn btn-primary" style="width:100%;min-height:40px;font-size:13px;">إرسال وفتح المحادثة</button>
        </form>
      `;
      fetch('/api/support/drivers').then((r) => r.json()).then((d) => {
        const sel = bodyEl.querySelector('#eeSupDriverSelect');
        if (!sel || !Array.isArray(d.drivers)) return;
        d.drivers.forEach((drv) => {
          const opt = document.createElement('option');
          opt.value = drv.id;
          opt.textContent = `${drv.name} (${drv.rankLabel})`;
          sel.appendChild(opt);
        });
      }).catch(() => {});
      let selectedCat = 'general';
      bodyEl.querySelectorAll('.ee-sup-cat').forEach((b) => {
        b.addEventListener('click', () => {
          selectedCat = b.dataset.cat;
          bodyEl.querySelectorAll('.ee-sup-cat').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
        });
      });
      bodyEl.querySelector('#eeSupCancelNew').addEventListener('click', () => {
        supView = 'list';
        loadThreads();
      });
      bodyEl.querySelector('#eeSupCreateForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await fetch('/api/support/threads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: selectedCat,
            assignedDriverId: bodyEl.querySelector('#eeSupDriverSelect')?.value || '',
            subject: bodyEl.querySelector('#eeSupSubject').value,
            message: bodyEl.querySelector('#eeSupMsg').value
          })
        });
        const d = await r.json().catch(() => ({}));
        const newId = d.id || d.thread?.id;
        if (r.ok && newId) {
          openThread(newId);
        } else {
          showToast(d.error || 'تعذر فتح المحادثة، تأكد من تسجيل الدخول');
        }
      });
    }

    function setOpen(next) {
      isOpen = next;
      pop.classList.toggle('open', isOpen);
      btn.setAttribute('aria-expanded', String(isOpen));
      clearInterval(pollTimer);
      if (isOpen) {
        if (supView === 'thread' && activeThreadId) openThread(activeThreadId);
        else {
          supView = 'list';
          loadThreads();
        }
        pollTimer = setInterval(() => {
          if (!isOpen) return;
          if (supView === 'thread' && activeThreadId) openThread(activeThreadId);
          else if (supView === 'list') loadThreads();
        }, 5500);
      }
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!isOpen);
    });
    pop.addEventListener('click', (e) => e.stopPropagation());
    pop.querySelector('#eeSupCloseBtn').addEventListener('click', () => setOpen(false));
    pop.querySelector('#eeSupNewBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (!isOpen) setOpen(true);
      openNewForm();
    });
    document.addEventListener('click', (e) => {
      if (isOpen && !pop.contains(e.target) && !btn.contains(e.target)) setOpen(false);
    });

    loadThreads();
  }

  window.EEUI = {
    PHONE_COUNTRIES,
    enhanceSelect,
    refreshSelect,
    enhanceDateInput,
    initNavbar,
    refreshAuthNav: () => {
      Promise.all([fetchFeatureControls(true), fetchAuthStatus(true)]).then(() => {
        initNavbar();
        initSupportWidget();
      });
    },
    initAnimations,
    initPhonePickers,
    initCustomSelects,
    getFullPhone,
    formatArabicDate,
    openModal,
    closeModal,
    showToast
  };

  // Media Protection: prevent dragging or right-click saving brand/fleet images (keeps intentional draggable route stops intact)
  document.addEventListener('dragstart', (e) => {
    if (e.target?.closest?.('[draggable="true"]')) return;
    if (e.target?.closest?.('img, picture, svg, .car-media, .hero-media, .airline-logo')) {
      e.preventDefault();
    }
  });
  document.addEventListener('contextmenu', (e) => {
    if (e.target?.closest?.('img, picture, .car-media, .hero-media, .airline-logo, .ee-brand-logo')) {
      e.preventDefault();
    }
  });

  function initLuxuryMotion() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // 1. Scroll Progress Hairline
    if (!document.getElementById('eeScrollProgress')) {
      const bar = document.createElement('div');
      bar.id = 'eeScrollProgress';
      bar.className = 'ee-scroll-progress';
      document.body.appendChild(bar);
      const onScroll = () => {
        const doc = document.documentElement;
        const max = Math.max(1, doc.scrollHeight - window.innerHeight);
        bar.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max))})`;
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    // 2. Cursor Spotlight & Subtle 3D Tilt on cards
    const cards = document.querySelectorAll('.card, .fleet-card, .bento-card, .portal-card, .kpi-card');
    cards.forEach((card, idx) => {
      card.classList.add('ee-spotlight-card', 'ee-reveal');
      card.style.transitionDelay = `${Math.min(idx % 6, 5) * 55}ms`;
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        card.style.setProperty('--mx', `${x}px`);
        card.style.setProperty('--my', `${y}px`);
        if (card.classList.contains('fleet-card') && window.innerWidth > 900) {
          const rx = ((y / r.height) - 0.5) * -4;
          const ry = ((x / r.width) - 0.5) * 4;
          card.style.transform = `perspective(800px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`;
        }
      });
      card.addEventListener('pointerleave', () => {
        if (card.classList.contains('fleet-card')) card.style.transform = '';
      });
    });

    // 3. Staggered Scroll Reveal
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add('in');
            io.unobserve(en.target);
          }
        });
      }, { threshold: 0.08 });
      document.querySelectorAll('.ee-reveal').forEach((el) => io.observe(el));
    } else {
      document.querySelectorAll('.ee-reveal').forEach((el) => el.classList.add('in'));
    }

    // 4. PWA Manifest & Service Worker Registration
    if (!document.querySelector('link[rel="manifest"]')) {
      const m = document.createElement('link');
      m.rel = 'manifest';
      m.href = '/manifest.json';
      document.head.appendChild(m);
    }
    if ('serviceWorker' in navigator && !window.__eeSwRegistered) {
      window.__eeSwRegistered = true;
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    if ('MutationObserver' in window && document.body) {
      let selObsTimer = null;
      new MutationObserver(() => {
        clearTimeout(selObsTimer);
        selObsTimer = setTimeout(() => initCustomSelects(document), 40);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initNavbar();
      initAnimations();
      initLuxuryMotion();
      initPhonePickers();
      initCustomSelects();
      initSupportWidget();
    });
  } else {
    initNavbar();
    initAnimations();
    initLuxuryMotion();
    initPhonePickers();
    initCustomSelects();
    initSupportWidget();
  }
})();
