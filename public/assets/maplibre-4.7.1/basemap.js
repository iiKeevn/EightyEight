window.EEBasemap = function addBasemap(map, { renderWorldCopies = false, style = 'positron' } = {}) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  const themes = {
    dark: { ar: 'داكن ملوّن', en: 'Dark color', background: '#15354f' },
    liberty: { ar: 'فاتح ملوّن', en: 'Light color', background: '#9ebdff' },
    positron: { ar: 'فاتح هادئ', en: 'Light muted', background: '#c5e8ff' },
    fiord: { ar: 'أزرق ليلي', en: 'Midnight blue', background: '#38435c' }
  };
  const container = map.getContainer();
  const storageKey = `ee-map-theme:${container.id}`;
  const styleUrl = (theme) => `https://tiles.openfreemap.org/styles/${theme}`;
  let theme = Object.hasOwn(themes, style) ? style : 'positron';
  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (Object.hasOwn(themes, savedTheme)) theme = savedTheme;
  } catch {}

  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  const layer = L.maplibreGL({
    style: styleUrl(theme),
    renderWorldCopies
  });
  try {
    layer.addTo(map);
    const glMap = layer.getMaplibreMap();
    container.style.backgroundColor = themes[theme].background;
    glMap.on('style.load', () => {
      if (theme !== 'dark') return;
      const colors = [
        ['background', 'background-color', '#101216'],
        ['water', 'fill-color', '#15354f'],
        ['waterway', 'line-color', '#327596'],
        ['landuse_park', 'fill-color', '#214535'],
        ['landcover_wood', 'fill-color', '#214032'],
        ['highway_motorway_inner', 'line-color', '#73644f']
      ];
      for (const [id, property, color] of colors) {
        if (glMap.getLayer(id)) glMap.setPaintProperty(id, property, color);
      }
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
      const lang = document.documentElement.lang.toLowerCase().startsWith('ar') ? 'ar' : 'en';
      const label = L.DomUtil.create('label', 'ee-map-theme');
      label.dir = lang === 'ar' ? 'rtl' : 'ltr';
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
        glMap.setStyle(styleUrl(theme), { diff: false });
        try { localStorage.setItem(storageKey, theme); } catch {}
      });
      L.DomEvent.disableClickPropagation(label);
      L.DomEvent.disableScrollPropagation(label);
      L.DomEvent.on(select, 'keydown', L.DomEvent.stopPropagation);
      return label;
    };
    control.addTo(map);
  } catch (error) {
    console.warn('Map background unavailable:', error.message);
  }
};
