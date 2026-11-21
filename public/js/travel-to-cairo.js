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
  const sortSelect = document.getElementById('flightSort');
  const regionFiltersEl = document.getElementById('regionFilters');
  const searchEl = document.getElementById('flightSearch');
  const directoryHint = document.getElementById('directoryHint');
  const gridEl = document.getElementById('countriesGrid');
  const routesEl = document.getElementById('accessRoutesGrid');
  if (!gridEl || !flightsListEl) return;

  function getCountryFlagHtml(code) {
    const clean = String(code || '').toUpperCase().trim();
    if (!clean) return '<span class="flag-code">INT</span>';
    const iso = clean.toLowerCase();
    return `<img class="flag-img" src="https://flagcdn.com/w40/${iso}.png" srcset="https://flagcdn.com/w80/${iso}.png 2x" alt="${clean}" loading="lazy" onerror="this.outerHTML='<span class=\\'flag-code\\'>${clean}</span>'">`;
  }

  function getAirlineLogo(code = 'MS', name = '') {
    const cleanCode = String(code || 'MS').toUpperCase().trim();
    const darkVectors = new Set(['SV', 'MS', 'LH', 'IA']);
    const glowCls = darkVectors.has(cleanCode) ? 'airline-logo--glow' : '';
    const svgSrc = `/assets/airlines/${encodeURIComponent(cleanCode)}.svg`;
    const pngFallback = `/assets/airlines/${encodeURIComponent(cleanCode)}.png`;
    return `
      <div class="airline-logo ${glowCls}" title="${name || cleanCode}">
        <img src="${svgSrc}" alt="${name || cleanCode}" loading="lazy" onerror="if(!this.dataset.png){this.dataset.png=1;this.src='${pngFallback}';}else{this.outerHTML='<span class=\\'airline-fallback\\'>${cleanCode}</span>';}">
      </div>
    `;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (v) => (v * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  const TRANSIT_HUBS = [
    { city: 'جدة (JED)', iata: 'JED', lat: 21.6796, lng: 39.1565, airline: 'الخطوط السعودية', code: 'SV', layover: '1س 35د', layoverMins: 95 },
    { city: 'الرياض (RUH)', iata: 'RUH', lat: 24.9576, lng: 46.6988, airline: 'الخطوط السعودية', code: 'SV', layover: '1س 40د', layoverMins: 100 },
    { city: 'دبي (DXB)', iata: 'DXB', lat: 25.2532, lng: 55.3657, airline: 'طيران الإمارات', code: 'EK', layover: '1س 55د', layoverMins: 115 },
    { city: 'الدوحة (DOH)', iata: 'DOH', lat: 25.2731, lng: 51.6081, airline: 'الخطوط القطرية', code: 'QR', layover: '1س 50د', layoverMins: 110 },
    { city: 'عمّان (AMM)', iata: 'AMM', lat: 31.7226, lng: 35.9932, airline: 'الملكية الأردنية', code: 'RJ', layover: '1س 30د', layoverMins: 90 },
    { city: 'إسطنبول (IST)', iata: 'IST', lat: 41.2753, lng: 28.7519, airline: 'الخطوط التركية', code: 'TK', layover: '1س 55د', layoverMins: 115 },
    { city: 'فرانكفورت (FRA)', iata: 'FRA', lat: 50.0379, lng: 8.5622, airline: 'لوفتهانزا الألمانية', code: 'LH', layover: '1س 45د', layoverMins: 105 },
    { city: 'لندن (LHR)', iata: 'LHR', lat: 51.4700, lng: -0.4543, airline: 'الخطوط البريطانية', code: 'BA', layover: '2س 10د', layoverMins: 130 },
    { city: 'أثينا (ATH)', iata: 'ATH', lat: 37.9364, lng: 23.9445, airline: 'طيران إيجه + مصر للطيران', code: 'A3', layover: '1س 35د', layoverMins: 95 },
    { city: 'أديس أبابا (ADD)', iata: 'ADD', lat: 8.9779, lng: 38.7993, airline: 'مصر للطيران وشركاؤها', code: 'MS', layover: '1س 50د', layoverMins: 110 },
    { city: 'الدار البيضاء (CMN)', iata: 'CMN', lat: 33.3675, lng: -7.5899, airline: 'الخطوط الملكية المغربية', code: 'AT', layover: '1س 45د', layoverMins: 105 }
  ];

  function pickBestHubs(originLat, originLng, caiLat, caiLng, preferredCodes = [], allowedSet = null, maxDetour = 1.45) {
    const directKm = Math.max(haversineKm(originLat, originLng, caiLat, caiLng), 1);
    const prefSet = new Set(preferredCodes);
    const candidates = TRANSIT_HUBS
      .filter((h) => !allowedSet || allowedSet.has(h.iata))
      .map((h) => {
        const d1 = haversineKm(originLat, originLng, h.lat, h.lng);
        const d2 = haversineKm(h.lat, h.lng, caiLat, caiLng);
        const totalKm = d1 + d2;
        const detourRatio = totalKm / directKm;
        const isPref = prefSet.has(h.iata) && detourRatio <= 1.25;
        return { hub: h, d1, d2, totalKm, detourRatio, score: isPref ? totalKm * 0.90 : totalKm };
      })
      .filter((item) => item.d1 >= 220 && item.d2 >= 220)
      .sort((a, b) => a.score - b.score);

    const strict = maxDetour ? candidates.filter((item) => item.detourRatio <= maxDetour) : candidates;
    if (directKm > 2600 && strict.length < 2) {
      return candidates;
    }
    return strict;
  }

  function buildSyntheticFlights(wc, caiLat, caiLng) {
    const code = String(wc.code || 'XX').toUpperCase();
    const region = wc.region || '';
    const directKm = Math.max(haversineKm(wc.lat, wc.lng, caiLat, caiLng), 1);
    const seed = (code.charCodeAt(0) || 65) + (code.charCodeAt(1) || 66) + Math.round(Math.abs(wc.lat || 0) * 10);
    const fmt = (m) => `${Math.floor(m / 60)}س ${m % 60}د`;

    const buildDirectFlight = (airline, airlineCode, numBase, departTime, terminal) => {
      const durMins = Math.max(85, Math.round(directKm / 12.2) + 25);
      return {
        flightCode: `${airlineCode} ${numBase + (seed % 70)}`,
        airline,
        airlineCode,
        aircraft: 'Airbus A320neo / Boeing 737 MAX',
        type: 'direct',
        transitHub: null,
        departTime,
        arriveTime: 'حسب التوقيت المحلي',
        duration: fmt(durMins),
        durationMinutes: durMins,
        terminal
      };
    };

    const buildTransitFlight = (entry, numBase, departTime, arriveTime, terminal, aircraft) => {
      const h = entry.hub;
      const durMins = Math.max(175, Math.round(entry.totalKm / 12.5) + h.layoverMins);
      return {
        flightCode: `${h.code} ${numBase + (seed % 85)}`,
        airline: h.airline,
        airlineCode: h.code,
        aircraft: aircraft || 'Boeing 787 / Airbus A330',
        type: 'transit',
        transitHub: { city: h.city, iata: h.iata, lat: h.lat, lng: h.lng, layover: h.layover },
        departTime,
        arriveTime,
        duration: fmt(durMins),
        durationMinutes: durMins,
        terminal
      };
    };

    const isGulfRegional = ['AE', 'KW', 'QA', 'BH', 'OM'].includes(code);
    const isLevant = ['JO', 'LB', 'IQ', 'SY', 'PS'].includes(code);
    const isAfricaPriority = ['LY', 'TN', 'DZ', 'MA', 'SD', 'ET', 'KE', 'NG', 'ZA'].includes(code) || region === 'أفريقيا';

    if (code === 'SA') {
      const direct = buildDirectFlight('طيران ناس / مصر للطيران', 'XY', 560, '09:40 ص', 'صالة 2');
      direct.durationMinutes = Math.max(95, Math.round(directKm / 12.2) + 25);
      direct.duration = fmt(direct.durationMinutes);
      const saudiHubs = pickBestHubs(wc.lat, wc.lng, caiLat, caiLng, ['JED', 'RUH'], new Set(['JED', 'RUH']), 1.45);
      const transit = saudiHubs[0]
        ? buildTransitFlight(saudiHubs[0], 310, '02:15 م', '07:10 م', 'صالة 2', 'Airbus A321neo / Boeing 777')
        : buildDirectFlight('الخطوط السعودية', 'SV', 310, '02:15 م', 'صالة 2');
      return [direct, transit];
    }

    if (isGulfRegional || isLevant) {
      const direct = buildDirectFlight('مصر للطيران', 'MS', 610, '10:15 ص', 'صالة 3');
      const hubs = pickBestHubs(wc.lat, wc.lng, caiLat, caiLng, ['JED', 'RUH', 'AMM', 'DXB', 'DOH']);
      const transit = hubs[0]
        ? buildTransitFlight(hubs[0], 420, '03:20 م', '08:45 م', 'صالة 2')
        : buildDirectFlight('مصر للطيران (مسائي)', 'MS', 690, '07:45 م', 'صالة 3');
      return [direct, transit];
    }

    if (isAfricaPriority || directKm <= 2600) {
      const hubs = pickBestHubs(wc.lat, wc.lng, caiLat, caiLng, ['ADD', 'CMN', 'JED', 'ATH', 'IST']);
      if (directKm <= 2400) {
        const direct = buildDirectFlight('مصر للطيران', 'MS', 810, '11:00 ص', 'صالة 3');
        const transit = hubs[0]
          ? buildTransitFlight(hubs[0], 510, '04:30 م', '10:15 م', 'صالة 2')
          : buildDirectFlight('مصر للطيران (رحلة ثانية)', 'MS', 840, '07:20 م', 'صالة 3');
        return [direct, transit];
      }
      const first = hubs[0] ? buildTransitFlight(hubs[0], 510, '09:30 ص', '09:15 م', 'صالة 2') : buildDirectFlight('مصر للطيران', 'MS', 850, '11:00 ص', 'صالة 3');
      const second = hubs[1] ? buildTransitFlight(hubs[1], 620, '06:15 م', '08:40 ص (+1)', 'صالة 3') : buildDirectFlight('مصر للطيران (مسائي)', 'MS', 860, '08:30 م', 'صالة 3');
      return [first, second];
    }

    let preferred = ['IST', 'DXB', 'DOH', 'LHR'];
    if (region === 'أوروبا') {
      preferred = ['IST', 'ATH', 'FRA', 'LHR'];
    } else if (region === 'آسيا' || region === 'أوقيانوسيا') {
      preferred = ['DXB', 'DOH', 'RUH', 'IST'];
    } else if (region.includes('أمريكا')) {
      preferred = ['LHR', 'FRA', 'IST', 'CMN'];
    }

    const bestHubs = pickBestHubs(wc.lat, wc.lng, caiLat, caiLng, preferred);
    const h1 = bestHubs[0];
    const h2 = bestHubs[1] || bestHubs[0];
    return [
      buildTransitFlight(h1, 310, '09:30 ص', '09:15 م', 'صالة 2', 'Boeing 787 / Airbus A330'),
      buildTransitFlight(h2, 600, '06:15 م', '08:40 ص (+1)', 'صالة 3', 'Airbus A350 / Boeing 777')
    ];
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
  const baseLat = data.airport?.lat || 30.1125;
  const baseLng = data.airport?.lng || 31.3996;

  function appendExtraCities(citiesArr, wcMeta) {
    const extras = wcMeta?.extraCities || [];
    const seenIata = new Set(citiesArr.map((ct) => ct.iata));
    extras.forEach((ec) => {
      if (!ec.iata || seenIata.has(ec.iata)) return;
      seenIata.add(ec.iata);
      const cityMeta = {
        code: wcMeta.code,
        region: wcMeta.region,
        lat: ec.lat,
        lng: ec.lng
      };
      citiesArr.push({
        name: ec.name,
        iata: ec.iata,
        lat: ec.lat,
        lng: ec.lng,
        flights: buildSyntheticFlights(cityMeta, baseLat, baseLng)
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
    const mergedCities = appendExtraCities([...(c.cities || [])], wcMeta);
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
        flights: buildSyntheticFlights(wc, baseLat, baseLng)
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

  const totalCities = data.countries.reduce((sum, c) => sum + c.cities.length, 0);
  const totalFlights = data.countries.reduce((sum, c) => sum + c.cities.reduce((s, ct) => s + ct.flights.length, 0), 0);
  const overlandCount = overlandByCode.size;

  function renderCoverage() {
    if (!kpisEl) return;
    kpisEl.innerHTML = `
      <div class="fl-kpi"><small>${t('إجمالي الدول المغطاة', 'Countries covered', 'Pays couverts')}</small><strong>${data.countries.length}</strong></div>
      <div class="fl-kpi"><small>${t('المدن والمطارات الدولية', 'International cities and airports', 'Villes et aéroports internationaux')}</small><strong>${totalCities}</strong></div>
      <div class="fl-kpi"><small>${t('الرحلات المجدولة والمربوطة', 'Flight options', 'Options de vol')}</small><strong>${totalFlights}</strong></div>
      <div class="fl-kpi"><small>${t('المسارات البرية لمصر', 'Overland routes to Egypt', 'Trajets terrestres vers l’Égypte')}</small><strong>${overlandCount}</strong></div>
    `;
  }

  renderCoverage();

  // Custom Arabic Date Pickers & Sort Select (Image 1 fix)
  const arrPicker = window.EEUI?.enhanceDateInput(arrivalInput);
  const depPicker = window.EEUI?.enhanceDateInput(departureInput);
  if (sortSelect) window.EEUI?.enhanceSelect(sortSelect);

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
  function airlineName(flight) {
    const code = flight.airlineCode || flight.flightCode.slice(0, 2);
    return language() === 'ar' || !/[؀-ۿ]/.test(flight.airline) ? flight.airline : airlineNames[code] || code;
  }
  function duration(flight) {
    if (language() === 'ar') return flight.duration;
    return new Intl.NumberFormat(language(), { style: 'unit', unit: 'minute' }).format(flight.durationMinutes);
  }
  function terminal(flight) {
    return String(flight.terminal || '').replace('صالة', t('صالة','Terminal','Terminal'));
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
      opt.dataset.badge = `${ct.flights.length} ${t('رحلات','flights','vols')}`;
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
  function selectCountryByCode(isoCode) {
    const found = data.countries.find((c) => c.code === String(isoCode).toUpperCase());
    if (!found) return false;
    countrySelect.value = found.id;
    window.EEUI?.refreshSelect(countrySelect);
    populateCities(found.id);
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
    const showCities = map.getZoom() >= 5;

    const bounds = map.getBounds();
    const { city: activeCity } = getSelectedContext();
    const activeHubIata = activeFlightForMap?.transitHub?.iata || '';
    let count = 0;

    for (const c of showCities ? data.countries : []) {
      for (const ct of c.cities) {
        if (count >= 45) break;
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
          fillOpacity: 0.92
        }).addTo(cityZoomLayer);
        cityMarkers.set(key, cm);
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
      fadeAnimation: false,
      markerZoomAnimation: !motionPreference.matches,
      zoomAnimation: !motionPreference.matches,
      minZoom: 2,
      maxBounds: [[-72, -180], [82, 180]],
      maxBoundsViscosity: 1.0
    }).setView([29, 34], 3);
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
      noWrap: true
    }).addTo(map);
    routeLayers.addTo(map);
    cityZoomLayer.addTo(map);
    map.on('moveend', renderZoomCities);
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

  function drawFlightPath(country, city, flight) {
    if (!map || !country || !city) return;
    const routeKey = ['air', country.id, city.iata, flight?.transitHub?.iata, flight?.flightCode, language()].join(':');
    if (renderedRouteKey === routeKey) return;
    renderedRouteKey = routeKey;
    map.stop();
    routeLayers.clearLayers();

    const start = [city.lat, city.lng];
    const cai = [data.airport.lat, data.airport.lng];
    const hasHub = Boolean(flight && flight.type === 'transit' && flight.transitHub);
    const boundsCoords = hasHub ? [start, [flight.transitHub.lat, flight.transitHub.lng], cai] : [start, cai];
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
    if (hasHub) {
      const hub = [flight.transitHub.lat, flight.transitHub.lng];
      const seg1Mid = [(start[0] + hub[0]) / 2 + Math.abs(start[1] - hub[1]) * 0.08, (start[1] + hub[1]) / 2];
      const seg2Mid = [(hub[0] + cai[0]) / 2 + Math.abs(hub[1] - cai[1]) * 0.08, (hub[1] + cai[1]) / 2];

      L.polyline([start, seg1Mid, hub], { color: '#38bdf8', weight: 3, opacity: 0.9, className: 'fl-arc' }).addTo(routeLayers);
      L.polyline([hub, seg2Mid, cai], { color: '#eebc45', weight: 3.5, opacity: 0.95, className: 'fl-arc' }).addTo(routeLayers);

      const hubIsEast = hub[1] >= maxLng - 1 && hub[1] > data.airport.lng + 2;
      const hubTr = hubIsEast ? 'translate(calc(-100% - 9px),calc(-100% - 6px))' : 'translate(-50%,calc(-100% - 8px))';
      makeDotPinMarker(hub, `${t('ترانزيت','Connection','Correspondance')}: ${cityName(flight.transitHub)}`, 'fl-pin-hub', hubTr, 950);

      if (mapBadge) {
        mapBadge.textContent = `${t('مسار جوي','Flight route','Itinéraire aérien')}: ${flight.flightCode} (${[cityName(city), cityName(flight.transitHub), cairo()].join(arrow())})`;
      }
    } else {
      const mid = [(start[0] + cai[0]) / 2 + Math.abs(start[1] - cai[1]) * 0.1, (start[1] + cai[1]) / 2];
      L.polyline([start, mid, cai], { color: '#eebc45', weight: 3.5, opacity: 0.95, className: 'fl-arc' }).addTo(routeLayers);
      caiTr = originIsEast ? 'translate(9px,4px)' : 'translate(-50%,10px)';
      if (mapBadge) {
        mapBadge.textContent = `${t('رحلة مباشرة','Direct flight','Vol direct')}: ${cityName(city)} (${city.iata})${arrow()}${cairo()} (CAI)`;
      }
    }

    makeDotPinMarker(cai, `${cairo()} (CAI)`, 'fl-pin-cai', caiTr, 1000);
    map.fitBounds(L.latLngBounds(boundsCoords), { paddingTopLeft: [46, 66], paddingBottomRight: [46, 56], maxZoom: 6, animate: false });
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

    if (stayDaysVal) stayDaysVal.textContent = days ? `${days} ${t('يوم','days','jours')}` : t('حدد التواريخ','Choose dates','Choisissez les dates');
    if (routeFlightsCount) routeFlightsCount.textContent = `${city.flights.length} ${t('رحلات','flights','vols')}`;
    if (boardTitle) {
      const heading = t('الرحلات المتوفرة','Available flights','Vols disponibles');
      boardTitle.innerHTML = `${getCountryFlagHtml(country.code)}<span>${heading} · ${cityName(city)} (${city.iata})${arrow()}${cairo()} (CAI)</span>`;
    }

    let flights = [...city.flights];
    if (activeFlightType !== 'all') {
      flights = flights.filter((f) => f.type === activeFlightType);
    }

    const sortBy = sortSelect?.value || 'fastest';
    if (sortBy === 'fastest') {
      flights.sort((a, b) => a.durationMinutes - b.durationMinutes);
    } else if (sortBy === 'direct') {
      flights.sort((a, b) => (a.type === b.type ? a.durationMinutes - b.durationMinutes : a.type === 'direct' ? -1 : 1));
    } else if (sortBy === 'airline') {
      flights.sort((a, b) => a.airline.localeCompare(b.airline, 'ar'));
    }

    if (!activeFlightForMap || !flights.some((f) => f.flightCode === activeFlightForMap.flightCode)) {
      activeFlightForMap = flights[0] || city.flights[0];
    }
    drawFlightPath(country, city, activeFlightForMap);

    if (!flights.length) {
      flightsListEl.innerHTML = `<div class="flight-card" style="grid-column:1/-1;text-align:center;">${t('لا توجد رحلات مطابقة. اختر الكل.', 'No matching flights. Select All.', 'Aucun résultat. Sélectionnez Tous.')}</div>`;
      return;
    }

    flightsListEl.innerHTML = flights.map((f) => {
      const isCmp = compareFlights.some((item) => item.flightCode === f.flightCode);
      const isActiveMap = activeFlightForMap?.flightCode === f.flightCode;
      return `
        <article class="flight-card ticks ${isActiveMap ? 'selected' : ''}">
          <span class="tk" aria-hidden="true"></span>
          <div class="fc-top">
            <div class="airline-badge-wrap">
              ${getAirlineLogo(f.airlineCode || f.flightCode.slice(0, 2), f.airline)}
              <div>
                <div class="fc-airline">${airlineName(f)}</div>
                <div class="fc-aircraft">${f.aircraft}</div>
              </div>
            </div>
            <bdi class="fc-code">${f.flightCode}</bdi>
          </div>
          <div class="fc-details">
            <span class="fc-type ${f.type}">${f.type === 'direct' ? t('رحلة مباشرة','Direct') : t('ترانزيت (1 توقف)','1 stop')}</span>
            <span class="fc-terminal">${t('الوصول','Arrival')}: ${terminal(f)}</span>
          </div>
          <div class="fc-timeline">
            <div class="fc-time"><strong>${t(f.departTime, f.departTime.replace('ص','AM').replace('م','PM'), f.departTime.replace(/[صم]/g,'').trim())}</strong><small>${city.iata}</small></div>
            <div class="fc-line"><span>${duration(f)}</span><small>${f.type === 'direct' ? t('مباشر','Direct','Direct') : f.transitHub?.iata}</small></div>
            <div class="fc-time"><strong>${t(f.arriveTime, f.arriveTime.replace('ص','AM').replace('م','PM'), f.arriveTime.replace(/[صم]/g,'').trim())}</strong><small>CAI</small></div>
          </div>
          ${f.type === 'transit' && f.transitHub ? `<div class="fc-transit-note">${t('محطة الترانزيت','Connection','Correspondance')}: ${f.transitHub.iata} · ${t('مدة الانتظار','Layover','Escale')}: ${f.transitHub.layover}</div>` : ''}
          <div class="fc-actions">
            <button type="button" class="car-book-btn" data-book-flight="${f.flightCode}">${t('احجز كمفورت + سيارة', 'Request Comfort + car', 'Demander Confort + voiture')}</button>
            <button type="button" class="car-3d-btn" data-map-flight="${f.flightCode}">${t('عرض المسار', 'Show route', 'Afficher le trajet')}</button>
            <button type="button" class="car-cmp-btn ${isCmp ? 'selected' : ''}" data-cmp-flight="${f.flightCode}" aria-pressed="${isCmp}">${isCmp ? t('بالمقارنة','Selected','Sélectionné') : t('قارن','Compare','Comparer')}</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderSmartAdvice(country, city) {
    if (!adviceEl || !country) return;
    const allFlights = (country.cities || []).flatMap((ct) => ct.flights || []);
    const directFlights = allFlights.filter((f) => f.type === 'direct').sort((a, b) => a.durationMinutes - b.durationMinutes);
    const transitFlights = allFlights.filter((f) => f.type === 'transit').sort((a, b) => a.durationMinutes - b.durationMinutes);
    const cityFlights = city?.flights || [];
    const bestCityDirect = [...cityFlights].filter((f) => f.type === 'direct').sort((a, b) => a.durationMinutes - b.durationMinutes)[0] || null;
    const bestCityTransit = [...cityFlights].filter((f) => f.type === 'transit').sort((a, b) => a.durationMinutes - b.durationMinutes)[0] || null;
    const fastestTransit = bestCityTransit || transitFlights[0];
    const ov = country.overland;
    const originName = city ? cityName(city) : countryName(country);
    const bestFlight = bestCityDirect || fastestTransit;
    let recommendationText = t('اختر مدينة المغادرة لعرض الخيارات المتوفرة.', 'Choose your departure city to see available routes.', 'Choisissez votre ville de départ pour afficher les itinéraires.');
    if (bestFlight) {
      const type = bestCityDirect ? t('رحلة مباشرة','Direct flight','Vol direct') : t('رحلة مع توقف','Connecting flight','Vol avec escale');
      recommendationText = `${type}: ${airlineName(bestFlight)} · ${duration(bestFlight)} · ${terminal(bestFlight)}.`;
    }
    if (ov) {
      recommendationText += ` ${t('المسار البري','Overland route','Itinéraire terrestre')}: ${landRoute(ov)} (${landEstimate(ov.estimatedHours, t('ساعة','h','h'))}).`;
    }

    const routeCards = [];
    if (bestCityDirect) {
      const isActive = activeMode === 'air' && activeFlightForMap?.flightCode === bestCityDirect.flightCode;
      routeCards.push(`
        <button type="button" class="smart-route-opt ${isActive ? 'active' : ''}" data-pick-route="direct" data-flight-code="${bestCityDirect.flightCode}">
          <span class="sr-badge gold">${t('الأسرع · مباشر','Fastest · Direct','Le plus rapide · Direct')}</span>
          <strong>${originName}${arrow()}${cairo()} (CAI)</strong>
          <small>${airlineName(bestCityDirect)} · ${duration(bestCityDirect)} · ${terminal(bestCityDirect)}</small>
        </button>
      `);
    }
    if (bestCityTransit) {
      const isActive = activeMode === 'air' && activeFlightForMap?.flightCode === bestCityTransit.flightCode;
      routeCards.push(`
        <button type="button" class="smart-route-opt ${isActive ? 'active' : ''}" data-pick-route="transit" data-flight-code="${bestCityTransit.flightCode}">
          <span class="sr-badge sky">${t('مسار ترانزيت منطقي','Connecting route','Itinéraire avec escale')}</span>
          <strong>${[originName, cityName(bestCityTransit.transitHub), cairo()].filter(Boolean).join(arrow())}</strong>
          <small>${airlineName(bestCityTransit)} · ${duration(bestCityTransit)}</small>
        </button>
      `);
    }
    if (ov) {
      const isActive = activeMode === 'overland';
      routeCards.push(`
        <button type="button" class="smart-route-opt ${isActive ? 'active' : ''}" data-pick-route="overland">
          <span class="sr-badge dim">${t('وصول بري','Overland','Par voie terrestre')}</span>
          <strong>${landRoute(ov)}</strong>
          <small>${landEstimate(ov.distanceKm,'km')} · ${landEstimate(ov.estimatedHours,t('ساعة','h','h'))}</small>
        </button>
      `);
    }

    const advisorQuery = `أخطط للسفر من ${originName} (${country.name}) إلى القاهرة، ما أفضل طريقة للوصول (جواً أو براً) وما أنسب سيارة بالسائق وخدمة كمفورت بالمطار؟`;
    const advisorHref = `/advisor?q=${encodeURIComponent(advisorQuery)}`;

    adviceEl.innerHTML = `
      <div class="advice-main">
        <div class="advice-header">
          <h2>${getCountryFlagHtml(country.code)} <span>${t('خيارات الوصول من', 'Travel options from', 'Options de voyage depuis')} ${originName}</span></h2>
          <div class="advice-badges">
            ${directFlights.length ? `<span class="advice-pill">${directFlights.length} ${t('رحلة مباشرة','direct flights','vols directs')}</span>` : ''}
            ${transitFlights.length ? `<span class="advice-pill sky">${transitFlights.length} ${t('خيار ترانزيت','connections','correspondances')}</span>` : ''}
            ${ov ? `<span class="advice-pill">${t('متاح برياً','Overland available','Trajet terrestre disponible')} (${ov.countriesPassed.length} ${t('دول','countries','pays')})</span>` : `<span class="advice-pill dim">${t('وصول جوي فقط','Air travel only','Avion uniquement')}</span>`}
          </div>
        </div>
        <p class="advice-description">${recommendationText}</p>
        ${routeCards.length ? `<div class="smart-routes-grid">${routeCards.join('')}</div>` : ''}
      </div>
      <div class="advice-actions">
        ${ov ? `<button type="button" class="car-book-btn" id="adviceModeSwitch" style="padding:0 16px;">${activeMode === 'overland' ? t('عرض رحلات الطيران','Show flights','Voir les vols') : t('استعرض المسار البري','Explore overland route','Voir le trajet terrestre')}</button>` : ''}
        <a href="${advisorHref}" class="car-cmp-btn" style="text-decoration:none;padding:9px 15px;">${t('ناقش رحلتك مع المستشار الذكي','Ask the travel advisor','Consulter le conseiller')}</a>
      </div>
    `;

    adviceEl.querySelectorAll('[data-pick-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modePick = btn.dataset.pickRoute;
        if (modePick === 'overland') {
          switchMode('overland');
          return;
        }
        const fCode = btn.dataset.flightCode;
        const foundFlight = (city?.flights || []).find((f) => f.flightCode === fCode);
        if (foundFlight) activeFlightForMap = foundFlight;
        activeFlightType = 'all';
        document.querySelectorAll('[data-ftype]').forEach((b) => b.classList.toggle('active', b.dataset.ftype === 'all'));
        switchMode('air');
      });
    });

    document.getElementById('adviceModeSwitch')?.addEventListener('click', () => {
      switchMode(activeMode === 'overland' ? 'air' : 'overland');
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

  // Flight Code Lookup
  if (codeLookupInput) {
    codeLookupInput.addEventListener('input', () => {
      const q = codeLookupInput.value.trim().toUpperCase().replace(/\s+/g, '');
      if (q.length < 3) {
        if (pnrStatus) pnrStatus.textContent = 'أدخل رمز الرحلة لتحديدها تلقائياً على الخريطة، أو أرفق رقم الحجز PNR لتسريع تجهيز استقبال كمفورت.';
        return;
      }
      let matched = null;
      for (const c of data.countries) {
        for (const ct of c.cities) {
          const f = ct.flights.find((item) => item.flightCode.toUpperCase().replace(/\s+/g, '').includes(q));
          if (f) { matched = { c, ct, f }; break; }
        }
        if (matched) break;
      }
      if (matched) {
        countrySelect.value = matched.c.id;
        window.EEUI?.refreshSelect(countrySelect);
        populateCities(matched.c.id);
        citySelect.value = matched.ct.iata;
        window.EEUI?.refreshSelect(citySelect);
        activeFlightForMap = matched.f;
        switchMode('air');
        if (pnrStatus) {
          pnrStatus.innerHTML = `<span style="color:#4ade80;font-weight:700;">تم العثور على الرحلة ${matched.f.flightCode} (${matched.f.airline})</span> — ${matched.ct.name} ← مطار القاهرة (${matched.f.terminal}).`;
        }
      } else if (pnrStatus) {
        pnrStatus.textContent = 'لم يتم العثور على الرمز في الجداول المرجعية — يمكنك متابعة الحجز وسيتحقق فريق المطار من رقم الرحلة والـ PNR مباشرة.';
      }
    });
  }

  if (pnrInput) {
    pnrInput.addEventListener('input', () => {
      const pnrVal = pnrInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (pnrVal.length >= 5 && pnrStatus) {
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
      const selected = compareFlights.some(flight => flight.flightCode === button.dataset.cmpFlight);
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.textContent = selected ? t('بالمقارنة','Selected','Sélectionné') : t('قارن','Compare','Comparer');
    });
  }

  flightsListEl.addEventListener('click', (e) => {
    const { country, city, arrDate, depDate, days, pnr } = getSelectedContext();
    const mapBtn = e.target.closest('[data-map-flight]');
    if (mapBtn) {
      activeFlightForMap = city.flights.find((f) => f.flightCode === mapBtn.dataset.mapFlight);
      renderCurrentMode();
      const mapRegion = document.querySelector('.fl-map-wrap');
      mapRegion?.focus({ preventScroll: true });
      mapRegion?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      return;
    }

    const bookBtn = e.target.closest('[data-book-flight]');
    if (bookBtn) {
      const f = city.flights.find((x) => x.flightCode === bookBtn.dataset.bookFlight);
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
      const f = city.flights.find((x) => x.flightCode === cmpBtn.dataset.cmpFlight);
      if (!f) return;
      const idx = compareFlights.findIndex((x) => x.flightCode === f.flightCode);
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
              <span style="color:var(--white);font-weight:700;">${f.airline}</span>
              <span style="color:var(--titanium-dim);font-size:13px;">${t('النوع','Type','Type')}: ${f.type === 'direct' ? t('مباشر','Direct','Direct') : t('ترانزيت','Connection','Correspondance') + ' (' + (f.transitHub?.iata || '') + ')'}</span>
              <span style="color:var(--titanium);font-size:13px;"> ${t('الإقلاع ← الوصول','Departure → arrival','Départ → arrivée')}: ${f.departTime} ← ${f.arriveTime}</span>
              <span style="color:var(--titanium);font-size:13px;">${t('المدة','Duration','Durée')}: ${t(f.duration, f.durationMinutes + ' min', f.durationMinutes + ' min')}</span>
              <span style="color:var(--titanium);font-size:13px;">${t('صالة الوصول','Arrival terminal','Terminal d’arrivée')}: ${String(f.terminal || '').replace('صالة', t('صالة','Terminal','Terminal'))}</span>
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
      const count = c.cities.reduce((s, ct) => s + ct.flights.length, 0);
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
                <span class="city-flight-codes" dir="ltr">${ct.flights.slice(0, 2).map((f) => f.flightCode).join(' · ')}</span>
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
    selectCountryByCode(location?.countryCode);
  }
})();
