window.EEBasemap = function addBasemap(map, { renderWorldCopies = false, style = 'positron' } = {}) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  const themes = {
    dark: { ar: 'داكن ملوّن', en: 'Dark color', background: '#15354f' },
    liberty: { ar: 'فاتح ملوّن', en: 'Light color', background: '#9ebdff' },
    positron: { ar: 'فاتح هادئ', en: 'Light muted', background: '#c5e8ff' },
    fiord: { ar: 'أزرق ليلي', en: 'Midnight blue', background: '#38435c' },
    bright: { ar: 'ألوان زاهية', en: 'Bright', background: '#a0c8f0' },
    classic: { ar: 'كلاسيكي (قريب من القديم)', en: 'Classic streets', background: '#aad3df', sourceStyle: 'bright' },
    forest: { ar: 'أخضر داكن', en: 'Dark forest', background: '#193e43', sourceStyle: 'dark' }
  };
  const container = map.getContainer();
  const storageKey = `ee-map-theme:${container.id}`;
  const detailsKey = `ee-map-details:${container.id}`;
  const styleUrl = (id) => `https://tiles.openfreemap.org/styles/${themes[id].sourceStyle || id}`;
  const lang = document.documentElement.lang.toLowerCase().startsWith('ar') ? 'ar' : 'en';
  let theme = Object.hasOwn(themes, style) ? style : 'positron';
  let details = true;
  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (Object.hasOwn(themes, savedTheme)) theme = savedTheme;
    details = localStorage.getItem(detailsKey) !== 'off';
  } catch {}

  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  const layer = L.maplibreGL({
    style: styleUrl(theme),
    renderWorldCopies
  });
  try {
    layer.addTo(map);
    const glMap = layer.getMaplibreMap();
    let styleReady = false;
    container.style.backgroundColor = themes[theme].background;
    const renderDetails = () => {
      if (!glMap.getSource('openmaptiles')) return;
      const dark = ['dark', 'fiord', 'forest'].includes(theme);
      const name = ['coalesce', ['get', `name:${lang}`], ['get', `name_${lang}`], ['get', 'name']];
      const baseLayers = glMap.getStyle().layers;
      const streetLayer = 'ee-neighborhood-streets';
      if (!details && glMap.getLayer(streetLayer)) glMap.removeLayer(streetLayer);
      if (details && !glMap.getLayer(streetLayer)) {
        const lastRoad = baseLayers.findLastIndex((item) => item.type === 'line' && item['source-layer'] === 'transportation');
        glMap.addLayer({
          id: streetLayer,
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          minzoom: 14,
          filter: ['in', ['get', 'class'], ['literal', ['minor', 'service']]],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': dark ? '#788897' : '#ffffff',
            'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.85, 16, 1.9, 18, 3.4],
            'line-opacity': 0.95
          }
        }, baseLayers[lastRoad + 1]?.id);
      }
      const labels = [
        { id: 'ee-street-detail', sourceLayer: 'transportation_name', minzoom: 14, field: name, size: 11, placement: 'line' },
        { id: 'ee-place-detail', sourceLayer: 'poi', minzoom: 15, field: name, size: 11, placement: 'point' },
        { id: 'ee-house-detail', sourceLayer: 'housenumber', minzoom: 16, field: ['get', 'housenumber'], size: 10, placement: 'point' }
      ];
      for (const { id, sourceLayer, minzoom, field, size, placement } of labels) {
        if (!details) {
          if (glMap.getLayer(id)) glMap.removeLayer(id);
          continue;
        }
        if (glMap.getLayer(id)) continue;
        const existing = baseLayers.some((item) => item['source-layer'] === sourceLayer && item.type === 'symbol' && item.layout?.['text-field']);
        if (existing) continue;
        glMap.addLayer({
          id, type: 'symbol', source: 'openmaptiles', 'source-layer': sourceLayer, minzoom,
          layout: { 'symbol-placement': placement, 'text-field': field, 'text-font': ['Noto Sans Regular'], 'text-size': size },
          paint: { 'text-color': dark ? '#dce8f0' : '#29343b', 'text-halo-color': dark ? '#101216' : '#f6f5ef', 'text-halo-width': 1 }
        });
      }
    };
    glMap.on('style.load', () => {
      styleReady = true;
      if (theme === 'dark' || theme === 'forest') {
        const forest = theme === 'forest';
        const colors = [
          ['background', 'background-color', forest ? '#14211b' : '#101216'],
          ['water', 'fill-color', themes[theme].background],
          ['waterway', 'line-color', forest ? '#3e8580' : '#327596'],
          ['landuse_park', 'fill-color', forest ? '#315641' : '#214535'],
          ['landcover_wood', 'fill-color', forest ? '#294d38' : '#214032'],
          ['highway_minor', 'line-color', forest ? '#687c71' : '#647488'],
          ['highway_major_inner', 'line-color', forest ? '#b0a57a' : '#9eaeba'],
          ['highway_motorway_inner', 'line-color', forest ? '#d3a665' : '#c29a68']
        ];
        for (const [id, property, color] of colors) {
          if (glMap.getLayer(id)) glMap.setPaintProperty(id, property, color);
        }
      }
      if (theme === 'classic') {
        const colors = [
          ['background', 'background-color', '#f2efe9'],
          ['water', 'fill-color', '#aad3df'],
          ['highway-minor', 'line-color', '#ffffff'],
          ['highway-minor-casing', 'line-color', '#b8b2aa'],
          ['highway-secondary-tertiary', 'line-color', '#fff2b5'],
          ['highway-primary', 'line-color', '#fcd68a'],
          ['highway-trunk', 'line-color', '#f7b988'],
          ['highway-motorway', 'line-color', '#e892a2']
        ];
        for (const [id, property, color] of colors) {
          if (glMap.getLayer(id)) glMap.setPaintProperty(id, property, color);
        }
      }
      renderDetails();
    });
    if (renderWorldCopies) {
      const canvas = glMap.getCanvas();
      const clipToWorld = () => {
        const west = glMap.project([-180, 0]).x;
        const east = glMap.project([180, 0]).x;
        const left = Math.max(0, west);
        const right = Math.max(0, canvas.clientWidth - east);
        canvas.style.clipPath = `inset(0 ${right}px 0 ${left}px)`;
      };
      glMap.on('move', clipToWorld);
      glMap.on('resize', clipToWorld);
      clipToWorld();
    }
    const control = L.control({ position: 'topright' });
    control.onAdd = () => {
      const panel = L.DomUtil.create('div', 'ee-map-theme');
      panel.dir = lang === 'ar' ? 'rtl' : 'ltr';
      const label = L.DomUtil.create('label', 'ee-map-theme-row', panel);
      const caption = L.DomUtil.create('span', '', label);
      caption.textContent = lang === 'ar' ? 'ثيم الخريطة' : 'Map theme';
      const select = L.DomUtil.create('select', '', label);
      select.dataset.nativeSelect = '';
      for (const [id, config] of Object.entries(themes)) {
        select.add(new Option(config[lang], id));
      }
      select.value = theme;
      select.addEventListener('change', () => {
        theme = select.value;
        container.style.backgroundColor = themes[theme].background;
        styleReady = false;
        glMap.setStyle(styleUrl(theme), { diff: false });
        try { localStorage.setItem(storageKey, theme); } catch {}
      });
      const detailLabel = L.DomUtil.create('label', 'ee-map-theme-row', panel);
      const detailToggle = L.DomUtil.create('input', '', detailLabel);
      detailToggle.type = 'checkbox';
      detailToggle.checked = details;
      const detailCaption = L.DomUtil.create('span', '', detailLabel);
      detailCaption.textContent = lang === 'ar' ? 'تفاصيل الشوارع' : 'Street details';
      detailToggle.addEventListener('change', () => {
        details = detailToggle.checked;
        if (styleReady) renderDetails();
        try { localStorage.setItem(detailsKey, details ? 'on' : 'off'); } catch {}
      });
      L.DomEvent.disableClickPropagation(panel);
      L.DomEvent.disableScrollPropagation(panel);
      L.DomEvent.on(select, 'keydown', L.DomEvent.stopPropagation);
      L.DomEvent.on(detailToggle, 'keydown', L.DomEvent.stopPropagation);
      return panel;
    };
    control.addTo(map);
  } catch (error) {
    console.warn('Map background unavailable:', error.message);
  }
};
