// Loaded inside the wallpaper worker. Only the selected painting is allocated.
'use strict';
importScripts('ocean/studio.js');

self.AuroraWallpaperPainters ||= {};
self.AuroraWallpaperPainters['deep-ocean'] = {
  makePainter(canvas, variant) {
    let compose;
    switch (variant) {
      case 'canopy':
        importScripts('ocean/canopy.js');
        compose = kelpForest;
        break;
      case 'drift':
        importScripts('ocean/drift.js');
        compose = silverShoal;
        break;
      default:
        importScripts('ocean/passage.js');
        compose = bluePassage;
    }
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    const paper = Studio.paper(ctx);
    let draw, w, h;
    return {
      fps: 15,
      draw(seconds) {
        // The worker applies its size budget after initialization. Recompose
        // only when the backing size changes, retaining the animation clock.
        if (w !== canvas.width || h !== canvas.height) {
          w = canvas.width;
          h = canvas.height;
          draw = compose(Studio.frame(canvas));
        }
        draw(seconds);
        ctx.save();
        ctx.resetTransform();
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    };
  }
};
