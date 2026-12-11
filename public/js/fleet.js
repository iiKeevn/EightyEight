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
  const hoverTimers = new Map();
  const lastRandomSrc = new Map();
  const preloadedImgs = new Set();
  let showcaseCleanup = null;

  function clearHoverTimers() {
    hoverTimers.forEach((id) => clearInterval(id));
    hoverTimers.clear();
  }

  function preloadSrc(src) {
    if (!src || preloadedImgs.has(src)) return;
    const im = new Image();
    im.onload = () => preloadedImgs.add(src);
    im.src = src;
  }

  function escHtml(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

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
    clearHoverTimers();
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
      const gal = Array.isArray(car.gallery) && car.gallery.length ? car.gallery : [{ key: 'exterior', label: 'المظهر الخارجي', src: car.image }];
      const hasMulti = gal.length > 1;
      return `
        <article class="car-card" data-id="${car.id}">
          <div class="car-media" data-showcase="${car.id}" style="cursor:pointer;">
            <img class="car-img-base" src="${car.image}" alt="${tr(car.name)}" loading="lazy" decoding="async">
            ${hasMulti ? '<img class="car-img-hover" alt="" aria-hidden="true" decoding="async">' : ''}
            <span class="car-badge">${tr(car.badge || car.categoryLabel)}</span>
            ${hasMulti ? `<span class="car-gallery-count"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"></rect><circle cx="8.5" cy="10.5" r="1.5"></circle><polyline points="21 15 16 10 5 19"></polyline></svg>${gal.length} ${t('صور', 'photos')}</span>` : ''}
            ${hasMulti ? '<span class="car-hover-caption"></span>' : ''}
            <span class="car-quick-cue">${t('عرض فاخر ↗', 'Showcase ↗')}</span>
          </div>
          <div class="car-body">
            <span class="car-cat">${tr(car.categoryLabel)} · ${car.year}</span>
            <h3 class="car-title" data-showcase="${car.id}" style="cursor:pointer;">${tr(car.name)}</h3>
              <div class="car-specs">
              <span><svg class="ico ico-gold" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg>${car.seats} ${t('ركاب','passengers')}</span>
              <span><svg class="ico ico-gold" viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="14" rx="2"></rect><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"></path></svg>${car.luggage} ${t('حقائب','bags')}</span>
              <span><svg class="ico ico-gold" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><polyline points="9 12 11 14 15 10"></polyline></svg>بالسائق</span>
            </div>
            <p class="car-desc">${tr(car.description)}</p>
            <div class="car-actions">
              <button type="button" class="car-book-btn" data-book="${car.name}">احجز الآن</button>
              <button type="button" class="car-cmp-btn" data-showcase="${car.id}">${t('التفاصيل', 'Details')}</button>
              <button type="button" class="car-cmp-btn ${isCmp ? 'selected' : ''}" data-cmp="${car.id}">
                ${isCmp ? '<svg class="ico" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>بالمقارنة' : 'مقارنة'}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('.car-card').forEach((card) => {
      const car = fleetData.cars.find((c) => c.id === card.dataset.id);
      const alts = (car?.gallery || []).slice(1);
      if (!alts.length) return;

      const hoverImg = card.querySelector('.car-img-hover');
      const captionEl = card.querySelector('.car-hover-caption');
      if (!hoverImg || !captionEl) return;

      const pickRandomAlt = () => {
        if (alts.length === 1) return alts[0];
        const prev = lastRandomSrc.get(car.id);
        const pool = alts.filter((a) => a.src !== prev);
        const source = pool.length ? pool : alts;
        return source[Math.floor(Math.random() * source.length)];
      };

      const showRandomAngle = () => {
        const chosen = pickRandomAlt();
        lastRandomSrc.set(car.id, chosen.src);
        captionEl.textContent = tr(chosen.label);
        if (hoverImg.getAttribute('src') === chosen.src && hoverImg.complete && hoverImg.naturalWidth > 0) {
          card.classList.add('is-hover-preview');
          return;
        }
        hoverImg.onload = () => {
          preloadedImgs.add(chosen.src);
          if (card.matches(':hover')) card.classList.add('is-hover-preview');
        };
        hoverImg.src = chosen.src;
        if (preloadedImgs.has(chosen.src) && hoverImg.complete && hoverImg.naturalWidth > 0) {
          card.classList.add('is-hover-preview');
        }
      };

      card.addEventListener('mouseenter', () => {
        alts.forEach((a) => preloadSrc(a.src));
        showRandomAngle();
        clearInterval(hoverTimers.get(car.id));
        const iv = setInterval(() => {
          if (!card.isConnected || !card.matches(':hover')) {
            clearInterval(iv);
            hoverTimers.delete(car.id);
            return;
          }
          showRandomAngle();
        }, 2500);
        hoverTimers.set(car.id, iv);
      });

      card.addEventListener('mouseleave', () => {
        clearInterval(hoverTimers.get(car.id));
        hoverTimers.delete(car.id);
        card.classList.remove('is-hover-preview');
      });
    });

    window.EEI18N.applyPageLanguage();
  }

  function openCarShowcase(car) {
    const modalEl = document.getElementById('carShowcaseModal');
    const titleEl = document.getElementById('carShowcaseTitle');
    const badgeEl = document.getElementById('carShowcaseBadge');
    const shareBtn = document.getElementById('csShareBtn');
    const bodyEl = document.getElementById('carShowcaseBody');
    const lightboxEl = document.getElementById('csLightbox');
    const lightboxImg = document.getElementById('csLightboxImg');
    const lightboxCap = document.getElementById('csLightboxCap');
    const lightboxClose = document.getElementById('csLightboxClose');
    if (!modalEl || !titleEl || !bodyEl || !car) return;
    window.eeTrack?.('ViewContent', { contents: [{ content_id: String(car.id || ''), content_type: 'product', content_name: String(car.name || '') }], currency: 'USD' });

    if (typeof showcaseCleanup === 'function') {
      showcaseCleanup();
      showcaseCleanup = null;
    }

    titleEl.textContent = `${tr(car.name)} · ${car.year}`;
    if (badgeEl) {
      badgeEl.textContent = tr(car.badge || car.categoryLabel);
      badgeEl.hidden = false;
    }

    const gallery = Array.isArray(car.gallery) && car.gallery.length
      ? car.gallery
      : [{ key: 'exterior', label: 'المظهر الخارجي', src: car.image }];
    gallery.forEach((g) => preloadSrc(g.src));

    let activeIdx = 0;
    let selectedMode = 'airport';

    const MODE_INFO = {
      airport: {
        label: t('استقبال المطار VIP', 'VIP Airport'),
        service: 'airport',
        note: car.modeNotes?.airport || t(
          'استقبال خاص داخل الصالة بلوحة الاسم الفاخرة، متابعة حية لموعد وصول الطائرة في مطار القاهرة، ومساعدة كاملة بالحقائب.',
          'Meet & greet inside Cairo Airport terminal with welcome board, live flight tracking, and full luggage care.'
        )
      },
      daily: {
        label: t('إيجار يومي بالسائق', 'Daily Chauffeur'),
        service: 'car',
        note: car.modeNotes?.daily || t(
          'سيارة وسائق خاص متفرغ طوال اليوم داخل القاهرة الكبرى للتنقلات الرسمية، اجتماعات العمل، والجولات الخاصة.',
          'Dedicated luxury vehicle and uniformed chauffeur all day across Greater Cairo for business or family schedule.'
        )
      },
      intercity: {
        label: t('رحلات المحافظات', 'Intercity Travel'),
        service: 'car',
        note: car.modeNotes?.governorates || t(
          'تجهيز كامل للسفر خارج القاهرة إلى الإسكندرية، الساحل الشمالي، العين السخنة، شرم الشيخ، والمدن السياحية.',
          'Full intercity comfort preparation for trips to Alexandria, North Coast, Ain Sokhna, Sharm El-Sheikh, and beyond.'
        )
      }
    };

    const specsList = [
      {
        label: t('الفئة', 'Class'),
        value: tr(car.categoryLabel),
        svg: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>'
      },
      {
        label: t('الموديل', 'Model Year'),
        value: car.year,
        svg: '<rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>'
      },
      {
        label: t('الركاب', 'Passengers'),
        value: `${car.seats} ${t('ركاب', 'Seats')}`,
        svg: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle>'
      },
      {
        label: t('الحقائب', 'Luggage'),
        value: `${car.luggage} ${t('حقائب', 'Bags')}`,
        svg: '<rect x="4" y="7" width="16" height="14" rx="2"></rect><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"></path>'
      },
      {
        label: t('القيادة', 'Driver'),
        value: t('سائق خاص VIP', 'VIP Chauffeur'),
        svg: '<circle cx="12" cy="12" r="9"></circle><polyline points="9 12 11 14 15 10"></polyline>'
      },
      {
        label: t('التشغيل', 'Service'),
        value: t('فوري 24/7', '24/7 Dispatch'),
        svg: '<circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 14"></polyline>'
      }
    ];

    if (car.rentalMode === 'self_drive_allowed' || car.rentalMode === 'rental_special') {
      specsList.push({
        label: t('آلية الاستئجار', 'Rental Mode'),
        value: car.rentalMode === 'rental_special'
          ? t('تأجير بآلية خاصة', 'Special Rental')
          : t('متاح بدون سائق', 'Self-Drive Ready'),
        svg: '<rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M7 12h10"></path>'
      });
      if (car.selfDriveRateUsd) {
        specsList.push({
          label: t('سعر بدون سائق', 'Self-Drive Rate'),
          value: `$${car.selfDriveRateUsd} / ${t('يوم', 'day')}`,
          svg: '<circle cx="12" cy="12" r="9"></circle><path d="M12 6v12"></path>'
        });
      }
      if (car.depositUsd) {
        specsList.push({
          label: t('مبلغ التأمين', 'Security Deposit'),
          value: `$${car.depositUsd}`,
          svg: '<path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6z"></path>'
        });
      }
      if (car.dailyKmLimit) {
        specsList.push({
          label: t('الحد اليومي', 'Daily Limit'),
          value: `${car.dailyKmLimit} ${t('كم', 'km')}${car.minDays > 1 ? ` · ${t('أدنى', 'Min')} ${car.minDays}د` : ''}`,
          svg: '<circle cx="12" cy="12" r="9"></circle><path d="M12 12l4-4"></path>'
        });
      }
    }

    const baseAmenities = Array.isArray(car.perks) && car.perks.length ? car.perks : [
      t('سائق محترف بزي رسمي وخبرة 24/7 في جميع مناطق القاهرة', '24/7 uniformed chauffeur with Cairo VIP route expertise'),
      t('تكييف مركزي بارد ومقاعد جلدية مجهزة للرحلات الطويلة', 'Dual-zone cooling and luxury leather seating comfort'),
      t('إنترنت Wi-Fi ومياه باردة وشواحن سريعة داخل المقصورة', 'Complimentary cabin Wi-Fi, chilled water & fast charging'),
      t('تتبع مباشر لموعد الطائرة وتعديل فوري حسب توقيت الوصول', 'Live flight arrival tracking with automatic schedule sync')
    ];
    const amenities = (car.rentalMode === 'self_drive_allowed' || car.rentalMode === 'rental_special') && car.rentalTerms
      ? [`${t('شروط الاستئجار الخاص', 'Rental Terms')}: ${car.rentalTerms}`, ...baseAmenities]
      : baseAmenities;

    const isInCmp = compareList.includes(car.id);
    const hasMulti = gallery.length > 1;

    bodyEl.innerHTML = `
      <div class="cs-layout">
        <div class="cs-stage-col">
          <div class="cs-stage" id="csStage">
            <img id="csStageImg" class="cs-stage-img" src="${escHtml(gallery[0].src)}" alt="${escHtml(tr(car.name))}">
            <div class="cs-stage-shade"></div>
            <div class="cs-hud-top">
              <span class="cs-angle-pill"><i aria-hidden="true"></i><span id="csAngleLabel">${escHtml(tr(gallery[0].label))}</span></span>
              <span class="cs-counter-pill" id="csCounter">1 / ${gallery.length}</span>
            </div>
            ${hasMulti ? `
              <button type="button" class="cs-nav-btn is-prev" id="csPrevBtn" aria-label="الصورة السابقة">
                <svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </button>
              <button type="button" class="cs-nav-btn is-next" id="csNextBtn" aria-label="الصورة التالية">
                <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"></polyline></svg>
              </button>
            ` : ''}
            <div class="cs-hud-bottom">
              <div class="cs-hud-tools">
                <button type="button" class="cs-tool-btn" id="csZoomBtn">
                  <svg viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
                  <span>${t('تكبير', 'Zoom')}</span>
                </button>
              </div>
              <span style="font-size:11.5px;color:rgba(248,249,251,.75);font-weight:600;">EIGHTY EIGHT STUDIO</span>
            </div>
          </div>

          <div class="cs-filmstrip" id="csFilmstrip">
            ${gallery.map((g, idx) => `
              <button type="button" class="cs-thumb ${idx === 0 ? 'active' : ''}" data-cs-idx="${idx}">
                <img src="${escHtml(g.src)}" alt="${escHtml(tr(g.label))}" loading="lazy" decoding="async">
                <span>${escHtml(tr(g.label))}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="cs-dossier">
          <div class="cs-status-strip">
            <span class="cs-avail"><i aria-hidden="true"></i>${t('متاحة الآن للحجز الفوري في القاهرة', 'Available now in Cairo')}</span>
            <span class="cs-price-tag">${car.dailyRateUsd ? `$${car.dailyRateUsd} / ${t('يوم', 'day')}` : t('تسعير مخصص VIP', 'VIP Custom Quote')}</span>
          </div>

          <p class="cs-desc">${escHtml(tr(car.description))}</p>

          <div class="cs-spec-grid">
            ${specsList.map((s) => `
              <div class="cs-spec-box">
                <div class="cs-spec-top">
                  <span class="cs-spec-lbl">${s.label}</span>
                  <span class="cs-spec-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${s.svg}</svg></span>
                </div>
                <strong class="cs-spec-val">${escHtml(s.value)}</strong>
              </div>
            `).join('')}
          </div>

          <div class="cs-modes-box">
            <span class="cs-modes-label">${t('اختر طبيعة رحلتك لمعاينة التجهيز المناسب:', 'Select Trip Mode:')}</span>
            <div class="cs-modes-row" id="csModesRow">
              ${Object.entries(MODE_INFO).map(([key, info]) => `
                <button type="button" class="cs-mode-btn ${key === selectedMode ? 'active' : ''}" data-cs-mode="${key}">${info.label}</button>
              `).join('')}
            </div>
            <p class="cs-mode-note" id="csModeNote">${escHtml(MODE_INFO[selectedMode].note)}</p>
          </div>

          <div class="car-showcase-perks">
            <strong style="display:block;color:var(--ice);font-size:13px;margin-bottom:8px;">${t('التجهيزات المشمولة مع السيارة:', 'Included VIP Chauffeur Standards:')}</strong>
            <ul>
              ${amenities.map((a) => `<li><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg><span>${escHtml(a)}</span></li>`).join('')}
            </ul>
          </div>

          <div class="cs-actions">
            <button type="button" class="btn btn-primary" id="csBookBtn">${t('احجز هذه السيارة الآن', 'Book This Vehicle')}</button>
            <button type="button" class="cs-sec-btn ${isInCmp ? 'active' : ''}" id="csCmpBtn">${isInCmp ? t('بالمقارنة ✓', 'Compared ✓') : t('مقارنة', 'Compare')}</button>
            <a href="/advisor?q=${encodeURIComponent(`أخبرني أكثر عن سيارة ${car.name} لرحلتي في القاهرة`)}" class="cs-sec-btn">${t('المستشار الذكي', 'AI Advisor')}</a>
          </div>
        </div>
      </div>
    `;

    const stageImg = document.getElementById('csStageImg');
    const angleLabelEl = document.getElementById('csAngleLabel');
    const counterEl = document.getElementById('csCounter');
    const filmstripEl = document.getElementById('csFilmstrip');

    function goToSlide(nextIndex) {
      activeIdx = (nextIndex + gallery.length) % gallery.length;
      const g = gallery[activeIdx];
      stageImg.classList.remove('is-switching');
      void stageImg.offsetWidth;
      stageImg.src = g.src;
      stageImg.alt = `${tr(car.name)} - ${tr(g.label)}`;
      stageImg.classList.add('is-switching');
      if (angleLabelEl) angleLabelEl.textContent = tr(g.label);
      if (counterEl) counterEl.textContent = `${activeIdx + 1} / ${gallery.length}`;
      filmstripEl?.querySelectorAll('.cs-thumb').forEach((btn, idx) => {
        btn.classList.toggle('active', idx === activeIdx);
      });
      if (lightboxEl?.classList.contains('open') && lightboxImg) {
        lightboxImg.src = g.src;
        if (lightboxCap) lightboxCap.textContent = `${tr(car.name)} — ${tr(g.label)}`;
      }
    }

    filmstripEl?.addEventListener('click', (ev) => {
      const tb = ev.target.closest('[data-cs-idx]');
      if (!tb) return;
      goToSlide(Number(tb.dataset.csIdx));
    });

    document.getElementById('csPrevBtn')?.addEventListener('click', () => {
      goToSlide(activeIdx - 1);
    });
    document.getElementById('csNextBtn')?.addEventListener('click', () => {
      goToSlide(activeIdx + 1);
    });

    const openLightbox = () => {
      if (!lightboxEl || !lightboxImg) return;
      const g = gallery[activeIdx];
      lightboxImg.src = g.src;
      lightboxImg.alt = `${tr(car.name)} - ${tr(g.label)}`;
      if (lightboxCap) lightboxCap.textContent = `${tr(car.name)} — ${tr(g.label)}`;
      lightboxEl.classList.add('open');
      lightboxEl.setAttribute('aria-hidden', 'false');
    };
    const closeLightbox = () => {
      if (!lightboxEl) return;
      lightboxEl.classList.remove('open');
      lightboxEl.setAttribute('aria-hidden', 'true');
    };

    document.getElementById('csZoomBtn')?.addEventListener('click', openLightbox);
    stageImg?.addEventListener('click', openLightbox);
    if (lightboxClose) lightboxClose.onclick = closeLightbox;
    if (lightboxEl) lightboxEl.onclick = (e) => { if (e.target === lightboxEl) closeLightbox(); };

    bodyEl.querySelector('#csModesRow')?.addEventListener('click', (ev) => {
      const mb = ev.target.closest('[data-cs-mode]');
      if (!mb) return;
      selectedMode = mb.dataset.csMode;
      bodyEl.querySelectorAll('.cs-mode-btn').forEach((x) => x.classList.toggle('active', x === mb));
      const noteEl = document.getElementById('csModeNote');
      if (noteEl && MODE_INFO[selectedMode]) noteEl.textContent = MODE_INFO[selectedMode].note;
    });

    document.getElementById('csBookBtn')?.addEventListener('click', () => {
      closeLightbox();
      window.EEUI?.closeModal('carShowcaseModal');
      window.EETrip.go({ service: MODE_INFO[selectedMode]?.service || 'car', car: car.name });
    });

    const cmpBtn = document.getElementById('csCmpBtn');
    cmpBtn?.addEventListener('click', () => {
      if (compareList.includes(car.id)) {
        compareList = compareList.filter((item) => item !== car.id);
      } else {
        if (compareList.length >= 2) compareList.shift();
        compareList.push(car.id);
      }
      const activeNow = compareList.includes(car.id);
      cmpBtn.classList.toggle('active', activeNow);
      cmpBtn.textContent = activeNow ? t('بالمقارنة ✓', 'Compared ✓') : t('مقارنة', 'Compare');
      updateCompareBar();
      renderCars();
    });

    if (shareBtn) {
      shareBtn.onclick = async () => {
        const shareUrl = `${window.location.origin}/fleet?car=${encodeURIComponent(car.id)}`;
        try {
          await navigator.clipboard.writeText(shareUrl);
          window.EEUI?.showToast?.('تم نسخ رابط السيارة للحافظة');
        } catch {
          window.EEUI?.showToast?.(shareUrl);
        }
      };
    }

    const onKey = (ev) => {
      if (!modalEl.classList.contains('open')) return;
      if (ev.key === 'Escape' && lightboxEl?.classList.contains('open')) {
        ev.stopPropagation();
        closeLightbox();
        return;
      }
      if (ev.key === 'ArrowLeft') { goToSlide(activeIdx + 1); }
      if (ev.key === 'ArrowRight') { goToSlide(activeIdx - 1); }
    };
    document.addEventListener('keydown', onKey);

    const obs = new MutationObserver(() => {
      if (!modalEl.classList.contains('open')) {
        showcaseCleanup?.();
      }
    });
    obs.observe(modalEl, { attributes: true, attributeFilter: ['class'] });

    showcaseCleanup = () => {
      closeLightbox();
      document.removeEventListener('keydown', onKey);
      obs.disconnect();
    };

    window.EEUI?.openModal('carShowcaseModal');
  }

  grid.addEventListener('click', (e) => {
    const showTrigger = e.target.closest('[data-showcase]');
    if (showTrigger && !e.target.closest('[data-book]') && !e.target.closest('[data-cmp]')) {
      const car = fleetData.cars.find((c) => c.id === showTrigger.dataset.showcase);
      if (car) openCarShowcase(car);
      return;
    }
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

  const deepCarId = new URLSearchParams(window.location.search).get('car');
  if (deepCarId) {
    const deepCar = fleetData.cars.find((c) => c.id === deepCarId);
    if (deepCar) openCarShowcase(deepCar);
  }
})();
