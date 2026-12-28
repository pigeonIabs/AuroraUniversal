// No page DOM, per-frame messaging, pixel readback, or main-thread raster loops.
'use strict';
let theme, preview, canvas, output, painter;
let active = false, moving = true, dirty = true, announced = false;
let timer = 0, last = 0, seconds = 18, backend = '', contextLost = false;
let pendingState;

async function makeRustLights(canvas) {
  const response = await fetch('wallpaper-raster.wasm');
  if (!response.ok) return null;
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
  const { memory, render_lights } = instance.exports;
  const ctx = canvas.getContext('2d', { alpha: false });
  const raster = new OffscreenCanvas(1, 1);
  const rasterContext = raster.getContext('2d', { alpha: false });
  if (!ctx || !rasterContext) return null;
  let image;
  return {
    fps: 15,
    maxDimension: 1440,
    draw(t) {
      const scale = Math.min(1, 480 / Math.max(canvas.width, canvas.height));
      const width = Math.max(1, Math.round(canvas.width * scale));
      const height = Math.max(1, Math.round(canvas.height * scale));
      const offset = render_lights(width, height, canvas.width / canvas.height, t);
      const buffer = memory.buffer;
      if (!image || image.width !== width || image.height !== height ||
          image.data.buffer !== buffer || image.data.byteOffset !== offset) {
        raster.width = width;
        raster.height = height;
        image = new ImageData(new Uint8ClampedArray(buffer, offset, width * height * 4), width, height);
      }
      rasterContext.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(raster, 0, 0, canvas.width, canvas.height);
    }
  };
}

function stop() { clearTimeout(timer); timer = 0; last = 0; }

function paint() {
  timer = 0;
  if (!active || contextLost) { last = 0; return; }
  const now = performance.now();
  if (last && moving) seconds += Math.min(now - last, 100) / 1000;
  painter.draw(seconds);
  // The compositor takes ownership of each bitmap without reading pixels back
  // into JavaScript. Fallback and GPU rendering use the same presentation path.
  output.transferFromImageBitmap(canvas.transferToImageBitmap());
  dirty = false;
  last = now;
  if (!announced) { announced = true; self.postMessage({ type: 'painted', backend }); }
  if (moving) {
    const fps = preview ? (theme === 'deep-ocean' ? 12 : 15) : painter.fps || 24;
    // Only schedule frames that will actually be rendered. Missed deadlines
    // never accumulate a queue or trigger catch-up rendering.
    timer = setTimeout(draw, Math.max(0, 1000 / fps - (performance.now() - now)));
  } else last = 0;
}

function draw() {
  try { paint(); }
  catch (error) { stop(); active = false; self.postMessage({ type: 'error', message: String(error) }); }
}

function update(state) {
  const wasActive = active, wasMoving = moving;
  active = state.active;
  moving = state.moving;
  // These are the original renderer dimensions and budgets, unchanged.
  const ocean = theme === 'deep-ocean';
  const maxDimension = preview ? 240 : ocean ? 1600 : painter.maxDimension || 1920;
  const pixelBudget = preview ? 40000 : ocean ? 1200000 : 1800000;
  const scale = Math.min(1, maxDimension / Math.max(state.width, state.height, 1),
    Math.sqrt(pixelBudget / Math.max(1, state.width * state.height)));
  const width = Math.max(1, Math.round(state.width * scale));
  const height = Math.max(1, Math.round(state.height * scale));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width; canvas.height = height;
    output.canvas.width = width; output.canvas.height = height;
    dirty = true;
  }
  if (!active || contextLost) { stop(); return; }
  if (!wasActive || wasMoving !== moving) stop();
  if (!timer && (dirty || moving)) timer = setTimeout(draw, 0);
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      theme = data.theme; preview = data.preview;
      // Import only the selected theme. No graphics contexts are allocated for
      // offscreen gallery scenes or the other, unselected wallpaper.
      importScripts(`${theme}-painter.js`);
      const factory = self.AuroraWallpaperPainters[theme];
      canvas = new OffscreenCanvas(1, 1);
      if (theme === 'deep-ocean') {
        seconds = 0;
        painter = factory.makePainter(canvas, data.variant);
        backend = 'canvas-worker';
      } else {
        try { painter = factory.makePainter(canvas); } catch (_) { /* Use the identical software field. */ }
        backend = 'webgl-worker';
        if (!painter) {
          canvas = new OffscreenCanvas(1, 1);
          try { painter = await makeRustLights(canvas); } catch (_) { /* Keep the JavaScript fallback. */ }
          if (painter) backend = 'rust-canvas-worker';
          else {
            painter = factory.makeCanvasPainter(canvas);
            backend = 'canvas-worker';
          }
        }
      }
      if (!painter) throw new Error('No wallpaper drawing context is available');
      output = data.target.getContext('bitmaprenderer');
      if (!output) throw new Error('The wallpaper presentation context is unavailable');
      if (backend === 'webgl-worker') {
        canvas.addEventListener('webglcontextlost', event => {
          event.preventDefault(); contextLost = true; dirty = true; stop();
        });
        canvas.addEventListener('webglcontextrestored', () => {
          try {
            painter = factory.makePainter(canvas);
            if (!painter) throw new Error('The wallpaper graphics context could not be restored');
            contextLost = false; dirty = true;
            if (active) timer = setTimeout(draw, 0);
          } catch (error) { self.postMessage({ type: 'error', message: String(error) }); }
        });
      }
      update(pendingState || data);
      pendingState = null;
    } else if (output) {
      update(data);
    } else {
      pendingState = data;
    }
  } catch (error) {
    stop(); active = false;
    self.postMessage({ type: 'error', message: String(error) });
  }
};
