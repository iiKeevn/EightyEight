const scheduleCache = new Map();
const pageSize = 100;
const maxPages = 20;
let rateLimitedUntil = 0;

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

function searchFlights(apiKey, origin, date, future) {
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

  if (entry.complete) return Promise.resolve(entry.result);
  if (entry.pending) return entry.pending;
  entry.pending = loadFlights(apiKey, origin, date, future, entry)
    .then(result => {
      entry.result = result;
      return result;
    }).finally(() => { entry.pending = null; });
  return entry.pending;
}

module.exports = { searchFlights, todayInCairo };
