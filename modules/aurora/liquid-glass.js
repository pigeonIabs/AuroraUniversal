// Dramatic real-time refractive Liquid Glass runtime for Aurora Universal.
// Uses curved Snell-law displacement maps (n = 1.65) with continuous interior
// dome lensing, pure achromatic optical transmission (zero RGB rainbow split),
// live foreground + wallpaper refraction via -moz-element(), and high-DPI GPU
// Fresnel specular rims.
// Preserves native website geometry, layout, hit areas, and detached shadows.
(() => {
  'use strict';

  const A = (window.AuroraExt = window.AuroraExt || {});
  const NS = 'http://www.w3.org/2000/svg';
  const root = document.documentElement;
  const elementCopy = typeof CSS !== 'undefined' && CSS.supports?.('background-image', '-moz-element(#a)');
  const hasMozImage = typeof document.mozSetImageElement === 'function';
  const backdropUrl = !elementCopy && /Chrom(e|ium)\//.test(navigator.userAgent);
  const MODE = elementCopy && hasMozImage ? 'element' : backdropUrl ? 'backdrop' : 'fallback';
  const LIGHT = normalize(-0.48, -0.88);
  const reduceMotionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const REPLACED_TAGS = new Set([
    'IMG', 'VIDEO', 'CANVAS', 'SVG', 'INPUT', 'TEXTAREA', 'SELECT',
    'IFRAME', 'EMBED', 'OBJECT', 'HR', 'BR',
  ]);
  const MAX_CACHE = 64;
  const MAX_FG_REGISTRY = 28;
  const CHANNEL = [
    '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
    '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
    '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
  ];

  // Physical thick-crystal convex bezel profile with Snell refraction (n = 1.65).
  // Fuller superellipse exponent (2.2) keeps strong optical curvature across the
  // entire bezel width so straight lines, text, and backgrounds visibly bow and
  // wrap around every rounded corner instead of vanishing in the outer 4 pixels.
  const PROFILE = (() => {
    const n = 1.65;
    const size = 512;
    const out = new Float32Array(size);
    const h = t => Math.pow(1 - Math.pow(1 - t, 2.2), 1 / 2.2);
    let max = 0;
    for (let i = 0; i < size; i++) {
      const t = (i + 0.5) / size;
      const e = 0.5 / size;
      const a0 = Math.max(0, t - e);
      const a1 = Math.min(1, t + e);
      const slope = (h(a1) - h(a0)) / (a1 - a0);
      const tilt = Math.atan(slope * 0.95);
      const bent = Math.asin(Math.min(0.999, Math.sin(tilt) / n));
      const v = Math.tan(tilt - bent) * (h(t) + 0.45);
      out[i] = v;
      if (v > max) max = v;
    }
    for (let i = 0; i < size; i++) out[i] /= max || 1;
    return out;
  })();

  // Optical presets tuned for unmistakable, dramatic Liquid Glass refraction
  // with clean achromatic clarity (zero chromatic aberration / rainbow splitting).
  const ROLE_OPTICS = {
    composer: { blur: 0, refraction: 72, bezel: 42, dome: 0.24, dispersion: 0, rgb: false, saturate: 1.14, rim: 1.15, interactive: true, press: 1.32, fg: true },
    control: { blur: 0, refraction: 46, bezel: 28, dome: 0.30, dispersion: 0, rgb: false, saturate: 1.14, rim: 1.20, interactive: true, press: 1.45, fg: true },
    menu: { blur: 0.9, refraction: 60, bezel: 38, dome: 0.20, dispersion: 0, rgb: false, saturate: 1.12, rim: 1.12, condense: true, fg: true },
    tooltip: { blur: 0.7, refraction: 40, bezel: 24, dome: 0.25, dispersion: 0, rgb: false, saturate: 1.12, rim: 1.08, fg: true },
    sidebar: { blur: 0.6, refraction: 58, bezel: 44, dome: 0.14, dispersion: 0, rgb: false, saturate: 1.10, rim: 1.00, flushViewport: true, fg: false },
    message: { blur: 0, refraction: 54, bezel: 34, dome: 0.22, dispersion: 0, rgb: false, saturate: 1.12, rim: 1.08, fg: false },
    code: { blur: 0.5, refraction: 44, bezel: 30, dome: 0.12, dispersion: 0, rgb: false, saturate: 1.10, rim: 0.95, fg: false },
    surface: { blur: 0.4, refraction: 52, bezel: 34, dome: 0.18, dispersion: 0, rgb: false, saturate: 1.12, rim: 1.05, fg: true },
    pill: { blur: 0, refraction: 38, bezel: 18, dome: 0.36, dispersion: 0, rgb: false, saturate: 1.16, rim: 1.25, fg: false, allowStatic: true },
  };

  const SURFACE_SELECTOR = [
    '[data-aurora-glass="true"]',
    '[data-aurora-code-block="true"]',
    '[data-aurora-discovered-surface="true"]',
    '[data-aurora-data-surface="true"]',
    '[data-aurora-surface]:not([data-aurora-surface="toolbar"], [data-aurora-surface="overlay"])',
    '[data-composer-surface-variant]',
    '.app-shell-left-panel:not([data-slate-sidebar-peeking="true"])',
    '.app-shell-left-panel[data-slate-sidebar-peeking="true"] [data-slate-sidebar-content]',
    '.sidebar-navigation:not(.sidebar-navigation *)',
    '[data-user-message-bubble]',
    '.user-message-bubble-color',
    '[class~="bg-[var(--cds-bg-user-message)]"]',
    '[data-testid="scroll-to-bottom-button"]',
    'button[aria-label="Scroll down"]',
    'button[aria-label="Scroll to bottom"]',
    'back-to-bottom-fab button',
    'search-window .search-window-container',
    '#cgpt-qs-btn',
    '#cgpt-qs-panel',
    '.aurora-queue-panel',
    '.aurora-queue-btn',
    '.aurora-queue-toast',
  ].join(',');

  const CONTENT_HINT_SELECTOR = 'article, main, [data-message-author-role], [data-turn-id], [data-testid^="conversation-turn-"], .markdown, .prose, p, pre, img, svg, button, a';
  const TURN_SELECTOR = 'article, [data-turn-key], [data-turn-id], [data-testid^="conversation-turn-"], [data-message-author-role]';

  const surfaces = new Map();
  const visible = new Set();
  const pills = new Set();
  const mapCache = new Map();
  const fgRegistry = new Map();
  const pendingRoots = new Set();

  let fgSeq = 0;
  let defsHost = null;
  let defs = null;
  let filterSeq = 0;
  let running = false;
  let activeBg = null;
  let positionFrame = 0;
  let springFrame = 0;
  let lastSpring = 0;
  let resizeTimer = 0;
  let scanFrame = 0;
  let observer = null;
  let resizeObserver = null;
  let attrObserver = null;
  let listenersBound = false;
  let lastUserMsgGlass = null;
  let lastLightMode = null;

  function normalize(x, y) {
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
  }

  function animationsOff() {
    return reduceMotionQuery.matches || root.classList.contains('cgpt-animations-disabled');
  }

  function currentDimAmount(settings) {
    const s = settings || A.getSettings?.() || {};
    return A.preferences?.glassAmount ? A.preferences.glassAmount(s) : 0;
  }

  function isZeroBlur() {
    return root.hasAttribute('data-aurora-zero-blur');
  }

  function isLightMode() {
    return root.classList.contains('cgpt-light-mode') || root.classList.contains('theme-light');
  }

  function isLiquidEnabled() {
    if (!root.classList.contains('cgpt-ambient-on')) return false;
    return root.getAttribute('data-aurora-glass-material') !== 'flat';
  }

  function setProp(el, name, value) {
    if (el.style.getPropertyValue(name) !== value) {
      el.style.setProperty(name, value);
    }
  }

  function syncRootTokens(settings) {
    const dim = currentDimAmount(settings);
    const light = isLightMode();
    const tint = dim <= 0
      ? 'transparent'
      : light
        ? `rgb(255 255 255 / ${((dim / 100) * 0.42).toFixed(3)})`
        : `rgb(12 16 24 / ${((dim / 100) * 0.42).toFixed(3)})`;
    setProp(root, '--lg-tint', tint);
  }

  function svg(name, attrs) {
    const node = document.createElementNS(NS, name);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  }

  function ensureDefs() {
    if (defs && defsHost?.isConnected) return defs;
    defsHost = document.getElementById('aurora-lg-defs');
    if (defsHost) {
      defs = defsHost.querySelector('defs');
      if (defs) return defs;
      defsHost.remove();
    }
    defsHost = svg('svg', { id: 'aurora-lg-defs', width: 0, height: 0, 'aria-hidden': 'true' });
    defsHost.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;left:-9999px;top:-9999px';
    defs = svg('defs', {});
    defsHost.append(defs);
    (document.body || root).append(defsHost);
    return defs;
  }

  function ensureBackgroundSource() {
    if (MODE !== 'element') return false;
    const bg = document.getElementById(A.config?.ID || 'cgpt-ambient-bg');
    if (!bg) {
      if (activeBg) {
        activeBg = null;
        root.removeAttribute('data-aurora-lg-bg');
      }
      return false;
    }
    if (bg !== activeBg) {
      activeBg = bg;
      try {
        document.mozSetImageElement('aurora-lg-bg', bg);
        root.setAttribute('data-aurora-lg-bg', 'ready');
      } catch {
        activeBg = null;
        root.removeAttribute('data-aurora-lg-bg');
        return false;
      }
    }
    return true;
  }

  function registerForeground(el) {
    if (!el || MODE !== 'element') return null;
    for (const [id, node] of fgRegistry) {
      if (!node.isConnected) {
        try { document.mozSetImageElement(id, null); } catch {}
        fgRegistry.delete(id);
      } else if (node === el) {
        fgRegistry.delete(id);
        fgRegistry.set(id, node);
        return id;
      }
    }
    while (fgRegistry.size >= MAX_FG_REGISTRY) {
      const oldest = fgRegistry.keys().next().value;
      try { document.mozSetImageElement(oldest, null); } catch {}
      fgRegistry.delete(oldest);
    }
    const id = `aurora-lg-fg-${++fgSeq}`;
    try {
      document.mozSetImageElement(id, el);
      fgRegistry.set(id, el);
      return id;
    } catch {
      return null;
    }
  }

  function hasAlpha(color) {
    if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return false;
    const slash = color.lastIndexOf('/');
    if (slash !== -1) {
      const a = color.slice(slash + 1, color.indexOf(')', slash)).trim();
      return parseFloat(a) > 0;
    }
    if (color.startsWith('rgba(')) {
      return parseFloat(color.slice(color.lastIndexOf(',') + 1)) > 0;
    }
    return true;
  }

  function isPaintedStyle(cs) {
    return hasAlpha(cs.backgroundColor) ||
      (cs.backgroundImage && cs.backgroundImage !== 'none') ||
      (cs.backdropFilter && cs.backdropFilter !== 'none') ||
      (cs.boxShadow && cs.boxShadow !== 'none');
  }

  function hasAnyRadius(cs) {
    return parseFloat(cs.borderTopLeftRadius) > 0 ||
      parseFloat(cs.borderTopRightRadius) > 0 ||
      parseFloat(cs.borderBottomRightRadius) > 0 ||
      parseFloat(cs.borderBottomLeftRadius) > 0;
  }

  function parseCorner(value, w, h) {
    const parts = String(value || '0').trim().split(/\s+/);
    const toPx = (raw, axis) => {
      const n = parseFloat(raw) || 0;
      return raw.endsWith('%') ? (n / 100) * axis : n;
    };
    const rx = toPx(parts[0], w);
    const ry = parts[1] ? toPx(parts[1], h) : (parts[0].endsWith('%') ? toPx(parts[0], h) : rx);
    return { x: rx, y: ry };
  }

  function computedRadii(cs, w, h) {
    const c = {
      tl: parseCorner(cs.borderTopLeftRadius, w, h),
      tr: parseCorner(cs.borderTopRightRadius, w, h),
      br: parseCorner(cs.borderBottomRightRadius, w, h),
      bl: parseCorner(cs.borderBottomLeftRadius, w, h),
    };
    const scale = Math.min(
      1,
      w / Math.max(1, c.tl.x + c.tr.x),
      w / Math.max(1, c.bl.x + c.br.x),
      h / Math.max(1, c.tl.y + c.bl.y),
      h / Math.max(1, c.tr.y + c.br.y)
    );
    const rx = k => Math.max(0, Math.min(w / 2, c[k].x * scale));
    const ry = k => Math.max(0, Math.min(h / 2, c[k].y * scale));
    return {
      tl: Math.round(Math.min(rx('tl'), ry('tl'))),
      tr: Math.round(Math.min(rx('tr'), ry('tr'))),
      br: Math.round(Math.min(rx('br'), ry('br'))),
      bl: Math.round(Math.min(rx('bl'), ry('bl'))),
      css: `${rx('tl').toFixed(1)}px ${rx('tr').toFixed(1)}px ${rx('br').toFixed(1)}px ${rx('bl').toFixed(1)}px / ${ry('tl').toFixed(1)}px ${ry('tr').toFixed(1)}px ${ry('br').toFixed(1)}px ${ry('bl').toFixed(1)}px`,
    };
  }

  function shapeField(w, h, radii, open) {
    const far = 8192;
    const x0 = open.l ? 0 : -far, y0 = open.t ? 0 : -far;
    const x1 = open.r ? w : w + far, y1 = open.b ? h : h + far;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
    const tl = open.l && open.t ? radii.tl : 0;
    const tr = open.r && open.t ? radii.tr : 0;
    const br = open.r && open.b ? radii.br : 0;
    const bl = open.l && open.b ? radii.bl : 0;
    return (x, y) => {
      const px = x - cx, py = y - cy;
      const r = px < 0 ? (py < 0 ? tl : bl) : (py < 0 ? tr : br);
      const qx = Math.abs(px) - hx + r, qy = Math.abs(py) - hy + r;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    };
  }

  function gradient(sdf, x, y) {
    const e = 0.65;
    return normalize(sdf(x + e, y) - sdf(x - e, y), sdf(x, y + e) - sdf(x, y - e));
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    return c;
  }

  // Smooth half-res/capped displacement map encoding BOTH the steep convex Snell
  // bezel AND continuous convex interior dome magnification. Synchronous data URL
  // eliminates async decode flicker and works reliably across strict CSPs.
  function renderDisplacement(w, h, bezel, dome, open, sdf) {
    const longSide = Math.max(w, h);
    const scale = longSide > 260 ? 260 / longSide : (longSide > 140 ? 0.65 : 1);
    const cw = Math.max(12, Math.round(w * scale));
    const ch = Math.max(12, Math.round(h * scale));
    const c = makeCanvas(cw, ch);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(cw, ch);
    const d = img.data;
    const shortSide = Math.min(w, h);
    const domeX = dome * Math.pow(shortSide / Math.max(1, w), 0.55);
    const domeY = dome * Math.pow(shortSide / Math.max(1, h), 0.55);
    const bezelWeight = 1 - dome * 0.28;

    for (let y = 0; y < ch; y++) {
      const py = ((y + 0.5) / ch) * h;
      let cy = (py / h) * 2 - 1;
      if (!open.t && cy < 0) cy = 0;
      if (!open.b && cy > 0) cy = 0;

      for (let x = 0; x < cw; x++) {
        const px = ((x + 0.5) / cw) * w;
        const depth = -sdf(px, py);
        const i = (y * cw + x) * 4;
        if (depth <= 0) {
          d[i] = 128; d[i + 1] = 128; d[i + 2] = 128; d[i + 3] = 255;
          continue;
        }
        let cx = (px / w) * 2 - 1;
        if (!open.l && cx < 0) cx = 0;
        if (!open.r && cx > 0) cx = 0;

        // Smooth continuous convex interior dome pulls rays gently inward from center.
        let vx = -cx * domeX;
        let vy = -cy * domeY;

        // Dramatic steep curved Snell bezel wraps rays sharply inward along native contour.
        if (depth < bezel) {
          const m = PROFILE[Math.min(PROFILE.length - 1, ((depth / bezel) * PROFILE.length) | 0)];
          const n = gradient(sdf, px, py);
          vx += -n.x * m * bezelWeight;
          vy += -n.y * m * bezelWeight;
        }

        const mag = Math.hypot(vx, vy);
        if (mag > 1) { vx /= mag; vy /= mag; }
        d[i] = Math.round(128 + vx * 127);
        d[i + 1] = Math.round(128 + vy * 127);
        d[i + 2] = 128;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  // High-DPI directional Fresnel specular rim + internal chromatic caustic glint.
  // Zero flat white outline: alpha starts at 0 on the outer pixel, peaks sharply
  // where grazing light hits the curved crystal bevel, and carries subtle cool/warm
  // prismatic dispersion along opposite curved corners.
  function renderRim(w, h, bezel, open, sdf, rim, light) {
    const longSide = Math.max(w, h);
    const dpr = Math.min(2, Math.max(1, devicePixelRatio || 1));
    const maxDim = 640;
    const k = longSide * dpr > maxDim ? maxDim / longSide : dpr;
    const cw = Math.max(12, Math.ceil(w * k));
    const ch = Math.max(12, Math.ceil(h * k));
    const c = makeCanvas(cw, ch);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(cw, ch);
    const d = img.data;
    const rimBand = Math.max(10, Math.min(bezel, 38));
    const bPx = Math.ceil(rimBand * k) + 2;
    const leftEnd = open.l ? Math.min(cw, bPx) : 0;
    const rightStart = open.r ? Math.max(leftEnd, cw - bPx) : cw;
    const topEnd = open.t ? Math.min(ch, bPx) : 0;
    const botStart = open.b ? Math.max(topEnd, ch - bPx) : ch;
    const themeScale = light ? 0.88 : 1.0;

    const plot = (x, y) => {
      const px = ((x + 0.5) / cw) * w;
      const py = ((y + 0.5) / ch) * h;
      const depth = -sdf(px, py);
      if (depth <= 0.35 || depth >= rimBand) return;
      const n = gradient(sdf, px, py);
      const facing = n.x * LIGHT.x + n.y * LIGHT.y;
      const key = Math.pow(Math.max(facing, 0), 2.3);
      const bounce = Math.pow(Math.max(-facing, 0), 2.4) * 0.62;
      const fresnel = Math.max(key, bounce);

      // Sharp glossy specular ridge near 1.4..4.5px inside the lip (zero outer stroke).
      const lipRise = Math.min(1, Math.max(0, (depth - 0.35) / 1.8));
      const lipSmooth = lipRise * lipRise * (3 - 2 * lipRise);
      const t = depth / rimBand;
      const tightGlow = Math.exp(-depth / 3.4);
      const broadCaustic = Math.pow(1 - t, 2.2);

      const specA = lipSmooth * (tightGlow * (0.045 + 0.34 * fresnel) + broadCaustic * (0.02 + 0.10 * fresnel)) * rim * themeScale;
      if (specA <= 0.002) return;

      // Pure neutral crystal specular highlight (zero artificial color tint).
      const i = (y * cw + x) * 4;
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = Math.min(235, Math.round(specA * 255));
    };

    for (let y = 0; y < ch; y++) {
      if (y < topEnd || y >= botStart) {
        for (let x = 0; x < cw; x++) plot(x, y);
      } else {
        for (let x = 0; x < leftEnd; x++) plot(x, y);
        for (let x = rightStart; x < cw; x++) plot(x, y);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  function acquireMaps(key, w, h, bezel, dome, open, sdf, rim, light) {
    const existing = mapCache.get(key);
    if (existing) {
      mapCache.delete(key);
      mapCache.set(key, existing);
      existing.refs++;
      return existing.urls;
    }
    const urls = [
      renderDisplacement(w, h, bezel, dome, open, sdf),
      renderRim(w, h, bezel, open, sdf, rim, light),
    ];
    mapCache.set(key, { refs: 1, urls });
    pruneCache();
    return urls;
  }

  function releaseMaps(key) {
    const entry = mapCache.get(key);
    if (!entry) return;
    entry.refs = Math.max(0, entry.refs - 1);
    pruneCache();
  }

  function pruneCache(forceAll = false) {
    for (const [key, entry] of mapCache) {
      if (!forceAll && mapCache.size <= MAX_CACHE) break;
      if (forceAll || entry.refs === 0) mapCache.delete(key);
    }
  }

  function buildFilter(st, mapUrl, rimUrl) {
    const id = `aurora-lg-${++filterSeq}`;
    const m = st.margin;
    const blurStd = isZeroBlur() && !st.isPill ? 0 : st.blur;
    const f = svg('filter', {
      id,
      x: 0,
      y: 0,
      width: st.w + m * 2,
      height: st.h + m * 2,
      filterUnits: 'userSpaceOnUse',
      primitiveUnits: 'userSpaceOnUse',
      'color-interpolation-filters': 'sRGB',
    });

    let srcName = 'SourceGraphic';
    let blurNode = null;
    if (blurStd > 0.05) {
      blurNode = svg('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: blurStd, result: 'blurred' });
      const solid = svg('feComponentTransfer', { in: 'blurred', result: 'soft' });
      solid.append(svg('feFuncA', { type: 'table', tableValues: '1 1' }));
      f.append(blurNode, solid);
      srcName = 'soft';
    }

    const map = svg('feImage', {
      href: mapUrl,
      x: m,
      y: m,
      width: st.w,
      height: st.h,
      preserveAspectRatio: 'none',
      result: 'map',
    });
    f.append(map);

    const lenses = [];
    const useRgb = st.opts.rgb && st.dispersion > 0;
    const spread = useRgb
      ? [1 - 0.20 * st.dispersion, 1, 1 + 0.24 * st.dispersion]
      : [1];

    spread.forEach((k, i) => {
      const lens = svg('feDisplacementMap', {
        in: srcName,
        in2: 'map',
        scale: 0,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: spread.length > 1 ? `bend${i}` : 'bent',
      });
      lens.dataset.k = String(k);
      lenses.push(lens);
      f.append(lens);
      if (spread.length > 1) {
        f.append(svg('feColorMatrix', { in: `bend${i}`, type: 'matrix', values: CHANNEL[i], result: `ch${i}` }));
      }
    });

    if (spread.length > 1) {
      f.append(svg('feBlend', { in: 'ch0', in2: 'ch1', mode: 'screen', result: 'ch01' }));
      f.append(svg('feBlend', { in: 'ch01', in2: 'ch2', mode: 'screen', result: 'bent' }));
    }

    let lastResult = 'bent';
    if (st.saturate !== 1) {
      f.append(svg('feColorMatrix', { in: lastResult, type: 'saturate', values: String(st.saturate), result: 'sat' }));
      lastResult = 'sat';
    }

    // Subtle crystal clarity contrast boost makes curved color gradients pop.
    const tone = svg('feComponentTransfer', { in: lastResult, result: 'crystal' });
    const slope = isLightMode() ? '1.03' : '1.07';
    const intercept = isLightMode() ? '-0.01' : '-0.018';
    for (const ch of ['R', 'G', 'B']) {
      tone.append(svg(`feFunc${ch}`, { type: 'linear', slope, intercept }));
    }
    f.append(tone);
    lastResult = 'crystal';

    // When both pseudo-elements are free, ::after renders GPU tint + high-DPI rim.
    // When only one pseudo-element is free, composite tint + rim here cleanly.
    let tintNode = null;
    if (st.slot !== 'both') {
      const dim = st.isPill ? 0 : currentDimAmount();
      tintNode = svg('feFlood', {
        'flood-color': isLightMode() ? 'rgb(255,255,255)' : 'rgb(12,16,24)',
        'flood-opacity': ((dim / 100) * 0.42).toFixed(3),
        result: 'tint',
      });
      f.append(tintNode);
      f.append(svg('feComposite', { in: 'tint', in2: lastResult, operator: 'over', result: 'tinted' }));
      lastResult = 'tinted';
      if (rimUrl) {
        f.append(svg('feImage', {
          href: rimUrl,
          x: m,
          y: m,
          width: st.w,
          height: st.h,
          preserveAspectRatio: 'none',
          result: 'rim',
        }));
        f.append(svg('feComposite', { in: 'rim', in2: lastResult, operator: 'over' }));
      }
    }

    ensureDefs().append(f);
    return { id, f, blur: blurNode, lenses, tint: tintNode, baseBlur: blurStd };
  }

  function applyOptics(st) {
    if (!st.filter) return;
    const lens = st.lens.x;
    const soft = st.soft.x;
    // Scale refraction safely to element dimensions so tiny controls act like
    // deep magnifying droplets while large panels bend dramatically without wrap artifacts.
    const effRefraction = Math.min(st.refraction, Math.min(st.w, st.h) * 0.72);
    for (let i = 0; i < st.filter.lenses.length; i++) {
      const node = st.filter.lenses[i];
      const k = parseFloat(node.dataset.k) || 1;
      node.setAttribute('scale', (effRefraction * 2 * lens * k).toFixed(1));
    }
    if (st.filter.blur) {
      const b = isZeroBlur() && !st.isPill ? 0 : Math.max(0, st.filter.baseBlur * soft);
      st.filter.blur.setAttribute('stdDeviation', b.toFixed(2));
    }
    if (!st.isPill && st.filter.tint) {
      st.filter.tint.setAttribute('flood-color', isLightMode() ? 'rgb(255,255,255)' : 'rgb(12,16,24)');
      st.filter.tint.setAttribute('flood-opacity', ((currentDimAmount() / 100) * 0.42).toFixed(3));
    }
  }

  function classifyRole(el) {
    if (el.classList.contains('aurora-material-pill')) return 'pill';
    const surf = el.getAttribute('data-aurora-surface');
    if (surf === 'composer' || el.matches('[data-composer-surface-variant], [data-composer-body], [class*="ComposerLayoutBody-"], form[data-mobile-composer]')) return 'composer';
    if (surf === 'sidebar' || el.matches('.app-shell-left-panel, [data-slate-sidebar-content], .sidebar-navigation')) return 'sidebar';
    if (surf === 'menu' || surf === 'panel' || el.matches('[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"], dialog, #cgpt-qs-panel, .aurora-queue-panel, search-window .search-window-container')) return 'menu';
    if (el.matches('[role="tooltip"], [data-slot="tooltip-content"], .bg-token-bg-tooltip, .mat-mdc-tooltip-surface, .ds-tooltip, .aurora-queue-toast')) return 'tooltip';
    if (surf === 'message' || el.matches('[data-user-message-bubble], .user-message-bubble-color, [class~="bg-[var(--cds-bg-user-message)]"]')) return 'message';
    if (surf === 'code' || el.hasAttribute('data-aurora-code-block') || el.getAttribute('data-markdown-copy') === 'code-block') return 'code';
    if (surf === 'control' || el.matches('button, [role="button"], #cgpt-qs-btn, .aurora-queue-btn')) return 'control';
    return 'surface';
  }

  // Find the exact native element that owns the composer's painted surface and corner radii.
  function resolveComposerOwner(rootEl) {
    if (!rootEl || !rootEl.isConnected) return null;
    if (rootEl.getAttribute('data-composer-surface-variant') === 'inline') return null;
    const existing = rootEl.matches('[data-aurora-lg-role="composer"]')
      ? rootEl
      : rootEl.querySelector('[data-aurora-lg-role="composer"]');
    if (existing && surfaces.has(existing)) return existing;

    const rootRect = rootEl.getBoundingClientRect();
    if (rootRect.width < 80 || rootRect.height < 24) return null;

    const candidates = [];
    const queue = [[rootEl, 0]];
    while (queue.length) {
      const [node, depth] = queue.shift();
      if (!node || node.nodeType !== 1 || REPLACED_TAGS.has(node.tagName)) continue;
      if (node !== rootEl && node.matches('button, [role="button"], a, [contenteditable], [data-aurora-native-control], [data-aurora-plane]')) continue;
      const r = node === rootEl ? rootRect : node.getBoundingClientRect();
      if (r.width >= rootRect.width * 0.65 && r.height >= 28) {
        const cs = getComputedStyle(node);
        if (cs.display !== 'none' && cs.display !== 'contents' && cs.display !== 'inline') {
          if (isPaintedStyle(cs)) candidates.push({ node, rounded: hasAnyRadius(cs), depth });
        }
      }
      if (depth < 4) {
        for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
          queue.push([child, depth + 1]);
        }
      }
    }
    if (!candidates.length) return null;
    return (candidates.find(c => c.rounded) || candidates[0]).node;
  }

  function isExcluded(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return true;
    if (REPLACED_TAGS.has(el.tagName)) return true;
    if (el.hasAttribute('data-aurora-plane') || el.hasAttribute('data-aurora-nested') ||
        el.hasAttribute('data-aurora-offscreen') || el.hasAttribute('data-aurora-native-control')) return true;
    if (el.getAttribute('data-aurora-image-viewer') === 'clear') return true;
    if (el.closest('[data-aurora-plane]')) return true;
    if (el.id === 'cgpt-qs-panel' && el.getAttribute('data-state') === 'closed') return true;
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return true;
    if (el.getAttribute('data-composer-surface-variant') === 'inline') return true;
    // In ChatGPT Settings page-surface layout, .sidebar-navigation owns the glass; keep outer panel clear.
    if (el.matches('.app-shell-left-panel:not([data-slate-sidebar-peeking="true"])') &&
        el.closest('[data-app-shell-page-surface="true"], [class*="PageSurfaceLayout-"]') &&
        el.querySelector('.sidebar-navigation')) return true;
    if (!root.classList.contains('cgpt-glass-user-messages') &&
        el.matches('[data-user-message-bubble], .user-message-bubble-color, [data-aurora-surface="message"], [class~="bg-[var(--cds-bg-user-message)]"]')) return true;
    if (el.parentElement?.closest('[data-aurora-lg]')) return true;
    return false;
  }

  function pickSlot(el, isPill) {
    if (MODE === 'backdrop') return 'css';
    if (MODE !== 'element') return 'css';
    if (isPill) return 'both';
    const b = getComputedStyle(el, '::before').content;
    const a = getComputedStyle(el, '::after').content;
    const bFree = b === 'none' || b === 'normal';
    const aFree = a === 'none' || a === 'normal';
    if (bFree && aFree) return 'both';
    if (bFree) return 'before';
    if (aFree) return 'after';
    return 'css';
  }

  function safeToPositionRelative(el) {
    const candidates = el.querySelectorAll('.absolute, [style*="position: absolute"], [style*="position:absolute"]');
    for (let i = 0; i < candidates.length && i < 12; i++) {
      if (candidates[i].offsetParent && candidates[i].offsetParent !== el && !el.contains(candidates[i].offsetParent)) {
        return false;
      }
    }
    return true;
  }

  function isScrollableAncestor(el) {
    for (let node = el.parentElement; node && node !== root; node = node.parentElement) {
      const cs = getComputedStyle(node);
      if (cs.position === 'fixed') return false;
      if (cs.overflowY === 'auto' || cs.overflowY === 'scroll' ||
          cs.overflowX === 'auto' || cs.overflowX === 'scroll') return true;
    }
    return false;
  }

  function rectOverlaps(a, b, pad = 12) {
    return a.right > b.left - pad && a.left < b.right + pad &&
      a.bottom > b.top - pad && a.top < b.bottom + pad;
  }

  // Locate up to 2 live non-ancestor content containers overlapping behind `el`
  // (e.g. scrolling chat turns behind the composer, or the entire app root behind
  // a portaled menu/dialog/Quick Settings) so sharp text and UI visibly bend and
  // split into prismatic RGB dispersion through the glass.
  function findForegroundSources(el, rect) {
    if (MODE !== 'element') return [];
    const isPortal = !!el.closest('#cgpt-qs-panel, #cgpt-qs-btn, [role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"], [role="tooltip"], [data-radix-popper-content-wrapper]');
    let best = null;
    let bestScore = -1;

    let node = el;
    for (let depth = 0; depth < 14 && node && node !== root; depth++, node = node.parentElement) {
      const parent = node.parentElement;
      if (!parent || parent === root) break;
      const nodeZ = parseInt(getComputedStyle(node).zIndex, 10) || 0;
      let passedNode = false;
      for (let sib = parent.firstElementChild; sib; sib = sib.nextElementSibling) {
        if (sib === node) { passedNode = true; continue; }
        if (sib.id === 'cgpt-ambient-bg' || sib.id === 'aurora-glass-shadows' || sib.id === 'aurora-lg-defs' ||
            sib.id === 'cgpt-qs-btn' || sib.id === 'cgpt-qs-panel' ||
            sib.tagName === 'SCRIPT' || sib.tagName === 'STYLE' || sib.tagName === 'LINK' ||
            sib.tagName === 'NOSCRIPT' || sib.tagName === 'TEMPLATE' ||
            sib.hasAttribute('data-aurora-lg') || sib.hasAttribute('data-aurora-shadow-plane') ||
            sib.hasAttribute('data-aurora-plane')) continue;
        if (sib.contains(el) || el.contains(sib)) continue;

        const st = getComputedStyle(sib);
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) <= 0.05) continue;
        const sibZ = parseInt(st.zIndex, 10) || 0;
        if (passedNode && !isPortal && parent !== document.body && sibZ >= nodeZ) continue;
        if (passedNode && parent === document.body && sibZ > nodeZ) continue;

        const sr = sib.getBoundingClientRect();
        if (sr.width < 80 || sr.height < 40) continue;
        if (!rectOverlaps(sr, rect, 16)) continue;

        // Skip empty pointer-events-none decorative fade overlays.
        const hasRichContent = !!sib.querySelector(CONTENT_HINT_SELECTOR);
        if (!hasRichContent && st.pointerEvents === 'none') continue;
        const hasText = hasRichContent || (sib.textContent && sib.textContent.trim().length > 0);
        if (!hasText) continue;

        let score = (hasRichContent ? 50 : 10) + Math.min(30, (sr.width * Math.min(sr.height, innerHeight)) / 25000);
        if (sib.matches('main, #__next, #root, #app') || sib.querySelector('article, [data-message-author-role], [data-turn-id]')) {
          score += 40;
        }
        if (score > bestScore) {
          bestScore = score;
          best = { node: sib, rect: sr };
        }
      }
    }

    if (!best) return [];

    // Hit-test the overlap instead of forcing layout for every virtualized
    // turn in a long conversation on each scroll frame.
    if (best.rect.height > 3400) {
      const hits = [];
      const x = Math.max(0, Math.min(innerWidth - 1, rect.left + rect.width / 2));
      const top = Math.max(0, rect.top), bottom = Math.min(innerHeight - 1, rect.bottom);
      for (const y of [top, bottom, (top + bottom) / 2]) {
        for (const target of document.elementsFromPoint(x, y)) {
          if (!best.node.contains(target)) continue;
          const turn = target.closest(TURN_SELECTOR);
          if (!turn || !best.node.contains(turn) || turn.contains(el)) continue;
          if (hits.some(hit => hit.node.contains(turn) || turn.contains(hit.node))) break;
          const bounds = turn.getBoundingClientRect();
          if (bounds.height >= 12 && bounds.height <= 3400) hits.push({ node: turn, rect: bounds });
          if (hits.length === 2) return hits;
          break;
        }
      }
      return hits;
    }

    return [best];
  }

  function readGeometry(st) {
    const el = st.el;
    const w = Math.round(el.clientWidth || el.offsetWidth);
    const h = Math.round(el.clientHeight || el.offsetHeight);
    if (w < 16 || h < 16 || w > innerWidth + 80 || h > Math.max(innerHeight * 2.5, 2400)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.display === 'contents' || cs.display === 'inline') return false;
    const radii = computedRadii(cs, w, h);
    const r = el.getBoundingClientRect();
    let open = { l: true, t: true, r: true, b: true };
    if (st.opts.flushViewport) {
      open = {
        l: r.left > 1.5,
        t: r.top > 1.5,
        r: r.right < innerWidth - 1.5,
        b: r.bottom < innerHeight - 1.5,
      };
    }
    const maxR = Math.max(radii.tl, radii.tr, radii.br, radii.bl);
    const bezel = Math.round(Math.max(10, Math.min(st.opts.bezel ?? Math.max(maxR, 28), Math.min(w, h) * 0.48)));
    const openMask = (open.l ? 1 : 0) | (open.t ? 2 : 0) | (open.r ? 4 : 0) | (open.b ? 8 : 0);
    const light = isLightMode() ? 1 : 0;
    const key = `${w},${h},${radii.css},${openMask},${bezel},${st.dome},${st.rim},${light},${Math.min(2, Math.max(1, devicePixelRatio || 1))}`;
    setProp(el, '--lg-radius', radii.css);
    if (key === st.key) return false;
    Object.assign(st, { w, h, radii, open, bezel, key, sdf: shapeField(w, h, radii, open) });
    return true;
  }

  function rebuild(st) {
    if (!st.el.isConnected) { detach(st.el); return; }
    if (!st.isPill && (!running || !isLiquidEnabled())) return;
    if (!readGeometry(st)) return;
    const prevKey = st.cacheKey;
    const nextKey = st.key;
    st.cacheKey = nextKey;
    const [mapUrl, rimUrl] = acquireMaps(
      nextKey, st.w, st.h, st.bezel, st.dome, st.open, st.sdf, st.rim, isLightMode()
    );
    if (prevKey && prevKey !== nextKey) releaseMaps(prevKey);
    const previous = st.filter;
    if (MODE !== 'fallback' && mapUrl) {
      st.filter = buildFilter(st, mapUrl, rimUrl);
      applyOptics(st);
      setProp(st.el, '--lg-filter', `url(#${st.filter.id})`);
    }
    if (st.slot === 'both' && rimUrl) {
      setProp(st.el, '--lg-rim', `url("${rimUrl}")`);
    }
    setProp(st.el, '--lg-m', `${st.margin}px`);
    updatePositions([st]);
    st.el.setAttribute('data-aurora-lg-ready', 'true');
    if (previous) requestAnimationFrame(() => previous.f.remove());
  }

  function updatePositions(list, scrollOnly = false) {
    if (MODE !== 'element') return;
    const bgReady = ensureBackgroundSource();
    const items = list || [...visible].map(el => surfaces.get(el)).filter(Boolean)
      .concat([...pills].map(el => surfaces.get(el)).filter(Boolean));
    if (!items.length) return;

    const reads = [];
    for (let i = 0; i < items.length; i++) {
      const st = items[i];
      if (!st?.el?.isConnected || st.slot === 'css') continue;
      if (scrollOnly && !st.scrollable && !st.opts.fg) continue;
      const r = st.el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const fgHits = st.opts.fg ? findForegroundSources(st.el, r) : [];
      reads.push({ st, r, cl: st.el.clientLeft || 0, ct: st.el.clientTop || 0, fgHits });
    }

    for (let i = 0; i < reads.length; i++) {
      const { st, r, cl, ct, fgHits } = reads[i];
      const m = st.margin;
      const bx = `${(-(r.left + cl) + m).toFixed(1)}px`;
      const by = `${(-(r.top + ct) + m).toFixed(1)}px`;
      const sources = [];
      const positions = [];

      for (let j = 0; j < fgHits.length; j++) {
        const hit = fgHits[j];
        const fgId = registerForeground(hit.node);
        if (!fgId) continue;
        const fx = `${(hit.rect.left - (r.left + cl) + m).toFixed(1)}px`;
        const fy = `${(hit.rect.top - (r.top + ct) + m).toFixed(1)}px`;
        sources.push(`-moz-element(#${fgId})`);
        positions.push(`${fx} ${fy}`);
      }

      if (bgReady) {
        sources.push('-moz-element(#aurora-lg-bg)');
        positions.push(`${bx} ${by}`);
      }

      if (!sources.length) continue;
      const srcStr = sources.join(', ');
      const posStr = positions.join(', ');
      if (st.lastSrc !== srcStr) {
        st.lastSrc = srcStr;
        setProp(st.el, '--lg-source', srcStr);
      }
      if (st.lastPos !== posStr) {
        st.lastPos = posStr;
        setProp(st.el, '--lg-pos', posStr);
      }
    }
  }

  function schedulePositions(scrollOnly = false) {
    if (positionFrame) return;
    positionFrame = requestAnimationFrame(() => {
      positionFrame = 0;
      if (running || pills.size) updatePositions(null, scrollOnly);
    });
  }

  function spring(st, name, target, from) {
    const s = st[name];
    if (from !== undefined) { s.x = from; s.v = 0; }
    s.target = target;
    if (animationsOff()) { s.x = target; s.v = 0; applyOptics(st); return; }
    if (!springFrame) { lastSpring = performance.now(); springFrame = requestAnimationFrame(stepSprings); }
  }

  function stepSprings(now) {
    const dt = Math.min(0.032, Math.max(0.001, (now - lastSpring) / 1000));
    lastSpring = now;
    let moving = false;
    for (const st of surfaces.values()) {
      let changed = false;
      for (const s of [st.lens, st.soft]) {
        if (Math.abs(s.target - s.x) < 1e-4 && Math.abs(s.v) < 1e-4) continue;
        s.v += ((s.target - s.x) * s.k - s.v * s.c) * dt;
        s.x += s.v * dt;
        changed = true;
      }
      if (changed) { applyOptics(st); moving = true; }
    }
    springFrame = moving ? requestAnimationFrame(stepSprings) : 0;
  }

  function bindPointer(st) {
    const el = st.el;
    const ac = new AbortController();
    st.pointerAc = ac;
    const opts = { passive: true, signal: ac.signal };
    el.addEventListener('pointerdown', () => {
      if (running && isLiquidEnabled()) spring(st, 'lens', st.opts.press || 1.32);
    }, opts);
    const release = () => {
      if (running && isLiquidEnabled()) spring(st, 'lens', 1);
    };
    el.addEventListener('pointerup', release, opts);
    el.addEventListener('pointercancel', release, opts);
    el.addEventListener('pointerleave', release, opts);
  }

  function activateVisible(el) {
    const st = surfaces.get(el);
    if (!st || !el.isConnected) return;
    if (!st.isPill && isExcluded(el)) { detach(el); return; }
    visible.add(el);
    el.setAttribute('data-aurora-lg', st.slot);
    if (st.needsPos) el.setAttribute('data-aurora-lg-pos', 'relative');
    if (st.slot === 'css' && MODE !== 'backdrop') {
      el.setAttribute('data-aurora-lg-ready', 'true');
      return;
    }
    resizeObserver?.observe(el);
    if (st.role === 'composer' && attrObserver) {
      const target = el.closest('[data-composer-surface-variant]') || el;
      attrObserver.observe(target, {
        attributes: true,
        subtree: true,
        attributeFilter: ['data-composer-layout', 'data-composer-radius-variant', 'data-composer-utility-bar-variant', 'data-composer-surface-variant'],
      });
    }
    rebuild(st);
    if (st.opts.condense && !st.condensed) {
      st.condensed = true;
      spring(st, 'lens', 1, 1.75);
      spring(st, 'soft', 1, 0.25);
    }
  }

  function deactivateVisible(el) {
    visible.delete(el);
    const st = surfaces.get(el);
    if (!st || st.isPill) return;
    resizeObserver?.unobserve(el);
    if (st.filter) {
      st.filter.f.remove();
      st.filter = null;
    }
    if (st.cacheKey) {
      releaseMaps(st.cacheKey);
      st.cacheKey = '';
    }
    st.key = '';
    st.lastSrc = '';
    st.lastPos = '';
    el.removeAttribute('data-aurora-lg-ready');
  }

  function attach(el, roleOverride = null) {
    if (!el || surfaces.has(el)) return surfaces.get(el) || null;
    const isPill = roleOverride === 'pill';
    if (!isPill && isExcluded(el)) return null;
    const cs = getComputedStyle(el);
    // Floating chat actions must obscure the transcript even with refraction enabled.
    if (!isPill && cs.getPropertyValue('--aurora-preserve-frost')) return null;
    if (cs.display === 'none' || cs.display === 'contents' || cs.display === 'inline') return null;
    if (!isPill && !isPaintedStyle(cs)) return null;

    const role = roleOverride || classifyRole(el);
    if (!isPill && role === 'composer' && !hasAnyRadius(cs)) {
      const better = resolveComposerOwner(el);
      if (better && better !== el) return attach(better, 'composer');
    }

    const opts = ROLE_OPTICS[role] || ROLE_OPTICS.surface;
    let slot = pickSlot(el, isPill);
    let needsPos = false;
    if (slot !== 'css' && cs.position === 'static') {
      if (opts.allowStatic || safeToPositionRelative(el)) needsPos = true;
      else slot = 'css';
    }

    const blur = opts.blur ?? 0;
    const st = {
      el, role, opts, slot, needsPos, isPill,
      scrollable: isPill ? true : isScrollableAncestor(el),
      key: '', cacheKey: '', filter: null,
      w: 0, h: 0, bezel: 0, open: { l: true, t: true, r: true, b: true }, sdf: null,
      lastSrc: '', lastPos: '',
      blur,
      refraction: opts.refraction ?? 52,
      dome: opts.dome ?? 0.20,
      dispersion: opts.dispersion ?? 0,
      saturate: opts.saturate ?? 1.12,
      rim: opts.rim ?? 1.05,
      margin: Math.max(10, Math.ceil(blur * 3) + 6),
      condensed: false,
      lens: { x: 1, v: 0, target: 1, k: 240, c: 20 },
      soft: { x: 1, v: 0, target: 1, k: 140, c: 22 },
      pointerAc: null,
    };

    surfaces.set(el, st);
    el.setAttribute('data-aurora-lg-role', role);
    if (opts.interactive && !isPill) bindPointer(st);

    if (isPill) {
      pills.add(el);
      resizeObserver ||= new ResizeObserver(onResize);
      activateVisible(el);
    } else if (observer) {
      observer.observe(el);
    } else {
      activateVisible(el);
    }
    return st;
  }

  function detach(el) {
    const st = surfaces.get(el);
    if (!st) return;
    surfaces.delete(el);
    visible.delete(el);
    pills.delete(el);
    observer?.unobserve(el);
    resizeObserver?.unobserve(el);
    st.pointerAc?.abort();
    if (st.filter) {
      st.filter.f.remove();
      st.filter = null;
    }
    if (st.cacheKey) {
      releaseMaps(st.cacheKey);
      st.cacheKey = '';
    }
    el.removeAttribute('data-aurora-lg');
    el.removeAttribute('data-aurora-lg-ready');
    el.removeAttribute('data-aurora-lg-pos');
    el.removeAttribute('data-aurora-lg-role');
    el.style.removeProperty('--lg-filter');
    el.style.removeProperty('--lg-rim');
    el.style.removeProperty('--lg-source');
    el.style.removeProperty('--lg-pos');
    el.style.removeProperty('--lg-m');
    el.style.removeProperty('--lg-radius');
  }

  function onResize(entries) {
    for (let i = 0; i < entries.length; i++) {
      const st = surfaces.get(entries[i].target);
      if (st && (visible.has(st.el) || st.isPill)) rebuild(st);
    }
    schedulePositions(false);
  }

  function scanRoot(node) {
    if (!running || !isLiquidEnabled() || !node) return;
    const consider = el => {
      if (el.hasAttribute('data-composer-surface-variant')) {
        const owner = resolveComposerOwner(el);
        if (owner && !surfaces.has(owner)) attach(owner, 'composer');
        return;
      }
      if (!surfaces.has(el)) attach(el);
      else if (isExcluded(el)) detach(el);
    };
    if (node.nodeType === 1 && node.matches?.(SURFACE_SELECTOR)) consider(node);
    if (!node.querySelectorAll) return;
    const found = node.querySelectorAll(SURFACE_SELECTOR);
    for (let i = 0; i < found.length; i++) consider(found[i]);
  }

  function flushScan() {
    scanFrame = 0;
    if (!running || !isLiquidEnabled()) { pendingRoots.clear(); return; }
    ensureBackgroundSource();
    for (const [el, st] of surfaces) {
      if (st.isPill) continue;
      if (!el.isConnected) detach(el);
    }
    for (const node of pendingRoots) {
      if (node === document || node.isConnected) scanRoot(node);
    }
    pendingRoots.clear();
  }

  function refresh(roots = document) {
    if (!running || !isLiquidEnabled() || document.hidden) return;
    if (Array.isArray(roots)) {
      for (let i = 0; i < roots.length; i++) if (roots[i]) pendingRoots.add(roots[i]);
    } else if (roots) {
      pendingRoots.add(roots);
    }
    if (!scanFrame) scanFrame = requestAnimationFrame(flushScan);
  }

  function bindGlobalListeners() {
    if (listenersBound) return;
    listenersBound = true;
    addEventListener('scroll', () => {
      if (running || pills.size) schedulePositions(true);
    }, { capture: true, passive: true });
    addEventListener('transitionend', event => {
      if (!running || !isLiquidEnabled()) return;
      const st = surfaces.get(event.target);
      if (st && visible.has(st.el)) rebuild(st);
      else if (visible.size) schedulePositions(false);
    }, { capture: true, passive: true });
    addEventListener('resize', () => {
      schedulePositions(false);
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        for (const el of visible) {
          const st = surfaces.get(el);
          if (st) { st.key = ''; rebuild(st); }
        }
        for (const el of pills) {
          const st = surfaces.get(el);
          if (st) { st.key = ''; rebuild(st); }
        }
      }, 120);
    }, { passive: true });
  }

  function start() {
    root.setAttribute('data-aurora-lg-mode', MODE);
    syncRootTokens();
    bindGlobalListeners();
    ensureBackgroundSource();
    if (!isLiquidEnabled()) {
      teardownPageSurfaces();
      return;
    }
    lastUserMsgGlass = root.classList.contains('cgpt-glass-user-messages');
    lastLightMode = isLightMode();
    if (!running) {
      running = true;
      observer = new IntersectionObserver(entries => {
        if (!running || !isLiquidEnabled()) return;
        for (let i = 0; i < entries.length; i++) {
          const { target, isIntersecting } = entries[i];
          if (isIntersecting) activateVisible(target);
          else deactivateVisible(target);
        }
      }, { rootMargin: '120px' });
      resizeObserver ||= new ResizeObserver(onResize);
      attrObserver ||= new MutationObserver(mutations => {
        if (!running || !isLiquidEnabled()) return;
        for (let i = 0; i < mutations.length; i++) {
          const { target, attributeName } = mutations[i];
          if (!target?.isConnected) continue;
          if (attributeName === 'data-composer-utility-bar-variant' || attributeName === 'data-composer-surface-variant') {
            const owner = target.matches('[data-aurora-lg-role="composer"]')
              ? target
              : target.querySelector('[data-aurora-lg-role="composer"]');
            if (owner) detach(owner);
          }
          refresh(target);
        }
      });
    }
    refresh(document);
  }

  function teardownPageSurfaces() {
    running = false;
    if (scanFrame) { cancelAnimationFrame(scanFrame); scanFrame = 0; }
    pendingRoots.clear();
    observer?.disconnect();
    observer = null;
    attrObserver?.disconnect();
    attrObserver = null;
    for (const [el, st] of [...surfaces]) {
      if (!st.isPill) detach(el);
    }
    for (const [id] of fgRegistry) {
      try { document.mozSetImageElement(id, null); } catch {}
    }
    fgRegistry.clear();
  }

  function stop() {
    teardownPageSurfaces();
    for (const el of [...pills]) detach(el);
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (positionFrame) { cancelAnimationFrame(positionFrame); positionFrame = 0; }
    if (springFrame) { cancelAnimationFrame(springFrame); springFrame = 0; }
    pruneCache(true);
    defsHost?.remove();
    defsHost = null;
    defs = null;
    if (MODE === 'element') {
      try { document.mozSetImageElement('aurora-lg-bg', null); } catch {}
    }
    activeBg = null;
    root.removeAttribute('data-aurora-lg-bg');
    root.style.removeProperty('--lg-tint');
  }

  function syncState(settings) {
    if (!root.classList.contains('cgpt-ambient-on')) {
      stop();
      return;
    }
    root.setAttribute('data-aurora-lg-mode', MODE);
    syncRootTokens(settings);
    if (!isLiquidEnabled()) {
      teardownPageSurfaces();
      return;
    }
    if (!running && A.site) {
      start();
      return;
    }
    ensureBackgroundSource();
    const light = isLightMode();
    const themeChanged = light !== lastLightMode;
    lastLightMode = light;

    const userMsgGlass = root.classList.contains('cgpt-glass-user-messages');
    if (userMsgGlass !== lastUserMsgGlass) {
      lastUserMsgGlass = userMsgGlass;
      for (const [el, st] of [...surfaces]) {
        if (st.isPill) continue;
        if (!el.isConnected || isExcluded(el)) detach(el);
      }
      if (userMsgGlass) refresh(document);
    }

    for (const el of visible) {
      const st = surfaces.get(el);
      if (!st) continue;
      if (themeChanged) {
        st.key = '';
        rebuild(st);
      } else {
        applyOptics(st);
      }
    }
  }

  // Dedicated lens API for the Flat/Liquid switch in popup & Quick Settings.
  function attachPill(pillEl) {
    if (!pillEl) return;
    root.setAttribute('data-aurora-lg-mode', MODE);
    syncRootTokens();
    bindGlobalListeners();
    ensureBackgroundSource();
    if (!surfaces.has(pillEl)) attach(pillEl, 'pill');
    else {
      const st = surfaces.get(pillEl);
      st.key = '';
      rebuild(st);
    }
  }

  function detachPill(pillEl) {
    if (pillEl && surfaces.has(pillEl)) detach(pillEl);
  }

  function trackPillMotion(pillEl, durationMs = 380) {
    if (MODE !== 'element' || !pillEl || !surfaces.has(pillEl)) return;
    const st = surfaces.get(pillEl);
    const end = performance.now() + durationMs;
    const step = now => {
      if (!pillEl.isConnected || !surfaces.has(pillEl)) return;
      updatePositions([st]);
      if (now < end) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function syncPopup() {
    root.setAttribute('data-aurora-lg-mode', MODE);
    syncRootTokens();
    ensureBackgroundSource();
    for (const el of pills) {
      const st = surfaces.get(el);
      if (st) { st.key = ''; rebuild(st); }
    }
  }

  A.liquidGlass = {
    mode: MODE,
    start,
    stop,
    refresh,
    syncState,
    attachPill,
    detachPill,
    trackPillMotion,
    syncPopup,
  };
})();
