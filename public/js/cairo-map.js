(async function initCairoMap() {
  const stopsListEl = document.getElementById('stopsList');
  const stopsCountEl = document.getElementById('stopsCount');
  const addStopSelect = document.getElementById('addStopSelect');
  const addStopBtn = document.getElementById('addStopBtn');
  const optimizeBtn = document.getElementById('optimizeRouteBtn');
  const smartOrderBtn = document.getElementById('smartOrderBtn');
  const carEl = document.getElementById('mapCarSelect');
  const quickWrap = document.getElementById('quickRoutesWrap');
  const fullDayWrap = document.getElementById('fullDayProgramsWrap');
  const stayHotelSelect = document.getElementById('stayHotelSelect');
  const nearbyWrap = document.getElementById('nearbyPlacesWrap');
  const timePillsWrap = document.getElementById('timeOfDayPills');
  const stopsStatEl = document.getElementById('routeStopsStat');
  const distEl = document.getElementById('routeDist');
  const timeEl = document.getElementById('routeTime');
  const costEl = document.getElementById('routeCost');
  const legsLegendEl = document.getElementById('routeLegsLegend');
  const trafficTipEl = document.getElementById('routeTrafficTip');
  const noteEl = document.getElementById('routeNote');
  const waBtn = document.getElementById('mapWaBtn');
  const bookingBtn = document.getElementById('mapToBookingBtn');
  const shareBtn = document.getElementById('shareRouteBtn');
  if (!stopsListEl || typeof L === 'undefined') return;

  const tr = value => window.EEI18N.t(value);
  const t = window.EETrip.text;
  let locData = { center: [30.048, 31.26], points: [], quickRoutes: [] };
  let fleetCars = [];
  let osmDistricts = [];
  let stops = ['cairo-airport-t3', 'zamalek'];
  let activeFilter = 'all';
  let activeTimeOfDay = 'morning';
  let lastEstKm = 23;
  let lastBaseMin = 20;

  try {
    const [locRes, fleetRes, distRes] = await Promise.all([
      fetch('/api/locations'),
      fetch('/api/fleet'),
      fetch('/api/cairo-districts').catch(() => ({ ok: false }))
    ]);
    locData = await locRes.json();
    const fleetJson = await fleetRes.json();
    fleetCars = fleetJson.cars || [];
    if (distRes && distRes.ok) {
      const distJson = await distRes.json();
      osmDistricts = Array.isArray(distJson.districts) ? distJson.districts : [];
    }
  } catch (err) {
    if (noteEl) noteEl.textContent = 'تعذر تحميل بيانات المواقع.';
    return;
  }

  // Populate Add Stop & Car Selects
  locData.points.forEach((pt) => {
    const opt = new Option(`${tr(pt.name)} (${tr(pt.zone)})`, pt.id);
    addStopSelect.add(opt);
  });
  addStopSelect.value = 'grand-egyptian-museum';

  if (carEl && fleetCars.length) {
    fleetCars.forEach((car) => {
      carEl.add(new Option(`${tr(car.name)} — ${tr(car.categoryLabel)}`, car.name));
    });
  }

  window.EEUI?.enhanceSelect(addStopSelect, { searchable: true, searchPlaceholder: 'ابحث عن معلم أو منطقة...' });
  window.EEUI?.enhanceSelect(carEl, { searchable: true, searchPlaceholder: 'اختر سيارة...' });

  // Restore shared route from URL params (?stops=...&car=...&tod=...)
  const urlParams = new URLSearchParams(window.location.search);
  const sharedStopsParam = urlParams.get('stops');
  if (sharedStopsParam) {
    const validShared = sharedStopsParam
      .split(',')
      .map((s) => s.trim())
      .filter((id) => locData.points.some((p) => p.id === id));
    if (validShared.length >= 2) stops = validShared;
  }
  const sharedCar = urlParams.get('car');
  if (sharedCar && carEl && Array.from(carEl.options).some((o) => o.value === sharedCar)) {
    carEl.value = sharedCar;
    window.EEUI?.refreshSelect(carEl);
  }
  const sharedTod = urlParams.get('tod');
  if (sharedTod && ['morning', 'rush', 'evening'].includes(sharedTod)) {
    activeTimeOfDay = sharedTod;
    timePillsWrap?.querySelectorAll('.time-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tod === sharedTod);
    });
  }

  // Quick Routes (2-Column Grid — top 3 routes + sightseeing tour)
  if (quickWrap && locData.quickRoutes) {
    quickWrap.innerHTML = locData.quickRoutes.slice(0, 3).map((r) => `
      <button type="button" class="quick-route-chip" data-from="${r.from}" data-to="${r.to}">${tr(r.label)}</button>
    `).join('') + `<button type="button" class="quick-route-chip" data-tour="cairo-day">${t('جولة سياحية (3 معالم)','Sightseeing tour')}</button>`;

    quickWrap.addEventListener('click', (e) => {
      const chip = e.target.closest('.quick-route-chip');
      if (!chip) return;
      quickWrap.querySelectorAll('.quick-route-chip').forEach((b) => b.classList.remove('active'));
      chip.classList.add('active');
      if (chip.dataset.tour === 'cairo-day') {
        stops = ['zamalek', 'egyptian-museum-tahrir', 'saladin-citadel', 'khan-el-khalili', 'grand-egyptian-museum'];
      } else {
        stops = [chip.dataset.from, chip.dataset.to];
      }
      renderAll();
    });
  }

  // Full-Day Curated Programs
  const FULL_DAY_PROGRAMS = [
    {
      titleAr: 'يوم كامل: غرب القاهرة والتاريخ',
      titleEn: 'Full Day: West Cairo & Pyramids',
      descAr: 'المتحف الكبير ← الأهرامات ← مطعم خوفو ← أركان بلازا',
      hours: '8–10 ساعات',
      stops: ['grand-egyptian-museum', 'giza-pyramids', 'khufus-pyramids', 'arkan-plaza']
    },
    {
      titleAr: 'يوم كامل: القاهرة الإسلامية والنيل',
      titleEn: 'Full Day: Historic Cairo & Nile',
      descAr: 'القلعة ← حديقة الأزهر ← خان الخليلي ← كروز النيل',
      hours: '7–9 ساعات',
      stops: ['saladin-citadel', 'al-azhar-park', 'khan-el-khalili', 'nile-cruise']
    },
    {
      titleAr: 'يوم كامل: شرق القاهرة والتجمع',
      titleEn: 'Full Day: New Cairo & Shopping',
      descAr: 'قصر البارون ← سيتي ستارز ← كايرو فيستيفال ← 5A Waterway',
      hours: '8 ساعات',
      stops: ['baron-palace', 'city-stars', 'cfc-mall', 'waterway-5a']
    }
  ];

  if (fullDayWrap) {
    const isAr = (window.EEI18N?.getLang() || 'ar') === 'ar';
    fullDayWrap.innerHTML = FULL_DAY_PROGRAMS.map((p, idx) => `
      <button type="button" class="fullday-btn" data-program-idx="${idx}">
        <div>
          <strong>${isAr ? p.titleAr : p.titleEn}</strong>
          <small>${p.descAr}</small>
        </div>
        <span>${p.hours}</span>
      </button>
    `).join('');
    fullDayWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-program-idx]');
      if (!btn) return;
      const prog = FULL_DAY_PROGRAMS[Number(btn.dataset.programIdx)];
      if (!prog) return;
      stops = prog.stops.filter((id) => locData.points.some((p) => p.id === id));
      renderAll();
      window.EEUI?.showToast(`تم تحميل برنامج: ${prog.titleAr}`);
    });
  }

  // "Where Am I Staying?" Hotel & Nearby Finder
  const CAIRO_HOTELS = [
    { id: '', name: 'اختر فندقك أو منطقة إقامتك...', anchor: null },
    { id: 'fs-nile', name: 'فورسيزونز نايل بلازا — جاردن سيتي', lat: 30.0365, lng: 31.2292, anchor: 'downtown' },
    { id: 'st-regis', name: 'سانت ريجيس القاهرة — كورنيش النيل', lat: 30.0608, lng: 31.2286, anchor: 'ahl-misr-walkway' },
    { id: 'kempinski', name: 'كمبينسكي النيل — جاردن سيتي', lat: 30.0378, lng: 31.2305, anchor: 'osmanly-kempinski' },
    { id: 'marriott-zamalek', name: 'ماريوت الزمالك — الجزيرة', lat: 30.0568, lng: 31.2248, anchor: 'zamalek' },
    { id: 'ritz-tahrir', name: 'النيل ريتز كارلتون — التحرير', lat: 30.0457, lng: 31.2323, anchor: 'egyptian-museum-tahrir' },
    { id: 'fairmont', name: 'فيرمونت نايل سيتي — رملة بولاق', lat: 30.0715, lng: 31.2275, anchor: 'ahl-misr-walkway' },
    { id: 'dusit-newcairo', name: 'دوسيت ثاني — التجمع الخامس', lat: 30.0252, lng: 31.4905, anchor: 'new-cairo' },
    { id: 'crowne-arkan', name: 'كراون بلازا ويست — أركان زايد', lat: 30.0235, lng: 31.0125, anchor: 'arkan-plaza' },
    { id: 'mena-house', name: 'ماريوت مينا هاوس — الأهرامات', lat: 29.9854, lng: 31.1329, anchor: 'giza-pyramids' }
  ];

  function renderNearbyFromHotel(hotel) {
    if (!nearbyWrap) return;
    if (!hotel || !hotel.lat) {
      nearbyWrap.innerHTML = '';
      return;
    }
    const candidates = locData.points
      .filter((pt) => pt.id !== hotel.anchor && ['dining', 'mall', 'landmark'].includes(pt.type))
      .map((pt) => ({ pt, km: Math.max(0.5, haversineKm(hotel.lat, hotel.lng, pt.lat, pt.lng) * 1.2) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 3);

    nearbyWrap.innerHTML = candidates.map(({ pt, km }) => `
      <div class="nearby-row">
        <div>
          <strong>${tr(pt.name)}</strong>
          <small>${tr(pt.zone)} · يبعد ~${km.toFixed(1)} كم</small>
        </div>
        <button type="button" class="nearby-add-btn" data-nearby-add="${pt.id}">+ أضف</button>
      </div>
    `).join('');
  }

  if (stayHotelSelect) {
    CAIRO_HOTELS.forEach((h) => stayHotelSelect.add(new Option(h.name, h.id)));
    window.EEUI?.enhanceSelect(stayHotelSelect, { searchable: true, searchPlaceholder: 'ابحث عن فندقك...' });
    stayHotelSelect.addEventListener('change', () => {
      const hotel = CAIRO_HOTELS.find((h) => h.id === stayHotelSelect.value);
      renderNearbyFromHotel(hotel);
      if (hotel?.anchor) {
        stops = [hotel.anchor, ...stops.filter((s) => s !== hotel.anchor).slice(0, 3)];
        if (stops.length < 2) stops.push('zamalek');
        renderAll();
      }
    });
  }

  if (nearbyWrap) {
    nearbyWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-nearby-add]');
      if (!btn) return;
      const id = btn.dataset.nearbyAdd;
      if (stops[stops.length - 1] !== id) {
        stops.push(id);
        addedStopId = id;
        renderAll();
        window.EEUI?.showToast('تمت إضافة الوجهة القريبة إلى مسارك');
      }
    });
  }

  // Initialize Leaflet Map (Locked to Greater Cairo Bounds + Ultra-Smooth Zoom & Inertial Panning)
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const mapElement = document.getElementById('cairoMap');
  const cairoBounds = L.latLngBounds([29.72, 30.82], [30.35, 31.82]);
  const map = L.map(mapElement, {
    trackResize: false,
    minZoom: 10,
    maxZoom: 18,
    maxBounds: cairoBounds,
    maxBoundsViscosity: 1.0,
    scrollWheelZoom: true,
    wheelDebounceTime: 15,
    wheelPxPerZoomLevel: 70,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    zoomAnimation: !motionPreference.matches,
    fadeAnimation: !motionPreference.matches,
    markerZoomAnimation: !motionPreference.matches,
    inertia: true,
    inertiaDeceleration: 1700,
    inertiaMaxSpeed: 1600,
    easeLinearity: 0.12,
    dragging: true,
    touchZoom: true,
    doubleClickZoom: true,
    boxZoom: true,
    tap: true
  }).setView(locData.center || [30.048, 31.26], 11);
  new ResizeObserver(() => map.invalidateSize({ pan: false, debounceMoveend: true })).observe(mapElement);
  window.EEBasemap?.(map);

  const markersLayer = L.layerGroup().addTo(map);
  const zonesLayer = L.layerGroup().addTo(map);
  const routeGroup = L.layerGroup().addTo(map);
  let showZones = false;
  let lastDistText = '';
  let addedStopId = null;

  const LEG_COLORS = ['#eebc45', '#38bdf8', '#4ade80', '#c084fc', '#fb7185', '#f97316'];
  const CAIRO_DISTRICTS = [
    {
      id: 'zamalek',
      nameAr: 'الزمالك (جزيرة النيل)',
      nameEn: 'Zamalek (Nile Island)',
      etaAr: 'وصول السائق: 8 – 12 دقيقة',
      etaEn: 'Pickup ETA: 8 – 12 min',
      highlightsAr: 'برج القاهرة، فنادق النيل، كوفا كوفي، زوبا، وممشى أهل مصر',
      highlightsEn: 'Cairo Tower, Nile Hotels, COVA, Zooba & Ahl Misr',
      color: '#eebc45',
      coords: [
        [30.0762, 31.2195], [30.0738, 31.2248], [30.0675, 31.2265], [30.0602, 31.2254],
        [30.0525, 31.2268], [30.0445, 31.2275], [30.0398, 31.2238], [30.0425, 31.2196],
        [30.0508, 31.2175], [30.0604, 31.2165], [30.0702, 31.2162]
      ]
    },
    {
      id: 'mohandessin',
      nameAr: 'العجوزة والمهندسين والدقي',
      nameEn: 'Agouza, Mohandessin & Dokki',
      etaAr: 'منطقة المقر الرئيسي — تغطية فورية (5 دقائق)',
      etaEn: 'HQ Zone — Instant pickup (5 min)',
      highlightsAr: 'مقر EIGHTY EIGHT، شارع جامعة الدول، وكورنيش العجوزة',
      highlightsEn: 'EIGHTY EIGHT HQ, Gameat El Dowal & Agouza Corniche',
      color: '#eebc45',
      coords: [
        [30.0725, 31.2010], [30.0710, 31.2145], [30.0615, 31.2148], [30.0520, 31.2155],
        [30.0420, 31.2170], [30.0320, 31.2140], [30.0315, 31.1965], [30.0385, 31.1875],
        [30.0510, 31.1840], [30.0630, 31.1875]
      ]
    },
    {
      id: 'downtown',
      nameAr: 'وسط البلد وجاردن سيتي',
      nameEn: 'Downtown Cairo & Garden City',
      etaAr: 'وصول السائق: 10 – 15 دقيقة',
      etaEn: 'Pickup ETA: 10 – 15 min',
      highlightsAr: 'ميدان التحرير، المتحف المصري، جروبي، العبد، وكشري أبو طارق',
      highlightsEn: 'Tahrir Square, Egyptian Museum, Groppi & El Abd',
      color: '#f59e0b',
      coords: [
        [30.0585, 31.2305], [30.0595, 31.2420], [30.0545, 31.2488], [30.0460, 31.2492],
        [30.0375, 31.2445], [30.0315, 31.2365], [30.0335, 31.2285], [30.0430, 31.2292],
        [30.0515, 31.2288]
      ]
    },
    {
      id: 'khan-el-khalili',
      nameAr: 'القاهرة التاريخية والمقطم',
      nameEn: 'Historic Cairo & Mokattam',
      etaAr: 'وصول السائق: 18 – 25 دقيقة',
      etaEn: 'Pickup ETA: 18 – 25 min',
      highlightsAr: 'خان الخليلي، شارع المعز، قلعة صلاح الدين، حديقة الأزهر، وسكاي ريم',
      highlightsEn: 'Khan El Khalili, Citadel, Al-Azhar Park & Sky Rim',
      color: '#4ade80',
      coords: [
        [30.0575, 31.2535], [30.0585, 31.2710], [30.0480, 31.2920], [30.0285, 31.3065],
        [30.0085, 31.3045], [30.0045, 31.2810], [30.0155, 31.2565], [30.0315, 31.2530],
        [30.0455, 31.2525]
      ]
    },
    {
      id: 'heliopolis',
      nameAr: 'مصر الجديدة ومدينة نصر',
      nameEn: 'Heliopolis & Nasr City',
      etaAr: 'الأقرب للمطار — وصول خلال 15 دقيقة',
      etaEn: 'Airport corridor — 15 min ETA',
      highlightsAr: 'قصر البارون، سيتي ستارز، شارع عباس العقاد، وابن حميدو',
      highlightsEn: 'Baron Palace, City Stars, Abbas El Akkad & Ibn Hamido',
      color: '#38bdf8',
      coords: [
        [30.1180, 31.3120], [30.1195, 31.3480], [30.1110, 31.3830], [30.0885, 31.3865],
        [30.0620, 31.3845], [30.0445, 31.3680], [30.0470, 31.3260], [30.0660, 31.3010],
        [30.0950, 31.3025]
      ]
    },
    {
      id: 'cairo-airport-t3',
      nameAr: 'مطار القاهرة الدولي (صالات 1 و 2 و 3)',
      nameEn: 'Cairo International Airport (T1, T2 & T3)',
      etaAr: 'استقبال كمفورت 24/7 — متابعة فورية للرحلات',
      etaEn: '24/7 Comfort Meet & Assist',
      highlightsAr: 'صالة 1، صالة 2 (الخليجية والأوروبية)، صالة 3 (مصر للطيران)',
      highlightsEn: 'Terminal 1, Terminal 2 & Terminal 3',
      color: '#38bdf8',
      coords: [
        [30.1380, 31.3890], [30.1435, 31.4180], [30.1365, 31.4430], [30.1145, 31.4480],
        [30.0965, 31.4340], [30.0980, 31.3960], [30.1150, 31.3875]
      ]
    },
    {
      id: 'new-cairo',
      nameAr: 'التجمع الخامس — القاهرة الجديدة',
      nameEn: 'Fifth Settlement — New Cairo',
      etaAr: 'وصول السائق: 25 – 35 دقيقة',
      etaEn: 'Pickup ETA: 25 – 35 min',
      highlightsAr: 'كايرو فيستيفال (CFC)، 5A Waterway، جاردن 8، وبوينت 90',
      highlightsEn: 'CFC Mall, 5A Waterway, Garden 8 & Point 90',
      color: '#c084fc',
      coords: [
        [30.0620, 31.4020], [30.0645, 31.4680], [30.0595, 31.5380], [30.0250, 31.5460],
        [29.9880, 31.5350], [29.9800, 31.4650], [29.9920, 31.4050], [30.0250, 31.3945]
      ]
    },
    {
      id: 'madinaty',
      nameAr: 'مدينتي والرحاب',
      nameEn: 'Madinaty & Al Rehab',
      etaAr: 'تغطية بالحجز المسبق (35 – 45 دقيقة)',
      etaEn: 'Pre-booked coverage (35 – 45 min)',
      highlightsAr: 'أوبن إير مول مدينتي، الرحاب، وطريق السويس',
      highlightsEn: 'Open Air Mall Madinaty & Al Rehab',
      color: '#c084fc',
      coords: [
        [30.1210, 31.5560], [30.1235, 31.6350], [30.1095, 31.6740], [30.0720, 31.6710],
        [30.0565, 31.6150], [30.0595, 31.5580]
      ]
    },
    {
      id: 'new-capital',
      nameAr: 'العاصمة الإدارية الجديدة',
      nameEn: 'New Administrative Capital',
      etaAr: 'رحلات رجال الأعمال والوفود الرسمية',
      etaEn: 'Executive & delegation transfers',
      highlightsAr: 'الحي الحكومي، فندق الماسة، والبرج الأيقوني',
      highlightsEn: 'Government District, Al Masa & Iconic Tower',
      color: '#eebc45',
      coords: [
        [30.0640, 31.6860], [30.0665, 31.7650], [30.0420, 31.8120], [29.9720, 31.8100],
        [29.9460, 31.7450], [29.9650, 31.6850]
      ]
    },
    {
      id: 'sheikh-zayed',
      nameAr: 'الشيخ زايد و 6 أكتوبر',
      nameEn: 'Sheikh Zayed & 6th of October',
      etaAr: 'وصول السائق: 25 – 35 دقيقة',
      etaEn: 'Pickup ETA: 25 – 35 min',
      highlightsAr: 'أركان بلازا، ووك أوف كايرو، مول مصر، ومول العرب',
      highlightsEn: 'Arkan Plaza, Walk of Cairo, Mall of Egypt & Mall of Arabia',
      color: '#c084fc',
      coords: [
        [30.0720, 30.9250], [30.0745, 30.9950], [30.0560, 31.0460], [30.0150, 31.0520],
        [29.9580, 31.0380], [29.9360, 30.9750], [29.9480, 30.9050], [30.0150, 30.8920]
      ]
    },
    {
      id: 'giza-pyramids',
      nameAr: 'الجيزة وهضبة الأهرامات',
      nameEn: 'Giza & Pyramids Plateau',
      etaAr: 'وصول السائق: 18 – 25 دقيقة',
      etaEn: 'Pickup ETA: 18 – 25 min',
      highlightsAr: 'أهرامات الجيزة، أبو الهول، المتحف الكبير GEM، ومطعم خوفو',
      highlightsEn: 'Pyramids, Sphinx, Grand Egyptian Museum & Khufu’s',
      color: '#4ade80',
      coords: [
        [30.0220, 31.1020], [30.0285, 31.1680], [30.0180, 31.2040], [29.9850, 31.2020],
        [29.9480, 31.1860], [29.9450, 31.1250], [29.9720, 31.0920]
      ]
    },
    {
      id: 'maadi',
      nameAr: 'المعادي والفسطاط',
      nameEn: 'Maadi & Fustat',
      etaAr: 'وصول السائق: 20 – 25 دقيقة',
      etaEn: 'Pickup ETA: 20 – 25 min',
      highlightsAr: 'كورنيش المعادي، دجلة، ومتحف الحضارة المصرية',
      highlightsEn: 'Maadi Corniche, Degla & NMEC Museum',
      color: '#fb7185',
      coords: [
        [30.0160, 31.2360], [30.0185, 31.2750], [29.9920, 31.3040], [29.9450, 31.2980],
        [29.9360, 31.2580], [29.9620, 31.2380], [29.9920, 31.2330]
      ]
    }
  ];

  const districtRenderer = L.canvas({ padding: 0.5 });

  function findPointIdForZone(z) {
    if (locData.points.some((p) => p.id === z.id)) return z.id;
    if (!Array.isArray(z.coords) || !z.coords.length || !locData.points.length) return 'zamalek';
    let sumLat = 0;
    let sumLng = 0;
    z.coords.forEach(([la, ln]) => { sumLat += la; sumLng += ln; });
    const cLat = sumLat / z.coords.length;
    const cLng = sumLng / z.coords.length;
    let bestId = locData.points[0].id;
    let bestDist = Infinity;
    locData.points.forEach((p) => {
      const d = (p.lat - cLat) ** 2 + (p.lng - cLng) ** 2;
      if (d < bestDist) { bestDist = d; bestId = p.id; }
    });
    return bestId;
  }

  function renderDistrictZones() {
    zonesLayer.clearLayers();
    if (!showZones) return;
    const isAr = (window.EEI18N?.getLang() || 'ar') === 'ar';
    const osmIds = new Set(osmDistricts.map((d) => d.id));
    const coveredAliases = new Set([...osmIds]);
    if (osmIds.has('agouza') && osmIds.has('dokki')) coveredAliases.add('mohandessin');
    if (osmIds.has('haram')) coveredAliases.add('giza-pyramids');
    if (osmIds.has('nozha')) coveredAliases.add('cairo-airport-t3');
    if (osmIds.has('khalifa')) coveredAliases.add('khan-el-khalili');

    const mergedZones = [
      ...osmDistricts.map((d) => ({
        id: d.id,
        nameAr: d.nameAr || d.name || d.id,
        nameEn: d.nameEn || d.name || d.id,
        etaAr: d.etaAr || d.tag || 'تغطية شاملة',
        etaEn: d.etaEn || d.tag || 'Full coverage',
        highlightsAr: d.highlightsAr || d.note || d.nameAr || d.name || '',
        highlightsEn: d.highlightsEn || d.note || d.nameEn || d.name || '',
        color: d.color || '#eebc45',
        coords: d.coords
      })),
      ...CAIRO_DISTRICTS.filter((z) => !coveredAliases.has(z.id))
    ];

    mergedZones.forEach((z) => {
      if (!Array.isArray(z.coords) || z.coords.length < 3) return;
      const poly = L.polygon(z.coords, {
        renderer: districtRenderer,
        color: z.color,
        weight: 1.4,
        opacity: 0.45,
        dashArray: '5 5',
        fillColor: z.color,
        fillOpacity: 0.05,
        className: 'ee-zone-poly'
      }).addTo(zonesLayer);

      poly.bindTooltip(
        `<div class="ee-zone-tip"><strong>${isAr ? z.nameAr : z.nameEn}</strong><small>${isAr ? z.etaAr : z.etaEn}</small></div>`,
        { sticky: true, direction: 'top', offset: [0, -8], className: 'ee-map-tip ee-zone-tooltip' }
      );

      poly.on('mouseover', () => {
        poly.setStyle({ weight: 2.3, opacity: 0.9, fillOpacity: 0.14, dashArray: null });
      });
      poly.on('mouseout', () => {
        poly.setStyle({ weight: 1.4, opacity: 0.45, fillOpacity: 0.05, dashArray: '5 5' });
      });
      if (!motionPreference.matches) {
        poly.once('add', () => {
          const el = poly.getElement?.();
          if (el && typeof el.getTotalLength === 'function') {
            const len = Math.max(1, Math.round(el.getTotalLength()));
            el.style.strokeDasharray = `${len} ${len}`;
            el.style.strokeDashoffset = `${len}`;
            requestAnimationFrame(() => {
              el.style.strokeDashoffset = '0';
              setTimeout(() => { el.style.strokeDasharray = '5 5'; el.style.strokeDashoffset = ''; }, 780);
            });
          }
        });
      }

      const targetPointId = findPointIdForZone(z);
      const zonePopup = `
        <span class="pop-zone">${isAr ? 'نطاق التغطية' : 'Coverage Zone'}</span>
        <div class="pop-title">${isAr ? z.nameAr : z.nameEn}</div>
        <div class="pop-note" style="color:var(--ice);font-weight:700;margin-bottom:4px;">${isAr ? z.etaAr : z.etaEn}</div>
        <div class="pop-note">${isAr ? 'أبرز الوجهات:' : 'Highlights:'} ${isAr ? z.highlightsAr : z.highlightsEn}</div>
        <div class="pop-btns">
          <button type="button" class="pop-btn" data-pop-start="${targetPointId}">${t('تعيين كبداية','Set as start')}</button>
          <button type="button" class="pop-btn" data-pop-add="${targetPointId}">${t('+ إضافة للمسار','+ Add to route')}</button>
        </div>
      `;
      poly.bindPopup(zonePopup);
    });
  }
  renderDistrictZones();

  function createIcon(pt) {
    let svg = '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle>';
    let cls = 'ee-pin';
    if (pt.type === 'airport') {
      cls += ' ee-pin-airport';
      svg = '<path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"></path>';
    } else if (pt.type === 'hq') {
      cls += ' ee-pin-hq';
      svg = '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>';
    } else if (pt.type === 'landmark') {
      cls += ' ee-pin-landmark';
      svg = '<path d="M3 21h18"></path><path d="M5 21V9l7-5 7 5v12"></path><path d="M9 21v-6h6v6"></path>';
    } else if (pt.type === 'mall') {
      cls += ' ee-pin-mall';
      svg = '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path>';
    } else if (pt.type === 'dining') {
      cls += ' ee-pin-dining';
      svg = '<path d="M18 8h1a4 4 0 0 1 0 8h-1"></path><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"></path><line x1="6" y1="1" x2="6" y2="4"></line><line x1="10" y1="1" x2="10" y2="4"></line><line x1="14" y1="1" x2="14" y2="4"></line>';
    }

    if (pt.id === addedStopId) cls += ' ee-pin-new';
    const stopIdx = stops.indexOf(pt.id);
    if (stopIdx === 0 || (stops.length > 1 && stopIdx === stops.length - 1)) cls += ' ee-pin-radar';
    const badge = stopIdx !== -1 ? `<span class="ee-stop-badge">${stopIdx + 1}</span>` : '';

    return L.divIcon({
      className: '',
      html: `<div class="${cls}"><svg viewBox="0 0 24 24">${svg}</svg>${badge}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18]
    });
  }

  const markerMap = new Map();
  function renderMarkers() {
    const hq = locData.hq || { lat: 30.0528627, lng: 31.2092796 };
    const isAr = (window.EEI18N?.getLang() || 'ar') === 'ar';
    const visiblePts = locData.points.filter((pt) => activeFilter === 'all' || pt.type === activeFilter || pt.type === 'hq' || stops.includes(pt.id));
    const visibleIds = new Set(visiblePts.map((p) => p.id));

    for (const [id, m] of markerMap.entries()) {
      if (!visibleIds.has(id)) {
        markersLayer.removeLayer(m);
        markerMap.delete(id);
      }
    }

    visiblePts.forEach((pt) => {
      const icon = createIcon(pt);
      const existing = markerMap.get(pt.id);
      if (existing) {
        existing.setIcon(icon);
        if (pt.id === addedStopId) {
          const el = existing.getElement()?.querySelector('.ee-pin');
          if (el) {
            el.classList.remove('is-new');
            void el.offsetWidth;
            el.classList.add('is-new');
          }
        }
        return;
      }
      const marker = L.marker([pt.lat, pt.lng], { icon }).addTo(markersLayer);
      const distFromHqKm = Math.max(1, Math.round(haversineKm(hq.lat, hq.lng, pt.lat, pt.lng) * 1.25));
      const etaMins = Math.max(5, Math.round((distFromHqKm / 32) * 60));
      const metaLine = pt.type === 'hq'
        ? (isAr ? 'المقر الرئيسي — مركز العمليات 24/7' : 'Headquarters — 24/7 Operations')
        : (isAr ? `يبعد عن المقر ~${distFromHqKm} كم (${etaMins} د تقريباً)` : `~${distFromHqKm} km from HQ (~${etaMins} min)`);
      const popupHtml = `
        <span class="pop-zone">${tr(pt.zone)}</span>
        <div class="pop-title">${tr(pt.name)}</div>
        <div class="pop-note" style="color:var(--ice);font-weight:600;margin-bottom:4px;">${metaLine}</div>
        <div class="pop-note">${tr(pt.note)}</div>
        <div class="pop-btns">
          <button type="button" class="pop-btn" data-pop-start="${pt.id}">${t('تعيين كبداية','Set as start')}</button>
          <button type="button" class="pop-btn" data-pop-add="${pt.id}">${t('+ إضافة للمسار','+ Add to route')}</button>
        </div>
      `;
      marker.bindPopup(popupHtml);
      markerMap.set(pt.id, marker);
    });
  }

  function closePopupImmediately() {
    map.closePopup();
    mapElement?.querySelectorAll('.leaflet-popup').forEach((p) => p.remove());
  }

  document.addEventListener('click', (e) => {
    const startBtn = e.target.closest('[data-pop-start]');
    if (startBtn) {
      const id = startBtn.dataset.popStart;
      stops = [id, ...stops.filter((s) => s !== id)];
      closePopupImmediately();
      requestAnimationFrame(() => renderAll());
      return;
    }
    const addBtn = e.target.closest('[data-pop-add]');
    if (addBtn) {
      const id = addBtn.dataset.popAdd;
      if (stops[stops.length - 1] !== id) {
        stops.push(id);
        addedStopId = id;
        window.EEUI?.showToast('تمت إضافة المحطة إلى المسار');
      }
      closePopupImmediately();
      requestAnimationFrame(() => renderAll());
    }
  });

  const filterBar = document.getElementById('mapFilterBar');
  if (filterBar) {
    filterBar.addEventListener('click', (e) => {
      const toggleZones = e.target.closest('#toggleZonesBtn');
      if (toggleZones) {
        showZones = !showZones;
        toggleZones.classList.toggle('active', showZones);
        toggleZones.setAttribute('aria-pressed', String(showZones));
        renderDistrictZones();
        return;
      }
      const btn = e.target.closest('.map-filter-chip[data-type]');
      if (!btn) return;
      activeFilter = btn.dataset.type;
      filterBar.querySelectorAll('.map-filter-chip[data-type]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderMarkers();
    });
  }

  function renderStopsList() {
    if (stopsCountEl) stopsCountEl.textContent = stops.length;
    if (stopsStatEl) stopsStatEl.textContent = stops.length;

    const gripSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.4"></circle><circle cx="15" cy="6" r="1.4"></circle><circle cx="9" cy="12" r="1.4"></circle><circle cx="15" cy="12" r="1.4"></circle><circle cx="9" cy="18" r="1.4"></circle><circle cx="15" cy="18" r="1.4"></circle></svg>';
    const upSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="18 15 12 9 6 15"></polyline></svg>';
    const downSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>';
    const delSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path></svg>';

    stopsListEl.innerHTML = stops.map((id, idx) => {
      const pt = locData.points.find((p) => p.id === id);
      if (!pt) return '';
      const isNew = addedStopId && id === addedStopId && idx === stops.length - 1;
      return `
        <div class="stop-item${isNew ? ' is-new' : ''}" draggable="true" data-stop-idx="${idx}">
          <span class="stop-drag-grip" aria-hidden="true" title="اسحب لإعادة الترتيب">${gripSvg}</span>
          <span class="stop-num">${idx + 1}</span>
          <div class="stop-info">
            <span class="stop-name">${tr(pt.name)}</span>
            <span class="stop-zone">${tr(pt.zone)}</span>
          </div>
          <div class="stop-ctrl">
            ${idx > 0 ? `<button type="button" class="stop-icon-btn" data-move-up="${idx}" aria-label="تحريك لأعلى" title="تحريك لأعلى">${upSvg}</button>` : ''}
            ${idx < stops.length - 1 ? `<button type="button" class="stop-icon-btn" data-move-down="${idx}" aria-label="تحريك لأسفل" title="تحريك لأسفل">${downSvg}</button>` : ''}
            ${stops.length > 2 ? `<button type="button" class="stop-icon-btn del" data-del-stop="${idx}" aria-label="حذف" title="حذف">${delSvg}</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  let dragFromIdx = null;
  stopsListEl.addEventListener('dragstart', (e) => {
    const item = e.target.closest('.stop-item');
    if (!item) return;
    dragFromIdx = Number(item.dataset.stopIdx);
    item.classList.add('is-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragFromIdx));
    }
  });
  stopsListEl.addEventListener('dragover', (e) => {
    const item = e.target.closest('.stop-item');
    if (!item || dragFromIdx === null) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    stopsListEl.querySelectorAll('.stop-item.drag-over').forEach((el) => {
      if (el !== item) el.classList.remove('drag-over');
    });
    if (Number(item.dataset.stopIdx) !== dragFromIdx) {
      item.classList.add('drag-over');
    }
  });
  stopsListEl.addEventListener('dragleave', (e) => {
    const item = e.target.closest('.stop-item');
    if (item && !item.contains(e.relatedTarget)) item.classList.remove('drag-over');
  });
  stopsListEl.addEventListener('drop', (e) => {
    const item = e.target.closest('.stop-item');
    if (!item || dragFromIdx === null) return;
    e.preventDefault();
    const toIdx = Number(item.dataset.stopIdx);
    if (Number.isFinite(toIdx) && toIdx !== dragFromIdx) {
      const [moved] = stops.splice(dragFromIdx, 1);
      stops.splice(toIdx, 0, moved);
      renderAll();
    }
    dragFromIdx = null;
  });

  function focusStopOnMap(stopId) {
    const pt = locData.points.find((p) => p.id === stopId);
    if (!pt || !map) return;
    map.flyTo([pt.lat, pt.lng], Math.max(map.getZoom(), 13), {
      animate: !motionPreference.matches,
      duration: 0.65
    });
    if (!motionPreference.matches) {
      const flashIcon = L.divIcon({
        className: '',
        html: '<div class="ee-focus-flash" style="width:36px;height:36px;border-radius:50%;border:2px solid #eebc45;background:rgba(238,188,69,.22);"></div>',
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });
      const fm = L.marker([pt.lat, pt.lng], { icon: flashIcon, interactive: false, zIndexOffset: 1100 }).addTo(map);
      setTimeout(() => map.removeLayer(fm), 880);
    }
  }

  stopsListEl.addEventListener('click', (e) => {
    const infoEl = e.target.closest('.stop-info, .stop-num');
    const item = e.target.closest('.stop-item');
    if (infoEl && item && !e.target.closest('.stop-ctrl')) {
      const idx = Number(item.dataset.stopIdx);
      if (stops[idx]) focusStopOnMap(stops[idx]);
    }
  });
  stopsListEl.addEventListener('dragend', () => {
    dragFromIdx = null;
    stopsListEl.querySelectorAll('.stop-item').forEach((el) => el.classList.remove('is-dragging', 'drag-over'));
  });

  stopsListEl.addEventListener('click', (e) => {
    const up = e.target.closest('[data-move-up]');
    if (up) {
      const i = Number(up.dataset.moveUp);
      [stops[i - 1], stops[i]] = [stops[i], stops[i - 1]];
      renderAll();
      return;
    }
    const down = e.target.closest('[data-move-down]');
    if (down) {
      const i = Number(down.dataset.moveDown);
      [stops[i + 1], stops[i]] = [stops[i], stops[i + 1]];
      renderAll();
      return;
    }
    const del = e.target.closest('[data-del-stop]');
    if (del) {
      const i = Number(del.dataset.delStop);
      stops.splice(i, 1);
      renderAll();
    }
  });

  if (addStopBtn) {
    addStopBtn.addEventListener('click', () => {
      const id = addStopSelect.value;
      if (!id) return;
      if (stops[stops.length - 1] === id) {
        window.EEUI?.showToast('هذه المحطة مضافة بالفعل في نهاية المسار');
        return;
      }
      stops.push(id);
      addedStopId = id;
      renderAll();
      window.EEUI?.showToast('تمت إضافة المحطة إلى المسار');
    });
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  // Nearest-neighbor Smart Route Optimizer (keeps first stop as start)
  if (optimizeBtn) {
    optimizeBtn.addEventListener('click', () => {
      if (stops.length < 3) {
        window.EEUI?.showToast('أضف 3 محطات على الأقل لاستخدام الترتيب الذكي');
        return;
      }
      const remaining = stops.slice(1);
      const ordered = [stops[0]];
      while (remaining.length) {
        const lastPt = locData.points.find((p) => p.id === ordered[ordered.length - 1]);
        let bestIdx = 0;
        let bestDist = Infinity;
        remaining.forEach((id, idx) => {
          const cand = locData.points.find((p) => p.id === id);
          if (lastPt && cand) {
            const d = haversineKm(lastPt.lat, lastPt.lng, cand.lat, cand.lng);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = idx;
            }
          }
        });
        ordered.push(remaining.splice(bestIdx, 1)[0]);
      }
      stops = ordered;
      renderAll();
      focusStopOnMap(stops[0]);
      window.EEUI?.showToast('تم ترتيب المحطات لأقصر مسافة');
    });
  }

  // Smart Cairo Day-Flow Optimizer (Airport -> Morning Landmarks -> Districts -> Malls -> Evening Dining/Nile)
  if (smartOrderBtn) {
    const SMART_PRIORITY = { airport: 0, hq: 0, landmark: 1, district: 2, mall: 3, dining: 4 };
    const EVENING_IDS = new Set(['khan-el-khalili', 'ahl-misr-walkway', 'nile-cruise', 'khufus-pyramids', 'waterway-5a', 'zamalek']);
    smartOrderBtn.addEventListener('click', () => {
      if (stops.length < 3) {
        window.EEUI?.showToast('أضف 3 محطات على الأقل لاستخدام الترتيب الذكي');
        return;
      }
      const getTier = (id) => {
        if (EVENING_IDS.has(id) && id !== 'zamalek') return 4;
        const pt = locData.points.find((p) => p.id === id);
        return SMART_PRIORITY[pt?.type] ?? 2;
      };
      const remaining = [...stops];
      remaining.sort((a, b) => getTier(a) - getTier(b));
      const ordered = [remaining.shift()];
      while (remaining.length) {
        const lastPt = locData.points.find((p) => p.id === ordered[ordered.length - 1]);
        const minTier = Math.min(...remaining.map(getTier));
        let bestIdx = 0;
        let bestDist = Infinity;
        remaining.forEach((id, idx) => {
          if (getTier(id) !== minTier) return;
          const cand = locData.points.find((p) => p.id === id);
          const d = lastPt && cand ? haversineKm(lastPt.lat, lastPt.lng, cand.lat, cand.lng) : 0;
          if (d < bestDist) { bestDist = d; bestIdx = idx; }
        });
        ordered.push(remaining.splice(bestIdx, 1)[0]);
      }
      stops = ordered;
      renderAll();
      window.EEUI?.showToast('تم الترتيب الذكي حسب تدفق اليوم (صباح ← تسوق ← مساء)');
    });
  }

  function updateCostAndTiming() {
    const todFactor = activeTimeOfDay === 'rush' ? 1.38 : activeTimeOfDay === 'evening' ? 1.08 : 1.0;
    const adjMin = Math.max(10, Math.round(lastBaseMin * todFactor));
    if (timeEl) timeEl.textContent = `${adjMin} ${t('د','min')}`;

    if (trafficTipEl) {
      trafficTipEl.textContent = activeTimeOfDay === 'rush'
        ? t('تنبيه ذروة العصر (3–7 م): زمن إضافي متوقع على المحاور والكباري.', 'Peak hours (3–7 PM): extra bridge/corridor traffic expected.')
        : activeTimeOfDay === 'evening'
          ? t('المساء: حركة انسيابية مع نشاط في مناطق الكورنيش والمولات.', 'Evening: smooth corridors with lively dining & mall zones.')
          : t('الصباح: أسرع توقيت للتنقل والوصول المباشر دون زحام.', 'Morning: fastest clear-road window across Cairo.');
    }

    if (costEl) {
      const selectedCar = fleetCars.find((c) => c.name === carEl?.value);
      const cat = selectedCar?.category || 'sedan';
      const baseUsd = cat === 'luxury' ? 45 : cat === 'van' ? 35 : cat === 'suv' ? 32 : 22;
      const perKm = cat === 'luxury' ? 1.2 : cat === 'van' ? 0.9 : cat === 'suv' ? 0.85 : 0.6;
      const extraStopUsd = Math.max(0, stops.length - 2) * 8;
      const estUsd = Math.round(baseUsd + lastEstKm * perKm + extraStopUsd);
      costEl.textContent = window.EEI18N ? window.EEI18N.formatMoney(estUsd) : `$${estUsd}`;
    }
  }

  if (timePillsWrap) {
    timePillsWrap.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-tod]');
      if (!pill) return;
      activeTimeOfDay = pill.dataset.tod;
      timePillsWrap.querySelectorAll('[data-tod]').forEach((b) => b.classList.remove('active'));
      pill.classList.add('active');
      updateCostAndTiming();
    });
  }
  if (carEl) carEl.addEventListener('change', updateCostAndTiming);
  document.addEventListener('ee:currency-change', updateCostAndTiming);

  let activeAnimIds = [];
  function cancelRouteAnims() {
    activeAnimIds.forEach((id) => cancelAnimationFrame(id));
    activeAnimIds = [];
  }

  function animateProgressiveLeg(coords, coreLine, glow, flow, color, delayMs = 0) {
    if (motionPreference.matches || coords.length < 2) {
      coreLine.setLatLngs(coords);
      glow.setStyle({ opacity: 0.25 });
      flow.setStyle({ opacity: 0.85 });
      return;
    }
    coreLine.setLatLngs([coords[0]]);
    const headDot = L.circleMarker(coords[0], {
      radius: 5.5,
      color: '#ffffff',
      weight: 2,
      fillColor: color,
      fillOpacity: 1,
      interactive: false
    }).addTo(routeGroup);

    const durationMs = Math.min(950, Math.max(480, coords.length * 2.2));
    let startAt = null;
    const step = (now) => {
      if (!routeGroup.hasLayer(coreLine)) {
        routeGroup.removeLayer(headDot);
        return;
      }
      if (startAt === null) startAt = now + delayMs;
      if (now < startAt) {
        activeAnimIds.push(requestAnimationFrame(step));
        return;
      }
      const t = Math.min(1, (now - startAt) / durationMs);
      const eased = 1 - Math.pow(1 - t, 2.2);
      const endIdx = Math.max(1, Math.min(coords.length - 1, Math.floor(eased * (coords.length - 1))));
      const slice = coords.slice(0, endIdx + 1);
      coreLine.setLatLngs(slice);
      headDot.setLatLng(slice[slice.length - 1]);

      if (t < 1) {
        activeAnimIds.push(requestAnimationFrame(step));
      } else {
        coreLine.setLatLngs(coords);
        routeGroup.removeLayer(headDot);
        const gEl = glow.getElement?.();
        const fEl = flow.getElement?.();
        if (gEl) gEl.style.transition = 'opacity .35s ease';
        if (fEl) fEl.style.transition = 'opacity .35s ease';
        glow.setStyle({ opacity: 0.25 });
        flow.setStyle({ opacity: 0.85 });
      }
    };
    activeAnimIds.push(requestAnimationFrame(step));
  }

  let vipCarRaf = null;
  function stopVipCarPreview() {
    if (vipCarRaf) { cancelAnimationFrame(vipCarRaf); vipCarRaf = null; }
  }
  function startVipCarPreview(allCoords, startDelayMs = 0) {
    stopVipCarPreview();
    if (motionPreference.matches || !Array.isArray(allCoords) || allCoords.length < 2) return;
    const carIcon = L.divIcon({
      className: 'ee-vip-car',
      html: `<svg width="20" height="20" viewBox="0 0 24 24" fill="#eebc45" stroke="#070708" stroke-width="1.4"><rect x="7" y="2" width="10" height="20" rx="4"/><rect x="8.5" y="6" width="7" height="4" rx="1" fill="#0b0b0d"/><rect x="8.5" y="14" width="7" height="3.5" rx="1" fill="#0b0b0d"/><circle cx="9.2" cy="3.5" r="1" fill="#fff7d6"/><circle cx="14.8" cy="3.5" r="1" fill="#fff7d6"/></svg>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });
    const carMarker = L.marker(allCoords[0], { icon: carIcon, interactive: false, zIndexOffset: 1200 }).addTo(routeGroup);
    const totalPts = allCoords;
    const durationMs = Math.min(18000, Math.max(6500, totalPts.length * 16));
    const pauseMs = 900;
    const cycleMs = durationMs + pauseMs;
    const startAt = performance.now() + startDelayMs;
    const step = (now) => {
      if (!routeGroup.hasLayer(carMarker)) return;
      if (now < startAt) {
        const el = carMarker.getElement();
        if (el) el.style.opacity = '0';
        vipCarRaf = requestAnimationFrame(step);
        return;
      }
      const elapsed = (now - startAt) % cycleMs;
      const progress = Math.min(1, elapsed / durationMs);
      const idx = Math.max(0, Math.min(totalPts.length - 2, Math.floor(progress * (totalPts.length - 1))));
      const cur = totalPts[idx];
      const next = totalPts[idx + 1] || cur;
      if (cur && Number.isFinite(cur[0]) && Number.isFinite(cur[1])) {
        carMarker.setLatLng(cur);
      }
      const el = carMarker.getElement();
      if (el) {
        el.style.opacity = elapsed > durationMs ? '0.25' : '1';
        const svgEl = el.querySelector('svg');
        if (svgEl && (next[0] !== cur[0] || next[1] !== cur[1])) {
          const dLat = next[0] - cur[0];
          const dLng = (next[1] - cur[1]) * Math.cos((cur[0] * Math.PI) / 180);
          const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
          svgEl.style.transform = `rotate(${angle.toFixed(1)}deg)`;
        }
      }
      vipCarRaf = requestAnimationFrame(step);
    };
    vipCarRaf = requestAnimationFrame(step);
  }

  const legRouteCache = new Map();
  let drawnLegKeys = new Set();
  const routeLoadingEl = document.getElementById('mapRouteLoading');
  let routeRevision = 0;
  async function drawMultiStopRoute() {
    const revision = ++routeRevision;
    const pts = stops.map((id) => locData.points.find((p) => p.id === id)).filter(Boolean);
    if (pts.length < 2) {
      cancelRouteAnims();
      drawnLegKeys = new Set();
      routeGroup.clearLayers();
      if (routeLoadingEl) routeLoadingEl.hidden = true;
      return;
    }

    let straightTotal = 0;
    const legendParts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const color = LEG_COLORS[i % LEG_COLORS.length];
      straightTotal += haversineKm(pts[i].lat, pts[i].lng, pts[i + 1].lat, pts[i + 1].lng);
      legendParts.push(`<span class="leg-pill"><i class="leg-dot" style="background:${color};"></i>${i + 1}→${i + 2}: ${tr(pts[i + 1].name)}</span>`);
    }
    if (legsLegendEl) legsLegendEl.innerHTML = legendParts.join('');

    lastEstKm = Math.max(2, Math.round(straightTotal * 1.28));
    lastBaseMin = Math.max(12, Math.round((lastEstKm / 30) * 60 + pts.length * 4));
    const bounds = L.latLngBounds(pts.map((p) => [p.lat, p.lng]));
    const padding = Math.min(55, Math.round(Math.min(map.getSize().x, map.getSize().y) * 0.12));
    if (!map.getBounds().pad(-0.1).contains(bounds)) {
      map.fitBounds(bounds, {
        padding: [padding, padding],
        maxZoom: 14,
        animate: !motionPreference.matches,
        duration: 0.35
      });
    }

    if (routeLoadingEl) routeLoadingEl.hidden = false;

    let legResults = pts.slice(0, -1).map((p, i) => legRouteCache.get(`${p.id}->${pts[i + 1].id}`) || null);
    if (legResults.some((x) => !x)) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        const res = await fetch('/api/cairo-route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({ points: pts.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })) })
        });
        clearTimeout(timer);
        if (revision !== routeRevision) return;
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.legs) && data.legs.length === pts.length - 1) {
            data.legs.forEach((leg, i) => {
              if (leg?.coords?.length >= 2) {
                legRouteCache.set(`${pts[i].id}->${pts[i + 1].id}`, leg);
                legResults[i] = leg;
              }
            });
          }
        }
      } catch (_) {
        if (revision !== routeRevision) return;
      }
    }

    if (routeLoadingEl) routeLoadingEl.hidden = true;
    cancelRouteAnims();
    stopVipCarPreview();
    routeGroup.clearLayers();
    const nextDrawnKeys = new Set();
    const allRouteCoords = [];
    let totalDistM = 0;
    let totalDurS = 0;
    let streetHits = 0;
    let newAnimOrder = 0;

    for (let i = 0; i < pts.length - 1; i++) {
      const color = LEG_COLORS[i % LEG_COLORS.length];
      const legKey = `${pts[i].id}->${pts[i + 1].id}`;
      nextDrawnKeys.add(legKey);
      const isNewLeg = !drawnLegKeys.has(legKey);
      const leg = legResults[i];
      const coords = leg?.coords?.length >= 2
        ? leg.coords
        : [[pts[i].lat, pts[i].lng], [pts[i + 1].lat, pts[i + 1].lng]];
      coords.forEach((c) => allRouteCoords.push(c));
      if (leg) {
        streetHits += 1;
        totalDistM += leg.distance;
        totalDurS += leg.duration;
      }
      const glow = L.polyline(coords, {
        color,
        weight: 10,
        opacity: isNewLeg ? 0 : 0.25,
        className: 'ee-route-glow'
      }).addTo(routeGroup);
      const coreLine = L.polyline(coords, {
        color,
        weight: 4.5,
        opacity: 0.94,
        className: 'ee-route-core'
      }).addTo(routeGroup);
      const flow = L.polyline(coords, {
        color: '#fff7d6',
        weight: 2.2,
        opacity: isNewLeg ? 0 : 0.85,
        className: 'ee-route-flow'
      }).addTo(routeGroup);

      if (isNewLeg) {
        animateProgressiveLeg(coords, coreLine, glow, flow, color, newAnimOrder * 140);
        newAnimOrder += 1;
      }
    }
    drawnLegKeys = nextDrawnKeys;
    startVipCarPreview(allRouteCoords, newAnimOrder > 0 ? 550 : 120);

    if (streetHits > 0) {
      if (streetHits === pts.length - 1) {
        lastEstKm = Math.max(1, Math.round(totalDistM / 1000));
        lastBaseMin = Math.max(10, Math.round(totalDurS / 60));
      }
      if (noteEl) noteEl.textContent = `${t('خط السير','Route')}: ${pts.map(p => tr(p.name)).join(t(' ← ',' → '))}`;
    } else {
      if (noteEl) noteEl.textContent = `${t('تقدير تقريبي','Approximate estimate')} · ${pts.map(p => tr(p.name)).join(t(' ← ',' → '))}`;
    }
    lastDistText = `${lastEstKm} ${t('كم','km')}`;
    distEl.textContent = lastDistText;
    updateCostAndTiming();
  }

  function renderAll() {
    renderStopsList();
    renderMarkers();
    addedStopId = null;
    drawMultiStopRoute();
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const shareUrl = new URL('/cairo-map', window.location.origin);
      if (stops.length) shareUrl.searchParams.set('stops', stops.join(','));
      if (carEl?.value) shareUrl.searchParams.set('car', carEl.value);
      if (activeTimeOfDay) shareUrl.searchParams.set('tod', activeTimeOfDay);
      try {
        await navigator.clipboard.writeText(shareUrl.href);
        window.EEUI?.showToast(t('تم نسخ رابط المسار بنجاح', 'Route link copied to clipboard'));
      } catch {
        window.prompt(t('انسخ رابط المسار:', 'Copy route link:'), shareUrl.href);
      }
    });
  }

  if (waBtn) {
    waBtn.addEventListener('click', () => {
      const pts = stops.map((id, i) => {
        const p = locData.points.find((x) => x.id === id);
        return `${i + 1}. ${p?.name || id}`;
      });
      const car = carEl?.value || 'تُحدد لاحقاً';
      const msg = [
        'السلام عليكم ورحمة الله وبركاته،',
        'أرغب في حجز مسار متعدد المحطات عبر خريطة EIGHTY EIGHT:',
        ...pts,
        `• إجمالي المسافة والوقت التقديري: ${lastDistText} (${timeEl.textContent})`,
        `• السيارة المطلوبة: ${car}`
      ].join('\n');
      window.open(`https://wa.me/201142009426?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  }

  if (bookingBtn) {
    bookingBtn.addEventListener('click', () => {
      const pts = stops.map((id) => locData.points.find((x) => x.id === id)?.name).filter(Boolean);
      const q = new URLSearchParams({
        from: pts[0] || '',
        to: pts.slice(1).join(' ← '),
        dist: `${lastDistText} (${pts.length} محطات)`,
        car: carEl?.value || ''
      });
      q.set('service', 'car');
      window.EETrip.go(q);
    });
  }

  document.addEventListener('ee:lang-change', () => {
    for (const point of locData.points) {
      const option = Array.from(addStopSelect.options).find(item => item.value === point.id);
      if (option) option.textContent = `${tr(point.name)} (${tr(point.zone)})`;
    }
    for (const car of fleetCars) {
      const option = Array.from(carEl?.options || []).find(item => item.value === car.name);
      if (option) option.textContent = `${tr(car.name)} — ${tr(car.categoryLabel)}`;
    }
    let index = 0;
    quickWrap?.querySelectorAll('.quick-route-chip').forEach(button => {
      button.textContent = button.dataset.tour ? t('جولة سياحية (3 معالم)','Sightseeing tour') : tr(locData.quickRoutes[index++].label);
    });
    window.EEUI?.refreshSelect(addStopSelect);
    window.EEUI?.refreshSelect(carEl);
    renderAll();
  });
  renderAll();
})();
