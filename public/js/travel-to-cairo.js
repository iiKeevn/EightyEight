(async function initTravelHub() {
  const t = window.EETrip.text;
  const kpisEl = document.getElementById('flightsKpis');
  const adviceEl = document.getElementById('smartTravelAdvice');
  const plannerHeading = document.getElementById('plannerHeading');
  const airLookupBox = document.getElementById('airLookupBox');
  const cityFieldWrap = document.getElementById('cityFieldWrap');
  const codeLookupInput = document.getElementById('flightCodeLookup');
  const pnrInput = document.getElementById('pnrInput');
  const pnrStatus = document.getElementById('pnrStatus');
  const countrySelect = document.getElementById('smartCountry');
  const citySelect = document.getElementById('smartCity');
  const arrivalInput = document.getElementById('smartArrival');
  const departureInput = document.getElementById('smartDeparture');
  const stayDaysVal = document.getElementById('stayDaysVal');
  const routeCountLabel = document.getElementById('routeCountLabel');
  const routeFlightsCount = document.getElementById('routeFlightsCount');
  const smartWaBtn = document.getElementById('smartWaBtn');
  const smartBookBtn = document.getElementById('smartToBookingBtn');
  const mapBadge = document.getElementById('flightMapBadge');
  const overlandBoard = document.getElementById('overlandBoard');
  const flightsBoardSection = document.getElementById('flightsBoardSection');
  const boardTitle = document.getElementById('boardTitle');
  const flightsListEl = document.getElementById('flightsList');
  const scheduleForm = document.getElementById('flightScheduleForm');
  const scheduleDate = document.getElementById('flightScheduleDate');
  const scheduleFilter = document.getElementById('flightScheduleFilter');
  const scheduleStatus = document.getElementById('flightScheduleStatus');
  const sortSelect = document.getElementById('flightSort');
  const lookupBtn = document.getElementById('flightLookupBtn');
  const regionFiltersEl = document.getElementById('regionFilters');
  const searchEl = document.getElementById('flightSearch');
  const directoryHint = document.getElementById('directoryHint');
  const gridEl = document.getElementById('countriesGrid');
  const routesEl = document.getElementById('accessRoutesGrid');
  if (!gridEl || !flightsListEl) return;

  function getCountryFlagHtml(code) {
    const clean = String(code || '').toUpperCase().trim();
    if (!/^[A-Z]{2}$/.test(clean)) return '<span class="flag-code">INT</span>';
    const iso = clean === 'UK' ? 'gb' : clean.toLowerCase();
    return `<img class="flag-img" src="/assets/admin-flags/${iso}.png" alt="${clean}" loading="lazy" onerror="this.outerHTML='<span class=\\'flag-code\\'>${clean}</span>'">`;
  }

  function escapeHtml(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
  }

  function getAirlineLogo(code = 'MS', name = '') {
    const cleanCode = encodeURIComponent(String(code || 'MS').toUpperCase().trim());
    const darkVectors = new Set(['SV', 'MS', 'LH', 'IA']);
    const glowCls = darkVectors.has(cleanCode) ? 'airline-logo--glow' : '';
    const logoSrc = `/api/airline-logo/${cleanCode}`;
    return `
      <div class="airline-logo ${glowCls}" title="${escapeHtml(name || cleanCode)}">
        <img src="${logoSrc}" alt="${escapeHtml(name || cleanCode)}" loading="lazy" onerror="this.outerHTML='<span class=\\'airline-fallback\\'>${cleanCode}</span>';">
      </div>
    `;
  }

  let data = { airport: { name: 'مطار القاهرة الدولي (CAI)', lat: 30.1125, lng: 31.3996 }, countries: [], airportAccessRoutes: [], liveApiEnabled: false };
  let worldData = { popularCodes: [], countries: [] };
  let overlandData = { routes: [] };

  try {
    const [flRes, wcRes, ovRes] = await Promise.all([
      fetch('/api/flights'),
      fetch('/api/world-countries'),
      fetch('/api/overland')
    ]);
    data = await flRes.json();
    worldData = await wcRes.json();
    overlandData = await ovRes.json();
  } catch (err) {
    flightsListEl.innerHTML = '<p style="color:var(--titanium-dim)">تعذر تحميل بيانات الوصول والرحلات حالياً.</p>';
    return;
  }

  // Merge hardcoded flight countries + 195+ world countries + extraCities + overland routes
  const overlandByCode = new Map((overlandData.routes || []).map((r) => [String(r.countryCode).toUpperCase(), r]));
  const worldByCode = new Map((worldData.countries || []).map((w) => [String(w.code).toUpperCase(), w]));
  const popularSet = new Set(worldData.popularCodes || ['SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'GB', 'FR', 'DE', 'TR', 'US']);

  function appendExtraCities(citiesArr, wcMeta) {
    const extras = wcMeta?.extraCities || [];
    const seenIata = new Set(citiesArr.map((ct) => ct.iata));
    extras.forEach((ec) => {
      if (!ec.iata || seenIata.has(ec.iata)) return;
      seenIata.add(ec.iata);
      citiesArr.push({
        name: ec.name,
        iata: ec.iata,
        lat: ec.lat,
        lng: ec.lng,
        flights: []
      });
    });
    return citiesArr;
  }

  const allCountries = [];
  const seenCodes = new Set();

  (data.countries || []).forEach((c) => {
    const code = String(c.code || '').toUpperCase();
    seenCodes.add(code);
    const wcMeta = worldByCode.get(code);
    const mergedCities = appendExtraCities((c.cities || []).map((city) => ({
      ...city,
      flights: (city.flights || []).map((f) => ({ ...f, id: f.id || f.flightCode }))
    })), wcMeta);
    allCountries.push({
      ...c,
      code,
      nameEn: wcMeta?.nameEn || c.nameEn || '',
      id: c.id || code.toLowerCase(),
      popular: popularSet.has(code),
      overland: overlandByCode.get(code) || null,
      cities: mergedCities
    });
  });

  (worldData.countries || []).forEach((wc) => {
    const code = String(wc.code || '').toUpperCase();
    if (!code || code === 'EG' || seenCodes.has(code)) return;
    seenCodes.add(code);
    const baseCities = [
      {
        name: wc.city || wc.name,
        iata: wc.iata || code,
        lat: wc.lat,
        lng: wc.lng,
        flights: []
      }
    ];
    allCountries.push({
      id: code.toLowerCase(),
      code,
      name: wc.name,
      nameEn: wc.nameEn || '',
      region: wc.region || 'دولي',
      lat: wc.lat,
      lng: wc.lng,
      popular: Boolean(wc.popular || popularSet.has(code)),
      overland: overlandByCode.get(code) || null,
      cities: appendExtraCities(baseCities, wc)
    });
  });

  data.countries = allCountries;

  let activeMode = 'air';
  let activeFlightType = 'all';
  let activeRegion = 'الأكثر طلباً';
  let searchQuery = '';
  let compareFlights = [];
  let activeFlightForMap = null;

  const TRANSIT_HUBS = [
    { name: 'عمّان', nameEn: 'Amman', iata: 'AMM', lat: 31.7226, lng: 35.9932, airline: 'الملكية الأردنية', airlineCode: 'RJ', prefix: 'RJ', terminal: 'صالة 2', layover: '1س 30د' },
    { name: 'البحرين', nameEn: 'Bahrain', iata: 'BAH', lat: 26.2708, lng: 50.6336, airline: 'طيران الخليج', airlineCode: 'GF', prefix: 'GF', terminal: 'صالة 2', layover: '1س 35د' },
    { name: 'أبوظبي', nameEn: 'Abu Dhabi', iata: 'AUH', lat: 24.4330, lng: 54.6511, airline: 'الاتحاد للطيران', airlineCode: 'EY', prefix: 'EY', terminal: 'صالة 2', layover: '1س 45د' },
    { name: 'الدوحة', nameEn: 'Doha', iata: 'DOH', lat: 25.2731, lng: 51.6081, airline: 'الخطوط القطرية', airlineCode: 'QR', prefix: 'QR', terminal: 'صالة 2', layover: '1س 50د' },
    { name: 'دبي', nameEn: 'Dubai', iata: 'DXB', lat: 25.2532, lng: 55.3657, airline: 'طيران الإمارات', airlineCode: 'EK', prefix: 'EK', terminal: 'صالة 2', layover: '2س 00د' },
    { name: 'الكويت', nameEn: 'Kuwait', iata: 'KWI', lat: 29.2266, lng: 47.9689, airline: 'الخطوط الكويتية', airlineCode: 'KU', prefix: 'KU', terminal: 'صالة 2', layover: '1س 40د' },
    { name: 'بيروت', nameEn: 'Beirut', iata: 'BEY', lat: 33.8209, lng: 35.4884, airline: 'طيران الشرق الأوسط', airlineCode: 'ME', prefix: 'ME', terminal: 'صالة 2', layover: '1س 25د' },
    { name: 'مسقط', nameEn: 'Muscat', iata: 'MCT', lat: 23.5933, lng: 58.2844, airline: 'الطيران العماني', airlineCode: 'WY', prefix: 'WY', terminal: 'صالة 2', layover: '1س 50د' },
    { name: 'إسطنبول', nameEn: 'Istanbul', iata: 'IST', lat: 41.2753, lng: 28.7519, airline: 'الخطوط التركية', airlineCode: 'TK', prefix: 'TK', terminal: 'صالة 3', layover: '1س 45د' },
    { name: 'جدة', nameEn: 'Jeddah', iata: 'JED', lat: 21.6796, lng: 39.1565, airline: 'الخطوط السعودية', airlineCode: 'SV', prefix: 'SV', terminal: 'صالة 2', layover: '1س 35د' },
    { name: 'فرانكفورت', nameEn: 'Frankfurt', iata: 'FRA', lat: 50.0379, lng: 8.5622, airline: 'لوفتهانزا', airlineCode: 'LH', prefix: 'LH', terminal: 'صالة 3', layover: '1س 55د' },
    { name: 'لندن', nameEn: 'London', iata: 'LHR', lat: 51.4700, lng: -0.4543, airline: 'الخطوط البريطانية', airlineCode: 'BA', prefix: 'BA', terminal: 'صالة 2', layover: '2س 10د' }
  ];

  function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function formatDur(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}س ${String(m).padStart(2, '0')}د`;
  }

  function ensureCityFlights(_country, city) {
    if (!city) return [];
    return Array.isArray(city.flights) ? city.flights : [];
  }

  function buildLandAirFlights(country, city) {
    if (!country || !city || !Number.isFinite(city.lat) || !Number.isFinite(city.lng)) return [];
    const hubs = (country.cities || [])
      .filter((c) => c.iata !== city.iata && Number.isFinite(c.lat) && Number.isFinite(c.lng))
      .map((c) => {
        const direct = (c.flights || []).filter((f) => f.type === 'direct');
        const airKm = haversineKm(city.lat, city.lng, c.lat, c.lng);
        return { hub: c, direct, airKm };
      })
      .filter((x) => x.direct.length > 0 && x.airKm <= 650)
      .sort((a, b) => a.airKm - b.airKm)
      .slice(0, 2);

    const out = [];
    hubs.forEach(({ hub, direct, airKm }) => {
      const roadKm = Math.max(45, Math.round(airKm * 1.22));
      const roadMins = Math.max(40, Math.round((roadKm / 95) * 60));
      const roadDuration = formatDur(roadMins);
      direct.forEach((f) => {
        out.push({
          ...f,
          id: `LA-${hub.iata}-${f.flightCode}`,
          type: 'land-air',
          landHub: { name: hub.name, nameEn: hub.nameEn, iata: hub.iata, lat: hub.lat, lng: hub.lng, roadKm, roadDuration, roadMins }
        });
      });
    });
    return out;
  }

  const totalCities = data.countries.reduce((sum, c) => sum + c.cities.length, 0);
  const totalCuratedFlights = data.countries.reduce((sum, c) => sum + c.cities.reduce((cs, ct) => cs + (ct.flights?.length || 0), 0), 0);
  const overlandCount = overlandByCode.size;

  function renderCoverage() {
    if (!kpisEl) return;
    kpisEl.innerHTML = `
      <div class="fl-kpi"><small>${t('إجمالي الدول المغطاة', 'Countries covered', 'Pays couverts')}</small><strong>${data.countries.length}</strong></div>
      <div class="fl-kpi"><small>${t('المدن والمطارات الدولية', 'International cities and airports', 'Villes et aéroports internationaux')}</small><strong>${totalCities}</strong></div>
      <div class="fl-kpi"><small>${t('الرحلات المجدولة المعتمدة', 'Scheduled direct flights', 'Vols directs programmés')}</small><strong>${totalCuratedFlights}+</strong></div>
      <div class="fl-kpi"><small>${t('المسارات البرية لمصر', 'Overland routes to Egypt', 'Trajets terrestres vers l’Égypte')}</small><strong>${overlandCount}</strong></div>
    `;
  }

  renderCoverage();

  // Custom Arabic Date Pickers
  const arrPicker = window.EEUI?.enhanceDateInput(arrivalInput);
  const depPicker = window.EEUI?.enhanceDateInput(departureInput);
  const schedulePicker = scheduleDate ? window.EEUI?.enhanceDateInput(scheduleDate) : null;
  if (schedulePicker) {
    const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
    schedulePicker.setValue(todayIso);
  }

  const language = () => window.EEI18N?.getLang() || 'ar';
  const preferredCityNames = {
    RUH:'Riyadh', JED:'Jeddah', DMM:'Dammam', MED:'Medina', AHB:'Abha', TUU:'Tabuk',
    DXB:'Dubai', AUH:'Abu Dhabi', SHJ:'Sharjah', KWI:'Kuwait City', DOH:'Doha', BAH:'Manama',
    MCT:'Muscat', AMM:'Amman', IST:'Istanbul', CDG:'Paris', LHR:'London', CAI:'Cairo'
  };
  const airlineNames = { SV:'Saudia', MS:'EgyptAir', XY:'flynas', EK:'Emirates', QR:'Qatar Airways', EY:'Etihad Airways', TK:'Turkish Airlines', RJ:'Royal Jordanian', F3:'flyadeal' };
  const cairo = () => t('القاهرة','Cairo','Le Caire');
  const arrow = () => language() === 'ar' ? ' ← ' : ' → ';
  function countryName(country) {
    if (language() === 'ar') return country.name;
    return new Intl.DisplayNames([language()], { type: 'region', fallback: 'none' }).of(country.code) || country.nameEn || country.code;
  }
  function cityName(city) {
    if (!city) return '';
    if (language() === 'ar') return city.name || city.city;
    return city.nameEn || preferredCityNames[city.iata] || city.iata;
  }
  const arabicAirlineNames = { SV:'الخطوط السعودية', MS:'مصر للطيران', XY:'طيران ناس', F3:'طيران أديل', NE:'نسما للطيران', NP:'النيل للطيران', SM:'إير كايرو', E5:'العربية للطيران مصر' };
  function airlineName(flight) {
    const code = flight.airlineCode;
    return (language() === 'ar' ? arabicAirlineNames[code] : airlineNames[code]) || flight.airline;
  }

  function terminal(flight) {
    return escapeHtml(String(flight.terminal || '').replace('صالة', t('صالة','Terminal')));
  }

  function landRoute(route) {
    if (language() === 'ar') return route.countriesPassed.join(arrow());
    const aliases = { السعودية:'SA', المغرب:'MA', الإمارات:'AE' };
    return route.countriesPassed.map(stop => {
      const name = stop.split(' (')[0];
      const country = data.countries.find(item => item.name === name || item.code === aliases[name]);
      return name === 'مصر' ? t('مصر','Egypt','Égypte') : country ? countryName(country) : (window.EEI18N?.t(name) !== name ? window.EEI18N.t(name) : '');
    }).filter(Boolean).join(arrow()) || cairo();
  }
  function landEstimate(value, unit) {
    if (language() === 'ar') return value;
    return `${String(value).match(/[0-9][0-9–– -]*/)?.[0].trim() || '—'} ${unit}`;
  }

  function buildCountryDropdownOptions() {
    countrySelect.innerHTML = '';
    data.countries.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${countryName(c)}${c.overland ? ' ' + t('(جواً وبراً)','(air and land)','(air et terre)') : ''}`;
      opt.dataset.badge = c.code;
      opt.dataset.search = `${c.nameEn || ''} ${c.region} ${c.cities.map((ct) => `${ct.name} ${ct.iata}`).join(' ')}`;
      countrySelect.appendChild(opt);
    });
    window.EEUI?.enhanceSelect(countrySelect, { searchable: true, searchPlaceholder: 'ابحث بأي دولة أو مطار عالمي...' });
  }

  function populateCities(countryId) {
    const c = data.countries.find((x) => x.id === countryId) || data.countries[0];
    if (!c) return;
    citySelect.innerHTML = '';
    c.cities.forEach((ct) => {
      const opt = document.createElement('option');
      opt.value = ct.iata;
      opt.textContent = `${cityName(ct)} (${ct.iata})`;
      citySelect.appendChild(opt);
    });
    window.EEUI?.enhanceSelect(citySelect, { searchable: c.cities.length > 4, searchPlaceholder: 'ابحث باسم المدينة...' });
    window.EEUI?.refreshSelect(citySelect);
  }

  function getSelectedContext() {
    const country = data.countries.find((c) => c.id === countrySelect.value) || data.countries[0];
    const city = country?.cities.find((ct) => ct.iata === citySelect.value) || country?.cities[0];
    const arrDate = arrivalInput?.value || '';
    const depDate = departureInput?.value || '';
    const pnr = pnrInput?.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || '';
    let days = null;
    if (arrDate && depDate && depDate >= arrDate) {
      days = Math.max(1, Math.round((new Date(depDate) - new Date(arrDate)) / 86400000));
    }
    return { country, city, arrDate, depDate, days, pnr };
  }

  // Silent Auto-Location & GPS Trigger
  function pickNearestCity(cities, geo) {
    if (!Array.isArray(cities) || !cities.length || !geo) return null;
    const gCity = String(geo.city || '').trim().toLowerCase();
    if (gCity) {
      const byName = cities.find((ct) => {
        const names = [ct.name, ct.nameEn, ct.iata].filter(Boolean).map((s) => String(s).toLowerCase());
        return names.some((n) => n === gCity || n.includes(gCity) || gCity.includes(n));
      });
      if (byName) return byName;
    }
    if (Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) {
      let best = null;
      let bestDist = Infinity;
      for (const ct of cities) {
        if (!Number.isFinite(ct.lat) || !Number.isFinite(ct.lng)) continue;
        const dLat = ct.lat - geo.lat;
        const dLng = ct.lng - geo.lng;
        const d = dLat * dLat + dLng * dLng;
        if (d < bestDist) {
          bestDist = d;
          best = ct;
        }
      }
      if (best) return best;
    }
    return null;
  }

  function selectCountryByCode(isoCode, detectedGeo) {
    const found = data.countries.find((c) => c.code === String(isoCode).toUpperCase());
    if (!found) return false;
    countrySelect.value = found.id;
    window.EEUI?.refreshSelect(countrySelect);
    populateCities(found.id);
    const matchedCity = pickNearestCity(found.cities, detectedGeo);
    if (matchedCity && citySelect) {
      citySelect.value = matchedCity.iata;
      window.EEUI?.refreshSelect(citySelect);
    }
    activeFlightForMap = null;
    renderCurrentMode();
    return true;
  }

  // Interactive Map (noWrap + strict bounds + Zoom-In Cities Layer)
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const scrollBehavior = () => motionPreference.matches ? 'instant' : 'smooth';
  let map = null;
  let renderedRouteKey = '';
  const cityMarkers = new Map();
  const routeLayers = L.layerGroup();
  const cityZoomLayer = L.layerGroup();

  function renderZoomCities() {
    if (!map) return;
    const visibleCities = new Set();
    const z = map.getZoom();
    const showCities = z >= 4;

    const bounds = map.getBounds();
    const { city: activeCity } = getSelectedContext();
    const activeHubIata = activeFlightForMap?.transitHub?.iata || '';
    let count = 0;

    for (const c of showCities ? data.countries : []) {
      for (const ct of c.cities) {
        if (count >= 90) break;
        if (activeMode === 'air' && activeCity && ct.iata === activeCity.iata) continue;
        if (activeHubIata && ct.iata === activeHubIata) continue;
        if (!bounds.contains([ct.lat, ct.lng])) continue;
        const key = c.id + ':' + ct.iata;
        if (visibleCities.has(key)) continue;
        visibleCities.add(key);
        count += 1;
        if (cityMarkers.has(key)) continue;
        const cm = L.circleMarker([ct.lat, ct.lng], {
          radius: 4.5,
          color: '#eebc45',
          weight: 1.4,
          fillColor: '#0b0b0d',
          fillOpacity: 0,
          opacity: 0
        }).addTo(cityZoomLayer);
        cityMarkers.set(key, cm);
        if (motionPreference.matches) {
          cm.setStyle({ opacity: 1, fillOpacity: 0.92 });
        } else {
          const staggerDelay = Math.min(420, count * 18);
          setTimeout(() => {
            if (cityZoomLayer.hasLayer(cm)) {
              const el = cm.getElement?.();
              if (el) el.style.transition = 'opacity .35s ease, fill-opacity .35s ease';
              cm.setStyle({ opacity: 1, fillOpacity: 0.92 });
            }
          }, staggerDelay);
        }
        cm.bindTooltip(
          `${getCountryFlagHtml(c.code)}<span>${cityName(ct)} (${ct.iata})</span>`,
          { direction: 'auto', offset: [0, 0], className: 'ee-map-tip' }
        );
        cm.on('click', () => {
          countrySelect.value = c.id;
          window.EEUI?.refreshSelect(countrySelect);
          populateCities(c.id);
          citySelect.value = ct.iata;
          window.EEUI?.refreshSelect(citySelect);
          activeFlightForMap = null;
          renderCurrentMode();
        });
      }
    }
    for (const [key, marker] of cityMarkers) {
      if (visibleCities.has(key)) continue;
      cityZoomLayer.removeLayer(marker);
      cityMarkers.delete(key);
    }
  }

  if (typeof L !== 'undefined' && document.getElementById('flightMap')) {
    map = L.map('flightMap', {
      zoomControl: false,
      fadeAnimation: !motionPreference.matches,
      markerZoomAnimation: !motionPreference.matches,
      zoomAnimation: !motionPreference.matches,
      inertia: true,
      inertiaDeceleration: 1700,
      inertiaMaxSpeed: 1600,
      easeLinearity: 0.12,
      wheelDebounceTime: 15,
      wheelPxPerZoomLevel: 70,
      zoomSnap: 1,
      zoomDelta: 1,
      minZoom: 2,
      maxBounds: [[-72, -180], [82, 180]],
      maxBoundsViscosity: 1.0
    }).setView([29, 34], 3);
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    window.EEBasemap?.(map, { renderWorldCopies: false });
    routeLayers.addTo(map);
    cityZoomLayer.addTo(map);
    let cityRefreshFrame;
    map.on('zoomend moveend', () => {
      cancelAnimationFrame(cityRefreshFrame);
      cityRefreshFrame = requestAnimationFrame(() => {
        renderZoomCities();
        cityZoomLayer.eachLayer((l) => { if (typeof l.redraw === 'function') l.redraw(); });
        routeLayers.eachLayer((l) => { if (typeof l.redraw === 'function') l.redraw(); });
      });
    });
    if ('ResizeObserver' in window) {
      new ResizeObserver(() => map.invalidateSize({ animate: false, pan: false, debounceMoveend: true }))
        .observe(map.getContainer());
    }

    data.countries.filter((c) => c.popular).forEach((c) => {
      const dot = L.circleMarker([c.lat, c.lng], {
        radius: 5,
        color: '#eebc45',
        weight: 1.5,
        fillColor: '#101216',
        fillOpacity: 0.9
      }).addTo(map);
      dot.bindTooltip(
        `${getCountryFlagHtml(c.code)}<span>${c.name} · ${c.cities.length} ${c.cities.length > 1 ? 'مدن' : 'مدينة'}</span>`,
        { direction: 'top', offset: [0, -8], className: 'ee-map-tip' }
      );
      dot.on('click', () => {
        countrySelect.value = c.id;
        window.EEUI?.refreshSelect(countrySelect);
        populateCities(c.id);
        activeFlightForMap = null;
        renderCurrentMode();
      });
    });
  }

  function makePinMarker(latlng, html, cls, zOffset) {
    const icon = L.divIcon({
      className: '',
      html: `<div class="fl-pin ${cls}">${html}</div>`,
      iconSize: [128, 26],
      iconAnchor: [64, 13]
    });
    return L.marker(latlng, { icon, zIndexOffset: zOffset }).addTo(routeLayers);
  }

  function makeDotPinMarker(latlng, html, cls, translateCss, zOffset) {
    const icon = L.divIcon({
      className: '',
      html: `<div style="position:relative;width:10px;height:10px;"><div style="width:10px;height:10px;border-radius:50%;background:var(--ice);border:2px solid #fff;box-shadow:0 0 0 3px rgba(238,188,69,.28);"></div><div class="fl-pin ${cls}" style="position:absolute;top:50%;left:50%;transform:${translateCss};">${html}</div></div>`,
      iconSize: [10, 10],
      iconAnchor: [5, 5]
    });
    return L.marker(latlng, { icon, zIndexOffset: zOffset }).addTo(routeLayers);
  }

  let planeAnimId = null;
  let lastPlaneDestKey = '';
  let lastBoundsKey = '';

  function startLiveArcPlane(segments, destKey) {
    if (planeAnimId) { cancelAnimationFrame(planeAnimId); planeAnimId = null; }
    if (motionPreference.matches || !segments.length || !map) return;
    if (lastPlaneDestKey === destKey) return;
    lastPlaneDestKey = destKey;

    const planeIcon = L.divIcon({
      className: 'fl-live-plane',
      html: `<svg width="20" height="20" viewBox="0 0 24 24" fill="#eebc45" stroke="#070708" stroke-width="1.2"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });
    const marker = L.marker(segments[0][0], { icon: planeIcon, interactive: false, zIndexOffset: 1100 }).addTo(routeLayers);
    const jetTrail = L.polyline([], {
      color: '#ffe599',
      weight: 2.6,
      opacity: 0.72,
      dashArray: '4 5',
      interactive: false
    }).addTo(routeLayers);
    const caiRing = L.circleMarker(segments[segments.length - 1][2], {
      radius: 6,
      color: '#eebc45',
      weight: 2,
      opacity: 0,
      fillOpacity: 0,
      interactive: false
    }).addTo(routeLayers);
    const totalPts = [];
    segments.forEach(([a, m, b]) => {
      for (let i = 0; i <= 80; i++) {
        const t = i / 80;
        const lat = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * m[0] + t * t * b[0];
        const lng = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * m[1] + t * t * b[1];
        totalPts.push([lat, lng]);
      }
    });

    const durationMs = segments.length > 1 ? 5200 : 3800;
    const pauseMs = 900;
    const cycleMs = durationMs + pauseMs;
    const startTime = performance.now();
    const step = (now) => {
      if (!routeLayers.hasLayer(marker)) return;
      const elapsed = Math.max(0, now - startTime) % cycleMs;
      const progress = Math.max(0, Math.min(1, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - progress, 2);
      const idx = Math.max(0, Math.min(totalPts.length - 2, Math.floor(eased * (totalPts.length - 1))));
      const cur = totalPts[idx];
      const next = totalPts[idx + 1] || cur;
      if (cur && Number.isFinite(cur[0]) && Number.isFinite(cur[1])) {
        marker.setLatLng(cur);
        jetTrail.setLatLngs(totalPts.slice(Math.max(0, idx - 14), idx + 1));
      }
      const el = marker.getElement();
      if (el) el.style.opacity = elapsed > durationMs ? '0.25' : '1';
      if (elapsed > durationMs) {
        const pT = (elapsed - durationMs) / pauseMs;
        caiRing.setRadius(6 + pT * 18);
        caiRing.setStyle({ opacity: Math.max(0, 0.85 * (1 - pT)) });
      } else {
        caiRing.setStyle({ opacity: 0 });
      }
      const svgEl = el?.querySelector('svg');
      if (svgEl && (next[0] !== cur[0] || next[1] !== cur[1])) {
        const angle = (Math.atan2(next[1] - cur[1], next[0] - cur[0]) * 180) / Math.PI;
        svgEl.style.transform = `rotate(${angle.toFixed(1)}deg)`;
      }
      planeAnimId = requestAnimationFrame(step);
    };
    planeAnimId = requestAnimationFrame(step);
  }

  function sweepFlightArcs() {
    if (motionPreference.matches) return;
    requestAnimationFrame(() => {
      routeLayers.eachLayer((layer) => {
        if (typeof layer.getElement !== 'function') return;
        const el = layer.getElement();
        if (!el || !el.classList?.contains('fl-arc') || typeof el.getTotalLength !== 'function') return;
        const len = Math.max(1, Math.round(el.getTotalLength()));
        el.style.transition = 'none';
        el.style.strokeDasharray = `${len} ${len}`;
        el.style.strokeDashoffset = `${len}`;
        void el.getBoundingClientRect();
        el.style.transition = 'stroke-dashoffset .72s cubic-bezier(.16, 1, .3, 1)';
        el.style.strokeDashoffset = '0';
        const restore = () => {
          el.style.transition = '';
          el.style.strokeDasharray = '';
          el.style.strokeDashoffset = '';
        };
        el.addEventListener('transitionend', restore, { once: true });
        setTimeout(restore, 800);
      });
    });
  }

  function pulseAirportPair(originLatLng, caiLatLng) {
    if (motionPreference.matches || !map) return;
    [originLatLng, caiLatLng].forEach((pt) => {
      if (!pt) return;
      const ring = L.circleMarker(pt, {
        radius: 6,
        color: '#eebc45',
        weight: 2.2,
        opacity: 0.95,
        fillColor: '#eebc45',
        fillOpacity: 0.25,
        interactive: false
      }).addTo(routeLayers);
      const t0 = performance.now();
      const anim = (now) => {
        const p = Math.min(1, (now - t0) / 850);
        if (!routeLayers.hasLayer(ring)) return;
        ring.setRadius(6 + p * 24);
        ring.setStyle({ opacity: 0.95 * (1 - p), fillOpacity: 0.25 * (1 - p) });
        if (p < 1) requestAnimationFrame(anim);
        else routeLayers.removeLayer(ring);
      };
      requestAnimationFrame(anim);
    });
  }

  function drawFlightPath(country, city, flight) {
    if (!map || !country || !city) return;
    const routeKey = ['air', country.id, city.iata, flight?.transitHub?.iata, flight?.flightCode, language()].join(':');
    if (renderedRouteKey === routeKey) return;
    renderedRouteKey = routeKey;
    lastPlaneDestKey = '';
    if (planeAnimId) { cancelAnimationFrame(planeAnimId); planeAnimId = null; }
    map.stop();
    routeLayers.clearLayers();

    const start = [city.lat, city.lng];
    const cai = [data.airport.lat, data.airport.lng];
    const hasLandAir = Boolean(flight && flight.type === 'land-air' && flight.landHub);
    const hasHub = Boolean(flight && flight.type === 'transit' && flight.transitHub);
    const hubObj = hasLandAir ? flight.landHub : (hasHub ? flight.transitHub : null);
    const boundsCoords = hubObj ? [start, [hubObj.lat, hubObj.lng], cai] : [start, cai];
    const minLng = Math.min(...boundsCoords.map((b) => b[1]));
    const maxLng = Math.max(...boundsCoords.map((b) => b[1]));

    const originIsWest = city.lng <= minLng + 1 && city.lng < data.airport.lng - 2;
    const originIsEast = city.lng >= maxLng - 1 && city.lng > data.airport.lng + 2;
    const originTr = originIsWest
      ? 'translate(9px,-50%)'
      : originIsEast
        ? 'translate(calc(-100% - 9px),-50%)'
        : 'translate(-50%,calc(-100% - 8px))';

    makeDotPinMarker(start, `${getCountryFlagHtml(country.code)}<span>${cityName(city)} (${city.iata})</span>`, 'active', originTr, 900);

    let caiTr = 'translate(-50%,10px)';
    if (hasLandAir) {
      const hub = [flight.landHub.lat, flight.landHub.lng];
      const seg2Mid = [(hub[0] + cai[0]) / 2 + Math.abs(hub[1] - cai[1]) * 0.08, (hub[1] + cai[1]) / 2];

      L.polyline([start, hub], { color: '#fb923c', weight: 3.5, opacity: 0.92, dashArray: '6 6' }).addTo(routeLayers);
      L.polyline([hub, seg2Mid, cai], { color: '#eebc45', weight: 3.5, opacity: 0.95, className: 'fl-arc' }).addTo(routeLayers);
      startLiveArcPlane([[hub, seg2Mid, cai]], `${flight.landHub.iata}-CAI`);

      const hubIsEast = hub[1] >= maxLng - 1 && hub[1] > data.airport.lng + 2;
      const hubTr = hubIsEast ? 'translate(calc(-100% - 9px),calc(-100% - 6px))' : 'translate(-50%,calc(-100% - 8px))';
      makeDotPinMarker(hub, `${t('مطار الربط','Hub Airport')}: ${cityName(flight.landHub)} (${flight.landHub.iata})`, 'fl-pin-hub', hubTr, 950);

      if (mapBadge) {
        mapBadge.textContent = `${t('بري + جوي','Land + Air')}: ${cityName(city)} ← ${cityName(flight.landHub)} (${flight.landHub.iata}) ← ${cairo()} (${flight.flightCode})`;
      }
    } else if (hasHub) {
      const hub = [flight.transitHub.lat, flight.transitHub.lng];
      const seg1Mid = [(start[0] + hub[0]) / 2 + Math.abs(start[1] - hub[1]) * 0.08, (start[1] + hub[1]) / 2];
      const seg2Mid = [(hub[0] + cai[0]) / 2 + Math.abs(hub[1] - cai[1]) * 0.08, (hub[1] + cai[1]) / 2];

      L.polyline([start, seg1Mid, hub], { color: '#38bdf8', weight: 3, opacity: 0.9, className: 'fl-arc' }).addTo(routeLayers);
      L.polyline([hub, seg2Mid, cai], { color: '#eebc45', weight: 3.5, opacity: 0.95, className: 'fl-arc' }).addTo(routeLayers);
      startLiveArcPlane([[start, seg1Mid, hub], [hub, seg2Mid, cai]], `${city.iata}-${flight.transitHub.iata}`);

      const hubIsEast = hub[1] >= maxLng - 1 && hub[1] > data.airport.lng + 2;
      const hubTr = hubIsEast ? 'translate(calc(-100% - 9px),calc(-100% - 6px))' : 'translate(-50%,calc(-100% - 8px))';
      makeDotPinMarker(hub, `${t('ترانزيت','Connection','Correspondance')}: ${cityName(flight.transitHub)}`, 'fl-pin-hub', hubTr, 950);

      if (mapBadge) {
        mapBadge.textContent = `${t('مسار جوي','Flight route','Itinéraire aérien')}: ${flight.flightCode} (${[cityName(city), cityName(flight.transitHub), cairo()].join(arrow())})`;
      }
    } else {
      const mid = [(start[0] + cai[0]) / 2 + Math.abs(start[1] - cai[1]) * 0.1, (start[1] + cai[1]) / 2];
      L.polyline([start, mid, cai], { color: '#eebc45', weight: 3.5, opacity: 0.95, className: 'fl-arc' }).addTo(routeLayers);
      startLiveArcPlane([[start, mid, cai]], `${city.iata}-CAI`);
      caiTr = originIsEast ? 'translate(9px,4px)' : 'translate(-50%,10px)';
      if (mapBadge) {
        mapBadge.textContent = `${t('رحلة مباشرة','Direct flight','Vol direct')}: ${cityName(city)} (${city.iata})${arrow()}${cairo()} (CAI)`;
      }
    }

    makeDotPinMarker(cai, `${cairo()} (CAI)`, 'fl-pin-cai', caiTr, 1000);
    sweepFlightArcs();
    pulseAirportPair(start, cai);
    const boundsKey = boundsCoords.map((c) => `${c[0].toFixed(2)},${c[1].toFixed(2)}`).join('|');
    if (lastBoundsKey !== boundsKey) {
      lastBoundsKey = boundsKey;
      map.invalidateSize({ pan: false });
      map.fitBounds(L.latLngBounds(boundsCoords), {
        paddingTopLeft: [46, 66],
        paddingBottomRight: [46, 56],
        maxZoom: 6,
        animate: false
      });
    }
    renderZoomCities();
  }

  function renderOverlandMode() {
    const { country, arrDate, depDate, days } = getSelectedContext();
    if (!country) return;
    const ov = country.overland;
    const tr = value => window.EEI18N.t(value);

    if (stayDaysVal) stayDaysVal.textContent = days ? `${days} ${t('يوم',days === 1 ? 'day' : 'days')}` : t('حدد التواريخ','Choose dates');
    if (routeCountLabel) routeCountLabel.textContent = t('حالة المسار البري:','Overland availability:');
    if (routeFlightsCount) routeFlightsCount.textContent = ov ? `${ov.countriesPassed.length} ${t('دول','countries')} · ${landEstimate(ov.estimatedHours,t('ساعة','h'))}` : t('غير متاح برياً','Unavailable by land');

    if (flightsBoardSection) flightsBoardSection.style.display = 'none';
    if (overlandBoard) overlandBoard.classList.add('active');

    const routeKey = 'overland:' + country.id + ':' + language();
    const plotRoute = map && renderedRouteKey !== routeKey;
    if (plotRoute) {
      renderedRouteKey = routeKey;
      map.stop();
      routeLayers.clearLayers();
    }
    if (!ov) {
      if (plotRoute) {
        const cai = [data.airport.lat, data.airport.lng];
        makePinMarker([country.lat, country.lng], `${getCountryFlagHtml(country.code)}<span>${country.name}</span>`, 'active', 900);
        makePinMarker(cai, 'القاهرة (مصر)', 'fl-pin-cai', 1000);
        map.fitBounds(L.latLngBounds([[country.lat, country.lng], cai]), { padding: [55, 55], animate: false });
        renderZoomCities();
      }
      if (mapBadge) mapBadge.textContent = `${t('لا يوجد ربط بري مباشر','No direct overland connection')} · ${countryName(country)}`;
      overlandBoard.innerHTML = `
        <div style="text-align:center;padding:12px 6px;">
          <h3 style="color:var(--ice);font-size:20px;margin-bottom:8px;">${t('لا يتوفر مسار بري','No overland route available')} · ${countryName(country)}${arrow()}${cairo()}</h3>
          <p style="color:var(--titanium-dim);font-size:14px;max-width:620px;margin:0 auto 16px;">
            ${t('يمكنك استعراض رحلات الطيران المتوفرة وموازنتها.','You can browse and compare available flights.')}
          </p>
          <button type="button" class="btn btn-primary" id="switchAirFromOvBtn">
            <span class="dm" aria-hidden="true"></span>${t('عرض رحلات الطيران','Show flights')} · ${countryName(country)}
          </button>
        </div>
      `;
      document.getElementById('switchAirFromOvBtn')?.addEventListener('click', () => switchMode('air'));
      return;
    }

    // Draw overland polyline + waypoints on map
    if (plotRoute) {
      const coords = ov.waypoints.map((w) => [w.lat, w.lng]);
      L.polyline(coords, { color: '#eebc45', weight: 4, opacity: 0.92, className: 'fl-arc' }).addTo(routeLayers);

      ov.waypoints.forEach((w, idx) => {
        let marker;
        if (idx === 0) {
          marker = makePinMarker([w.lat, w.lng], `<span>1. ${tr(w.name)}</span>`, 'active', 960);
        } else if (idx === ov.waypoints.length - 1) {
          const destIcon = L.divIcon({
            className: '',
            html: `<div style="position:relative;width:10px;height:10px;"><div style="width:10px;height:10px;border-radius:50%;background:var(--ice);border:2px solid #fff;"></div><div class="fl-pin fl-pin-cai" style="position:absolute;top:50%;left:50%;transform:translate(calc(-100% - 9px),-50%);"><span>${idx + 1}. ${tr(w.name)}</span></div></div>`,
            iconSize: [10, 10],
            iconAnchor: [5, 5]
          });
          marker = L.marker([w.lat, w.lng], { icon: destIcon, zIndexOffset: 1000 }).addTo(routeLayers);
        } else {
          const fill = w.type === 'ferry' ? '#38bdf8' : (w.type === 'border' ? '#f59e0b' : '#eebc45');
          marker = L.circleMarker([w.lat, w.lng], {
            radius: 5,
            color: '#ffffff',
            weight: 1.5,
            fillColor: fill,
            fillOpacity: 1
          }).addTo(routeLayers);
          marker.bindTooltip(`${idx + 1}. ${tr(w.name)} (${tr(w.country)})`, { direction: 'top', offset: [0, -6] });
        }
        marker.bindPopup(`<strong>${idx + 1}. ${tr(w.name)} (${tr(w.country)})</strong><br><small style="color:#9aa1ac">${tr(w.note || '')}</small>`);
      });

      if (mapBadge) mapBadge.textContent = `${t('المسار البري','Overland route','Itinéraire terrestre')}: ${landRoute(ov)}`;
      map.fitBounds(L.latLngBounds(coords), { paddingTopLeft: [46, 62], paddingBottomRight: [46, 52], animate: false });
      renderZoomCities();
    }

    const qBook = new URLSearchParams({
      service: 'car',
      country: `${country.name} (وصول بري)`,
      route: `رحلة برية عبر: ${ov.countriesPassed.join(' ← ')} | المسافة: ${ov.distanceKm}`,
      arr: arrDate,
      dep: depDate
    });

    overlandBoard.innerHTML = `
      <div class="board-head" style="margin-bottom:14px;">
        <h2 style="display:flex;align-items:center;gap:10px;">
          ${getCountryFlagHtml(country.code)}
          <span>${t('المسار البري من','Overland route from')} ${tr(ov.originCity)} (${countryName(country)})${arrow()}${cairo()}</span>
        </h2>
        <a href="/booking?${qBook.toString()}" class="car-book-btn" style="text-decoration:none;display:inline-flex;align-items:center;padding:0 18px;">
          ${t('احجز سيارة للاستقبال عند الوصول للقاهرة','Book a pickup in Cairo')}
        </a>
      </div>
      <p style="color:var(--titanium);font-size:14.5px;line-height:1.75;">${tr(ov.summary)}</p>
      <div style="margin-top:12px;">
        <span style="font-size:13px;color:var(--titanium-dim);font-weight:700;">${t('الدول التي تمر بها خلال المسار:','Countries along the route')}</span>
        <div class="country-route-strip">
          ${ov.countriesPassed.map((cname) => `<span class="route-country-pill">${tr(cname)}</span>`).join('<span style="color:var(--ice);font-weight:700;">←</span>')}
        </div>
      </div>
      <div class="ov-stats">
        <div class="ov-stat"><small>${t('المسافة التقديرية','Estimated distance')}</small><strong>${landEstimate(ov.distanceKm,'km')}</strong></div>
        <div class="ov-stat"><small>${t('الزمن المتوقع','Estimated time')}</small><strong>${landEstimate(ov.estimatedHours,t('ساعة','h'))}</strong></div>
        <div class="ov-stat"><small>${t('أهم المعابر والعبّارات','Main crossings and ferries')}</small><strong style="font-size:13.5px;color:var(--white);">${ov.borderCrossings.map(tr).join(' · ')}</strong></div>
      </div>
      <div class="overland-steps">
        ${ov.waypoints.map((w, idx) => `
          <div class="overland-step">
            <span class="overland-dot">${idx + 1}</span>
            <div>
              <strong style="color:var(--white);font-size:14px;">${tr(w.name)} <span style="color:var(--ice);font-size:12px;">(${tr(w.country)})</span></strong>
              <p style="font-size:12.5px;color:var(--titanium-dim);margin-top:2px;">${tr(w.note || '')}</p>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="comfort-rule" style="margin-top:14px;">
        <svg class="ico ico-gold" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
        <span>${t('نصيحة EIGHTY EIGHT:','EIGHTY EIGHT travel tip:')} ${tr(ov.tips)}</span>
      </div>
    `;
  }

  function renderAirMode() {
    if (flightsBoardSection) flightsBoardSection.style.display = 'block';
    if (overlandBoard) overlandBoard.classList.remove('active');
    if (routeCountLabel) routeCountLabel.textContent = t('الرحلات المتوفرة بالمسار:', 'Flights on this route:', 'Vols sur ce trajet :');

    const { country, city, days } = getSelectedContext();
    if (!country || !city) return;

    const allCityFlights = ensureCityFlights(country, city);
    const landAirFlights = buildLandAirFlights(country, city);
    const sortBy = sortSelect?.value || 'fastest';
    const filterQ = (scheduleFilter?.value || '').trim().toLowerCase();
    const filterCompact = filterQ.replace(/\s+/g, '');

    if (scheduleFilter) scheduleFilter.disabled = !allCityFlights.length && !landAirFlights.length;

    const hasDirectAvail = allCityFlights.some((f) => f.type === 'direct');
    const useLandAir = activeFlightType === 'land-air' || (activeFlightType === 'all' && !allCityFlights.length && landAirFlights.length > 0);
    const sourcePool = useLandAir ? landAirFlights : allCityFlights;
    let flights = sourcePool.filter((f) => {
      if (!useLandAir) {
        if (activeFlightType === 'all') {
          if (hasDirectAvail && !filterQ && f.type === 'transit') return false;
        } else if (f.type !== activeFlightType) {
          return false;
        }
      }
      if (!filterQ) return true;
      const arName = String(f.airline || '').toLowerCase();
      const dispName = String(airlineName(f) || '').toLowerCase();
      const fCode = String(f.flightCode || '').toLowerCase().replace(/\s+/g, '');
      const aCode = String(f.airlineCode || '').toLowerCase();
      return arName.includes(filterQ) || dispName.includes(filterQ) || fCode.includes(filterCompact) || aCode.includes(filterCompact);
    });

    if (sortBy === 'fastest') {
      flights.sort((a, b) => (a.durationMinutes || 999) - (b.durationMinutes || 999));
    } else if (sortBy === 'direct') {
      flights.sort((a, b) => (a.type === b.type ? (a.durationMinutes || 999) - (b.durationMinutes || 999) : a.type === 'direct' ? -1 : 1));
    } else if (sortBy === 'airline') {
      flights.sort((a, b) => airlineName(a).localeCompare(airlineName(b), language()));
    }

    if (stayDaysVal) stayDaysVal.textContent = days ? `${days} ${t('يوم','days','jours')}` : t('حدد التواريخ','Choose dates','Choisissez les dates');
    if (routeFlightsCount) routeFlightsCount.textContent = `${allCityFlights.length} ${t('رحلات','flights','vols')}`;
    if (boardTitle) {
      const heading = t('الرحلات المتوفرة','Available flights','Vols disponibles');
      boardTitle.innerHTML = `${getCountryFlagHtml(country.code)}<span>${heading} · ${cityName(city)} (${city.iata})${arrow()}${cairo()} (CAI)</span>`;
    }

    if (!activeFlightForMap || !sourcePool.some((f) => (f.id || f.flightCode) === (activeFlightForMap.id || activeFlightForMap.flightCode))) {
      activeFlightForMap = flights[0] || sourcePool[0] || null;
    }
    drawFlightPath(country, city, activeFlightForMap);

    const groups = new Map();
    for (const f of flights) {
      const key = f.airlineCode || f.airline || 'OTHER';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(f);
    }

    if (scheduleStatus) {
      const selDate = scheduleDate?.value ? `${scheduleDate.value} · ` : '';
      scheduleStatus.textContent = flights.length
        ? `${selDate}${flights.length} ${t('رحلة معتمدة لدى','scheduled flights across','vols programmés sur')} ${groups.size} ${t('ناقل جوي','airlines','compagnies')}`
        : t('لا توجد رحلات مطابقة للبحث الحالي.', 'No flights match your filter.', 'Aucun vol correspondant.');
    }

    if (!flights.length) {
      flightsListEl.classList.remove('flight-carrier-groups');
      flightsListEl.innerHTML = `<div class="flight-card" style="grid-column:1/-1;text-align:center;">${t('لا توجد رحلات رسمية متاحة حالياً على هذا الفلتر — جرّب تاريخاً آخر أو اختر المباشر.', 'No official scheduled flights for this filter — try another date or switch to Direct.', 'Aucun vol officiel pour ce filtre.')}</div>`;
      return;
    }

    const renderFlightRow = (f) => {
      const fid = f.id || f.flightCode;
      const isCmp = compareFlights.some((item) => (item.id || item.flightCode) === fid);
      const isActiveMap = (activeFlightForMap?.id || activeFlightForMap?.flightCode) === fid;
      const depTxt = language() === 'ar' ? (f.departTime || '—') : String(f.departTime || '—').replace('ص', 'AM').replace('م', 'PM');
      const arrTxt = language() === 'ar' ? (f.arriveTime || '—') : String(f.arriveTime || '—').replace('ص', 'AM').replace('م', 'PM');
      const durTxt = language() === 'ar' ? (f.duration || '') : (f.durationMinutes ? `${Math.floor(f.durationMinutes / 60)}h ${String(f.durationMinutes % 60).padStart(2, '0')}m` : '');
      const leg1Code = f.leg1Code || f.flightCode;
      const leg2Label = f.leg2Code || airlineName(f);
      const transitLegsHtml = f.type === 'land-air' && f.landHub
        ? `
          <div class="fr-transit-legs">
            <div class="fr-leg">
              <span class="fr-leg-badge">${t('1. بري','1. Land')}</span>
              <span>${cityName(city)} (${city.iata}) ${arrow()} ${cityName(f.landHub)} (${f.landHub.iata})</span>
              <small style="color:var(--titanium-dim);">~${f.landHub.roadKm} ${t('كم','km')} · ${f.landHub.roadDuration}</small>
            </div>
            <div class="fr-leg">
              <span class="fr-leg-badge gold">${t('2. جوي','2. Air')}</span>
              <strong><bdi>${escapeHtml(f.flightCode)}</bdi></strong>
              <span>${f.landHub.iata} ${arrow()} CAI (${terminal(f)})</span>
            </div>
          </div>
        `
        : f.type === 'transit' && f.transitHub
        ? `
          <div class="fr-transit-legs">
            <div class="fr-leg">
              <span class="fr-leg-badge">${t('الرحلة 1','Leg 1')}</span>
              <strong><bdi>${escapeHtml(leg1Code)}</bdi></strong>
              <span>${city.iata} ${arrow()} ${f.transitHub.iata} (${cityName(f.transitHub)})</span>
            </div>
            <div class="fr-leg-layover">${t('توقف للانتظار','Layover')}: ${escapeHtml(f.transitHub.layover || '—')}</div>
            <div class="fr-leg">
              <span class="fr-leg-badge gold">${t('الرحلة 2','Leg 2')}</span>
              <strong><bdi>${escapeHtml(leg2Label)}</bdi></strong>
              <span>${f.transitHub.iata} ${arrow()} CAI (${terminal(f)})</span>
            </div>
          </div>
        `
        : '';
      const badgeText = f.type === 'direct'
        ? t('مباشر','Direct','Direct')
        : f.type === 'land-air'
          ? t('بري + جوي','Land + Air')
          : t('ترانزيت · رحلتان','2 Legs · 1 Stop','2 vols');
      const originBadge = f.type === 'land-air' && f.landHub ? f.landHub.iata : city.iata;
      return `
        <article class="flight-card flight-rect ticks ${isActiveMap ? 'selected' : ''}">
          <span class="tk" aria-hidden="true"></span>
          <div class="fr-meta">
            <bdi class="fc-code">${escapeHtml(f.flightCode)}</bdi>
            <div class="fr-sub">
              <span class="fc-type ${f.type === 'land-air' ? 'transit' : f.type}">${badgeText}</span>
              <span class="fc-aircraft">${escapeHtml(f.aircraft || t('طائرة دولية', 'International aircraft'))}</span>
            </div>
          </div>
          <div class="fr-route">
            <div class="fr-time"><strong>${escapeHtml(depTxt)}</strong><small>${originBadge}</small></div>
            <div class="fr-line">
              <span>${escapeHtml(durTxt)}</span>
              <small>${terminal(f)}</small>
            </div>
            <div class="fr-time"><strong>${escapeHtml(arrTxt)}</strong><small>CAI</small></div>
          </div>
          ${transitLegsHtml}
          <div class="fr-actions">
            <button type="button" class="car-book-btn" data-book-flight="${escapeHtml(fid)}">${t('احجز كمفورت + سيارة', 'Book Comfort + car', 'Réserver')}</button>
            <button type="button" class="car-3d-btn" data-map-flight="${escapeHtml(fid)}">${t('المسار', 'Route', 'Trajet')}</button>
          </div>
        </article>
      `;
    };

    const sortedGroups = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
    const INITIAL_LIMIT = window.innerWidth >= 1024 ? 3 : (window.innerWidth >= 660 ? 2 : 1);
    const CARRIER_LIMIT = 4;
    const renderCarrierBlock = ([carrierCode, group]) => {
      const hasMore = group.length > INITIAL_LIMIT;
      const visibleRows = hasMore ? group.slice(0, INITIAL_LIMIT) : group;
      return `
        <div class="fc-carrier-block">
          <div class="fc-carrier-bar">
            <div class="fc-carrier-id">
              ${getAirlineLogo(carrierCode, group[0].airline)}
              <strong>${escapeHtml(airlineName(group[0]))}</strong>
              <span class="fc-carrier-term">${terminal(group[0])}</span>
            </div>
            <span class="fc-group-count">${group.length} ${group.length === 1 ? t('رحلة','flight','vol') : t('رحلات','flights','vols')}</span>
          </div>
          <div class="fc-carrier-rows">${visibleRows.map(renderFlightRow).join('')}</div>
          ${hasMore ? `<button type="button" class="fc-carrier-more-btn" data-expand-carrier="${escapeHtml(carrierCode)}">${t(`عرض المزيد (${group.length - INITIAL_LIMIT} رحلات إضافية)`, `Show more (${group.length - INITIAL_LIMIT} more)`, `Voir plus (${group.length - INITIAL_LIMIT})`)}</button>` : ''}
        </div>
      `;
    };
    const bindExpandCarriers = (root) => {
      root.querySelectorAll('[data-expand-carrier]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.expandCarrier;
          const fullGroup = groups.get(code);
          const rowsWrap = btn.previousElementSibling;
          if (fullGroup && rowsWrap) {
            rowsWrap.classList.add('is-expanded');
            rowsWrap.innerHTML = fullGroup.map(renderFlightRow).join('');
          }
          btn.remove();
        });
      });
    };

    const visibleGroups = sortedGroups.slice(0, CARRIER_LIMIT);
    const extraGroups = sortedGroups.slice(CARRIER_LIMIT);
    flightsListEl.classList.add('flight-carrier-groups');
    flightsListEl.innerHTML = visibleGroups.map(renderCarrierBlock).join('') +
      (extraGroups.length ? `<button type="button" class="fc-carrier-more-btn" id="expandAllCarriersBtn">${t(`عرض بقية الشركات (${extraGroups.length} شركات إضافية)`, `Show remaining airlines (${extraGroups.length})`, `Voir ${extraGroups.length} autres compagnies`)}</button>` : '');
    bindExpandCarriers(flightsListEl);

    document.getElementById('expandAllCarriersBtn')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const frag = document.createElement('div');
      frag.innerHTML = extraGroups.map(renderCarrierBlock).join('');
      bindExpandCarriers(frag);
      while (frag.firstElementChild) {
        frag.firstElementChild.classList.add('is-newly-expanded');
        flightsListEl.insertBefore(frag.firstElementChild, btn);
      }
      btn.remove();
    });
  }

  function renderSmartAdvice(country, city) {
    if (!adviceEl || !country) return;
    const allFlights = (city?.flights || []).filter((flight) => flight.status !== 'cancelled');
    const directFlights = allFlights.filter((f) => f.type === 'direct').sort((a, b) => (a.durationMinutes || 999) - (b.durationMinutes || 999));
    const transitFlights = allFlights.filter((f) => f.type === 'transit').sort((a, b) => (a.durationMinutes || 999) - (b.durationMinutes || 999));
    const landAirFlights = buildLandAirFlights(country, city);
    const bestCityDirect = directFlights.find((f) => (f.id || f.flightCode) === (activeFlightForMap?.id || activeFlightForMap?.flightCode)) || directFlights[0] || null;
    const ov = country.overland;
    const originName = city ? cityName(city) : countryName(country);
    const wantsLandAir = activeFlightType === 'land-air' || (!allFlights.length && landAirFlights.length > 0 && activeFlightType === 'all');
    const wantsTransit = !wantsLandAir && (activeFlightType === 'transit' || (!directFlights.length && transitFlights.length > 0));

    const carrierSource = wantsLandAir ? landAirFlights : (wantsTransit ? transitFlights : directFlights);
    const carrierMap = new Map();
    const carrierCounts = new Map();
    carrierSource.forEach((f) => {
      const key = f.airlineCode || f.airline;
      if (!key) return;
      carrierCounts.set(key, (carrierCounts.get(key) || 0) + 1);
      if (!carrierMap.has(key)) carrierMap.set(key, f);
    });
    const sortedCarriers = Array.from(carrierMap.entries())
      .sort((a, b) => (carrierCounts.get(b[0]) || 0) - (carrierCounts.get(a[0]) || 0))
      .map(([, f]) => f);
    const activeFilterQ = (scheduleFilter?.value || '').trim().toLowerCase();
    const STRIP_LIMIT = 6;
    const renderCarrierChip = (f, extraHidden = false) => {
      const aName = airlineName(f);
      const isSelected = activeFilterQ && (activeFilterQ === String(f.airline || '').toLowerCase() || activeFilterQ === String(aName || '').toLowerCase() || activeFilterQ === String(f.airlineCode || '').toLowerCase());
      return `
        <button type="button" class="advice-carrier-chip ${isSelected ? 'active' : ''}" data-pick-carrier="${escapeHtml(f.airline || aName)}"${extraHidden ? ' data-extra-carrier hidden' : ''}>
          ${getAirlineLogo(f.airlineCode, f.airline)}
          <span>${escapeHtml(aName)}</span>
        </button>
      `;
    };
    const extraCarrierCount = Math.max(0, sortedCarriers.length - STRIP_LIMIT);
    const carriersStripHtml = sortedCarriers.map((f, i) => renderCarrierChip(f, i >= STRIP_LIMIT)).join('') +
      (extraCarrierCount ? `<button type="button" class="advice-carrier-chip" id="adviceMoreCarriers">+ ${extraCarrierCount} ${t('شركات','more')}</button>` : '');

    const routeCards = [];
    if (activeMode === 'air' && !wantsTransit && bestCityDirect) {
      routeCards.push(`
        <button type="button" class="smart-route-opt active" data-pick-route="direct" data-flight-code="${bestCityDirect.id || bestCityDirect.flightCode}">
          <span class="sr-badge gold">${t('مباشر · الأسرع','Direct · Fastest')}</span>
          <strong>${originName}${arrow()}${cairo()} (CAI)</strong>
          <small><bdi>${escapeHtml(airlineName(bestCityDirect))}</bdi> · ${bestCityDirect.duration || ''} · ${terminal(bestCityDirect)}</small>
        </button>
      `);
    }

    if (activeMode === 'air' && wantsTransit && transitFlights.length) {
      transitFlights.slice(0, 3).forEach((tf) => {
        const fid = tf.id || tf.flightCode;
        const isActive = (activeFlightForMap?.id || activeFlightForMap?.flightCode) === fid;
        routeCards.push(`
          <button type="button" class="smart-route-opt ${isActive ? 'active' : ''}" data-pick-route="transit" data-flight-code="${fid}">
            <span class="sr-badge sky">${t('ترانزيت · توقف واحد','1-Stop Transit')}</span>
            <strong>${[originName, cityName(tf.transitHub), cairo()].filter(Boolean).join(arrow())}</strong>
            <small>${escapeHtml(airlineName(tf))} · ${tf.duration || ''} · ${t('انتظار','Layover')}: ${tf.transitHub?.layover || ''}</small>
          </button>
        `);
      });
    }

    if (activeMode === 'air' && wantsLandAir && landAirFlights.length) {
      const seenHub = new Set();
      landAirFlights.forEach((lf) => {
        if (seenHub.has(lf.landHub.iata)) return;
        seenHub.add(lf.landHub.iata);
        const fid = lf.id || lf.flightCode;
        const isActive = (activeFlightForMap?.id || activeFlightForMap?.flightCode) === fid;
        routeCards.push(`
          <button type="button" class="smart-route-opt ${isActive ? 'active' : ''}" data-pick-route="land-air" data-flight-code="${fid}">
            <span class="sr-badge gold">${t('بري + جوي مشترك','Combined Land + Air')}</span>
            <strong>${[originName, cityName(lf.landHub), cairo()].filter(Boolean).join(arrow())}</strong>
            <small>${t('برياً','Drive')} ~${lf.landHub.roadKm} ${t('كم','km')} (${lf.landHub.roadDuration}) · ${t('ثم طيران','then fly')} ${escapeHtml(airlineName(lf))}</small>
          </button>
        `);
      });
    }

    if (activeMode === 'overland' && ov) {
      routeCards.push(`
        <button type="button" class="smart-route-opt active" data-pick-route="overland">
          <span class="sr-badge dim">${t('وصول بري','Overland','Par voie terrestre')}</span>
          <strong>${landRoute(ov)}</strong>
          <small>${landEstimate(ov.distanceKm,'km')} · ${landEstimate(ov.estimatedHours,t('ساعة','h','h'))}</small>
        </button>
      `);
    }

    const activeTransit = wantsTransit ? (activeFlightForMap?.type === 'transit' ? activeFlightForMap : transitFlights[0]) : null;
    const advisorQuery = activeTransit
      ? `أخطط للسفر من ${originName} (${country.name}) إلى القاهرة عبر الترانزيت (${activeTransit.flightCode} — ${activeTransit.airline} عبر ${activeTransit.transitHub?.name || activeTransit.transitHub?.iata}). ما نصيحتك لأفضل توقيت وصول واستقبال كمفورت؟`
      : `أخطط للسفر من ${originName} (${country.name}) إلى القاهرة، ما أفضل توقيت للرحلة وما أنسب سيارة بالسائق وخدمة كمفورت بالمطار؟`;
    const advisorHref = `/advisor?q=${encodeURIComponent(advisorQuery)}`;

    adviceEl.innerHTML = `
      <div class="advice-main">
        <div class="advice-header">
          <h2>${getCountryFlagHtml(country.code)} <span>${t('وصول القاهرة من', 'Cairo Arrival from', 'Arrivée depuis')} ${originName}</span></h2>
          <div class="advice-badges">
            ${directFlights.length ? `<button type="button" class="advice-pill ${activeMode === 'air' && !wantsTransit && !wantsLandAir ? 'active' : ''}" data-advice-mode="direct">${directFlights.length} ${t('مباشر','direct','directs')}</button>` : ''}
            ${transitFlights.length ? `<button type="button" class="advice-pill sky ${activeMode === 'air' && wantsTransit ? 'active' : ''}" data-advice-mode="transit">${transitFlights.length} ${t('ترانزيت (1 توقف)','1-stop transit','1 escale')}</button>` : ''}
            ${landAirFlights.length ? `<button type="button" class="advice-pill ${activeMode === 'air' && wantsLandAir ? 'active' : ''}" data-advice-mode="land-air">${t('بري + جوي','Land + Air')}</button>` : ''}
            ${ov ? `<button type="button" class="advice-pill ${activeMode === 'overland' ? 'active' : ''}" data-advice-mode="overland">${t('وصول بري','Overland','Terrestre')}</button>` : ''}
            <a href="${advisorHref}" class="advice-pill advice-ai-link">${t('استشر المستشار','Ask advisor')}</a>
          </div>
        </div>
        ${activeMode === 'air' && carriersStripHtml ? `<div class="advice-carriers-strip"><span class="advice-carriers-label">${t('الشركات المستقبلة (اضغط للتصفية):','Airlines (click to filter):')}</span>${carriersStripHtml}</div>` : ''}
        ${routeCards.length ? `<div class="smart-routes-grid">${routeCards.join('')}</div>` : ''}
      </div>
    `;

    adviceEl.querySelectorAll('[data-advice-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.adviceMode;
        if (m === 'overland') {
          switchMode('overland');
          return;
        }
        activeFlightType = m === 'transit' ? 'transit' : (m === 'land-air' ? 'land-air' : 'all');
        document.querySelectorAll('[data-ftype]').forEach((b) => b.classList.toggle('active', b.dataset.ftype === activeFlightType));
        if (scheduleFilter) scheduleFilter.value = '';
        switchMode('air');
      });
    });

    document.getElementById('adviceMoreCarriers')?.addEventListener('click', (e) => {
      adviceEl.querySelectorAll('[data-extra-carrier]').forEach((el) => el.removeAttribute('hidden'));
      e.currentTarget.remove();
    });

    adviceEl.querySelectorAll('[data-pick-carrier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!scheduleFilter) return;
        const val = btn.dataset.pickCarrier || '';
        scheduleFilter.value = scheduleFilter.value.trim().toLowerCase() === val.toLowerCase() ? '' : val;
        renderAirMode();
        renderSmartAdvice(country, city);
      });
    });

    adviceEl.querySelectorAll('[data-pick-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modePick = btn.dataset.pickRoute;
        if (modePick === 'overland') {
          switchMode('overland');
          return;
        }
        const fCode = btn.dataset.flightCode;
        const foundFlight = allFlights.find((f) => (f.id || f.flightCode) === fCode) || landAirFlights.find((f) => (f.id || f.flightCode) === fCode);
        if (foundFlight) activeFlightForMap = foundFlight;
        switchMode('air');
      });
    });
  }

  function syncActiveCountryCard() {
    const activeCid = countrySelect?.value;
    gridEl?.querySelectorAll('.country-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.cid === activeCid);
    });
  }

  function renderCurrentMode() {
    const { country, city } = getSelectedContext();
    if (activeMode === 'overland') {
      renderOverlandMode();
    } else {
      renderAirMode();
    }
    renderSmartAdvice(country, city);
    syncActiveCountryCard();
  }

  function updatePlannerHeading() {
    if (!plannerHeading) return;
    plannerHeading.lastChild.textContent = activeMode === 'air'
      ? ' ' + t('حدد دولتك وتواريخ السفر','Select Your Country & Travel Dates','Choisissez votre pays et vos dates')
      : ' ' + t('اختر دولتك لعرض المسار البري','Choose your country to see the overland route','Choisissez votre pays pour voir le trajet terrestre');
  }

  function switchMode(mode) {
    activeMode = mode;
    if (airLookupBox) airLookupBox.hidden = mode !== 'air';
    if (cityFieldWrap) cityFieldWrap.style.display = mode === 'air' ? 'flex' : 'none';
    if (plannerHeading) {
      updatePlannerHeading();
    }
    renderCurrentMode();
  }

  // Free Smart Flight Lookup ("عندي رحلة بالفعل")
  let lookupTimer = null;
  let lookupSeq = 0;

  async function runFlightLookup() {
    if (!codeLookupInput || !pnrStatus) return;
    const raw = codeLookupInput.value.trim().toUpperCase();
    const compact = raw.replace(/[^A-Z0-9]/g, '');
    if (compact.length < 3) {
      pnrStatus.textContent = t(
        'أدخل رمز رحلتك (مثل SV 305 أو EK 927 أو MS 650) لتحديدها فوراً على الخريطة وتجهيز استقبال كمفورت.',
        'Enter your flight code (e.g. SV 305, EK 927, MS 650) to locate it on the map and set up Comfort.',
        'Saisissez votre code de vol (ex. SV 305, EK 927) pour le localiser sur la carte.'
      );
      return;
    }

    // 1. Instant local match across all curated flights
    let matched = null;
    for (const c of data.countries) {
      for (const ct of c.cities) {
        const f = (ct.flights || []).find((item) => item.flightCode.toUpperCase().replace(/\s+/g, '') === compact);
        if (f) { matched = { c, ct, f }; break; }
      }
      if (matched) break;
    }

    const seq = ++lookupSeq;
    if (!matched) {
      pnrStatus.textContent = t('جارٍ التعرف على الرحلة والناقل...', 'Looking up flight & carrier...', 'Recherche du vol en cours...');
      try {
        const res = await fetch(`/api/flights/lookup?code=${encodeURIComponent(raw)}`);
        const info = await res.json();
        if (seq !== lookupSeq) return;
        if (!info?.found || !info.flight) {
          pnrStatus.innerHTML = `<span style="color:#fbbf24;">${t('صيغة الرمز غير مكتملة — أدخل حرفين ثم أرقام مثل SV 305 أو EK 927.', 'Incomplete flight code — enter airline letters + number (e.g. SV 305).', 'Code incomplet — ex. SV 305.')}</span>`;
          return;
        }
        const targetCountry = (info.countryId && data.countries.find((x) => x.id === info.countryId)) || getSelectedContext().country;
        const targetCity = (info.cityIata && targetCountry?.cities.find((x) => x.iata === info.cityIata)) || targetCountry?.cities[0];
        if (targetCountry && targetCity) {
          const fObj = { ...info.flight, id: info.flight.flightCode };
          targetCity.flights = ensureCityFlights(targetCountry, targetCity);
          if (!targetCity.flights.some((x) => x.flightCode.replace(/\s+/g, '') === compact)) {
            targetCity.flights.unshift(fObj);
          }
          matched = { c: targetCountry, ct: targetCity, f: fObj, live: info.live };
        }
      } catch {
        if (seq !== lookupSeq) return;
      }
    }

    if (matched) {
      countrySelect.value = matched.c.id;
      window.EEUI?.refreshSelect(countrySelect);
      populateCities(matched.c.id);
      citySelect.value = matched.ct.iata;
      window.EEUI?.refreshSelect(citySelect);
      activeFlightType = 'all';
      document.querySelectorAll('[data-ftype]').forEach((b) => b.classList.toggle('active', b.dataset.ftype === 'all'));
      activeFlightForMap = matched.f;
      switchMode('air');

      const liveBadge = matched.live?.airborne
        ? `<div style="margin-top:4px;color:#38bdf8;font-size:12px;">• ${t('الرحلة في الجو حالياً','Flight currently airborne','Vol actuellement en vol')}${matched.live.altitudeFt ? ` (${matched.live.altitudeFt.toLocaleString()} ft)` : ''}</div>`
        : '';
      pnrStatus.innerHTML = `
        <div style="display:grid;gap:6px;">
          <span style="color:#4ade80;font-weight:700;">${escapeHtml(matched.f.flightCode)} — ${escapeHtml(airlineName(matched.f))}</span>
          <span>${escapeHtml(cityName(matched.ct))} (${matched.ct.iata})${arrow()}${cairo()} (CAI · ${terminal(matched.f)})</span>
          ${liveBadge}
          <button type="button" class="car-book-btn" id="pnrQuickBookBtn" style="margin-top:4px;min-height:36px;padding:6px 12px;">${t('اعتماد الرحلة وحجز كمفورت + سيارة','Book Comfort + car for this flight','Réserver Confort + voiture')}</button>
        </div>
      `;
      document.getElementById('pnrQuickBookBtn')?.addEventListener('click', () => {
        const { arrDate, depDate, days, pnr } = getSelectedContext();
        const q = new URLSearchParams({
          service: 'both',
          country: `${matched.c.name} (${matched.ct.name})`,
          flight: `${matched.f.flightCode} - ${matched.f.airline}`,
          pnr: pnr || '',
          arr: arrDate || '',
          dep: depDate || '',
          route: `مطار القاهرة (${matched.f.terminal}) ← القاهرة`,
          notes: `وصول على رحلة ${matched.f.flightCode} (${matched.f.airline}) من ${matched.ct.name} إلى ${matched.f.terminal}${days ? ` لمدة ${days} يوم` : ''}`
        });
        window.EETrip.go(q);
      });
    } else {
      pnrStatus.textContent = t(
        'تعذر تحديد الرمز تلقائياً — يمكنك المتابعة في الحجز وسيتأكد فريق المطار من رقم الرحلة.',
        'Could not auto-detect this code — you can still proceed and our airport team will verify it.',
        'Code non reconnu — vous pouvez continuer et notre équipe vérifiera le vol.'
      );
    }
  }

  if (codeLookupInput) {
    codeLookupInput.addEventListener('input', () => {
      clearTimeout(lookupTimer);
      lookupTimer = setTimeout(runFlightLookup, 260);
    });
    codeLookupInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(lookupTimer);
        runFlightLookup();
      }
    });
  }
  if (lookupBtn) {
    lookupBtn.addEventListener('click', () => {
      clearTimeout(lookupTimer);
      runFlightLookup();
    });
  }

  if (pnrInput) {
    pnrInput.addEventListener('input', () => {
      const pnrVal = pnrInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (pnrVal.length >= 5 && pnrStatus && !codeLookupInput?.value.trim()) {
        pnrStatus.textContent = t(`تم إرفاق رقم الحجز: ${pnrVal}`, `Booking reference attached: ${pnrVal}`, `Référence ajoutée : ${pnrVal}`);
      }
    });
  }

  document.querySelectorAll('[data-ftype]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFlightType = btn.dataset.ftype;
      document.querySelectorAll('[data-ftype]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderCurrentMode();
    });
  });

  if (sortSelect) sortSelect.addEventListener('change', renderCurrentMode);
  if (scheduleFilter) scheduleFilter.addEventListener('input', renderAirMode);
  if (scheduleDate) scheduleDate.addEventListener('change', renderAirMode);
  if (scheduleForm) {
    scheduleForm.addEventListener('submit', (e) => {
      e.preventDefault();
      renderCurrentMode();
      flightsBoardSection?.classList.remove('board-flash');
      void flightsBoardSection?.offsetWidth;
      flightsBoardSection?.classList.add('board-flash');
    });
  }

  if (countrySelect) {
    countrySelect.addEventListener('change', () => {
      populateCities(countrySelect.value);
      activeFlightForMap = null;
      renderCurrentMode();
    });
  }
  if (citySelect) {
    citySelect.addEventListener('change', () => {
      activeFlightForMap = null;
      renderCurrentMode();
    });
  }
  if (arrivalInput) arrivalInput.addEventListener('change', renderCurrentMode);
  if (departureInput) departureInput.addEventListener('change', renderCurrentMode);

  // Board actions
  const cmpBar = document.getElementById('flightCompareBar');
  const cmpText = document.getElementById('flightCompareText');
  const cmpOpen = document.getElementById('flightCompareOpen');
  const cmpClear = document.getElementById('flightCompareClear');
  const cmpBody = document.getElementById('flightCompareBody');

  function updateCompareBar() {
    if (!cmpBar || !cmpText) return;
    cmpBar.classList.toggle('active', compareFlights.length > 0);
    cmpText.textContent = compareFlights.length === 1
      ? `تم اختيار ${compareFlights[0].flightCode} — اختر رحلة ثانية للموازنة`
      : compareFlights.length === 2
        ? `موازنة: ${compareFlights[0].flightCode} مقابل ${compareFlights[1].flightCode}`
        : '';
  }

  function syncCompareButtons() {
    flightsListEl.querySelectorAll('[data-cmp-flight]').forEach(button => {
      const selected = compareFlights.some(flight => flight.id === button.dataset.cmpFlight);
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.textContent = selected ? t('بالمقارنة','Selected','Sélectionné') : t('قارن','Compare','Comparer');
    });
  }

  flightsListEl.addEventListener('click', (e) => {
    const { country, city, arrDate, depDate, days, pnr } = getSelectedContext();
    const mapBtn = e.target.closest('[data-map-flight]');
    if (mapBtn) {
      activeFlightForMap = city.flights.find((f) => f.id === mapBtn.dataset.mapFlight);
      renderCurrentMode();
      const mapRegion = document.querySelector('.fl-map-wrap');
      mapRegion?.focus({ preventScroll: true });
      mapRegion?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      return;
    }

    const bookBtn = e.target.closest('[data-book-flight]');
    if (bookBtn) {
      const f = city.flights.find((x) => x.id === bookBtn.dataset.bookFlight);
      const q = new URLSearchParams({
        service: 'both',
        country: `${country.name} (${city.name})`,
        flight: `${f.flightCode} - ${f.airline}`,
        pnr: pnr || '',
        arr: arrDate || '',
        dep: depDate || '',
        route: `مطار القاهرة (${f.terminal}) ← القاهرة`,
        notes: `وصول على رحلة ${f.flightCode} (${f.airline}) من ${city.name} إلى ${f.terminal}${days ? ` لمدة ${days} يوم` : ''}`
      });
      window.EETrip.go(q);
      return;
    }

    const cmpBtn = e.target.closest('[data-cmp-flight]');
    if (cmpBtn) {
      const f = city.flights.find((x) => x.id === cmpBtn.dataset.cmpFlight);
      if (!f) return;
      const idx = compareFlights.findIndex((x) => x.id === f.id);
      if (idx >= 0) compareFlights.splice(idx, 1);
      else if (compareFlights.length < 2) compareFlights.push(f);
      else {
        compareFlights.shift();
        compareFlights.push(f);
      }
      updateCompareBar();
      syncCompareButtons();
    }
  });

  if (cmpClear) {
    cmpClear.addEventListener('click', () => {
      compareFlights = [];
      updateCompareBar();
      syncCompareButtons();
    });
  }

  if (cmpOpen && cmpBody) {
    cmpOpen.addEventListener('click', () => {
      if (compareFlights.length < 2) {
        window.EEUI?.showToast('اختر رحلتين على الأقل للموازنة');
        return;
      }
      const [a, b] = compareFlights;
      cmpBody.innerHTML = `
        <div class="compare-grid" >
          ${[a, b].map((f) => `
            <div style="padding:14px;border-radius:var(--radius-btn);background:rgba(255,255,255,.03);border:1px solid var(--line);display:grid;gap:8px;">
              <strong style="color:var(--ice);font-size:17px;">${f.flightCode}</strong>
              <span style="color:var(--white);font-weight:700;">${escapeHtml(f.airline)}</span>
              <span style="color:var(--titanium-dim);font-size:13px;">${t('النوع','Type','Type')}: ${f.type === 'direct' ? t('مباشر','Direct','Direct') : t('ترانزيت','Connection','Correspondance') + ' (' + (f.transitHub?.iata || '') + ')'}</span>
              <span style="color:var(--titanium);font-size:13px;"> ${t('الإقلاع ← الوصول','Departure → arrival','Départ → arrivée')}: ${escapeHtml(f.departTime)} ← ${escapeHtml(f.arriveTime)}</span>
              <span style="color:var(--titanium);font-size:13px;">${t('صالة الوصول','Arrival terminal','Terminal d’arrivée')}: ${terminal(f)}</span>
            </div>
          `).join('')}
        </div>
      `;
      window.EEUI?.openModal('flightCompareModal');
    });
  }

  if (smartWaBtn) {
    smartWaBtn.addEventListener('click', () => {
      const { country, city, arrDate, depDate, days, pnr } = getSelectedContext();
      const f = activeFlightForMap;
      const ov = country?.overland;
      const msg = activeMode === 'overland' && ov
        ? [
            'السلام عليكم ورحمة الله وبركاته،',
            'أرغب في تنسيق استقبال سيارة عند الوصول البري إلى القاهرة:',
            `• قادم من: ${country.name} (${ov.originCity})`,
            `• المسار: ${ov.countriesPassed.join(' ← ')}`,
            `• تاريخ الوصول المتوقع: ${arrDate || 'غير محدد'}`,
            `• تاريخ المغادرة: ${depDate || 'غير محدد'}${days ? ` (${days} يوم)` : ''}`
          ].join('\n')
        : [
            'السلام عليكم ورحمة الله وبركاته،',
            'أرغب في حجز استقبال كمفورت + سيارة بالسائق في القاهرة:',
            `• قادم من: ${country?.name} (${city?.name} - ${city?.iata})`,
            f ? `• الرحلة: ${f.flightCode} (${f.airline}) — الوصول ${f.terminal}` : '',
            pnr ? `• رقم الحجز (PNR): ${pnr}` : '',
            `• تاريخ الوصول: ${arrDate || 'غير محدد'}`,
            `• تاريخ المغادرة: ${depDate || 'غير محدد'}${days ? ` (${days} يوم)` : ''}`
          ].filter(Boolean).join('\n');
      window.open(`https://wa.me/201507731633?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  }

  if (smartBookBtn) {
    smartBookBtn.addEventListener('click', () => {
      const { country, city, arrDate, depDate, pnr } = getSelectedContext();
      const f = activeFlightForMap;
      const ov = country?.overland;
      const q = activeMode === 'overland' && ov
        ? new URLSearchParams({
            service: 'car',
            country: `${country.name} (وصول بري)`,
            route: `وصول بري عبر ${ov.countriesPassed.join(' ← ')}`,
            arr: arrDate,
            dep: depDate
          })
        : new URLSearchParams({
            service: 'both',
            country: `${country?.name} (${city?.name})`,
            flight: f ? `${f.flightCode} - ${f.airline}` : '',
            pnr: pnr || '',
            route: `مطار القاهرة (${f?.terminal || 'صالة 2 / 3'}) ← القاهرة`,
            arr: arrDate,
            dep: depDate
          });
      window.EETrip.go(q);
    });
  }

  document.addEventListener('ee:lang-change', () => {
    const { country, city } = getSelectedContext();
    buildCountryDropdownOptions();
    countrySelect.value = country.id;
    window.EEUI?.refreshSelect(countrySelect);
    populateCities(country.id);
    if (city) citySelect.value = city.iata;
    window.EEUI?.refreshSelect(citySelect);
    renderCoverage();
    updatePlannerHeading();
    renderRegionLabels();
    renderCountriesDirectory();
    renderAirportAccess();
    renderCurrentMode();
  });

  // Countries Directory: Popular by default, All 195+ on search or region filter!
  data.countries.forEach((c) => {
    if (c.region === 'أمريكا الشمالية والوسطى') c.region = 'أمريكا الشمالية';
  });
  const regions = ['الأكثر طلباً', `كل الدول (${data.countries.length})`, ...new Set(data.countries.map((c) => c.region))];
  const directoryRegions = {
    'أفريقيا':'002', 'أوروبا':'150', 'آسيا':'142', 'أوقيانوسيا':'009',
    'أمريكا الشمالية':'021', 'أمريكا الجنوبية':'005', 'أمريكا الشمالية والوسطى':'003',
    'الشرق الأوسط':'145'
  };

  function directoryRegionLabel(region) {
    if (language() === 'ar') return region;
    if (region.startsWith('كل الدول')) return `${t('كل الدول','All countries','Tous les pays')} (${data.countries.length})`;
    if (region === 'الأكثر طلباً') return t('الأكثر طلباً','Popular','Populaires');
    if (region === 'الخليج') return t('الخليج','Gulf','Golfe');
    if (region === 'الشرق الأوسط') return t('الشرق الأوسط','Middle East','Moyen-Orient');
    if (directoryRegions[region]) return new Intl.DisplayNames(language(), { type: 'region' }).of(directoryRegions[region]);
    return t(region,'Other regions','Autres régions');
  }

  function renderRegionLabels() {
    regionFiltersEl?.querySelectorAll('[data-reg]').forEach(button => {
      button.textContent = directoryRegionLabel(button.dataset.reg);
    });
  }

  if (regionFiltersEl) {
    regionFiltersEl.innerHTML = regions.map((region, index) => `
      <button type="button" class="filter-btn ${index === 0 ? 'active' : ''}" data-reg="${region}"></button>
    `).join('');
    renderRegionLabels();
    regionFiltersEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;
      activeRegion = btn.dataset.reg;
      regionFiltersEl.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderCountriesDirectory();
    });
  }

  if (searchEl) {
    searchEl.addEventListener('input', () => {
      searchQuery = searchEl.value.trim().toLowerCase();
      renderCountriesDirectory();
    });
  }

  function renderCountriesDirectory() {
    let list = data.countries;
    if (searchQuery) {
      // Search across ALL 195+ world countries immediately
      list = data.countries.filter((c) => {
        const hay = `${countryName(c)} ${c.name} ${c.nameEn || ''} ${c.code} ${c.region} ${c.cities.map((ct) => `${cityName(ct)} ${ct.name} ${ct.iata} ${ct.flights.map((f) => `${f.flightCode} ${f.airline}`).join(' ')}`).join(' ')}`.toLowerCase();
        return hay.includes(searchQuery);
      });
    } else if (activeRegion === 'الأكثر طلباً') {
      list = data.countries.filter((c) => c.popular);
    } else if (!activeRegion.startsWith('كل الدول')) {
      list = data.countries.filter((c) => c.region === activeRegion);
    }

    if (directoryHint) {
      const label = searchQuery ? t('نتائج البحث','Search results','Résultats de recherche') : directoryRegionLabel(activeRegion);
      directoryHint.textContent = `${label} · ${new Intl.NumberFormat(language()).format(list.length)}`;
    }

    if (!list.length) {
      gridEl.innerHTML = `<div class="country-card ticks"><span class="tk" aria-hidden="true"></span>${t('لا توجد دولة مطابقة للبحث','No countries match your search','Aucun pays ne correspond à votre recherche')}</div>`;
      return;
    }

    gridEl.innerHTML = list.map((c) => {
      const count = c.cities.length;
      const topCities = c.cities.slice(0, 3);
      const fillerRows = [];
      if (topCities.length < 3) {
        fillerRows.push(`
          <div class="city-row city-row-meta" data-pick-country="${c.id}">
            <span>${t('وجهة الوصول','Arrival Hub','Arrivée')}</span>
            <span class="city-flight-codes">${t('مطار القاهرة (CAI)','Cairo (CAI)','Le Caire (CAI)')}</span>
          </div>
        `);
      }
      if (topCities.length < 2) {
        fillerRows.push(`
          <div class="city-row city-row-meta" data-pick-country="${c.id}">
            <span>${c.overland ? t('المسار البري','Overland','Voie terrestre') : t('خدمة المطار','Airport VIP','Accueil VIP')}</span>
            <span class="city-flight-codes">${c.overland ? `${c.overland.countriesPassed.length} ${t('دول','countries','pays')} · ${landEstimate(c.overland.estimatedHours, t('ساعة','h','h'))}` : t('كمفورت VIP 24/7','Comfort VIP 24/7','Confort VIP 24/7')}</span>
          </div>
        `);
      }
      const isCurrentCountry = countrySelect?.value === c.id;
      return `
        <article class="country-card ticks ${isCurrentCountry ? 'active' : ''}" data-cid="${c.id}">
          <span class="tk" aria-hidden="true"></span>
          <div class="country-head">
            <div class="country-title-wrap">
              ${getCountryFlagHtml(c.code)}
              <div>
                <h3>${countryName(c)}</h3>
                <span style="font-size:12px;color:var(--titanium-dim);">${directoryRegionLabel(c.region)}${c.overland ? ' · ' + t('جواً وبراً','Air and land','Avion et voie terrestre') : ''}</span>
              </div>
            </div>
            <span class="country-badge">${count} ${t('رحلات','flights','vols')}</span>
          </div>
          <div class="city-list">
            ${topCities.map((ct) => `
              <div class="city-row" data-pick-country="${c.id}" data-pick-city="${ct.iata}">
                <strong>${cityName(ct)} <bdi class="city-iata">${ct.iata}</bdi></strong>
              </div>
            `).join('')}
            ${fillerRows.join('')}
          </div>
          <button type="button" class="country-open-btn" data-pick-country="${c.id}">
            ${t('استعراض الرحلات والموازنة','View and compare flights','Voir et comparer les vols')}
          </button>
        </article>
      `;
    }).join('');
  }

  gridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-country]');
    if (!btn) return;
    const pickedCountryId = btn.dataset.pickCountry;
    const pickedCityIata = btn.dataset.pickCity;
    countrySelect.value = pickedCountryId;
    window.EEUI?.refreshSelect(countrySelect);
    populateCities(pickedCountryId);
    if (pickedCityIata && citySelect) {
      citySelect.value = pickedCityIata;
      window.EEUI?.refreshSelect(citySelect);
    }
    activeFlightForMap = null;
    if (activeMode !== 'air') {
      switchMode('air');
    } else {
      renderCurrentMode();
    }
    if (flightsBoardSection) {
      flightsBoardSection.classList.remove('board-flash');
      void flightsBoardSection.offsetWidth;
      flightsBoardSection.classList.add('board-flash');
      flightsBoardSection.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    } else {
      document.querySelector('.fl-hub')?.scrollIntoView({ behavior: scrollBehavior() });
    }
  });

  function renderAirportAccess() {
    const tr = value => window.EEI18N.t(value);
    routesEl.innerHTML = (data.airportAccessRoutes || []).map((r) => `
    <article class="access-card">
      <h3>${tr(r.name)}</h3>
      <p>${tr(r.description)}</p>
      <div class="access-meta">
        <span>${t('المناطق','Areas')}: ${tr(r.fromArea)}</span>
        <span>${t('المسافة','Distance')}: ${landEstimate(r.distance,'km')}</span>
        <span>${t('الوقت','Time')}: ${landEstimate(r.duration,'min')}</span>
        <span>${t('الصالات','Terminals')}: ${language() === 'ar' ? r.recommendedTerminal : (r.recommendedTerminal.match(/\d+/g) || []).join(', ')}</span>
      </div>
      <a href="/cairo-map" class="btn-copy" style="text-decoration:none;margin-top:6px;">${t('استعرض المسار على خريطة القاهرة','Open route on the Cairo map')}</a>
    </article>
    `).join('');
  }
  renderAirportAccess();

  buildCountryDropdownOptions();
  renderCountriesDirectory();
  updatePlannerHeading();
  selectCountryByCode('SA');
  const initial = getSelectedContext();
  const location = await window.EEI18N?.locationDefaults;
  const current = getSelectedContext();
  if (current.country === initial.country && current.city === initial.city && location?.countryCode && location.countryCode !== 'EG') {
    selectCountryByCode(location?.countryCode, location);
  }
})();
