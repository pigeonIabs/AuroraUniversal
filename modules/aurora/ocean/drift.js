// Drift. Two schools follow separate currents along the edges of the frame.
function silverShoal({ctx, w, h}) {
  const {sin, cos, min, max, exp, floor, atan2, abs} = Math;
  const {random, noise, tau, surface, smooth} = Studio;
  const H = 1000, W = H * w / h, scale = h / H;
  const fit = min(1, W / 1440);
  const narrow = 1 - smooth(.45, 1.32, w / h);
  const rng = random(324151);
  const spread = () => rng() + rng() + rng() - 1.5;

  // Separate the light scattered by the current from the deep water below.
  // The two fields only have to be resolved once, even while the tide moves.
  function water() {
    const nx = min(w, 990), ny = min(h, 660);
    const sea = surface(nx, ny);
    const field = sea.createImageData(nx, ny);
    const surf = surface(nx, ny);
    const wash = surf.createImageData(nx, ny);
    const pixels = field.data;
    for (let j = 0, k = 0; j < ny; j++) {
      const y = (j + .5) / ny;
      for (let i = 0; i < nx; i++, k += 4) {
        const x = (i + .5) / nx;
        const n = .48 * noise(x * 6.1, y * 4.7) + .25 * noise(x * 11, y * 12)
          + .18 * noise(27 * x, 25 * y) + .1 * noise(63 * x, 51 * y);
        const light = exp(-8 * (.12 - x + n * .067) ** 2 - 3 * (.15 - y + n * .057) ** 2) * (.84 + .26 * n);
        const glow = exp(-12 * (.93 - x + n * .078) ** 2 - 4 * (.74 - y) ** 2) * (.81 + .32 * n);
        const ice = exp(-6.8 * y) * (.84 + .21 * n);
        const fold = noise(6.1 * x + 1.62 * n, 5.4 * y + 2.5 * n);
        const tide = noise(9.5 * x + n + .73 * fold, 13 * y + n * 1.8 + fold * .39);
        const shimmer = (.24 * exp(-5.2 * abs(tide - .16)) + .36 * fold + .54)
          * exp(-3.9 * y - 4.3 * x * x);
        const distance = x * .76 + y * .68 + .053 * n;
        const surge = .51 + .32 * noise(8.6 * x + 2 * y + .92 * fold, 17 * y + .86 * tide)
          + .16 * noise(26 * x + tide, 37 * y + n * 2);
        const swell = noise(3.6 * x + .58 * fold + .36 * n, 7 * y + .52 * tide);
        const phosphor = exp(-7.5 * abs(.28 + swell * .81 + surge * .4 - y * .56)) * exp(-x * 2.28 - 1.67 * y);
        const trail = surge * exp(-18 * (distance - .26 + .075 * fold) ** 2 - 1.12 * y);
        const rim = (.72 + .51 * tide) * exp(-11 * (1 - x) ** 2 - 14 * (y - .94 - .13 * fold) ** 2);
        pixels[k] = 3 + light * 2 + glow * 2 + ice * 3 + 3 * shimmer + 3 * trail + 2 * phosphor;
        pixels[k + 1] = 8 + light * 38 + glow * 18 + ice * 15 + 32 * shimmer + 38 * trail + 14 * rim + 12 * phosphor;
        pixels[k + 2] = 17 + light * 55 + glow * 34 + ice * 22 + 30 * shimmer + 29 * trail + 15 * rim + 14 * phosphor;
        pixels[k + 3] = 255;
        wash.data[k] = 28;
        wash.data[k + 1] = 180;
        wash.data[k + 2] = 177;
        wash.data[k + 3] = 23 * trail + 54 * phosphor + 5 * rim;
      }
    }
    sea.putImageData(field, 0, 0);
    surf.putImageData(wash, 0, 0);
    return [sea.canvas, surf.canvas];
  }
  const [sea, surf] = water();
  const dust = Array.from({length: 360}, () => ({
    x: rng() * W, y: rng() * H, size: .24 + rng() ** 3 * .92, phase: rng() * tau
  }));

  // Interpolate position and width together. The ends of each spline extend
  // beyond the viewport so the school can circulate without a visible cut.
  function course(knots, direction) {
    const sections = knots.length - 1;
    const count = sections * 64;
    const path = [];
    for (let j = 0; j <= count; j++) {
      const step = j / 64, i = min(sections - 1, floor(step)), u = step - i;
      const a = knots[max(i - 1, 0)], b = knots[i];
      const c = knots[i + 1], d = knots[min(sections, i + 2)];
      function at(k) {
        const t = 2 * a[k] - 5 * b[k] + 4 * c[k] - d[k];
        const v = 3 * b[k] - a[k] - 3 * c[k] + d[k];
        return b[k] + .5 * u * (c[k] - a[k] + u * (t + u * v));
      }
      path.push({x: at(0) * W, y: at(1) * H - 62 * narrow * direction, width: at(2)});
    }
    for (let i = 0; i <= count; i++) {
      const p = path[max(0, i - 1)], q = path[min(i + 1, count)];
      path[i].angle = atan2(q.y - p.y, q.x - p.x);
    }
    return path;
  }
  // Keep each current's broad arc. Compress the spread and size variation
  // within it, so the flashes read as one traveling turn across the school.
  function school(knots, count, length, tint, direction) {
    const path = course(knots, direction);
    const fish = Array.from({length: Math.round(count * (.65 + .35 * fit))}, () => {
      const proximity = rng();
      return {
        proximity, edge: spread(), start: rng(), phase: rng() * tau,
        turn: spread() * .16, length: (5.7 + proximity ** 2 * 8.55) * length * fit,
        tone: rng(), speed: (.00118 + proximity * .00043) * (.67 + .33 * fit)
      };
    }).sort((a, b) => a.proximity - b.proximity);
    return {path, tint, direction, fish};
  }
  const streams = [
    school([
      [-.17,.83,138], [-.043,.593,119], [.017,.39,118], [.11,.257,129],
      [.221,.161,111], [.399,.106,81], [.541,.028,69], [.72,-.126,42]
    ], 1040, 1.22, '#59a8bc', 1),
    school([
      [1.17,.455,62], [.994,.532,83], [.942,.66,119],
      [.856,.801,73], [.691,.91,69], [.51,1.12,37]
    ], 450, .87, '#6895bd', -1)
  ];

  function swim({path, direction, tint}, f, t) {
    const lap = (f.start + t * f.speed + .43) * direction;
    const u = lap - floor(lap);
    const index = u * (path.length - 1);
    const i = floor(index), p = path[i], q = path[i + 1], s = index - i;
    const angle = p.angle + s * (q.angle - p.angle) + .039 * sin(13 * u - .061 * t);
    const band = f.edge + .095 * sin(16 * u + .064 * t) + .096 * sin(26 * u - .14 * t + f.edge * 4);
    const offset = ((p.width + (q.width - p.width) * s) * band + 4 * sin(f.phase + t * .31)) * .76 * fit;
    const x = p.x + (q.x - p.x) * s - sin(angle) * offset;
    const y = p.y + (q.y - p.y) * s + cos(angle) * offset;
    if (x < -f.length || x > W + f.length || y < -f.length || y > H + f.length) return;

    const flash = (.5 + .5 * sin(u * 19 + t * .082 + f.edge * 2.6 + sin(f.phase) * .76)) ** 3.4;
    const turn = angle + f.turn + .05 * sin(f.phase + .43 * t) + .135 * sin(u * 29 + f.edge + .13 * t);
    const length = scale * direction * f.length;
    const vx = length * cos(turn), vy = length * sin(turn);
    ctx.setTransform(vx, vy, -vy, vx, x * scale, y * scale);
    const b = .106 + .028 * flash;
    const tail = .625 + .039 * sin(t * 1.55 + f.phase);
    const flick = .032 * cos(t * 1.55 + f.phase);
    ctx.beginPath();
    ctx.moveTo(.53, 0);
    ctx.quadraticCurveTo(-.028, b * 1.74, -.34, .019);
    ctx.lineTo(-tail, .141 + flick);
    ctx.lineTo(-.48, flick * .61);
    ctx.lineTo(-tail, -.141 + flick);
    ctx.lineTo(-.34, -.019);
    ctx.lineTo(-.09, -b * .74);
    ctx.lineTo(-.104, -.158);
    ctx.lineTo(.061, -b * .99);
    ctx.quadraticCurveTo(.3, -b * 1.14, .53, 0);
    const ink = f.tone > .72;
    ctx.fillStyle = ink ? '#000b20' : tint;
    ctx.globalAlpha = (ink ? .294 : .128 + .145 * flash) * (.43 + .57 * f.proximity);
    ctx.fill();
    if (!ink && f.proximity > .48) {
      ctx.beginPath();
      ctx.moveTo(-.39, 0);
      ctx.quadraticCurveTo(.034, -b * 1.4, .52, 0);
      ctx.quadraticCurveTo(.014, .021, -.39, 0);
      ctx.fillStyle = f.tone < .13 ? '#cbceac' : '#a3d9dd';
      ctx.globalAlpha = (.058 + .138 * flash) * f.proximity;
      ctx.fill();
    }
  }

  return t => {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.drawImage(sea, 0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .77 + .16 * sin(t * .133);
    ctx.drawImage(surf, W * (-.046 + .027 * sin(t * .069)), H * (-.026 + .017 * cos(t * .11)), W * 1.08, H * 1.06);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#aacfd7';
    for (const d of dust) {
      const y = (d.y + t * .79) % H;
      ctx.globalAlpha = (.12 + .06 * sin(d.phase + t * .19)) * smooth(0, 46, min(y, H - y));
      ctx.beginPath();
      ctx.arc(d.x + sin(d.phase + t * .08) * 7, y, d.size, 0, tau);
      ctx.fill();
    }
    for (const stream of streams) for (const f of stream.fish) swim(stream, f, t);
    ctx.restore();
  };
}
