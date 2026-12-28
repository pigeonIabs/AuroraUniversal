function bluePassage({ctx, w, h}) {
  // The blue passage. All distances for the water column are relative to its height.
  let seed = 940418;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const {sin, cos, exp, abs, min, max, floor, PI} = Math;
  const unit = v => min(1, max(0, v));
  const aspect = w / h, scale = min(1, 1520 / w, 1010 / h);
  const width = Math.ceil(w * scale), height = Math.ceil(h * scale);
  const layer = Studio.surface;
  const table = Float32Array.from({length: 65536}, rand);
  function n(x, y) {
    const a = floor(x), b = floor(y), k = a + (b << 8);
    let u = x - a, v = y - b;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    return (table[k & 65535] * (1 - u) + table[(k + 1) & 65535] * u) * (1 - v) +
      (table[(k + 256) & 65535] * (1 - u) + table[(k + 257) & 65535] * u) * v;
  }
  function field(W, H, paint) {
    const g = layer(W, H), im = g.createImageData(W, H), a = im.data;
    for (let j = 0, k = 0; j < H; j++) {
      for (let i = 0; i < W; i++, k += 4) paint(a, k, (i + .5) / W, (j + .5) / H);
    }
    g.putImageData(im, 0, 0);
    return g.canvas;
  }
  const source = .314 - .024 * unit(aspect - 1);
  const water = field(Math.ceil(width * .62), Math.ceil(height * .62), (a, k, u, y) => {
    const x = (u - source) * aspect - .21 * y;
    const plume = exp(-x * x / (.315 + y * 1.1)) * exp(-3.28 * y);
    const haze = n(x * 3, y * 5) * .12 + n(x * 9, y * 13) * .055;
    const blue = Math.pow(1 - y, 1.85) * (.81 + haze) * (1 - .28 * (2 * u - 1) ** 2);
    const sky = exp(-x * x / .15 - y * 9);
    const grain = (rand() - .5) * 2;
    a[k]     = 4 + blue * 6 + plume * 11 + sky * 13 + grain;
    a[k + 1] = 7 + blue * 42 + plume * 45 + sky * 16 + grain;
    a[k + 2] = 20 + blue * 76 + plume * 44 + sky * 19 + grain;
    a[k + 3] = 255;
  });
  // The projected underside of the surface. Short, sharp creases sit over the swell.
  const skinH = .189;
  function surface(pass) {
    return field(width, Math.ceil(height * skinH), (a, k, u, v) => {
      const x = (u * 1.09 - .045 - source) * aspect;
      const depth = 1 / (1.04 - .79 * v);
      const X = x * depth * (pass ? 15 : 8) + 45 * pass;
      const Z = v * depth * (pass ? 15 : 8);
      const m = n(X * .48 + 3, Z * .48 + 85);
      const z = Z + m * 2.5 + .65 * n(X * 1.4, Z * 1.72);
      const f = .6 * n(X, z) + .26 * n(X * 2.65 + 55, z * 2.6) +
        .11 * n(X * 5.5, z * 5.3) + .03 * n(X * 10, z * 10);
      const glitter = exp(-abs(f - .551) * 25) * (.23 + .77 * m);
      const tint = exp(-x * x / .23);
      const amount = (1 - v) ** 2 * (.15 + .85 * tint);
      if (pass || f >= .43) {
        a[k] = 70 + 73 * tint;
        a[k + 1] = 177;
        a[k + 2] = 234;
        a[k + 3] = (glitter * 101 + max(0, f - .46) * 167) * amount;
      } else {
        a[k] = 0; a[k + 1] = 40; a[k + 2] = 65;
        a[k + 3] = (.43 - f) * 292 * amount;
      }
    });
  }
  const surfaceA = surface(0), surfaceB = surface(1);
  function shafts(b) {
    return field(Math.ceil(width * .53), Math.ceil(height * .43), (a, k, u, y) => {
      const x = (1.13 * u - .065 - source) * aspect;
      const q = (x - .424 * y) / (1.055 + y);
      const p = 6.28 * q + 22 * b;
      const density = .57 * n(p * .6, b * 5 + .3 * y) +
        .28 * n(p * 2.3, 43 + .37 * y) + .11 * n(p * 4, 92 + .54 * y) +
        .04 * n(p * 9, 87 + .82 * y);
      const f = unit((density - .31) * 2.37);
      const falloff = exp(-2.37 * y - 2.31 * q * q) * (1 - y);
      a[k] = 70; a[k + 1] = 142; a[k + 2] = 177;
      a[k + 3] = (b ? 81 : 99) * falloff * f * (.64 + .36 * f);
    });
  }
  const beamsA = shafts(0), beamsB = shafts(1);
  // Keep the ledges in the same places when the drawing resolution changes.
  seed = 2519474481;
  const reef = layer(width, height);
  reef.scale(width / w, height / h);
  // Repeated midpoint displacement preserves the long faults and broken ledges of the wall.
  function crag(list, p, q, levels) {
    if (!levels) { list.push(q); return; }
    const dx = q[0] - p[0], dy = q[1] - p[1], jitter = (rand() - .5) * .407;
    const middle = [(p[0] + q[0]) * .5 - dy * jitter, (p[1] + q[1]) * .5 + dx * jitter];
    crag(list, p, middle, levels - 1);
    crag(list, middle, q, levels - 1);
  }
  function fan(g, x, y, a, L, N) {
    const xx = x + sin(a) * L, yy = y - cos(a) * L;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + sin(a + .19) * L * .4, y - cos(a) * L * .55, xx, yy);
    if (N > 0) {
      fan(g, xx, yy, a + .14 + rand() * .53, L * (.55 + rand() * .28), N - 1);
      fan(g, xx, yy, a - .14 - rand() * .53, L * (.52 + rand() * .28), N - 1);
      if (rand() > .7) fan(g, xx, yy, a + .3 * (rand() - .5), L * .64, N - 1);
    }
  }
  function escarpment(flip, level) {
    const g = reef;
    g.save();
    if (flip) { g.translate(w, 0); g.scale(-1, 1); }
    // Keep the far outline, pulling the closest ledges back toward their
    // own corners and reducing the apparent size of the individual fans.
    const projection = .986 - .039 * level;
    g.translate(0, h * (1 - projection));
    g.scale(projection, projection);
    const reach = min((flip ? .419 : .357) * w, .70 * h) * [1.034, .82, .68, .52][level];
    const top = (flip ? .398 : .516) + .077 * level + .035 * rand();
    const profile = [[-.12 * w, h * top]];
    for (let j = 0; j <= 14; j++) {
      const t = j / 14;
      const x = reach * (.047 + .95 * t + .047 * sin(13 * t + level) + rand() * .093);
      const y = h * (top + (1.076 - top) * (t + .076 * sin(7 * t + level) + .074 * rand()));
      crag(profile, profile[profile.length - 1], [x, y], 5);
    }
    const colors = [
      ['#0c3257', '#061329'], ['#0b2440', '#040d22'],
      ['#081a32', '#030a18'], ['#050f21', '#020712']
    ][level];
    const grad = g.createLinearGradient(0, top * h, 0, h);
    grad.addColorStop(0, colors[0]); grad.addColorStop(1, colors[1]);
    g.fillStyle = g.strokeStyle = grad;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-w * .2, h * 1.25);
    for (const [x, y] of profile) g.lineTo(x, y);
    g.lineTo(profile[profile.length - 1][0], h * 1.3);
    g.closePath();
    // The two far ridges pick up color in the water just above the reef.
    // Let that light taper out while keeping the silhouette legible.
    if (level < 2) {
      g.globalAlpha = .046;
      g.lineWidth = h * (level ? .019 : .037);
      g.stroke();
      g.globalAlpha = .068;
      g.lineWidth *= .47;
      g.stroke();
    }
    g.globalAlpha = [.355, .60, .765, .862][level];
    g.fill();
    if (level >= 1) {
      for (let j = 33; j < profile.length - 2; j += 1 + floor(rand() * 6)) {
        const [x, y] = profile[j];
        if (y > 1.09 * h) continue;
        const length = (.0009 + rand() ** 3 * .0051) * (1 + level) * min(h, w);
        g.lineWidth = max(.55, length * .098);
        g.beginPath();
        if (rand() < .118) {
          fan(g, x, y, .68 - rand(), length * 1.33, 5);
        } else {
          for (let i = 0; i < 6; i++) {
            const rise = length * (.18 + rand()), sway = rise * (rand() * 1.64 - .49);
            g.moveTo(x, y + 1);
            g.quadraticCurveTo(x + sway * .12, y - rise * .8, x + sway, y - rise);
          }
        }
        g.stroke();
      }
    }
    g.globalAlpha = level === 3 ? .024 : .034;
    g.fillStyle = '#6b94cb';
    for (let j = 31; j < profile.length - 16; j += 5 + floor(rand() * 7)) {
      const [x, y] = profile[j], L = h * (.006 + .043 * rand());
      g.beginPath(); g.moveTo(x, y);
      for (let i = j + 1; i < j + 6; i++) g.lineTo(...profile[i]);
      g.lineTo(x - L, y + L * .63); g.lineTo(x - L * .41, y + L * .15);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  for (let i = 0; i < 4; i++) { escarpment(false, i); escarpment(true, i); }

  // An oblique crossing away from the viewer. Project the entire trajectory
  // along with the animal so its apparent speed falls as it recedes.
  const trim = min(.14, Math.atan2(.084 * h, 1.252 * w));
  function humpback(t) {
    const pass = (.208 + t * .00305) % 1;
    const projection = 1 / (1 + .36 * pass);
    const u = 1.36 * pass * projection;
    const x = 1.095 - 1.252 * u;
    const length = min(w * .082, h * .124) * projection;
    if (x * w < -.6 * length || x * w > w + .6 * length) return;
    const y = .233 - .084 * u - .03 * unit(1.17 - aspect);
    const phase = .41 * t + .25;
    const stock = 46 * sin(phase) - 15;
    const flukes = stock + 13 * sin(phase - 1.19);
    const bank = sin(phase - .96);

    // One outer contour, one application of water attenuation. At this
    // distance the far flipper is hidden behind the body. The visible
    // flipper grows out of the belly curve and never paints over it.
    const g = ctx;
    g.save();
    g.globalAlpha = (.355 - .15 * u) * (1 - .25 * exp(-16 * (x - source) ** 2));
    g.translate(w * x, h * (y + .0045 * sin(.135 * t)));
    g.rotate(trim + .019 * cos(t * .135));
    g.scale(length / 1000, length / 1000);
    g.fillStyle = '#061a30';
    g.beginPath();
    g.moveTo(-492, -7);
    g.bezierCurveTo(-483, -33, -431, -46, -408, -51);
    g.quadraticCurveTo(-391, -52, -386, -58);
    g.bezierCurveTo(-362, -60, -348, -64, -328, -69);
    g.bezierCurveTo(-231, -95, -63, -81, 56, -57);
    g.bezierCurveTo(116, -46, 106, -74, 141, -64);
    g.quadraticCurveTo(126, -42, 164, -39);
    g.bezierCurveTo(244, -22, 304, stock - 19, 356, stock - 13);
    g.bezierCurveTo(391, stock - 30, 431, flukes - 92, 503, flukes - 97);
    g.bezierCurveTo(473, flukes - 70, 478, flukes - 26, 438, flukes - 9);
    g.quadraticCurveTo(428, flukes - 3, 418, flukes);
    g.bezierCurveTo(470, flukes + 14, 492, flukes + 60, 541, flukes + 67);
    g.bezierCurveTo(484, flukes + 97, 412, stock + 55, 356, stock + 13);
    g.bezierCurveTo(304, stock + 19, 244, 25, 79, 44);
    g.bezierCurveTo(13, 57, -90, 72, -149, 71);
    g.bezierCurveTo(-102, 103 - 6 * bank, -63, 171 - 15 * bank, -9 + 18 * bank, 206 - 23 * bank);
    g.bezierCurveTo(-104, 201 - 15 * bank, -171, 136 - 8 * bank, -227, 93);
    g.quadraticCurveTo(-243, 81, -266, 80);
    g.quadraticCurveTo(-332, 78, -390, 63);
    g.bezierCurveTo(-442, 51, -511, 27, -492, -7);
    g.closePath();
    g.fill();
    g.restore();
  }
  seed = 291338;
  const shoalScale = min(w, h);
  const shoal = Array.from({length: 46}, (_, i) => {
    const p = rand(), side = i < 33 ? 1 : -1;
    return {
      side, turn: side * (.5 - p) * .51,
      x: side === 1 ? .086 + .255 * p : .799 + .162 * p,
      y: (side === 1 ? .32 + .062 * cos(p * 3.8) : .385 - .04 * p) +
        (rand() + rand() - 1) * (.029 + .033 * (1 - p)),
      size: .34 + rand() ** 1.7 * .66, phase: rand() * 2 * PI
    };
  });
  const particles = Array.from({length: Math.round(149 * min(1.7, aspect))}, () =>
    [rand(), rand(), .2 + rand() ** 4 * 1.42, rand() * 2 * PI]);
  return function draw(t) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    t *= .61;
    ctx.drawImage(water, 0, 0, w, h);
    ctx.drawImage(surfaceA, w * (-.045 + .024 * sin(.088 * t)), 0, w * 1.09, h * skinH * (1 + .037 * cos(.27 * t)));
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .53 + .086 * sin(t * .32);
    ctx.drawImage(surfaceB, w * (-.045 - .035 * sin(.11 * t + 2)), 0, w * 1.09, h * skinH * (.87 + .07 * sin(.29 * t)));
    ctx.globalAlpha = .78 + .094 * sin(.37 * t);
    ctx.drawImage(beamsA, (-.065 + .016 * sin(.22 * t)) * w, 0, w * 1.13, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    humpback(t);
    ctx.fillStyle = '#03192b';
    for (const f of shoal) {
      const a = f.phase, l = f.size * .0108 * shoalScale;
      // The leading fish bank first. Foreshorten each flank as its
      // heading turns into the water and then back across the frame.
      const arc = .087 * t + .4 + f.turn + .075 * sin(a);
      const drift = .145 * t + a;
      const velocity = cos(arc) + .182 * cos(drift);
      const profile = velocity / Math.sqrt(velocity * velocity + .082);
      const rise = .127 * t + 12 * f.x, heave = .313 * t + a;
      ctx.save();
      ctx.translate(w * (f.x + f.side * (.033 * sin(arc) + .0036 * sin(drift))),
        h * f.y + shoalScale * (.0066 * sin(rise) + .0018 * cos(heave)));
      ctx.scale(l * f.side * profile, l);
      ctx.rotate(.16 * cos(rise) - .1 * sin(heave) + .04 * sin(t * .6 + a));
      const k = -.55 + .074 * cos(5.7 * t + a);
      ctx.globalAlpha = .237 + .253 * f.size;
      ctx.beginPath(); ctx.moveTo(.51, 0);
      ctx.quadraticCurveTo(.15, -.24, -.28, -.026);
      ctx.lineTo(k, -.164); ctx.lineTo(k + .067, 0); ctx.lineTo(k, .164);
      ctx.lineTo(-.28, .026); ctx.quadraticCurveTo(.16, .20, .51, 0); ctx.fill(); ctx.restore();
    }
    // The nearer volume of illuminated water passes in front of the
    // silhouettes. Their contrast changes with the light through the waves.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .72 + .11 * cos(.24 * t);
    ctx.drawImage(beamsB, (-.065 - .029 * sin(.175 * t)) * w, 0, w * 1.13, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(reef.canvas, 0, 0, w, h);
    ctx.fillStyle = '#baf6ff';
    const r = max(.47, min(w, h) / 1375);
    for (const [x, y, z, a] of particles) {
      const p = (y + t * .0028 * z) % 1;
      const q = x + .009 * z * cos(t * .17 + a) + t * .00062 * z;
      ctx.globalAlpha = (.095 + .088 * sin(a + .79 * t)) * z * sin(PI * p);
      ctx.beginPath(); ctx.arc((q - floor(q)) * w, p * h, r * z, 0, 2 * PI); ctx.fill();
    }
    ctx.restore();
  };
}
