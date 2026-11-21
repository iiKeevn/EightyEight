(function initTrip() {
  const publicKeys = ['service', 'car', 'flight', 'country', 'route', 'from', 'to', 'dist', 'arr', 'dep', 'pickup', 'return', 'pax', 'visa', 'estimate', 'estimateUsd', 'package'];
  const privateKeys = ['name', 'pnr', 'notes'];
  const localKey = 'ee_trip_plan';
  const sessionKey = 'ee_trip_details';
  function text(ar, en) {
    return window.EEI18N?.getLang() === 'en' ? en : ar;
  }

  function read(storage, key) {
    try { return JSON.parse(window[storage].getItem(key)) || {}; }
    catch { return {}; }
  }

  function write(storage, key, values) {
    try { window[storage].setItem(key, JSON.stringify(values)); }
    catch {}
  }

  function pick(params, keys) {
    return Object.fromEntries(keys.filter(key => params.has(key)).map(key => [key, params.get(key)]));
  }

  function setPrivate(values) {
    write('sessionStorage', sessionKey, { ...read('sessionStorage', sessionKey), ...values });
  }

  function save(params, replace = false) {
    const before = replace ? {} : read('localStorage', localKey);
    const next = { ...before, ...pick(params, publicKeys) };
    const details = pick(params, privateKeys);
    if (params.has('flight') && params.get('flight') !== before.flight && !params.has('pnr')) details.pnr = '';
    if (Object.keys(details).length) setPrivate(details);
    if (next.car && next.pax && ['car', 'reception', 'farewell'].includes(next.service)) {
      next.service = 'both';
    }
    write('localStorage', localKey, next);
    return next;
  }

  function bookingParams() {
    const query = new URLSearchParams(location.search);
    const incoming = pick(query, publicKeys);
    const details = { ...read('sessionStorage', sessionKey), ...pick(query, privateKeys) };
    const saved = query.has('shared') ? incoming : save(query);
    if (privateKeys.some(key => query.has(key))) {
      setPrivate(details);
      privateKeys.forEach(key => query.delete(key));
      history.replaceState(null, '', location.pathname + (query.size ? '?' + query : ''));
    }
    return new URLSearchParams(query.has('shared') ? incoming : { ...saved, ...details });
  }

  function go(values) {
    const state = save(new URLSearchParams(values));
    location.href = '/booking?' + new URLSearchParams(state);
  }

  function shareUrl() {
    const plan = document.getElementById('bookingForm') ? new URLSearchParams(window.EETrip.currentBooking?.()) : new URLSearchParams(read('localStorage', localKey));
    const query = new URLSearchParams(pick(plan, publicKeys));
    query.set('shared', '1');
    return new URL('/booking?' + query, location.origin).href;
  }

  window.EETrip = { text, save, go, setPrivate, bookingParams };
  const count = document.getElementById('homeCountryCount');
  if (count) {
    fetch('/api/world-countries').then(response => response.json()).then(data => {
      const countries = Array.isArray(data) ? data : data.countries;
      if (Array.isArray(countries)) count.textContent = countries.filter(country => country.code !== 'EG').length;
    }).catch(() => {});
  }

  const clear = document.getElementById('clearTrip');
  clear?.addEventListener('click', () => {
    write('localStorage', localKey, {});
    write('sessionStorage', sessionKey, {});
    location.href = '/booking';
  });
  document.getElementById('shareTrip')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      window.EEUI.showToast(text('تم نسخ رابط الخطة', 'Plan link copied', 'Lien du projet copié'));
    } catch {
      window.prompt(text('انسخ رابط الخطة', 'Copy the plan link', 'Copiez le lien du projet'), shareUrl());
    }
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="/booking?"]');
    if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(new URL(link.href).searchParams);
  });
})();
