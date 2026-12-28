// Share the three live paintings with Aurora. Keep the old renderer here
// so the gallery's original comparison stays available.
const Ocean = (() => {
  'use strict';
  const versions = [
    {id: 'passage', name: 'Passage', scene: bluePassage},
    {id: 'canopy', name: 'Canopy', scene: kelpForest},
    {id: 'drift', name: 'Drift', scene: silverShoal}
  ];

  function original(container, width, height) {
    const source = self.AuroraWallpaperPainters?.['deep-ocean'];
    if (!source || typeof OffscreenCanvas !== 'function') return null;
    const water = document.createElement('canvas');
    const life = document.createElement('canvas');
    water.width = life.width = width;
    water.height = life.height = height;
    const base = source.makeCanvasPainter(water);
    if (!base) return null;
    const particles = source.makeLifePainter(life);
    if (!particles) {
      base.dispose();
      return null;
    }
    container.replaceChildren(water, life);
    return {
      draw(t) {
        base.draw(t);
        particles.draw(t);
      },
      dispose() {
        base.dispose();
        particles.dispose();
        container.replaceChildren();
      }
    };
  }
  return {versions, original};
})();
