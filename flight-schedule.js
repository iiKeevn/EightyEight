const fs = require('node:fs');
const path = require('node:path');

const cacheDirectory = process.env.EE_BOOKING_DB
  ? path.dirname(process.env.EE_BOOKING_DB)
  : path.join(__dirname, 'data');
const CACHE_FILE = path.join(cacheDirectory, 'flights-live-cache.json');
const scheduleCache = new Map();
const pageSize = 100;
const maxPages = 20;
let rateLimitedUntil = 0;
let dailyCacheMem = null;

function todayInCairo() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
}

function normalizeFlight(row, future) {
  const operating = future ? row.codeshared : row.flight?.codeshared;
  const marketingCode = future ? row.flight?.iataNumber : row.flight?.iata;
  const flightCode = String((future ? operating?.flight?.iataNumber : operating?.flight_iata) || marketingCode || '').toUpperCase();
  const airlineCode = String((future ? operating?.airline?.iataCode : operating?.airline_iata) ||
    (future ? row.airline?.iataCode : row.airline?.iata) || '').toUpperCase();
  if (!/^[A-Z0-9]{2,3}$/.test(airlineCode) || !/^[A-Z0-9]{2,3}\d{1,5}[A-Z]?$/.test(flightCode)) return null;

  const departure = (future ? row.departure?.scheduledTime : row.departure?.scheduled) || '';
  const arrival = (future ? row.arrival?.scheduledTime : row.arrival?.scheduled) || '';
  const arrivalTerminal = String(row.arrival?.terminal || '').trim();
  return {
    flightCode,
    airlineCode,
    airline: String((future ? operating?.airline?.name : operating?.airline_name) || row.airline?.name || airlineCode),
    aircraft: String((future ? row.aircraft?.modelText || row.aircraft?.modelCode : row.aircraft?.iata || row.aircraft?.icao) || ''),
    marketingCodes: marketingCode && marketingCode !== flightCode ? [marketingCode] : [],
    type: 'direct',
    departTime: departure.slice(11, 16) || '—',
    arriveTime: arrival.slice(11, 16) || '—',
    arrivalDate: arrival.slice(0, 10),
    terminal: arrivalTerminal ? 'صالة ' + arrivalTerminal : '—',
    status: future ? 'scheduled' : row.flight_status || 'scheduled'
  };
}

async function loadFlights(apiKey, origin, date, future, entry) {
  const params = new URLSearchParams({ access_key: apiKey, limit: String(pageSize) });
  if (future) {
    params.set('iataCode', origin);
    params.set('type', 'departure');
    params.set('date', date);
  } else {
    params.set('dep_iata', origin);
    params.set('arr_iata', 'CAI');
  }

  const endpoint = future ? 'flightsFuture' : 'flights';
  const signal = AbortSignal.timeout(18000);

  for (let page = 0; page < maxPages; page += 1) {
    try {
      if (Date.now() < rateLimitedUntil) break;
      params.set('offset', String(entry.offset));
      const response = await fetch('https://api.aviationstack.com/v1/' + endpoint + '?' + params, { signal });
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after')) || 60;
        rateLimitedUntil = Date.now() + Math.max(1, seconds) * 1000;
        break;
      }
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.data) || result.error) throw new Error('Flight data unavailable');
      for (const row of result.data) {
        const originCode = future ? row.departure?.iataCode : row.departure?.iata;
        const destination = future ? row.arrival?.iataCode : row.arrival?.iata;
        const rowDate = future ? row.departure?.scheduledTime?.slice(0, 10) : row.flight_date;
        if (originCode !== origin || destination !== 'CAI' || rowDate !== date) continue;
        const flight = normalizeFlight(row, future);
        if (!flight) continue;
        const key = flight.flightCode + ':' + flight.departTime;
        const previous = entry.flights.get(key);
        if (previous) {
          const operating = flight.marketingCodes.length ? previous : flight;
          const alternate = operating === previous ? flight : previous;
          entry.flights.set(key, {
            ...operating,
            aircraft: operating.aircraft || alternate.aircraft,
            marketingCodes: [...new Set([...previous.marketingCodes, ...flight.marketingCodes])]
          });
        } else {
          entry.flights.set(key, flight);
        }
      }
      entry.offset += result.data.length;
      if (!result.data.length || entry.offset >= result.pagination?.total ||
          (!Number.isFinite(result.pagination?.total) && result.data.length < pageSize)) {
        entry.complete = true;
        break;
      }
    } catch (error) {
      if (!entry.offset) throw error;
      break;
    }
  }
  return {
    mode: future ? 'scheduled' : 'live',
    date,
    complete: entry.complete,
    retryAfter: entry.complete ? 0 : Math.max(0, Math.ceil((rateLimitedUntil - Date.now()) / 1000)),
    flights: [...entry.flights.values()]
  };
}

