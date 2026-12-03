window.EEBasemap = function addBasemap(map, { renderWorldCopies = false, style = 'positron' } = {}) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  const layer = L.maplibreGL({
    style: `https://tiles.openfreemap.org/styles/${style}`,
    renderWorldCopies
  });
  try {
    layer.addTo(map);
    const glMap = layer.getMaplibreMap();
    if (style === 'dark') {
      glMap.once('style.load', () => {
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
    }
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
