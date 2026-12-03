window.EEBasemap = function addBasemap(map, { renderWorldCopies = false } = {}) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  const lang = document.documentElement.lang.toLowerCase().startsWith('ar') ? 'ar' : 'en';

  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  if (maplibregl.getRTLTextPluginStatus() === 'unavailable') {
    maplibregl.setRTLTextPlugin('/assets/maplibre-4.7.1/rtl-text-0.2.3.js', true)
      .catch((error) => console.warn('Arabic map text unavailable:', error.message));
  }
  const layer = L.maplibreGL({
    style: 'https://tiles.openfreemap.org/styles/dark',
    renderWorldCopies
  });

  try {
    layer.addTo(map);
    const glMap = layer.getMaplibreMap();
    map.getContainer().style.backgroundColor = '#101820';
    glMap.once('style.load', () => {
      const colors = [
        ['background', 'background-color', '#0b0b0c'],
        ['water', 'fill-color', '#101820'],
        ['waterway', 'line-color', '#39586c'],
        ['landuse_park', 'fill-color', '#1b2b23'],
        ['landcover_wood', 'fill-color', '#19271e'],
        ['highway_minor', 'line-color', '#626b75'],
        ['highway_major_inner', 'line-color', '#9a9ea5'],
        ['highway_motorway_inner', 'line-color', '#b58f55']
      ];
      for (const [id, property, color] of colors) {
        if (glMap.getLayer(id)) glMap.setPaintProperty(id, property, color);
      }
      if (!glMap.getSource('openmaptiles')) return;
      const name = ['coalesce', ['get', `name:${lang}`], ['get', `name_${lang}`], ['get', 'name']];
      const baseLayers = glMap.getStyle().layers;
      const namedLayers = new Set(['place', 'transportation_name', 'water_name', 'poi', 'park', 'aerodrome_label']);
      for (const item of baseLayers) {
        if (item.type !== 'symbol' || !item.layout?.['text-field'] || item.layout['icon-image']) continue;
        if (lang === 'ar' && namedLayers.has(item['source-layer'])) {
          glMap.setLayoutProperty(item.id, 'text-field', name);
        }
        glMap.setPaintProperty(item.id, 'text-color', item['source-layer'] === 'water_name' ? '#a6d3eb' : '#e2e6eb');
        glMap.setPaintProperty(item.id, 'text-halo-color', '#101216');
        glMap.setPaintProperty(item.id, 'text-halo-width', 1.2);
      }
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
            'line-color': '#77818d',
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
          paint: { 'text-color': '#e2e6eb', 'text-halo-color': '#101216', 'text-halo-width': 1 }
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