const aeroDateCache = new Map();

function formatHhMmAr(hhmm) {
  if (!/^\d{2}:\d{2}$/.test(String(hhmm || ''))) return '—';
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const period = h24 >= 12 ? 'م' : 'ص';
  const h12 = h24 % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

function normalizeAeroDataBoxRow(row) {
  const rawNum = String(row?.number || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const compact = rawNum.replace(/\s+/g, '');
  const codeMatch = compact.match(/^([A-Z0-9]{2,3}?)(\d{1,5}[A-Z]?)$/);
  const airlineCode = String(row?.airline?.iata || codeMatch?.[1] || '').toUpperCase().trim();
  if (!/^[A-Z0-9]{2,3}$/.test(airlineCode) || !compact) return null;

  const flightCode = rawNum.includes(' ') ? rawNum : `${airlineCode} ${codeMatch?.[2] || compact.slice(airlineCode.length)}`;
  const depLocal = String(row?.departure?.scheduledTime?.local || '');
  const arrLocal = String(row?.arrival?.scheduledTime?.local || '');
  const depUtc = row?.departure?.scheduledTime?.utc ? new Date(row.departure.scheduledTime.utc.replace(' ', 'T') + (row.departure.scheduledTime.utc.endsWith('Z') ? '' : 'Z')).getTime() : NaN;
  const arrUtc = row?.arrival?.scheduledTime?.utc ? new Date(row.arrival.scheduledTime.utc.replace(' ', 'T') + (row.arrival.scheduledTime.utc.endsWith('Z') ? '' : 'Z')).getTime() : NaN;

  let durationMinutes = Number.isFinite(depUtc) && Number.isFinite(arrUtc) && arrUtc > depUtc
    ? Math.round((arrUtc - depUtc) / 60000)
    : null;
  if (!durationMinutes || durationMinutes < 35 || durationMinutes > 1200) durationMinutes = null;
  const duration = durationMinutes
    ? `${Math.floor(durationMinutes / 60)}س ${String(durationMinutes % 60).padStart(2, '0')}د`
    : '';

  const reg = AIRLINE_REGISTRY[airlineCode];
  const arrTerminal = String(row?.arrival?.terminal || reg?.terminal || '').replace(/^صالة\s*/i, '').trim();
  const statusRaw = String(row?.status || '').toLowerCase();

  return {
    id: flightCode,
    flightCode,
    airlineCode,
    airline: reg?.ar || String(row?.airline?.name || airlineCode),
    aircraft: String(row?.aircraft?.model || reg?.aircraft || 'طائرة دولية'),
    marketingCodes: [],
    type: 'direct',
    transitHub: null,
    departTime: formatHhMmAr(depLocal.slice(11, 16)),
    arriveTime: formatHhMmAr(arrLocal.slice(11, 16)),
    arrivalDate: arrLocal.slice(0, 10),
    duration,
    durationMinutes,
    terminal: arrTerminal ? `صالة ${arrTerminal}` : '—',
    status: statusRaw === 'canceled' || statusRaw === 'cancelled' ? 'cancelled' : 'scheduled'
  };
}

async function fetchAeroDataBoxCairoDay(rapidApiKey, dateStr) {
  const cached = aeroDateCache.get(dateStr);
  if (cached && cached.expires > Date.now()) return cached.byOrigin;

  const windows = [
    [`${dateStr}T00:00`, `${dateStr}T11:59`],
    [`${dateStr}T12:00`, `${dateStr}T23:59`]
  ];
  const byOrigin = {};
  let anySuccess = false;

  for (const [fromIso, toIso] of windows) {
    try {
      const url = `https://aerodatabox.p.rapidapi.com/flights/airports/iata/CAI/${fromIso}/${toIso}?withLeg=true&direction=Arrival&withCancelled=false&withCodeshared=false&withCargo=false&withPrivate=false`;
      const resp = await fetch(url, {
        headers: {
          'x-rapidapi-key': rapidApiKey,
          'x-rapidapi-host': 'aerodatabox.p.rapidapi.com'
        },
        signal: AbortSignal.timeout(12000)
      });
      if (!resp.ok) continue;
      const json = await resp.json();
      if (!Array.isArray(json?.arrivals)) continue;
      anySuccess = true;
      for (const row of json.arrivals) {
        const depIata = String(row?.departure?.airport?.iata || '').toUpperCase().trim();
        if (!/^[A-Z]{3}$/.test(depIata) || depIata === 'CAI') continue;
        const f = normalizeAeroDataBoxRow(row);
        if (!f || f.status === 'cancelled') continue;
        byOrigin[depIata] ||= [];
        if (!byOrigin[depIata].some((x) => x.flightCode === f.flightCode && x.departTime === f.departTime)) {
          byOrigin[depIata].push(f);
        }
      }
    } catch {}
  }

  if (!anySuccess) throw new Error('aerodatabox_unavailable');
  aeroDateCache.set(dateStr, { expires: Date.now() + 60 * 60 * 1000, byOrigin });
  return byOrigin;
}

async function searchFlights(apiKeyOrKeys, origin, date, future) {
  const rapidApiKey = typeof apiKeyOrKeys === 'object' ? String(apiKeyOrKeys?.rapidApiKey || '').trim() : '';
  const aviationstackKey = typeof apiKeyOrKeys === 'object' ? String(apiKeyOrKeys?.aviationstackApiKey || '').trim() : String(apiKeyOrKeys || '').trim();

  if (rapidApiKey) {
    try {
      const byOrigin = await fetchAeroDataBoxCairoDay(rapidApiKey, date);
      const flights = byOrigin[origin] || [];
      return {
        mode: future ? 'scheduled' : 'live',
        source: 'aerodatabox-rapidapi',
        date,
        complete: true,
        retryAfter: 0,
        flights
      };
    } catch {}
  }

  if (!aviationstackKey) throw new Error('flight_data_unavailable');
  const key = origin + ':' + date + ':' + future;
  let entry = scheduleCache.get(key);
  if (!entry || entry.expires <= Date.now()) {
    if (scheduleCache.size >= 150) scheduleCache.delete(scheduleCache.keys().next().value);
    entry = {
      expires: Date.now() + (future ? 30 : 5) * 60000,
      offset: 0, complete: false, flights: new Map(), result: null, pending: null
    };
    scheduleCache.set(key, entry);
  }

  if (entry.complete) return entry.result;
  if (entry.pending) return entry.pending;
  entry.pending = loadFlights(aviationstackKey, origin, date, future, entry)
    .then(result => {
      entry.result = result;
      return result;
    }).finally(() => { entry.pending = null; });
  return entry.pending;
}

const AIRLINE_REGISTRY = {
  SV: { icao: 'SVA', ar: 'الخطوط السعودية', en: 'Saudia', terminal: 'صالة 2', countryId: 'sa', cityIata: 'RUH', aircraft: 'Boeing 777-300ER' },
  RX: { icao: 'RXI', ar: 'طيران الرياض', en: 'Riyadh Air', terminal: 'صالة 2', countryId: 'sa', cityIata: 'RUH', aircraft: 'Boeing 787-9' },
  MS: { icao: 'MSR', ar: 'مصر للطيران', en: 'EgyptAir', terminal: 'صالة 3', countryId: 'sa', cityIata: 'RUH', aircraft: 'Boeing 737-800 / A321neo' },
  XY: { icao: 'KNE', ar: 'طيران ناس', en: 'flynas', terminal: 'صالة 2', countryId: 'sa', cityIata: 'RUH', aircraft: 'Airbus A320neo' },
  F3: { icao: 'FAD', ar: 'طيران أديل', en: 'flyadeal', terminal: 'صالة 2', countryId: 'sa', cityIata: 'JED', aircraft: 'Airbus A320' },
  EK: { icao: 'UAE', ar: 'طيران الإمارات', en: 'Emirates', terminal: 'صالة 2', countryId: 'ae', cityIata: 'DXB', aircraft: 'Boeing 777-300ER / A380' },
  EY: { icao: 'ETD', ar: 'الاتحاد للطيران', en: 'Etihad Airways', terminal: 'صالة 2', countryId: 'ae', cityIata: 'AUH', aircraft: 'Airbus A321 / B787' },
  FZ: { icao: 'FDB', ar: 'فلاي دبي', en: 'flydubai', terminal: 'صالة 2', countryId: 'ae', cityIata: 'DXB', aircraft: 'Boeing 737 MAX' },
  G9: { icao: 'ABY', ar: 'العربية للطيران', en: 'Air Arabia', terminal: 'صالة 1', countryId: 'ae', cityIata: 'SHJ', aircraft: 'Airbus A320' },
  QR: { icao: 'QTR', ar: 'الخطوط القطرية', en: 'Qatar Airways', terminal: 'صالة 2', countryId: 'qa', cityIata: 'DOH', aircraft: 'Boeing 777-300ER' },
  KU: { icao: 'KAC', ar: 'الخطوط الكويتية', en: 'Kuwait Airways', terminal: 'صالة 2', countryId: 'kw', cityIata: 'KWI', aircraft: 'Airbus A330-800' },
  J9: { icao: 'JZR', ar: 'طيران الجزيرة', en: 'Jazeera Airways', terminal: 'صالة 2', countryId: 'kw', cityIata: 'KWI', aircraft: 'Airbus A320neo' },
  WY: { icao: 'OMA', ar: 'الطيران العُماني', en: 'Oman Air', terminal: 'صالة 2', countryId: 'om', cityIata: 'MCT', aircraft: 'Boeing 737 MAX' },
  GF: { icao: 'GFA', ar: 'طيران الخليج', en: 'Gulf Air', terminal: 'صالة 2', countryId: 'bh', cityIata: 'BAH', aircraft: 'Airbus A321neo' },
  RJ: { icao: 'RJA', ar: 'الملكية الأردنية', en: 'Royal Jordanian', terminal: 'صالة 2', countryId: 'jo', cityIata: 'AMM', aircraft: 'Embraer E195 / A320' },
  TK: { icao: 'THY', ar: 'الخطوط التركية', en: 'Turkish Airlines', terminal: 'صالة 3', countryId: 'tr', cityIata: 'IST', aircraft: 'Airbus A321 / A330' },
  PC: { icao: 'PGT', ar: 'طيران بيجاسوس', en: 'Pegasus Airlines', terminal: 'صالة 1', countryId: 'tr', cityIata: 'SAW', aircraft: 'Airbus A320neo' },
  LH: { icao: 'DLH', ar: 'لوفتهانزا', en: 'Lufthansa', terminal: 'صالة 3', countryId: 'de', cityIata: 'FRA', aircraft: 'Airbus A321neo' },
  BA: { icao: 'BAW', ar: 'الخطوط البريطانية', en: 'British Airways', terminal: 'صالة 2', countryId: 'gb', cityIata: 'LHR', aircraft: 'Airbus A321neo / B787' },
  AF: { icao: 'AFR', ar: 'الخطوط الفرنسية', en: 'Air France', terminal: 'صالة 2', countryId: 'fr', cityIata: 'CDG', aircraft: 'Airbus A350 / A320' },
  KL: { icao: 'KLM', ar: 'الخطوط الهولندية KLM', en: 'KLM', terminal: 'صالة 2', countryId: 'nl', cityIata: 'AMS', aircraft: 'Boeing 737-800' },
  LX: { icao: 'SWR', ar: 'الخطوط السويسرية', en: 'SWISS', terminal: 'صالة 3', countryId: 'ch', cityIata: 'ZRH', aircraft: 'Airbus A320neo' },
  OS: { icao: 'AUA', ar: 'الخطوط النمساوية', en: 'Austrian Airlines', terminal: 'صالة 3', countryId: 'at', cityIata: 'VIE', aircraft: 'Airbus A320' },
  AZ: { icao: 'ITY', ar: 'إيتا الإيطالية', en: 'ITA Airways', terminal: 'صالة 2', countryId: 'it', cityIata: 'FCO', aircraft: 'Airbus A320neo' },
  IB: { icao: 'IBE', ar: 'أيبيريا', en: 'Iberia', terminal: 'صالة 2', countryId: 'es', cityIata: 'MAD', aircraft: 'Airbus A320' },
  IA: { icao: 'IAW', ar: 'الخطوط العراقية', en: 'Iraqi Airways', terminal: 'صالة 1', countryId: 'iq', cityIata: 'BGW', aircraft: 'Boeing 737-800' },
  ME: { icao: 'MEA', ar: 'طيران الشرق الأوسط', en: 'Middle East Airlines', terminal: 'صالة 2', countryId: 'lb', cityIata: 'BEY', aircraft: 'Airbus A321neo' },
  AT: { icao: 'RAM', ar: 'الخطوط الملكية المغربية', en: 'Royal Air Maroc', terminal: 'صالة 2', countryId: 'ma', cityIata: 'CMN', aircraft: 'Boeing 737 MAX' },
  TU: { icao: 'TAR', ar: 'الخطوط التونسية', en: 'Tunisair', terminal: 'صالة 1', countryId: 'tn', cityIata: 'TUN', aircraft: 'Airbus A320neo' },
  AH: { icao: 'DAH', ar: 'الخطوط الجزائرية', en: 'Air Algérie', terminal: 'صالة 1', countryId: 'dz', cityIata: 'ALG', aircraft: 'Boeing 737-800' },
  ET: { icao: 'ETH', ar: 'الخطوط الإثيوبية', en: 'Ethiopian Airlines', terminal: 'صالة 3', countryId: 'et', cityIata: 'ADD', aircraft: 'Boeing 737 MAX' },
  KQ: { icao: 'KQA', ar: 'الخطوط الكينية', en: 'Kenya Airways', terminal: 'صالة 2', countryId: 'ke', cityIata: 'NBO', aircraft: 'Boeing 737-800' },
  SM: { icao: 'MSC', ar: 'إير كايرو', en: 'Air Cairo', terminal: 'صالة 1', countryId: 'sa', cityIata: 'JED', aircraft: 'Airbus A320neo' },
  NP: { icao: 'NIA', ar: 'النيل للطيران', en: 'Nile Air', terminal: 'صالة 1', countryId: 'sa', cityIata: 'JED', aircraft: 'Airbus A320' },
  NE: { icao: 'NMA', ar: 'نسما للطيران', en: 'Nesma Airlines', terminal: 'صالة 1', countryId: 'sa', cityIata: 'JED', aircraft: 'Airbus A320' },
  E5: { icao: 'RBG', ar: 'العربية للطيران مصر', en: 'Air Arabia Egypt', terminal: 'صالة 1', countryId: 'ae', cityIata: 'SHJ', aircraft: 'Airbus A320' },
  SQ: { icao: 'SIA', ar: 'الخطوط السنغافورية', en: 'Singapore Airlines', terminal: 'صالة 3', countryId: 'sg', cityIata: 'SIN', aircraft: 'Airbus A350' },
  CX: { icao: 'CPA', ar: 'كاثي باسيفيك', en: 'Cathay Pacific', terminal: 'صالة 2', countryId: 'cn', cityIata: 'HKG', aircraft: 'Airbus A350' },
  AC: { icao: 'ACA', ar: 'طيران كندا', en: 'Air Canada', terminal: 'صالة 3', countryId: 'ca', cityIata: 'YYZ', aircraft: 'Boeing 787-9' },
  DL: { icao: 'DAL', ar: 'دلتا إيرلاينز', en: 'Delta Air Lines', terminal: 'صالة 2', countryId: 'us', cityIata: 'JFK', aircraft: 'Airbus A330' },
  UA: { icao: 'UAL', ar: 'يونايتد إيرلاينز', en: 'United Airlines', terminal: 'صالة 3', countryId: 'us', cityIata: 'EWR', aircraft: 'Boeing 787' }
};

const lookupCache = new Map();

async function checkLiveAdsb(icaoCallsign) {
  if (!icaoCallsign) return null;
  const cached = lookupCache.get(icaoCallsign);
  if (cached && cached.expires > Date.now()) return cached.value;
  try {
    const resp = await fetch(`https://api.adsb.lol/v2/callsign/${encodeURIComponent(icaoCallsign)}`, {
      signal: AbortSignal.timeout(2500)
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    const ac = Array.isArray(json?.ac) && json.ac.length ? json.ac[0] : null;
    const live = ac ? {
      airborne: true,
      callsign: String(ac.flight || icaoCallsign).trim(),
      registration: ac.r || '',
      aircraftType: ac.t || '',
      altitudeFt: Number.isFinite(Number(ac.alt_baro)) ? Number(ac.alt_baro) : null,
      speedKnots: Number.isFinite(Number(ac.gs)) ? Math.round(Number(ac.gs)) : null,
      lat: Number.isFinite(Number(ac.lat)) ? Number(ac.lat) : null,
      lng: Number.isFinite(Number(ac.lon)) ? Number(ac.lon) : null
    } : null;
    if (lookupCache.size > 200) lookupCache.clear();
    lookupCache.set(icaoCallsign, { expires: Date.now() + 120000, value: live });
    return live;
  } catch {
    return null;
  }
}

// "09:50 م" / "11:00 ص" / "9:50 PM" / "21:50" → "21:50" ('' when unknown).
function to24h(value) {
  const m = String(value || '').trim().match(/^(\d{1,2}):(\d{2})\s*(ص|م|AM|PM)?/i);
  if (!m) return '';
  let h = Number(m[1]);
  const mins = Number(m[2]);
  if (m[3]) {
    const pm = /م|pm/i.test(m[3]);
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  if (h > 23 || mins > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function withClockTimes(flight) {
  return { ...flight, depart24: to24h(flight?.departTime), arrive24: to24h(flight?.arriveTime) };
}

// Today's synced Cairo arrivals (every origin, not only the curated cities).
function findInDailyCache(compact) {
  const cache = readDailyCache();
  for (const [origin, list] of Object.entries(cache.flightsByOrigin || {})) {
    for (const f of Array.isArray(list) ? list : []) {
      const codes = [f.flightCode, ...(f.marketingCodes || [])].map((c) => String(c || '').toUpperCase().replace(/\s+/g, ''));
      if (codes.includes(compact)) return { origin, flight: f, syncDate: cache.lastSyncDate };
    }
  }
  return null;
}

function cityNameFor(flightsData, iata) {
  for (const country of flightsData?.countries || []) {
    const city = (country.cities || []).find((c) => c.iata === iata);
    if (city) return { cityName: city.name, countryId: country.id, countryName: country.name };
  }
  return { cityName: '', countryId: null, countryName: '' };
}

async function lookupFlightFree(rawCode, flightsData) {
  const compact = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const match = compact.match(/^([A-Z]{2}|[A-Z]\d|\d[A-Z])(\d{1,5}[A-Z]?)$/);
  if (!match) return { found: false, reason: 'invalid_format' };

  const airlineCode = match[1];
  const flightNum = match[2];
  const formattedCode = `${airlineCode} ${flightNum}`;
  const reg = AIRLINE_REGISTRY[airlineCode] || null;
  const icaoCallsign = reg?.icao ? `${reg.icao}${flightNum}` : '';

  const scheduled = findInDailyCache(compact);
  if (scheduled) {
    const live = icaoCallsign ? await checkLiveAdsb(icaoCallsign) : null;
    const place = cityNameFor(flightsData, scheduled.origin);
    return {
      found: true,
      source: live ? 'schedule+live' : 'schedule',
      scheduleDate: scheduled.syncDate,
      countryId: place.countryId,
      countryName: place.countryName,
      cityIata: scheduled.origin,
      cityName: place.cityName,
      flight: withClockTimes({ ...scheduled.flight, airline: scheduled.flight.airline || reg?.ar || airlineCode }),
      live
    };
  }

  let curatedMatch = null;
  for (const country of flightsData?.countries || []) {
    for (const city of country.cities || []) {
      const f = (city.flights || []).find((item) => {
        const itemCompact = String(item.flightCode || '').toUpperCase().replace(/\s+/g, '');
        return itemCompact === compact;
      });
      if (f) {
        curatedMatch = { country, city, flight: f };
        break;
      }
    }
    if (curatedMatch) break;
  }

  const live = icaoCallsign ? await checkLiveAdsb(icaoCallsign) : null;

  if (curatedMatch) {
    return {
      found: true,
      source: live ? 'curated+live' : 'curated',
      countryId: curatedMatch.country.id,
      countryName: curatedMatch.country.name,
      cityIata: curatedMatch.city.iata,
      cityName: curatedMatch.city.name,
      flight: withClockTimes(curatedMatch.flight),
      live
    };
  }

  if (reg) {
    return {
      found: true,
      source: live ? 'live-adsb+smart' : 'smart-airline',
      countryId: reg.countryId,
      cityIata: reg.cityIata,
      flight: {
        flightCode: formattedCode,
        airline: reg.ar,
        airlineEn: reg.en,
        airlineCode,
        aircraft: live?.aircraftType || reg.aircraft,
        type: 'direct',
        transitHub: null,
        departTime: '—',
        arriveTime: '—',
        duration: 'حسب جدول الناقل',
        durationMinutes: 180,
        terminal: reg.terminal
      },
      live
    };
  }

  return {
    found: true,
    source: live ? 'live-adsb' : 'parsed-code',
    countryId: null,
    cityIata: null,
    flight: {
      flightCode: formattedCode,
      airline: `الناقل (${airlineCode})`,
      airlineCode,
      aircraft: live?.aircraftType || 'طائرة دولية',
      type: 'direct',
      transitHub: null,
      departTime: '—',
      arriveTime: '—',
      duration: 'حسب جدول الناقل',
      durationMinutes: 200,
      terminal: 'صالة 2 / 3'
    },
    live
  };
}

function readDailyCache() {
  if (dailyCacheMem) return dailyCacheMem;
  try {
    if (fs.existsSync(CACHE_FILE)) {
      dailyCacheMem = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      return dailyCacheMem;
    }
  } catch {}
  return { lastSyncedAt: null, lastSyncDate: null, source: 'curated-local', flightsByOrigin: {} };
}

function writeDailyCache(payload) {
  dailyCacheMem = payload;
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(payload, null, 2), 'utf8');
    const originCount = Object.keys(payload.flightsByOrigin || {}).length;
    const totalFlights = Object.values(payload.flightsByOrigin || {}).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
    console.log(`[flights-cache] Saved flights cache to data/flights-live-cache.json (source: ${payload.source}, date: ${payload.lastSyncDate}, origins: ${originCount}, flights: ${totalFlights})`);
  } catch (err) {
    console.warn('[flights-cache] Failed to write cache file:', err.message);
  }
}

async function syncCairoArrivalsCache(getKeys, force = false) {
  const today = todayInCairo();
  const existing = readDailyCache();
  if (!force && existing.lastSyncDate === today && existing.source === 'aerodatabox-rapidapi' && existing.flightsByOrigin && Object.keys(existing.flightsByOrigin).length) {
    const originCount = Object.keys(existing.flightsByOrigin).length;
    const totalFlights = Object.values(existing.flightsByOrigin).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
    console.log(`[flights-cache] Using cached AeroDataBox flights from data/flights-live-cache.json (date: ${today}, origins: ${originCount}, flights: ${totalFlights})`);
    return existing;
  }

  const rawKeys = typeof getKeys === 'function' ? getKeys() : {};
  const rapidApiKey = typeof rawKeys === 'object' ? String(rawKeys?.rapidApiKey || '').trim() : '';
  const apiKey = typeof rawKeys === 'object' ? String(rawKeys?.aviationstackApiKey || '').trim() : String(rawKeys || '').trim();

  if (rapidApiKey) {
    try {
      const flightsByOrigin = await fetchAeroDataBoxCairoDay(rapidApiKey, today);
      if (Object.keys(flightsByOrigin).length) {
        const payload = {
          lastSyncedAt: new Date().toISOString(),
          lastSyncDate: today,
          source: 'aerodatabox-rapidapi',
          flightsByOrigin
        };
        writeDailyCache(payload);
        return payload;
      }
    } catch (err) {
      console.warn('[flights-cache] AeroDataBox sync fallback:', err.message);
    }
  }

  if (!apiKey) {
    const localState = {
      lastSyncedAt: new Date().toISOString(),
      lastSyncDate: today,
      source: 'curated-local',
      flightsByOrigin: existing.flightsByOrigin || {}
    };
    writeDailyCache(localState);
    return localState;
  }

  try {
    const params = new URLSearchParams({ access_key: apiKey, arr_iata: 'CAI', limit: '100' });
    const response = await fetch('https://api.aviationstack.com/v1/flights?' + params, {
      signal: AbortSignal.timeout(12000)
    });
    const result = await response.json();
    if (!response.ok || !Array.isArray(result?.data) || result.error) {
      throw new Error('sync_failed');
    }
    const flightsByOrigin = {};
    for (const row of result.data) {
      const depIata = String(row.departure?.iata || '').toUpperCase().trim();
      if (!/^[A-Z]{3}$/.test(depIata) || depIata === 'CAI') continue;
      const f = normalizeFlight(row, false);
      if (!f) continue;
      flightsByOrigin[depIata] ||= [];
      if (!flightsByOrigin[depIata].some((x) => x.flightCode === f.flightCode)) {
        flightsByOrigin[depIata].push(f);
      }
    }
    const payload = {
      lastSyncedAt: new Date().toISOString(),
      lastSyncDate: today,
      source: 'aviationstack-daily-cache',
      flightsByOrigin
    };
    writeDailyCache(payload);
    return payload;
  } catch {
    return existing;
  }
}

function mergeFlightsWithCache(flightsData) {
  const cache = readDailyCache();
  const byOrigin = cache.flightsByOrigin || {};
  if (!Object.keys(byOrigin).length) return flightsData;
  const isAero = cache.source === 'aerodatabox-rapidapi';

  return {
    ...flightsData,
    countries: (flightsData.countries || []).map((country) => ({
      ...country,
      cities: (country.cities || []).map((city) => {
        const curated = Array.isArray(city.flights) ? city.flights : [];
        const cachedExtra = Array.isArray(byOrigin[city.iata]) ? byOrigin[city.iata] : [];
        if (!cachedExtra.length) return city;
        if (isAero) {
          const curatedTransit = curated.filter((f) => f.type === 'transit');
          return { ...city, flights: [...cachedExtra, ...curatedTransit] };
        }
        const seen = new Set(curated.map((f) => String(f.flightCode).replace(/\s+/g, '').toUpperCase()));
        const merged = [...curated];
        for (const extra of cachedExtra) {
          const codeKey = String(extra.flightCode).replace(/\s+/g, '').toUpperCase();
          if (!seen.has(codeKey)) {
            seen.add(codeKey);
            merged.push(extra);
          }
        }
        return { ...city, flights: merged };
      })
    }))
  };
}

function msUntilNextNoon() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(12, 0, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return Math.max(60000, next.getTime() - now.getTime());
}

function scheduleDailyNoonSync(getApiKey) {
  syncCairoArrivalsCache(getApiKey, false).catch(() => {});
  const scheduleNext = () => {
    const delay = msUntilNextNoon();
    const timer = setTimeout(async () => {
      await syncCairoArrivalsCache(getApiKey, true).catch(() => {});
      scheduleNext();
    }, delay);
    if (typeof timer.unref === 'function') timer.unref();
  };
  scheduleNext();
}

function getFlightSyncStatus() {
  const cache = readDailyCache();
  return {
    lastSyncedAt: cache.lastSyncedAt,
    lastSyncDate: cache.lastSyncDate,
    source: cache.source,
    cachedOrigins: Object.keys(cache.flightsByOrigin || {}).length
  };
}

function clearFlightCache() {
  scheduleCache.clear();
  dailyCacheMem = null;
  fs.rmSync(CACHE_FILE, { force: true });
}

module.exports = {
  clearFlightCache,
  searchFlights,
  todayInCairo,
  lookupFlightFree,
  mergeFlightsWithCache,
  scheduleDailyNoonSync,
  getFlightSyncStatus
};
