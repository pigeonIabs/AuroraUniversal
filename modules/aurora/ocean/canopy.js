// Kelp forest. The plants move in a shared current. Broken light from the
// surface and its diffuse continuation in the water have different speeds.
function kelpForest({ctx, w, h}) {
  const {sin, cos, exp, abs, sqrt, min, max, floor, PI, ceil} = Math;
  const {surface, tau, smooth, stops} = Studio;
  const H = 1000, W = H * w / h;
  const K = min(1, W / 1550) * (.86 + .14 * smooth(.8, 1.52, w / h));
  const source = .631;
  let seed = 642971;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const range = (a, b) => a + (b - a) * rnd();

  const sw = min(w, 1090), sh = min(h, 745);
  const water = surface(sw, sh);
  const shafts = surface(ceil(sw * .67), ceil(sh * .79));
  const skin = surface(sw, ceil(sh * .29));
  const table = Float32Array.from({length: 65536}, rnd);
  function noise(x, y) {
    const i = floor(x), j = floor(y), a = x - i, b = y - j;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    const p = (i + j * 319) & 65535;
    return (table[p] * (1 - u) + table[(p + 1) & 65535] * u) * (1 - v)
      + (table[(p + 319) & 65535] * (1 - u) + table[(p + 320) & 65535] * u) * v;
  }
  function pixels(g, shade) {
    const {width: n, height: m} = g.canvas;
    const im = g.createImageData(n, m);
    for (let j = 0, k = 0; j < m; j++) {
      for (let i = 0; i < n; i++, k += 4) shade((i + .5) / n, (j + .5) / m, im.data, k);
    }
    g.putImageData(im, 0, 0);
  }
  pixels(water, (x, y, data, k) => {
    const dx = (x - source) * min(2.1, W / H), d = dx * dx;
    const glow = exp(-d / (.22 + .65 * y) - 3.5 * y), core = exp(-d / .16 - 9 * y);
    const haze = noise(x * 7, y * 3) * .54 + noise(x * 14, y * 8) * .28 + noise(x * 35, y * 19) * .18;
    const light = exp(-2.9 * y) * (.79 + .42 * haze) * (.86 + .14 * cos((x - .5) * 5.6));
    const deep = exp(-3 * (y - .62) ** 2 - 10 * (x - .23) ** 2);
    const grain = 2.7 * (rnd() - .5);
    data[k] = 2 + 3 * light + 3 * glow + 7 * core + 1.4 * deep + grain;
    data[k + 1] = 8 + 39 * light + 31 * glow + 17 * core + 4 * deep + grain;
    data[k + 2] = 16 + 52 * light + 31 * glow + 10 * core + 7 * deep + grain;
    data[k + 3] = 255;
  });
  pixels(skin, (x, y, data, k) => {
    const X = (x - source) * min(2, W / H), z = 1 / (1.28 - 1.02 * y);
    const u = X * 10 * z, v = z * 16;
    const curl = noise(u * 1.7 + 31, v * .55) * 1.6 + noise(u * 6 + 6, v * 2) * .38;
    const n = noise(u * 2 + curl, v + curl) * .57 + noise(u * 5, v * 2.7 + curl) * .29 + noise(u * 15, v * 7) * .14;
    const spec = exp(-abs(n - .585) * 17), bright = max(0, (n - .59) * 3);
    const illumination = .27 + .73 * exp(-X * X / .14);
    data[k] = 57 + 61 * spec;
    data[k + 1] = 219 + 36 * spec;
    data[k + 2] = 234 + 21 * spec;
    data[k + 3] = min(108, (spec * .49 + bright) * 162 * (1 - y) ** 2.22 * illumination);
  });
  // Each angle is a straight line. Most of the contrast comes from the two
  // broadest scales, with gentle attenuation all the way across the water.
  pixels(shafts, (x, y, data, k) => {
    const dx = (x - source) * min(2, W / H), a = dx / (.72 + y);
    const n = noise(a * 3.4, 2) * .52 + noise(a * 9, 22 + y * .32) * .315
      + noise(a * 21, 47 + y * .52) * .123 + noise(a * 59, 8 + y * .84) * .042;
    const path = exp(-2.62 * y - .92 * (a + .23) ** 2);
    data[k] = 86;
    data[k + 1] = 165;
    data[k + 2] = 190;
    data[k + 3] = max(0, n - .292) * path * 181 * (1 - y * y);
  });

  // The planting has a separate seed so resizing leaves every stem in place.
  seed = 2804067187;
  const plants = [];
  const dyes = [
    ['#103948', '#0d2b3c', '#041926'],
    ['rgba(14,55,62,.62)', '#05212b', '#01101a'],
    ['rgba(10,44,55,.32)', 'rgba(4,21,34,.90)', '#010912']
  ].map(([top, mid, low], i) => {
    const g = i ? ctx : water;
    return stops(g.createLinearGradient(0, 0, 0, H), [[0, top], [.52, mid], [1, low]]);
  });
  // Preserve the long stems that frame the opening. The broadest blades
  // and their sideways sweep lose the most apparent size with distance.
  const bladeScale = [.94, .815, .714];
  const stemScale = [.99, .95, .887];
  function plant(base, lean, height, girth, depth) {
    const thickness = girth * bladeScale[depth];
    const leaves = [], steps = depth ? 22 : 9;
    for (let p = range(.008, .05), j = 0; p < 1; p += range(.037, .084), j++) {
      const side = j % 2 === 0 ? 1 : -1;
      leaves.push({
        p, side, span: range(63, 199) * thickness * (1 - .53 * p ** 3),
        width: range(7.7, 17.4) * thickness, arch: range(.22, 1.22),
        phase: range(0, tau), outline: new Float32Array((steps + 1) * 4)
      });
    }
    plants.push({
      base: base * W, lean: lean * stemScale[depth], height: height * stemScale[depth],
      thickness, depth, phase: rnd() * tau, leaves, steps
    });
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const x = rnd() * .287;
      plant(side < 0 ? x : 1 - x, -side * range(16, 102),
        (1 - x * 2.5) * range(500, 1100), range(.21, .59), 0);
    }
  }
  plant(.084, 97, 640, .7, 1);
  plant(.92, -137, 526, .66, 1);
  plant(.018, 124, 887, .84, 1);
  plant(.972, -70, 774, .84, 1);
  plant(.199, 31, 278, .72, 1);
  plant(.851, -12, 259, .71, 1);
  plant(-.055, 118, 1071, 1.135, 2);
  plant(.011, 119, 623, 1.13, 2);
  plant(.106, 68, 435, .91, 2);
  plant(1.04, -124, 716, 1.12, 2);
  plant(.982, -140, 532, 1.08, 2);

  function kelp(g, stem, t) {
    const {base, lean, height, thickness: q, depth, phase, leaves, steps} = stem;
    const at = p => base + K * (lean * p + q * (21 * sin(8 * p + phase + .26 * t)
      + 13 * cos(15 * p + phase + .35 * t) + 27 * p * sin(5 * p - .41 * t + phase)));
    const tide = (24 * sin(.4 * t + phase) + 16) * bladeScale[depth];
    g.save();
    g.globalAlpha = depth === 2 ? .826 : depth ? .765 : .42;
    g.strokeStyle = g.fillStyle = dyes[depth];
    g.lineWidth = max(.94, 3.2 * q * K);
    g.beginPath();
    for (let i = 0; i <= 64; i++) g.lineTo(at(i / 64), H + 32 - height * i / 64);
    g.stroke();

    // Both edges root at the same position on the swaying stipe. The tip
    // lags its base, while a smaller twist turns the lit edge of the blade.
    g.beginPath();
    for (const {p, span, width, arch, side, phase: f, outline} of leaves) {
      const bx = at(p), by = H + 32 - height * p;
      const angle = .54 * t + f + p * 5, swing = cos(angle) * .15;
      g.moveTo(bx, by);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, curl = sin(angle - 6 * u);
        const a = side * span * (u * (arch + swing) + .159 * sin(u * PI) + .1 * u * curl);
        const b = -span * (u * .85 - u * u * .31 + .27 * u * sin(1.6 + 4 * u + f - .52 * t));
        const wide = width * sqrt(sin(u * PI)) * (.75 + .22 * cos(16 * u + f + t * .84) + .09 * sin(39 * u + f));
        const x = bx + K * (a + u * u * tide), y = by + b;
        const j = i * 4;
        outline[j] = x - wide * .66 * K;
        outline[j + 1] = y - side * wide * .75;
        outline[j + 2] = x + wide * .66 * K;
        outline[j + 3] = y + side * wide * .75;
        g.lineTo(outline[j], outline[j + 1]);
      }
      for (let i = steps * 4; i >= 0; i -= 4) g.lineTo(outline[i + 2], outline[i + 3]);
      g.closePath();
      if (depth) {
        g.moveTo(bx + q * 3.2 * K, by);
        g.ellipse(bx, by, 3.2 * q * K, 5.4 * q, 0, 0, tau);
      }
    }
    g.fill();
    if (depth) {
      g.strokeStyle = depth === 1 ? 'rgba(61,136,122,.17)' : 'rgba(66,120,105,.12)';
      g.lineWidth = .93 * q;
      g.beginPath();
      for (const {outline} of leaves) {
        g.moveTo(outline[0], outline[1]);
        for (let i = 4; i < outline.length; i += 4) g.lineTo(outline[i], outline[i + 1]);
      }
      g.stroke();
    }
    g.restore();
  }
  water.save();
  water.scale(sw / W, sh / H);
  for (const p of plants) if (!p.depth) kelp(water, p, 0);
  water.restore();
  const livePlants = plants.filter(p => p.depth);
  // Two distant schools, each keeping its own pace across the clearing.
  const fishScale = .22 + .78 * K;
  const school = Array.from({length: 56}, (_, i) => {
    const lower = i >= 45, f = rnd(), z = range(.63, 1.02);
    return {
      lower, f, z, offset: sin(PI * f) * range(-1, 1),
      length: (lower ? 14.2 : 10.8) * fishScale * z * range(.84, 1.13),
      phase: rnd() * tau
    };
  });
  function trevally({lower, f, z, offset, length, phase}, t) {
    const dir = lower ? -1 : 1;
    const speed = lower ? .00353 : .00317;
    const u = (((lower ? .272 : .208) + f * (lower ? .29 : .466) + t * speed) % 1.3) - .15;
    const x = W * (dir > 0 ? u : 1 - u);
    if (x < -length || x > W + length) return;
    const lift = 4.8 * f + t * .148, wave = t * .31 + phase;
    const y = (lower ? 733 : 307) - 66 * f + offset * (lower ? 22 : 38)
      + fishScale * (14 * sin(lift) + 2 * sin(wave));
    const verticalSpeed = fishScale * (14 * .148 * cos(lift) + .62 * cos(wave));
    const pitch = Math.atan2(verticalSpeed, max(9 * fishScale, W * speed));
    const tail = -.65 + .055 * sin(t * 4 + phase);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dir * pitch);
    ctx.scale(length * dir, length);
    ctx.globalAlpha = (lower ? .444 : .398) * z;
    ctx.fillStyle = '#021925';
    ctx.beginPath();
    ctx.moveTo(.48, 0);
    ctx.quadraticCurveTo(.22, -.184, -.01, -.126);
    ctx.lineTo(-.14, -.218); ctx.lineTo(-.12, -.108); ctx.lineTo(-.39, -.025);
    ctx.lineTo(tail, -.17); ctx.lineTo(-.523, .008); ctx.lineTo(tail, .183);
    ctx.lineTo(-.39, .029); ctx.lineTo(-.14, .099); ctx.lineTo(-.176, .169);
    ctx.lineTo(-.014, .126); ctx.quadraticCurveTo(.25, .162, .48, 0);
    ctx.fill();
    ctx.restore();
  }
  const silt = Array.from({length: Math.round(min(416, 174 * W / H))}, () => ({
    x: rnd(), y: rnd(), r: .25 + 1.29 * rnd() ** 5, f: rnd() * tau
  }));
  return seconds => {
    const t = seconds * .56, wave = sin(.139 * t);
    ctx.save();
    ctx.setTransform(w / W, 0, 0, h / H, 0, 0);
    ctx.drawImage(water.canvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .837 + .046 * cos(.27 * t);
    ctx.drawImage(shafts.canvas, -W * (.053 + .033 * wave), 0, W * (1.08 + .045 * wave), H);
    // The fish pass behind the nearer shafts and the swaying fronds.
    ctx.globalCompositeOperation = 'source-over';
    for (const f of school) trevally(f, t);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .58;
    ctx.drawImage(shafts.canvas, -W * (.18 - .031 * cos(t * .173)), 0, W * 1.25, H * .91);
    ctx.globalAlpha = .51;
    ctx.drawImage(skin.canvas, W * (-.036 + .029 * sin(t * .217)), -6 + 3 * wave, W * 1.075, 292);
    ctx.globalAlpha = .24;
    ctx.drawImage(skin.canvas, W * (-.14 + .081 * cos(t * .121)), -13 - 8 * wave, W * 1.235, 225);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    for (const p of livePlants) kelp(ctx, p, t);
    ctx.fillStyle = '#b6eced';
    for (const p of silt) {
      const x = p.x * W + K * (8 * sin(p.f + t * .23) + 5 * sin(p.y * 17 + t * .29));
      const y = (p.y + t * .0014 * (p.r + 1)) % 1;
      ctx.globalAlpha = (.052 + .13 * abs(sin(.29 * t + p.f))) * (1 - .49 * y) * smooth(0, .06, min(y, 1 - y));
      ctx.beginPath();
      ctx.arc(x, y * H, p.r, 0, tau);
      ctx.fill();
    }
    ctx.restore();
  };
}
