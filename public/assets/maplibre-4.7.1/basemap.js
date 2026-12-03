window.EEBasemap = function addBasemap(map, { renderWorldCopies = false, style = 'positron' } = {}) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  const layer = L.maplibreGL({
    style: `https://tiles.openfreemap.org/styles/${style}`,
    renderWorldCopies
  });
  try {
    layer.addTo(map);
    if (renderWorldCopies) {
      const glMap = layer.getMaplibreMap();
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
