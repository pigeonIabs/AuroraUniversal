// modules/aurora/background.js
(() => {
  'use strict';

  const A = (window.AuroraExt = window.AuroraExt || {});
  const cfg = A.config || {};

  const ID = cfg.ID || 'cgpt-ambient-bg';
  const LOCAL_BG_KEY = cfg.LOCAL_BG_KEY || 'customBgData';

  function isEnabled() {
    return A.isEnabled ? A.isEnabled() : true;
  }

  // Bake the original 100px Gaussian blur once for CSS, including its
  // 300px transparent halo.
  const gradientTextures = new Map();
  let gradientBlobs = new WeakMap();
  let gradientResize = 0;
  function gradientTexture(diameter, color) {
    const key = `${diameter}|${color}`;
    if (gradientTextures.has(key)) return gradientTextures.get(key);
    const padding = 300, extent = diameter + padding * 2;
    const scale = Math.min(0.35, 640 / extent);
    const texture = document.createElement('canvas');
    texture.width = texture.height = Math.ceil(extent * scale);
    const ctx = texture.getContext('2d');
    const ratio = texture.width / extent;
    ctx.filter = `blur(${100 * ratio}px)`;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(extent * ratio / 2, extent * ratio / 2, diameter * ratio / 2, 0, Math.PI * 2);
    ctx.fill();
    const value = { key, canvas: texture, diameter, padding, extent, url: texture.toDataURL() };
    gradientTextures.set(key, value);
    while (gradientTextures.size > 6) gradientTextures.delete(gradientTextures.keys().next().value);
    return value;
  }
  function prepareGradient(layer) {
    if (!layer?.classList.contains('gpt5-active')) return [];
    const frames = [];
    for (const blob of layer.querySelectorAll('.blob')) {
      const style = getComputedStyle(blob);
      const diameter = parseFloat(style.width);
      const color = style.getPropertyValue('--blob-color').trim();
      if (!(diameter > 0) || !color) continue;
      const texture = gradientTexture(diameter, color);
      if (gradientBlobs.get(blob) !== texture) {
        gradientBlobs.set(blob, texture);
        blob.style.setProperty('--aurora-gradient-texture', `url("${texture.url}")`);
      }
      frames.push({node:blob, texture, opacity:Number(style.opacity)});
    }
    return frames;
  }
  function gradientFrame(layer) {
    return prepareGradient(layer).map(({node, texture, opacity}) => {
      const rect = node.getBoundingClientRect(), sx = rect.width / texture.diameter, sy = rect.height / texture.diameter;
      return { key: texture.key, canvas: texture.canvas, opacity,
        x: rect.left - texture.padding * sx, y: rect.top - texture.padding * sy,
        width: texture.extent * sx, height: texture.extent * sy };
    });
  }
  function onGradientResize() {
    clearTimeout(gradientResize);
    gradientResize = setTimeout(() => {
      gradientResize = 0;
      const layer = document.querySelector(`#${ID} .media-layer.active.gpt5-active`);
      if (layer) prepareGradient(layer);
    }, 100);
  }

  function createLayer(layerId, active = false) {
    const layer = document.createElement('div');
    layer.className = `media-layer${active ? ' active' : ''}`;
    layer.dataset.layerId = layerId;

    const animatedBg = document.createElement('div');
    animatedBg.className = 'animated-bg';
    for (let index = 0; index < 3; index += 1) {
      const blob = document.createElement('div');
      blob.className = 'blob';
      animatedBg.appendChild(blob);
    }

    const video = document.createElement('video');
    video.playsInline = true;
    video.autoplay = true;
    video.muted = true;
    video.loop = true;

    const picture = document.createElement('picture');
    const source = document.createElement('source');
    source.type = 'image/webp';
    const image = document.createElement('img');
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    image.sizes = '100vw';
    image.loading = 'eager';
    image.setAttribute('fetchpriority', 'high');
    picture.append(source, image);

    layer.append(animatedBg, video, picture);
    return layer;
  }

  function makeBgNode() {
    // A distinct tag cannot be mistaken for the host's first server-rendered div.
    const wrap = document.createElement('aurora-background');
    wrap.id = ID;
    wrap.className = 'bg-visible';
    wrap.inert = true;
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.setProperty('--cgpt-bg-blur-radius', '50px');
    wrap.style.setProperty('--cgpt-object-fit', 'cover');
    // Keep the wallpaper behind the page without repositioning the site's app
    // or changing the containing block of its absolutely positioned children.
    Object.assign(wrap.style, { position: 'fixed', inset: '0', zIndex: '-1', pointerEvents: 'none', overflow: 'clip' });

    const haze = document.createElement('div');
    haze.className = 'haze';
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    wrap.append(createLayer('a', true), createLayer('b'), haze, overlay);
    return wrap;
  }

  const spaceObservers = new Map();
  let spaceImage;
  let spaceThumbImage;
  let bodyObserver;

  function attachBackground(node) {
    if (!document.body) {
      document.documentElement.appendChild(node);
      bodyObserver = new MutationObserver(() => { if (document.body) attachBackground(node); });
      bodyObserver.observe(document.documentElement, { childList: true });
      return;
    }
    bodyObserver?.disconnect();
    bodyObserver = null;
    // Preserve the prepared image and running animations when the body arrives.
    if (node.isConnected && document.body.moveBefore) document.body.moveBefore(node, null);
    else document.body.appendChild(node);
  }

  function makeSpaceBackground(preview = false) {
    // Start the existing asset request before CSS layout or the host body.
    // Pre-rasterized WebP eliminates the 900KB SVG parse and 2400x2400 CPU feTurbulence filter.
    let img = preview ? spaceThumbImage : spaceImage;
    if (!img) {
      img = new Image();
      if (!preview) img.onload = () => { A.startupTimings.spaceAssetLoaded = performance.now(); };
      img.src = chrome.runtime.getURL(preview ? 'assets/themes/space-stars-thumb.webp' : 'assets/space-stars.webp');
      if (preview) spaceThumbImage = img;
      else spaceImage = img;
    }
    const sky = document.createElement('div');
    sky.className = 'space-bg';
    const firmament = document.createElement('div');
    firmament.className = 'space-firmament';
    firmament.style.setProperty('--aurora-space-stars', `url("${img.src}")`);
    firmament.style.setProperty('--space-angle', `${Math.random() * 360}deg`);
    // An off-center celestial pole gives every star the same slow circular path.
    const poleX = 0.36 + Math.random() * 0.28;
    const poleY = 0.18 + Math.random() * 0.16;
    firmament.style.left = `${poleX * 100}%`;
    firmament.style.top = `${poleY * 100}%`;
    const fit = (width, height) => {
      const radius = Math.hypot(width * Math.max(poleX, 1 - poleX), height * Math.max(poleY, 1 - poleY));
      firmament.style.setProperty('--space-diameter', `${Math.ceil(radius * 2 + 8)}px`);
    };
    fit(window.innerWidth, window.innerHeight);
    const observer = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      if (width && height) fit(width, height);
    });
    observer.observe(sky);
    spaceObservers.set(sky, observer);
    // Twinkles live in a viewport-sized sibling layer so 2px star flickers never
    // invalidate the 2400px rotated starfield texture every frame.
    const twinkleLayer = document.createElement('div');
    twinkleLayer.className = 'space-twinkles';
    const twinkleCount = preview ? 10 : 16;
    for (let index = 0; index < twinkleCount; index += 1) {
      const star = document.createElement('span');
      star.className = 'space-twinkle';
      star.style.left = `${Math.random() * 100}%`;
      star.style.top = `${Math.random() * 100}%`;
      star.style.setProperty('--twinkle-size', `${0.85 + Math.random() * 0.9}px`);
      star.style.setProperty('--twinkle-duration', `${4.5 + Math.random() * 6}s`);
      star.style.setProperty('--twinkle-delay', `${-Math.random() * 12}s`);
      twinkleLayer.appendChild(star);
    }
    sky.append(firmament, twinkleLayer);
    if (!preview) {
      let angle = parseFloat(firmament.style.getPropertyValue('--space-angle')) || 0;
      const driftTimer = setInterval(() => {
        if (!sky.isConnected) { clearInterval(driftTimer); return; }
        if (document.hidden || document.documentElement.classList.contains('cgpt-animations-disabled')) return;
        angle = (angle + 0.18) % 360;
        firmament.style.setProperty('--space-angle', `${angle.toFixed(2)}deg`);
      }, 4000);
      spaceObservers.set(sky, { disconnect() { observer.disconnect(); clearInterval(driftTimer); } });
    }
    for (let index = 0; index < 1; index += 1) {
      const meteor = document.createElement('span');
      meteor.className = 'space-meteor';
      const place = () => {
        const angle = 24 + Math.random() * 21;
        meteor.style.left = `${7 + Math.random() * 66}%`;
        meteor.style.top = `${5 + Math.random() * 46}%`;
        meteor.style.setProperty('--meteor-angle', `${angle}deg`);
        meteor.style.setProperty('--meteor-slope', String(Math.tan(angle * Math.PI / 180)));
        meteor.style.setProperty('--meteor-distance', `${170 + Math.random() * 210}px`);
      };
      place();
      meteor.style.animationDuration = `${65 + Math.random() * 35}s`;
      meteor.style.animationDelay = preview ? `${2 + Math.random() * 6}s` : `${30 + Math.random() * 35}s`;
      meteor.addEventListener('animationiteration', place);
      sky.appendChild(meteor);
    }
    return sky;
  }

  // ========================================================================
  function selectedVariant(url) {
    return url === '__deep_ocean__'
      ? A.preferences.normalizeDeepOceanVariant(A.getSettings?.()?.deepOceanVariant) : '';
  }

  // Cache decoded Image references, alpha-converted scenic lights, and Blob ObjectURLs
  // across disable/enable cycles so re-enabling Aurora mounts synchronously in <1ms.
  const decodedAssets = new Map();
  const alphaLightCache = new Map();
  let cachedLocalBg = null;
  let detachedBg = null;

  function cacheDecoded(src, image) {
    if (!src) return;
    if (decodedAssets.has(src)) decodedAssets.delete(src);
    decodedAssets.set(src, image || true);
    while (decodedAssets.size > 10) decodedAssets.delete(decodedAssets.keys().next().value);
  }

  // Convert opaque black-background additive light veils (dawn-light / ember-light)
  // to premultiplied-alpha PNG blobs once during idle time so Gecko composites them
  // with standard source-over instead of a full-screen mix-blend-mode: screen pass.
  function upgradeScenicLightToAlpha(src, paintEl) {
    const existing = alphaLightCache.get(src);
    if (existing) {
      if (paintEl?.isConnected) {
        paintEl.style.backgroundImage = `url("${existing}")`;
        paintEl.classList.add('scenic-light-alpha');
      }
      return;
    }
    if (alphaLightCache.has(src)) return;
    alphaLightCache.set(src, null);
    const run = () => {
      const img = decodedAssets.get(src) instanceof Image ? decodedAssets.get(src) : new Image();
      const process = () => {
        try {
          const nw = img.naturalWidth, nh = img.naturalHeight;
          if (!nw || !nh) return;
          const scale = Math.min(1, 960 / Math.max(nw, nh));
          const w = Math.max(1, Math.round(nw * scale));
          const h = Math.max(1, Math.round(nh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, w, h);
          const id = ctx.getImageData(0, 0, w, h);
          const d = id.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
            if (a === 0) {
              d[i + 3] = 0;
            } else {
              const inv = 255 / a;
              d[i] = Math.min(255, Math.round(r * inv));
              d[i + 1] = Math.min(255, Math.round(g * inv));
              d[i + 2] = Math.min(255, Math.round(b * inv));
              d[i + 3] = a;
            }
          }
          ctx.putImageData(id, 0, 0);
          canvas.toBlob(blob => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            alphaLightCache.set(src, url);
            if (paintEl?.isConnected) {
              paintEl.style.backgroundImage = `url("${url}")`;
              paintEl.classList.add('scenic-light-alpha');
            }
          }, 'image/png');
        } catch {
          alphaLightCache.delete(src);
        }
      };
      if (img.complete && img.naturalWidth) process();
      else {
        img.onload = process;
        if (!img.src) img.src = src;
      }
    };
    A.utils.safeRequestIdleCallback(run, { timeout: 600 });
  }

  function dataUrlToBlobUrl(dataUrl) {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return dataUrl;
    try {
      const comma = dataUrl.indexOf(',');
      if (comma === -1) return dataUrl;
      const meta = dataUrl.slice(5, comma);
      if (!meta.includes(';base64')) return dataUrl;
      const mime = meta.split(';')[0] || 'application/octet-stream';
      const bin = atob(dataUrl.slice(comma + 1));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([bytes], { type: mime }));
    } catch {
      return dataUrl;
    }
  }

  const thumbParts = new Set(['dawn:base', 'dawn:light', 'ember:base', 'ember:light', 'northern-lights:base', 'northern-lights:light']);
  async function populatePreset(layer, url, { preview = false, variant, isCurrent, firstPaint = false }) {
    layer.dataset.backgroundKind = A.preferences.backgroundKind(url);
    if (url === '__gpt5_animated__') {
      layer.classList.add('gpt5-active');
      prepareGradient(layer);
    } else if (url === '__pure_black__') {
      layer.classList.add('pure-black-active');
    } else if (url === '__space__') {
      layer.appendChild(makeSpaceBackground(preview));
      layer.classList.add('space-active');
    } else if (A.preferences.scenicBackgrounds[url]) {
      const name = A.preferences.scenicBackgrounds[url];
      const artwork = name === 'deep-ocean' ? A.deepOcean.artwork(variant) : name;
      const scene = document.createElement('div');
      scene.className = `scenic-bg scenic-${name}`;
      scene.dataset.artwork = artwork;
      const parts = name === 'deep-ocean' ? ['base']
        : name === 'northern-lights' ? ['base', 'light', 'landscape'] : ['base', 'light'];
      const sources = parts.map(part => {
        const suffix = preview && name === 'deep-ocean' ? 'preview'
          : preview && thumbParts.has(`${artwork}:${part}`) ? `${part}-thumb` : part;
        return { part, src: chrome.runtime.getURL(`assets/themes/${artwork}-${suffix}.webp`) };
      });
      const allDecoded = sources.every(({ src }) => decodedAssets.has(src));
      if (!allDecoded && !firstPaint) {
        await Promise.all(sources.map(async ({ src }) => {
          if (decodedAssets.has(src)) return;
          const image = new Image();
          image.src = src;
          await image.decode();
          cacheDecoded(src, image);
        }));
        if (!isCurrent()) return true;
      } else if (!allDecoded) {
        for (const { src } of sources) {
          if (decodedAssets.has(src)) continue;
          const image = new Image();
          image.src = src;
          image.decode?.().then(() => cacheDecoded(src, image)).catch(() => {});
        }
      }
      const layers = sources.map(({ part, src }) => {
        const paint = document.createElement('div');
        paint.className = `scenic-${part}`;
        if (!preview && part === 'light' && (name === 'dawn' || name === 'ember')) {
          const alphaUrl = alphaLightCache.get(src);
          if (alphaUrl) {
            paint.style.backgroundImage = `url("${alphaUrl}")`;
            paint.classList.add('scenic-light-alpha');
          } else {
            paint.style.backgroundImage = `url("${src}")`;
            upgradeScenicLightToAlpha(src, paint);
          }
        } else {
          paint.style.backgroundImage = `url("${src}")`;
        }
        return paint;
      });
      scene.append(...layers);
      if (preview && name === 'deep-ocean') {
        const previous = layer.querySelector('.scenic-bg');
        if (previous) { A.deepOcean.detach(previous); previous.remove(); }
      }
      layer.appendChild(scene);
      layer.classList.add('scenic-active');
      if (name === 'northern-lights') {
        if (preview) setTimeout(() => { if (scene.isConnected) A.northernLights?.attach(scene, preview); }, 180);
        else A.northernLights?.attach(scene, preview);
      }
      if (name === 'deep-ocean') {
        if (preview) setTimeout(() => { if (scene.isConnected) A.deepOcean.attach(scene, preview, variant); }, 180);
        else A.deepOcean.attach(scene, preview, variant);
      }
    } else return false;
    return true;
  }

  function createThemePreview(url) {
    const frame = document.createElement('aurora-background');
    frame.className = 'aurora-theme-preview';
    frame.setAttribute('aria-hidden', 'true');
    const layer = createLayer('preview', true);
    BackgroundManager.cleanLayer(layer);
    layer.classList.add('active');
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    frame.append(layer, overlay);
    let preparedVariant, revision = 0;
    frame.prepare = async () => {
      const variant = selectedVariant(url);
      if (variant === preparedVariant) return;
      preparedVariant = variant;
      const request = ++revision;
      if (!await populatePreset(layer, url, { preview: true, variant, isCurrent: () => request === revision })) {
        const image = layer.querySelector('img');
        image.style.display = 'block';
        // Only thumbnails request a smaller responsive source. Website sources stay untouched.
        image.sizes = '160px';
        if (!url) image.srcset = BackgroundManager.DEFAULT_SRCSET;
        image.src = url && url.endsWith('/assets/grok-4.webp')
          ? chrome.runtime.getURL('assets/themes/grok-horizon-thumb.webp')
          : (url || BackgroundManager.DEFAULT_SRC);
      }
    };
    frame.refresh = () => {
      if (revision && preparedVariant !== selectedVariant(url)) {
        frame.prepare().catch(error => console.error('Theme preview could not load', error));
      }
      prepareGradient(layer);
    };
    return frame;
  }

  // Pick readable glass and text colors from the selected image, independently
  // of the website or operating system appearance. Unreadable cross-origin media
  // falls back to the dark palette without changing the theme image itself.
  const proceduralTints = new Map([
    ['__space__', { light: false, tint: '#171c32' }],
    ['__pure_black__', { light: false, tint: '#000' }],
    ['__gpt5_animated__', { light: false, tint: '#b4a8dc' }],
  ]);
  // Precomputed 32x32 average palettes for all bundled theme images so enabling
  // Aurora never fetches a duplicate image or reads canvas pixels on the main thread.
  const builtinArtworkPalettes = new Map([
    ['dawn', { light: false, tint: 'rgb(186 131 152)' }],
    ['ember', { light: false, tint: 'rgb(13 8 9)' }],
    ['northern-lights', { light: false, tint: 'rgb(9 21 36)' }],
    ['deep-ocean', { light: false, tint: 'rgb(13 37 62)' }],
    ['deep-ocean-canopy', { light: false, tint: 'rgb(12 40 54)' }],
    ['deep-ocean-drift', { light: false, tint: 'rgb(6 32 48)' }],
  ]);
  const sampledPalettes = new Map();
  let contrastRevision = 0;
  function applyThemeContrast(layer, url, isCurrent) {
    const revision = ++contrastRevision;
    const root = document.documentElement;
    const setPalette = (light, tint) => {
      if (revision !== contrastRevision || !isEnabled() || !isCurrent()) return;
      A.utils.toggleClass(root, 'cgpt-light-mode', light);
      if (tint) A.utils.setStyle(root, '--aurora-wallpaper-tint', tint);
      else root.style.removeProperty('--aurora-wallpaper-tint');
      if (!A.site) {
        root.classList.toggle('theme-light', light);
        root.style.colorScheme = light ? 'light' : 'dark';
      }
      prepareGradient(layer);
      if (!A.site) document.dispatchEvent(new Event('aurora-background-palette'));
      A.embeddedGems?.sync?.();
      A.chatGPTDataWidgets?.sync();
      A.textFrost?.schedule?.();
      A.liquidGlass?.syncState?.();
    };
    const sample = (source, cacheKey) => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, 32, 32);
        const pixels = ctx.getImageData(0, 0, 32, 32).data;
        let red = 0, green = 0, blue = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          red += pixels[i];
          green += pixels[i + 1];
          blue += pixels[i + 2];
        }
        const count = pixels.length / 4;
        const light = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / count > 150;
        const tint = `rgb(${Math.round(red / count)} ${Math.round(green / count)} ${Math.round(blue / count)})`;
        if (cacheKey) sampledPalettes.set(cacheKey, { light, tint });
        setPalette(light, tint);
      } catch (_) { setPalette(false); }
    };
    const procedural = proceduralTints.get(url);
    if (procedural) {
      setPalette(procedural.light, procedural.tint);
      return;
    }
    const scene = layer.querySelector('.scenic-bg')?.dataset.artwork;
    if (scene && builtinArtworkPalettes.has(scene)) {
      const palette = builtinArtworkPalettes.get(scene);
      setPalette(palette.light, palette.tint);
      return;
    }
    if (url && url.endsWith('/assets/grok-4.webp')) {
      setPalette(false, 'rgb(84 75 94)');
      return;
    }
    const media = layer.querySelector('video[style*="block"], img[style*="block"]');
    const src = media?.currentSrc || media?.src || '';
    if (src && sampledPalettes.has(src)) {
      const palette = sampledPalettes.get(src);
      setPalette(palette.light, palette.tint);
      return;
    }
    if (scene || (media?.tagName === 'IMG' && /^https?:/.test(src))) {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => sample(image, src);
      image.onerror = () => setPalette(false);
      image.src = scene ? chrome.runtime.getURL(`assets/themes/${scene}-base.webp`) : src;
    } else if (media) sample(media, src);
    else setPalette(false);
  }

  // BACKGROUND MANAGER - State Machine for Reliable Background Switching
  // ========================================================================
  const BackgroundManager = {
    // State: 'idle' | 'loading'
    state: 'idle',
    activeLayerId: 'a',
    currentUrl: null,
    currentKey: null,
    loadingKey: null,
    abortController: null,
    generation: 0,
    LOAD_TIMEOUT_MS: 5000,

    // The original wallpaper loads from its provider rather than being redistributed.
    DEFAULT_SRCSET:
      [640, 1280, 1920].map(width => `https://persistent.oaistatic.com/burrito-nux/${width}.webp ${width}w`).join(', '),
    DEFAULT_SRC: 'https://persistent.oaistatic.com/burrito-nux/640.webp',
    VIDEO_EXTENSIONS: ['.mp4', '.webm', '.ogv'],

    getContainer() {
      return document.getElementById(ID);
    },

    getLayer(layerId) {
      const container = this.getContainer();
      return container?.querySelector(`.media-layer[data-layer-id="${layerId}"]`);
    },

    getActiveLayer() {
      return this.getLayer(this.activeLayerId);
    },

    getInactiveLayer() {
      const inactiveId = this.activeLayerId === 'a' ? 'b' : 'a';
      return this.getLayer(inactiveId);
    },

    // Completely clean a layer of all content and classes
    cleanLayer(layer) {
      if (!layer) return;
      layer.classList.remove('active', 'gpt5-active', 'pure-black-active', 'space-active', 'scenic-active');
      const scene = layer.querySelector('.scenic-bg');
      if (scene) { A.northernLights?.detach(scene); A.deepOcean?.detach(scene); scene.remove(); }
      const sky = layer.querySelector('.space-bg');
      if (sky) {
        spaceObservers.get(sky)?.disconnect();
        spaceObservers.delete(sky);
        sky.remove();
      }

      const img = layer.querySelector('img');
      const video = layer.querySelector('video');
      const source = layer.querySelector('source');

      if (img) {
        img.removeAttribute('src');
        img.removeAttribute('srcset');
        img.style.display = 'none';
      }
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.style.display = 'none';
      }
      if (source) {
        source.removeAttribute('srcset');
      }
    },

    abort() {
      if (this.abortController) {
        this.abortController.abort();
        this.abortController = null;
      }
    },

    isVideo(url) {
      if (!url) return false;
      const lower = url.toLowerCase();
      return this.VIDEO_EXTENSIONS.some((ext) => lower.includes(ext)) || lower.startsWith('data:video');
    },

    loadMedia(layer, url, srcset = '', forceVideo = false) {
      if (!layer) return Promise.resolve();
      const image = layer.querySelector('img');
      const video = layer.querySelector('video');
      const source = layer.querySelector('source');
      const isVideo = forceVideo || this.isVideo(url);
      layer.dataset.backgroundKind = isVideo ? 'motion' : A.preferences.backgroundKind(url);
      const media = isVideo ? video : image;
      const event = isVideo ? 'loadeddata' : 'load';
      const controller = new AbortController();
      this.abortController = controller;

      return new Promise((resolve, reject) => {
        let timeout;
        let settled = false;
        const finish = async (result) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          media.removeEventListener(event, finish);
          media.removeEventListener('error', finish);
          controller.signal.removeEventListener('abort', finish);
          if (controller.signal.aborted) { reject(new Error('Aborted')); return; }
          if (result?.type === 'error' || result === 'timeout') {
            if (this.abortController === controller) this.abortController = null;
            reject(new Error('Background media failed to load'));
            return;
          }
          try {
            // A load event does not guarantee that Gecko has a decoded frame.
            // Keep the current layer painted until the replacement is ready.
            if (!isVideo && !decodedAssets.has(url) && image.decode) await image.decode();
            if (controller.signal.aborted) throw new Error('Aborted');
            if (!isVideo && url) {
              const keep = new Image();
              keep.src = image.currentSrc || url;
              cacheDecoded(url, keep);
            }
          } catch (error) {
            if (this.abortController === controller) this.abortController = null;
            reject(error);
            return;
          }
          if (this.abortController === controller) this.abortController = null;
          if (!isVideo && image.naturalWidth && A.getSettings?.().autoContrast) A.contrast?.engine?.analyze?.(image);
          resolve();
        };
        media.addEventListener(event, finish, { once: true });
        media.addEventListener('error', finish, { once: true });
        controller.signal.addEventListener('abort', finish, { once: true });
        timeout = setTimeout(() => finish('timeout'), this.LOAD_TIMEOUT_MS);
        image.style.display = isVideo ? 'none' : 'block';
        video.style.display = isVideo ? 'block' : 'none';
        if (isVideo) {
          image.removeAttribute('src');
          image.removeAttribute('srcset');
          source.removeAttribute('srcset');
          video.src = url;
          video.load();
          if (!document.hidden) video.play().catch(() => {});
          if (video.readyState >= 2) finish();
        } else {
          video.pause();
          video.removeAttribute('src');
          // Set responsive candidates first so the fallback cannot start a
          // redundant request for the smallest image.
          if (srcset) { source.srcset = srcset; image.srcset = srcset; }
          else { source.removeAttribute('srcset'); image.removeAttribute('srcset'); }
          image.src = url;
          if ((image.complete && image.naturalWidth) || decodedAssets.has(url)) finish();
        }
      });
    },

    loadDefault(layer) {
      return this.loadMedia(layer, this.DEFAULT_SRC, this.DEFAULT_SRCSET);
    },

    commitLayer(toLayer, fromLayer, url) {
      const container = this.getContainer();
      container.classList.toggle('pure-black-mode', url === '__pure_black__');
      container.classList.toggle('space-mode', url === '__space__');
      container.classList.toggle('scenic-mode', !!A.preferences.scenicBackgrounds[url]);
      toLayer.classList.add('active');
      fromLayer.classList.remove('active');
      applyThemeContrast(toLayer, url, () => toLayer.isConnected && toLayer.classList.contains('active'));
    },

    async switchTo(url, force = false) {
      url = A.preferences.normalizeBackground(url || '');
      const variant = selectedVariant(url);
      const key = variant ? `${url}/${variant}` : url;
      if (this.state === 'loading') {
        if (key === this.loadingKey && !force) return;
        this.generation += 1;
        this.abort();
        this.state = 'idle';
        this.loadingKey = null;
      }

      if (key === this.currentKey && !force) return;

      const container = this.getContainer();
      if (!container) return;

      const activeLayer = this.getActiveLayer();
      const firstPaint = this.currentUrl === null;
      const inactiveLayer = this.getInactiveLayer();
      if (!activeLayer || !inactiveLayer) return;
      const generation = this.generation;

      try {
        this.state = 'loading';
        this.loadingKey = key;
        this.cleanLayer(inactiveLayer);

        if (await populatePreset(inactiveLayer, url, { variant, firstPaint, isCurrent: () => generation === this.generation })) {
          if (generation !== this.generation) return;
        } else if (url === '__local__') {
          if (chrome?.runtime?.id && chrome?.storage?.local) {
            const localKey = A.getSettings().customBgDataKey || LOCAL_BG_KEY;
            let localData = !force && cachedLocalBg?.key === localKey ? cachedLocalBg.url : null;
            if (!localData) {
              const raw = await (A.startup?.takeLocalBackground?.() || new Promise((resolve) => {
                chrome.storage.local.get(localKey, (res) => {
                  if (chrome.runtime.lastError || !res || !res[localKey]) resolve(null);
                  else resolve(res[localKey]);
                });
              }));
              if (raw) {
                if (cachedLocalBg?.blobUrl) URL.revokeObjectURL(cachedLocalBg.blobUrl);
                const objectUrl = dataUrlToBlobUrl(raw);
                const isBlob = objectUrl !== raw;
                cachedLocalBg = { key: localKey, url: objectUrl, blobUrl: isBlob ? objectUrl : null, isVideo: this.isVideo(raw) };
                localData = objectUrl;
              }
            }

            if (generation !== this.generation) return;
            if (localData) await this.loadMedia(inactiveLayer, localData, '', cachedLocalBg?.isVideo);
            else await this.loadDefault(inactiveLayer);
          } else {
            await this.loadDefault(inactiveLayer);
          }
        } else if (url) {
          await this.loadMedia(inactiveLayer, url);
        } else {
          await this.loadDefault(inactiveLayer);
        }

        if (generation !== this.generation) return;
        // The source is ready. Commit paint and state in this same task.
        this.commitLayer(inactiveLayer, activeLayer, url);

        this.cleanLayer(activeLayer);

        this.activeLayerId = inactiveLayer.dataset.layerId;
        this.currentUrl = url;
        this.currentKey = key;
        this.loadingKey = null;
        this.state = 'idle';
        if (!A.site) document.dispatchEvent(new Event('aurora-background-ready'));

      } catch (err) {
        if (generation !== this.generation) return;
        this.cleanLayer(inactiveLayer);
        this.loadingKey = null;
        this.state = 'idle';
        if (err.message !== 'Aborted') console.error('Aurora BG switch error:', err);
        if (firstPaint && url) this.switchTo('');
      }
    },

    update(force = false) {
      const s = A.getSettings?.() || {};
      this.switchTo(s.customBgUrl, force && s.customBgUrl === '__local__');
    },
  };

  function updateBackgroundImage(force = false) {
    if (!isEnabled()) return;
    BackgroundManager.update(force);
  }

  function applyCustomStyles(preview) {
    if (!isEnabled()) return;
    const bgNode = document.getElementById(ID);
    if (!bgNode) return;

    const s = { ...A.getSettings?.(), ...preview };
    const blurPx = `${A.preferences.blurRadius(s.backgroundBlur)}px`;
    const motionBlur = A.preferences.blurRadius(s.motionBackgroundBlur, 0);

    A.utils.setStyle(bgNode, '--cgpt-bg-blur-radius', blurPx);
    A.utils.setStyle(bgNode, '--cgpt-motion-filter', motionBlur ? `blur(${motionBlur}px)` : 'none');
    A.utils.setStyle(bgNode, '--cgpt-object-fit', s.backgroundScaling === 'contain' ? 'contain' : 'cover');
    prepareGradient(bgNode.querySelector('.media-layer.active'));
  }

  function showBg() {
    if (!isEnabled() || !document.documentElement) return;
    let node = document.getElementById(ID);
    if (!node) {
      const s = A.getSettings?.() || {};
      const expectedUrl = A.preferences.normalizeBackground(s.customBgUrl || '');
      const expectedVariant = selectedVariant(expectedUrl);
      const expectedKey = expectedVariant ? `${expectedUrl}/${expectedVariant}` : expectedUrl;
      if (detachedBg && detachedBg.key === expectedKey) {
        const restored = detachedBg;
        detachedBg = null;
        node = restored.node;
        attachBackground(node);
        window.addEventListener('resize', onGradientResize, { passive: true });
        BackgroundManager.currentUrl = restored.url;
        BackgroundManager.currentKey = restored.key;
        BackgroundManager.activeLayerId = restored.activeLayerId;
        BackgroundManager.state = 'idle';
        applyCustomStyles();
        const activeLayer = BackgroundManager.getActiveLayer();
        if (activeLayer) applyThemeContrast(activeLayer, restored.url, () => activeLayer.isConnected && activeLayer.classList.contains('active'));
        return;
      }
      detachedBg = null;
      A.background.reset?.();
      node = makeBgNode();
      attachBackground(node);
      window.addEventListener('resize', onGradientResize, { passive: true });
      applyCustomStyles();
      updateBackgroundImage();
      A.startupTimings.mounted ??= performance.now();
      A.startupTimings.mountedBeforeBody ??= !document.body;
    } else {
      node.classList.add('bg-visible');
    }
  }

  function detachBg() {
    const bgNode = document.getElementById(ID);
    const url = BackgroundManager.currentUrl;
    const isIframeTheme = url === '__northern_lights__' || url === '__deep_ocean__';
    if (bgNode && !isIframeTheme && BackgroundManager.state === 'idle' && BackgroundManager.currentKey !== null) {
      window.removeEventListener('resize', onGradientResize);
      clearTimeout(gradientResize); gradientResize = 0;
      bodyObserver?.disconnect();
      bodyObserver = null;
      bgNode.remove();
      detachedBg = {
        node: bgNode,
        url,
        key: BackgroundManager.currentKey,
        activeLayerId: BackgroundManager.activeLayerId,
      };
      return;
    }
    detachedBg = null;
    bgNode?.remove();
    A.background.reset?.();
  }

  A.background = A.background || {};
  A.background.create = makeBgNode;
  A.background.createThemePreview = createThemePreview;
  A.background.manager = BackgroundManager;
  A.background.gradientFrame = gradientFrame;
  A.background.gradientTexture = gradientTexture;
  A.background.show = A.background.show || showBg;
  A.background.detach = detachBg;
  A.background.applyStyles = A.background.applyStyles || applyCustomStyles;
  A.background.update = A.background.update || updateBackgroundImage;

  A.background.reset =
    A.background.reset ||
    (() => {
      detachedBg = null;
      bodyObserver?.disconnect();
      bodyObserver = null;
      window.removeEventListener('resize', onGradientResize);
      clearTimeout(gradientResize); gradientResize = 0;
      gradientBlobs = new WeakMap();
      document.documentElement.style.removeProperty('--aurora-wallpaper-tint');
      for (const observer of spaceObservers.values()) observer.disconnect();
      spaceObservers.clear();
      A.northernLights?.reset();
      A.deepOcean?.reset();
      BackgroundManager.generation += 1;
      try {
        BackgroundManager.abort();
      } catch (e) {
        // ignore
      }
      BackgroundManager.currentUrl = null;
      BackgroundManager.currentKey = null;
      BackgroundManager.loadingKey = null;
      BackgroundManager.activeLayerId = 'a';
      BackgroundManager.state = 'idle';
    });
})();
