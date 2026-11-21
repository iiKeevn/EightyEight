(async function initFleet() {
  const grid = document.getElementById('fleetGrid');
  const tabsWrap = document.getElementById('fleetTabs');
  const carSelect = document.getElementById('bookCar');
  const searchInput = document.getElementById('fleetSearch');
  if (!grid || !tabsWrap) return;

  const tr = value => window.EEI18N.t(value);
  const t = window.EETrip.text;
  let fleetData = { categories: [], cars: [] };
  let activeCategory = 'all';
  let searchTerm = '';
  let compareList = [];

  try {
    const res = await fetch('/api/fleet');
    fleetData = await res.json();
  } catch (err) {
    grid.textContent = tr('تعذر تحميل قائمة السيارات حالياً.');
    return;
  }

  // Populate booking car select
  if (carSelect && fleetData.cars.length) {
    fleetData.cars.forEach((car) => {
      const opt = document.createElement('option');
      opt.value = car.name;
      opt.textContent = `${tr(car.name)} — ${tr(car.categoryLabel)}`;
      carSelect.appendChild(opt);
    });
    if (window.EEUI) {
      window.EEUI.enhanceSelect(carSelect, { searchable: true, searchPlaceholder: 'ابحث عن سيارة من الأسطول...' });
    }
    window.dispatchEvent(new CustomEvent('ee:fleet-ready', { detail: fleetData }));
  }

  // Category Filter Tabs + Search
  tabsWrap.innerHTML = fleetData.categories.map((cat) => `
    <button type="button" class="filter-btn ${cat.id === 'all' ? 'active' : ''}" data-cat="${cat.id}">
      ${tr(cat.name)}
    </button>
  `).join('');

  tabsWrap.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    activeCategory = btn.dataset.cat;
    tabsWrap.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderCars();
  });

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchTerm = searchInput.value.trim().toLowerCase();
      renderCars();
    });
  }

  function renderCars() {
    const list = fleetData.cars.filter((c) => {
      if (activeCategory !== 'all' && c.category !== activeCategory) return false;
      if (searchTerm) {
        const hay = `${c.name} ${tr(c.name)} ${tr(c.categoryLabel)} ${c.description}`.toLowerCase();
        if (!hay.includes(searchTerm)) return false;
      }
      return true;
    });

    if (!list.length) {
      grid.innerHTML = '<div class="comfort-card" style="grid-column:1/-1;text-align:center;">لا توجد سيارات مطابقة للبحث الحالي. <button type="button" class="car-cmp-btn" data-clear-fleet>مسح الفلاتر</button></div>';
      window.EEI18N?.applyPageLanguage();
      return;
    }

    grid.innerHTML = list.map((car) => {
      const isCmp = compareList.includes(car.id);
      return `
        <article class="car-card" data-id="${car.id}">
          <div class="car-media">
            <img src="${car.image}" alt="${tr(car.name)}" loading="lazy">
            <span class="car-badge">${tr(car.badge)}</span>
          </div>
          <div class="car-body">
            <span class="car-cat">${tr(car.categoryLabel)} · ${car.year}</span>
            <h3 class="car-title">${tr(car.name)}</h3>
              <div class="car-specs">
              <span><svg class="ico ico-gold" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg>${car.seats} ${t('ركاب','passengers')}</span>
              <span><svg class="ico ico-gold" viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="14" rx="2"></rect><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"></path></svg>${car.luggage} ${t('حقائب','bags')}</span>
              <span><svg class="ico ico-gold" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><polyline points="9 12 11 14 15 10"></polyline></svg>بالسائق</span>
            </div>
            <p class="car-desc">${tr(car.description)}</p>
            <div class="car-actions">
              <button type="button" class="car-book-btn" data-book="${car.name}">احجز الآن</button>
              <button type="button" class="car-cmp-btn ${isCmp ? 'selected' : ''}" data-cmp="${car.id}">
                ${isCmp ? '<svg class="ico" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>بالمقارنة' : 'مقارنة'}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');
    window.EEI18N.applyPageLanguage();
  }

  grid.addEventListener('click', (e) => {
    if (e.target.closest('[data-clear-fleet]')) {
      searchInput.value = '';
      searchTerm = '';
      tabsWrap.querySelector('[data-cat=all]')?.click();
      searchInput.focus();
      return;
    }
    const bookBtn = e.target.closest('[data-book]');
    if (bookBtn) {
      window.EETrip.go({ service: 'car', car: bookBtn.dataset.book });
      return;
    }

    const cmpBtn = e.target.closest('[data-cmp]');
    if (cmpBtn) {
      const id = cmpBtn.dataset.cmp;
      if (compareList.includes(id)) {
        compareList = compareList.filter((item) => item !== id);
      } else {
        if (compareList.length >= 2) compareList.shift();
        compareList.push(id);
      }
      updateCompareBar();
      renderCars();
    }
  });

  // Compare Bar & Modal
  const cmpBar = document.getElementById('compareBar');
  const cmpText = document.getElementById('compareText');
  const cmpOpen = document.getElementById('compareOpenBtn');
  const cmpClear = document.getElementById('compareClearBtn');
  const cmpBody = document.getElementById('compareModalBody');

  function updateCompareBar() {
    if (!cmpBar || !cmpText) return;
    if (!compareList.length) {
      cmpBar.classList.remove('active');
      return;
    }
    cmpBar.classList.add('active');
    const names = compareList.map((id) => fleetData.cars.find((c) => c.id === id)?.name).filter(Boolean);
    cmpText.textContent = `${t('المقارنة','Comparison')} (${compareList.length}/2): ${names.map(tr).join(t(' مقابل ',' vs. '))}`;
    if (cmpOpen) cmpOpen.disabled = compareList.length < 2;
  }

  if (cmpClear) {
    cmpClear.addEventListener('click', () => {
      compareList = [];
      updateCompareBar();
      renderCars();
    });
  }

  if (cmpOpen && cmpBody) {
    cmpOpen.addEventListener('click', () => {
      if (compareList.length < 2) return;
      const [c1, c2] = compareList.map((id) => fleetData.cars.find((c) => c.id === id));
      cmpBody.innerHTML = `
        <table class="compare-table">
          <tr><th>${t('المواصفة','Specification')}</th><th>${tr(c1.name)}</th><th>${tr(c2.name)}</th></tr>
          <tr><th>${t('الفئة','Category')}</th><td>${tr(c1.categoryLabel)}</td><td>${tr(c2.categoryLabel)}</td></tr>
          <tr><th>${t('الموديل','Model year')}</th><td>${c1.year}</td><td>${c2.year}</td></tr>
          <tr><th>${t('عدد الركاب','Passengers')}</th><td class="${c1.seats > c2.seats ? 'compare-best' : ''}">${c1.seats} ${t('ركاب','passengers')}</td><td class="${c2.seats > c1.seats ? 'compare-best' : ''}">${c2.seats} ${t('ركاب','passengers')}</td></tr>
          <tr><th>${t('سعة الحقائب','Luggage')}</th><td class="${c1.luggage > c2.luggage ? 'compare-best' : ''}">${c1.luggage} ${t('حقائب','bags')}</td><td class="${c2.luggage > c1.luggage ? 'compare-best' : ''}">${c2.luggage} ${t('حقائب','bags')}</td></tr>
          <tr><th>${t('الخدمة','Service')}</th><td>${t('شامل السائق','Driver included')}</td><td>${t('شامل السائق','Driver included')}</td></tr>
          <tr>
            <th>${t('الاختيار','Book')}</th>
            <td><button type="button" class="car-book-btn" data-cmp-book="${c1.name}">${t('احجز','Book')} ${tr(c1.name)}</button></td>
            <td><button type="button" class="car-book-btn" data-cmp-book="${c2.name}">${t('احجز','Book')} ${tr(c2.name)}</button></td>
          </tr>
        </table>
      `;
      window.EEUI?.openModal('compareModal');
    });

    cmpBody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cmp-book]');
      if (!btn) return;
      window.EEUI?.closeModal('compareModal');
      window.EETrip.go({ service: 'car', car: btn.dataset.cmpBook });
    });
  }

  // Smart Car Advisor (Pills)
  const advToggle = document.getElementById('advisorToggle');
  const advPanel = document.getElementById('advisorPanel');
  const advSeatsPills = document.getElementById('advSeatsPills');
  const advStylePills = document.getElementById('advStylePills');
  const advRes = document.getElementById('advisorResults');
  let advSeats = 1;
  let advStyle = 'any';

  if (advToggle && advPanel) {
    advToggle.addEventListener('click', () => advPanel.classList.toggle('open'));
  }

  function runAdvisor() {
    if (!advRes) return;
    const matches = fleetData.cars
      .filter((c) => c.seats >= advSeats && (advStyle === 'any' || c.category === advStyle))
      .slice(0, 3);

    if (!matches.length) {
      advRes.textContent = tr('لا توجد مطابقة تامة — جرّب اختيار فئة مختلفة.');
      return;
    }

    advRes.innerHTML = `<strong>${tr('الترشيح الأفضل لك:')}</strong>` +
      matches.map((c) => `
        <button type="button" class="advisor-chip" data-pick="${c.name}">
          <span>${tr(c.name)}</span>
        </button>
      `).join('');
  }

  if (advSeatsPills) {
    advSeatsPills.addEventListener('click', (e) => {
      const btn = e.target.closest('.pill-choice');
      if (!btn) return;
      advSeats = Number(btn.dataset.seats);
      advSeatsPills.querySelectorAll('.pill-choice').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      runAdvisor();
    });
  }

  if (advStylePills) {
    advStylePills.addEventListener('click', (e) => {
      const btn = e.target.closest('.pill-choice');
      if (!btn) return;
      advStyle = btn.dataset.style;
      advStylePills.querySelectorAll('.pill-choice').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      runAdvisor();
    });
  }

  if (advRes) {
    advRes.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-pick]');
      if (chip) window.EETrip.go({ service: 'car', car: chip.dataset.pick });
    });
  }

  document.addEventListener('ee:lang-change', () => {
    renderCars();
    updateCompareBar();
    runAdvisor();
    window.EEI18N.applyPageLanguage();
  });
  runAdvisor();
  renderCars();
})();
