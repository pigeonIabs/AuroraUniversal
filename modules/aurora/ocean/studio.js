// All scenes use a 1600 by 1000 composition. Only round features need
// correction for the actual window shape. Every source of detail is seeded.
const Studio = (() => {
  'use strict';
  const W = 1600, H = 1000;
  const tau = 2 * Math.PI;
  const clamp = x => Math.min(1, Math.max(0, x));
  const mix = (a, b, x) => a + (b - a) * x;
  const ease = x => x * x * (3 - 2 * x);
  const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));
  function random(seed) {
    let state = seed >>> 0;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
  }
  const rng = random(48117);
  const lut = Float32Array.from({ length: 65536 }, () => rng() * 2 - 1);
  function noise(x, y = 0) {
    const i = Math.floor(x), j = Math.floor(y);
    const a = (i & 255), b = (i + 1) & 255;
    const c = (j & 255) << 8, d = ((j + 1) & 255) << 8;
    const u = ease(x - i), v = ease(y - j);
    return mix(mix(lut[c+a], lut[c+b], u), mix(lut[d+a], lut[d+b], u), v);
  }
  function fbm(x, y, octaves = 5) {
    let a = .56, n = 0;
    for (let i = 0; i < octaves; i++) {
      n += noise(x, y) * a;
      x = x * 2.07 + 12.76;
      y = y * 2.03 + 5.36;
      a *= .52;
    }
    return n;
  }
  function surface(w, h) {
    if (typeof document === 'undefined') {
      return new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).getContext('2d');
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    return canvas.getContext('2d');
  }
  // The same stationary, low-amplitude grain finishes every frame.
  function paper(ctx) {
    const tile = surface(193, 193);
    const image = tile.createImageData(193, 193);
    const rng = random(33452);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = rng(), ink = v < .5 ? 0 : 255;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = ink;
      image.data[i + 3] = Math.abs(v - .5) * 6;
    }
    tile.putImageData(image, 0, 0);
    return ctx.createPattern(tile.canvas, 'repeat');
  }
  function stops(g, colors) {
    colors.forEach(([pos, color]) => g.addColorStop(pos, color));
    return g;
  }
  function wash(c, y1, y2, colors) {
    c.fillStyle = stops(c.createLinearGradient(0, y1, 0, y2), colors);
    c.fillRect(0, y1, W, y2-y1);
  }
  function glow(c, x, y, rx, ry, rgb, alpha = 1) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [r, k] of [[0,1],[.22,.74],[.53,.29],[.8,.057],[1,0]]) {
      g.addColorStop(r, 'rgba(' + rgb + ',' + alpha*k + ')');
    }
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function frame(canvas) {
    const w = canvas.width, h = canvas.height;
    const aspect = W*h/(H*w);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.setTransform(w/W, 0, 0, h/H, 0, 0);
    const small = w <= 360;
    function layer(width = W, height = H, density = 1) {
      const c = surface(width*w/W*density, height*h/H*density);
      c.scale(c.canvas.width/width, c.canvas.height/height);
      return c;
    }
    // Resolve broad colored light on a small grid, and draw sparse stars
    // and embers at the backing canvas resolution.
    function raster(columns, rows, paintPixels) {
      const grid = surface(Math.min(columns,w), Math.min(rows,h));
      const nx = grid.canvas.width, ny = grid.canvas.height;
      const pixels = grid.createImageData(nx,ny);
      for (let p=3;p<pixels.data.length;p+=4) pixels.data[p]=255;
      return t => {
        paintPixels(pixels.data,nx,ny,t);
        grid.putImageData(pixels,0,0);
        ctx.drawImage(grid.canvas,0,0,W,H);
      };
    }
    return {ctx,layer,raster,aspect,small,w,h};
  }
  function paint(c, layer, x = 0, y = 0, width = W, height = H, opacity = 1) {
    c.globalAlpha = clamp(opacity);
    c.drawImage(layer.canvas, x, y, width, height);
    c.globalAlpha = 1;
  }
  function disc(c, x, y, radius, aspect, fill) {
    c.beginPath();
    c.ellipse(x,y,radius*aspect,radius,0,0,tau);
    c.fillStyle = fill;
    c.fill();
  }
  // Interpolate the sketched silhouette, retaining a continuous tangent.
  function contour(points) {
    const last = points.length - 1;
    const slopes = points.map((p, i) => {
      const a = points[Math.max(0, i-1)], b = points[Math.min(last, i+1)];
      return (b[1]-a[1])/(b[0]-a[0]);
    });
    return x => {
      if (x <= points[0][0]) return points[0][1];
      if (x >= points[last][0]) return points[last][1];
      let i = 0;
      while (x > points[i+1][0]) i++;
      const [left, a] = points[i], [right,b] = points[i+1];
      const span = right-left, t = (x-left)/span;
      return mix(a,b,ease(t)) + span*t*(1-t)*((1-t)*slopes[i]-t*slopes[i+1]);
    };
  }
  return {W, H, tau, clamp, mix, smooth, random, noise, fbm, surface,
          stops, wash, glow, frame, paper, paint, disc, contour};
})();
