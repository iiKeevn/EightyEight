window.EEBasemap = function addBasemap(map, { renderWorldCopies = false } = {}) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  const lang = document.documentElement.lang.toLowerCase().startsWith('ar') ? 'ar' : 'en';

  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  const layer = L.maplibreGL({
    style: 'https://tiles.openfreemap.org/styles/bright',
    renderWorldCopies
  });

  try {
    layer.addTo(map);
    const glMap = layer.getMaplibreMap();
    map.getContainer().style.backgroundColor = '#aad3df';
    glMap.once('style.load', () => {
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
      if (!glMap.getSource('openmaptiles')) return;
      const name = ['coalesce', ['get', `name:${lang}`], ['get', `name_${lang}`], ['get', 'name']];
      const baseLayers = glMap.getStyle().layers;
      const streetLayer = 'ee-neighborhood-streets';
      if (!glMap.getLayer(streetLayer)) {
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
            'line-color': '#ffffff',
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
        if (glMap.getLayer(id)) continue;
        const existing = baseLayers.some((item) => item['source-layer'] === sourceLayer && item.type === 'symbol' && item.layout?.['text-field']);
        if (existing) continue;
        glMap.addLayer({
          id, type: 'symbol', source: 'openmaptiles', 'source-layer': sourceLayer, minzoom,
          layout: { 'symbol-placement': placement, 'text-field': field, 'text-font': ['Noto Sans Regular'], 'text-size': size },
          paint: { 'text-color': '#29343b', 'text-halo-color': '#f6f5ef', 'text-halo-width': 1 }
        });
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
  } catch (error) {
    console.warn('Map background unavailable:', error.message);
  }
};
