window.EEBasemap = function addBasemap(map, { renderWorldCopies = false } = {}) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  const layer = L.maplibreGL({
    style: 'https://tiles.openfreemap.org/styles/positron',
    renderWorldCopies
  });
  try {
    layer.addTo(map);
  } catch (error) {
    console.warn('Map background unavailable:', error.message);
  }
};
