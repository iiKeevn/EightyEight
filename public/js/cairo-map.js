(async function initCairoMap() {
  const stopsListEl = document.getElementById('stopsList');
  const stopsCountEl = document.getElementById('stopsCount');
  const addStopSelect = document.getElementById('addStopSelect');
  const addStopBtn = document.getElementById('addStopBtn');
  const optimizeBtn = document.getElementById('optimizeRouteBtn');
  const carEl = document.getElementById('mapCarSelect');
  const quickWrap = document.getElementById('quickRoutesWrap');
  const stopsStatEl = document.getElementById('routeStopsStat');
  const distEl = document.getElementById('routeDist');
  const timeEl = document.getElementById('routeTime');
  const noteEl = document.getElementById('routeNote');
  const waBtn = document.getElementById('mapWaBtn');
  const bookingBtn = document.getElementById('mapToBookingBtn');
  if (!stopsListEl || typeof L === 'undefined') return;

  const tr = value => window.EEI18N.t(value);
  const t = window.EETrip.text;
  let locData = { center: [30.048, 31.26], points: [], quickRoutes: [] };
  let fleetCars = [];
  let stops = ['cairo-airport-t3', 'zamalek'];
  let activeFilter = 'all';

  try {
    const [locRes, fleetRes] = await Promise.all([fetch('/api/locations'), fetch('/api/fleet')]);
    locData = await locRes.json();
    const fleetJson = await fleetRes.json();
    fleetCars = fleetJson.cars || [];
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

  // Quick Routes
  if (quickWrap && locData.quickRoutes) {
    quickWrap.innerHTML = locData.quickRoutes.map((r) => `
      <button type="button" class="quick-route-chip" data-from="${r.from}" data-to="${r.to}">${tr(r.label)}</button>
    `).join('') + `<button type="button" class="quick-route-chip" data-tour="cairo-day">${t('جولة سياحية (3 معالم)','Sightseeing tour')}</button>`;

    quickWrap.addEventListener('click', (e) => {
      const chip = e.target.closest('.quick-route-chip');
      if (!chip) return;
      if (chip.dataset.tour === 'cairo-day') {
        stops = ['zamalek', 'egyptian-museum-tahrir', 'saladin-citadel', 'khan-el-khalili', 'grand-egyptian-museum'];
      } else {
        stops = [chip.dataset.from, chip.dataset.to];
      }
      renderAll();
    });
  }

  // Initialize Leaflet Map
  const mapElement = document.getElementById('cairoMap');
  const map = L.map(mapElement, { trackResize: false, scrollWheelZoom: false })
    .setView(locData.center || [30.048, 31.26], 11);
  new ResizeObserver(() => map.invalidateSize({ pan: false, debounceMoveend: true })).observe(mapElement);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19
  }).addTo(map);

  const markersLayer = L.layerGroup().addTo(map);
  let routeLayer = null;
  let lastDistText = '';
  let addedStopId = null;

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
    }

    if (pt.id === addedStopId) cls += ' ee-pin-new';
    const stopIdx = stops.indexOf(pt.id);
    const badge = stopIdx !== -1 ? `<span class="ee-stop-badge">${stopIdx + 1}</span>` : '';

    return L.divIcon({
      className: '',
      html: `<div class="${cls}"><svg viewBox="0 0 24 24">${svg}</svg>${badge}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18]
    });
  }

  function renderMarkers() {
    markersLayer.clearLayers();
    locData.points
      .filter((pt) => activeFilter === 'all' || pt.type === activeFilter || pt.type === 'hq' || stops.includes(pt.id))
      .forEach((pt) => {
        const marker = L.marker([pt.lat, pt.lng], { icon: createIcon(pt) }).addTo(markersLayer);
        const popupHtml = `
          <span class="pop-zone">${tr(pt.zone)}</span>
          <div class="pop-title">${tr(pt.name)}</div>
          <div class="pop-note">${tr(pt.note)}</div>
          <div class="pop-btns">
            <button type="button" class="pop-btn" data-pop-start="${pt.id}">${t('تعيين كبداية','Set as start')}</button>
            <button type="button" class="pop-btn" data-pop-add="${pt.id}">${t('+ إضافة للمسار','+ Add to route')}</button>
          </div>
        `;
        marker.bindPopup(popupHtml);
      });
  }

  document.addEventListener('click', (e) => {
    const startBtn = e.target.closest('[data-pop-start]');
    if (startBtn) {
      const id = startBtn.dataset.popStart;
      stops = [id, ...stops.filter((s) => s !== id)];
      map.closePopup();
      renderAll();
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
      map.closePopup();
      renderAll();
    }
  });

  const filterBar = document.getElementById('mapFilterBar');
  if (filterBar) {
    filterBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.map-filter-chip');
      if (!btn) return;
      activeFilter = btn.dataset.type;
      filterBar.querySelectorAll('.map-filter-chip').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderMarkers();
    });
  }

  function renderStopsList() {
    if (stopsCountEl) stopsCountEl.textContent = stops.length;
    if (stopsStatEl) stopsStatEl.textContent = stops.length;

    stopsListEl.innerHTML = stops.map((id, idx) => {
      const pt = locData.points.find((p) => p.id === id);
      if (!pt) return '';
      return `
        <div class="stop-item">
          <span class="stop-num">${idx + 1}</span>
          <div class="stop-info">
            <span class="stop-name">${tr(pt.name)}</span>
            <span class="stop-zone">${tr(pt.zone)}</span>
          </div>
          <div class="stop-ctrl">
            ${idx > 0 ? `<button type="button" class="stop-icon-btn" data-move-up="${idx}" aria-label="تحريك لأعلى">↑</button>` : ''}
            ${idx < stops.length - 1 ? `<button type="button" class="stop-icon-btn" data-move-down="${idx}" aria-label="تحريك لأسفل">↓</button>` : ''}
            ${stops.length > 2 ? `<button type="button" class="stop-icon-btn del" data-del-stop="${idx}" aria-label="حذف">×</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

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
      window.EEUI?.showToast('تم ترتيب المحطات لأقصر مسار ذكي');
    });
  }

  let routeRevision = 0;
  async function drawMultiStopRoute() {
    const revision = ++routeRevision;
    if (routeLayer) {
      map.removeLayer(routeLayer);
      routeLayer = null;
    }

    const pts = stops.map((id) => locData.points.find((p) => p.id === id)).filter(Boolean);
    if (pts.length < 2) return;

    let straightTotal = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      straightTotal += haversineKm(pts[i].lat, pts[i].lng, pts[i + 1].lat, pts[i + 1].lng);
    }

    let estKm = Math.max(2, Math.round(straightTotal * 1.28));
    let estMin = Math.max(12, Math.round((estKm / 30) * 60 + pts.length * 4));
    const coords = pts.map((p) => [p.lat, p.lng]);
    routeLayer = L.polyline(coords, {
      color: '#eebc45',
      weight: 4,
      opacity: 0.92,
      className: 'ee-route-line'
    }).addTo(map);
    const padding = Math.min(55, Math.round(Math.min(map.getSize().x, map.getSize().y) * 0.12));
    map.fitBounds(routeLayer.getBounds(), { padding: [padding, padding], maxZoom: 16, animate: false });

    lastDistText = `${estKm} ${t('كم','km')}`;
    distEl.textContent = lastDistText;
    timeEl.textContent = `${estMin} ${t('د','min')}`;
    noteEl.textContent = `${t('تقدير تقريبي','Approximate estimate')} · ${pts.map(p => tr(p.name)).join(t(' ← ',' → '))}`;

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      const coordStr = pts.map((p) => `${p.lng},${p.lat}`).join(';');
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
      const res = await fetch(osrmUrl, { signal: ctrl.signal });
      clearTimeout(timer);
      const data = await res.json();
      if (revision !== routeRevision) return;
      if (data.routes && data.routes[0]) {
        noteEl.textContent = `${t('خط السير','Route')}: ${pts.map(p => tr(p.name)).join(t(' ← ',' → '))}`;
        const route = data.routes[0];
        routeLayer.setLatLngs(route.geometry.coordinates.map(([lng, lat]) => [lat, lng]));
        estKm = Math.max(1, Math.round(route.distance / 1000));
        estMin = Math.max(10, Math.round(route.duration / 60));
        lastDistText = `${estKm} ${t('كم','km')}`;
        distEl.textContent = lastDistText;
        timeEl.textContent = `${estMin} ${t('د','min')}`;
      }
    } catch (_) {
      // Fallback to straight polyline
    }
  }

  function renderAll() {
    renderStopsList();
    renderMarkers();
    addedStopId = null;
    drawMultiStopRoute();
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
