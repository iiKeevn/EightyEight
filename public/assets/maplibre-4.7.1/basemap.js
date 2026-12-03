window.EEBasemap = function addBasemap(map) {
  if (!window.maplibregl?.supported() || !window.L?.maplibreGL) return;
  maplibregl.setWorkerUrl('/assets/maplibre-4.7.1/maplibre-gl-csp-worker.js');
  L.maplibreGL({
    style: 'https://tiles.openfreemap.org/styles/positron',
    renderWorldCopies: false
  }).addTo(map);
};
