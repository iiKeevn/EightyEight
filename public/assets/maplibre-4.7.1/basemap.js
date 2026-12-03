window.EEBasemap = function addBasemap(map, { renderWorldCopies = false } = {}) {
  if (!window.L || !map) return;
  try {
    if (!document.getElementById('ee-obsidian-tiles-style')) {
      const st = document.createElement('style');
      st.id = 'ee-obsidian-tiles-style';
      st.textContent = '.ee-obsidian-tiles{filter:invert(100%) hue-rotate(180deg) brightness(92%) contrast(94%) grayscale(28%)}';
      document.head.appendChild(st);
    }
    map.getContainer().style.backgroundColor = '#08090b';
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      noWrap: !renderWorldCopies,
      className: 'ee-obsidian-tiles',
      attribution: '© OpenStreetMap'
    }).addTo(map);
  } catch (error) {
    console.warn('Map background unavailable:', error.message);
  }
};
