(() => {
  'use strict';
  const ocean = {id: 'deep-ocean', name: 'Deep Ocean'};
  const themes = [
    {id: 'northern-lights', name: 'Northern Lights', scene: northern},
    {id: 'dawn', name: 'Dawn', scene: dawn},
    ocean,
    {id: 'ember', name: 'Ember', scene: ember}
  ];
  const versions = Ocean.versions;
  const $ = id => document.getElementById(id);
  const art = $('art'), grain = $('grain'), preview = $('preview');
  const motion = $('motion'), expand = $('expandView'), nav = $('themes');
  const blur = $('blur'), radius = $('radius'), back = $('back');
  const reference = $('reference'), original = $('original');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = new Map(), times = new Map();
  // Reuse the precomputed water for visited versions at the current size.
  // They share the same display canvas. Only the selected one advances.
  const oceanScenes = new Map();
  let playing = !reduce.matches, solo = false, chat = false;
  let deck, selection, painting, theme, variant = versions[0];
  let draw, comparison, fading, last = 0, raf = 0, thumbFrame = 0, timer = 0;

  function buttonFor(item, list) {
    if (controls.has(item)) return controls.get(item);
    const button = document.createElement('button');
    button.type = 'button';
    const title = item === ocean ? 'Explore Deep Ocean versions' : item.name;
    button.title = title;
    button.setAttribute('aria-label', title);
    if (list === versions) {
      const key = String(versions.indexOf(item) + 1);
      button.setAttribute('aria-keyshortcuts', key);
      button.title = title + ' (' + key + ')';
    }
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = 296;
    canvas.height = 180;
    button.append(canvas, item.name);
    button.addEventListener('click', () => {
      if (item === ocean) {
        choose(versions, variant);
        controls.get(variant).focus({preventScroll: true});
      } else {
        choose(list, item);
      }
    });
    controls.set(item, button);
    return button;
  }

  // Draw only the visible strip, once per thumbnail. An old strip stops
  // scheduling work as soon as the user leaves it.
  function thumbnails(index = 0) {
    const item = deck[index];
    const artwork = item === ocean ? variant : item;
    const canvas = controls.get(item).firstElementChild;
    if (canvas.dataset.scene !== artwork.id) {
      artwork.scene(Studio.frame(canvas))(0);
      canvas.dataset.scene = artwork.id;
    }
    if (index + 1 < deck.length) {
      thumbFrame = requestAnimationFrame(() => thumbnails(index + 1));
    }
  }
  function mount(list) {
    deck = list;
    const detail = list === versions;
    back.hidden = !detail;
    $('collection').textContent = detail ? ocean.name : 'Aurora';
    document.body.classList.toggle('ocean', detail);
    nav.setAttribute('aria-label', detail ? 'Deep Ocean versions' : 'Scenic themes');
    nav.replaceChildren(...list.map(item => buttonFor(item, list)));
    cancelAnimationFrame(thumbFrame);
    thumbFrame = requestAnimationFrame(() => thumbnails());
  }

  // A stationary dither costs nothing on subsequent frames.
  function paper() {
    grain.width = art.width;
    grain.height = art.height;
    const c = grain.getContext('2d');
    c.fillStyle = Studio.paper(c);
    c.fillRect(0, 0, grain.width, grain.height);
  }

  // One timeline per painting and one active animation loop. Opening the
  // original freezes the proposal exactly where the viewer left it.
  function animate(now) {
    const delta = now - last;
    if (delta >= 1000 / 15 - 1) {
      const key = comparison ? ocean : painting;
      const t = (times.get(key) || 0) + Math.min(delta, 155) / 1000;
      times.set(key, t);
      last = now;
      if (comparison) comparison.draw(t);
      else draw(t);
    }
    raf = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(raf);
    const animated = reference.hidden ? !!draw : !!comparison;
    last = performance.now();
    if (playing && animated && !document.hidden) raf = requestAnimationFrame(animate);
    const label = !animated ? 'Still image' : playing ? 'Pause motion' : 'Play motion';
    motion.disabled = !animated;
    motion.setAttribute('aria-label', label);
    motion.title = animated ? label + ' (Space)' : label;
    motion.querySelector('use').setAttribute('href', animated && playing ? '#pause' : '#play');
  }
  function releaseComparison() {
    comparison?.dispose();
    comparison = null;
  }
  function showOriginal(on) {
    reference.hidden = !on;
    original.textContent = on ? 'Show proposal' : 'Show original';
    original.title = original.textContent + ' (O)';
    releaseComparison();
    if (on && theme === ocean) {
      comparison = Ocean.original(reference, art.width, art.height);
      comparison?.draw(times.get(ocean) || 0);
    }
    sync();
  }
  function compare() {
    stopFade();
    showOriginal(reference.hidden);
  }
  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const scale = Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(2250000 / (w * h)));
    const width = Math.max(1, Math.round(w * scale));
    const height = Math.max(1, Math.round(h * scale));
    if (width !== art.width || height !== art.height || !grain.dataset.ready) {
      art.width = width;
      art.height = height;
      paper();
      grain.dataset.ready = 'true';
      oceanScenes.clear();
      draw = null;
      if (!reference.hidden) showOriginal(true);
    }
    if (!draw) {
      if (theme !== ocean) oceanScenes.clear();
      draw = oceanScenes.get(painting) || painting.scene(Studio.frame(art));
      if (theme === ocean) oceanScenes.set(painting, draw);
      draw(times.get(painting) || 0);
      sync();
    }
  }

  // Only an outgoing still is retained during the short dissolve.
  function stopFade() {
    if (!fading) return;
    fading.getAnimations().forEach(animation => animation.cancel());
    fading.remove();
    fading = null;
  }
  function snapshot() {
    stopFade();
    if (!draw || !reference.hidden || reduce.matches || document.hidden) return;
    const c = Studio.surface(art.width, art.height);
    c.drawImage(art, 0, 0);
    fading = c.canvas;
    fading.className = 'dissolve';
    art.after(fading);
    const fade = fading.animate([{opacity: 1}, {opacity: 0}], {
      duration: 440, easing: 'cubic-bezier(.25,.4,.25,1)', fill: 'forwards'
    });
    fade.onfinish = () => {
      if (fading === c.canvas) stopFade();
    };
  }

  function choose(list, item, {fromHash = false, instant = false} = {}) {
    if (instant) stopFade();
    if (list === deck && item === selection) {
      if (!fromHash && !reference.hidden) compare();
      return;
    }
    const detail = list === versions;
    if (detail) variant = item;
    const next = item === ocean ? variant : item;
    if (!instant && next !== painting) snapshot();
    if (!reference.hidden) showOriginal(false);

    selection = item;
    theme = detail ? ocean : item;
    if (list !== deck) mount(list);
    for (const entry of list) {
      controls.get(entry).setAttribute('aria-pressed', String(entry === item));
    }
    if (!fromHash) {
      location.hash = detail ? ocean.id + '/' + item.id : item === ocean ? 'themes' : item.id;
    }
    document.body.dataset.theme = theme.id;
    document.title = (detail ? item.name + ' · ' : '') + theme.name + ' · Aurora';
    const layers = theme.id === 'northern-lights' ? ['landscape', 'light', 'base'] : ['preview'];
    reference.style.backgroundImage = theme === ocean ? 'url("ocean/original.webp")' : layers.map(part =>
      'url("../../assets/themes/' + theme.id + '-' + part + '.webp")').join(',');
    if (next !== painting) {
      painting = next;
      draw = null;
      resize();
    }
  }
  function fromAddress() {
    const [id, slug] = (location.hash.slice(1) || ocean.id).split('/');
    if (id === ocean.id) {
      choose(versions, versions.find(item => item.id === slug) || versions[0], {fromHash: true});
    } else {
      choose(themes, id === 'themes' ? ocean : themes.find(item => item.id === id) || themes[0], {fromHash: true});
    }
  }
  function selectIndex(index, instant = false) {
    const focused = nav.contains(document.activeElement);
    choose(deck, deck[index], {instant});
    if (focused) controls.get(selection).focus({preventScroll: true});
  }
  function step(direction) {
    selectIndex((deck.indexOf(selection) + direction + deck.length) % deck.length);
  }
  function allThemes() {
    choose(themes, ocean);
    controls.get(ocean).focus({preventScroll: true});
  }

  function setChat(on) {
    chat = on;
    $('conversation').hidden = !chat;
    preview.setAttribute('aria-pressed', String(chat));
    preview.querySelector('use').setAttribute('href', chat ? '#close' : '#message');
  }
  function wake() {
    clearTimeout(timer);
    document.body.classList.remove('idle');
    if (solo) timer = setTimeout(() => document.body.classList.add('idle'), 1900);
  }
  function setSolo(on) {
    solo = on;
    document.body.classList.toggle('solo', solo);
    expand.querySelector('use').setAttribute('href', solo ? '#contract' : '#expand');
    const label = solo ? 'Return to gallery' : 'View wallpaper alone';
    expand.setAttribute('aria-label', label);
    expand.title = label + ' (F)';
    wake();
  }
  function playPause() {
    if (motion.disabled) return;
    playing = !playing;
    sync();
  }
  back.addEventListener('click', allThemes);
  original.addEventListener('click', compare);
  blur.addEventListener('input', () => {
    radius.value = blur.value + ' px';
    blur.setAttribute('aria-valuetext', radius.value);
    $('kernel').setAttribute('stdDeviation', blur.value);
    $('wallpaper').style.filter = blur.valueAsNumber ? 'url(#soften)' : 'none';
  });
  preview.addEventListener('click', () => setChat(!chat));
  motion.addEventListener('click', playPause);
  expand.addEventListener('click', () => setSolo(!solo));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) oceanScenes.clear();
    sync();
  });
  reduce.addEventListener('change', () => { playing = !reduce.matches; sync(); });
  window.addEventListener('hashchange', fromAddress);
  let resizing;
  window.addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(resize, 160);
  });
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (solo && e.key === 'Tab') wake();
    switch (e.key.toLowerCase()) {
      // Cut directly between the three at the same blur and chat position.
      case '1':
      case '2':
      case '3':
        if (deck !== versions) return;
        if (!e.repeat) selectIndex(Number(e.key) - 1, true);
        break;
      case 'arrowleft':
      case 'arrowright':
        if (e.target === blur && !solo) return;
        step(e.key === 'ArrowLeft' ? -1 : 1);
        break;
      case ' ':
        if (e.target.closest('button') && (!solo || e.target === expand)) return;
        if (!e.repeat) playPause();
        break;
      case 'o': if (!e.repeat) compare(); break;
      case 'c':
        if (!e.repeat) { setSolo(false); setChat(!chat); }
        break;
      case 'f': if (!e.repeat) setSolo(!solo); break;
      case 'escape':
        if (solo) setSolo(false);
        else if (!reference.hidden) compare();
        else if (chat) setChat(false);
        else if (deck === versions) allThemes();
        break;
      default: return;
    }
    e.preventDefault();
  });
  window.addEventListener('pointermove', () => { if (solo) wake(); });
  let origin;
  window.addEventListener('pointerdown', e => {
    origin = e.target.closest('button,label,article') ? null : [e.clientX, e.clientY];
  });
  window.addEventListener('pointerup', e => {
    if (!origin) return;
    const dx = e.clientX - origin[0], dy = e.clientY - origin[1];
    origin = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1);
    else if (solo) setSolo(false);
  });
  window.addEventListener('pointercancel', () => { origin = null; });
  setChat(true);
  fromAddress();
})();
