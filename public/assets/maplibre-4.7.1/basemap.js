window.EEBasemap = function addBasemap(map) {
  if (!window.maplibregl || !window.L?.maplibreGL) return;
  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  const layer = L.maplibreGL({
    style: 'https://tiles.openfreemap.org/styles/positron',
    renderWorldCopies: false
  });
  try {
    layer.addTo(map);
  } catch (error) {
    console.warn('Map background unavailable:', error.message);
  }
};
