// ChatGPT renders interactive and data widgets in sandbox documents.
// Share material settings only, scoped to active Aurora glass surfaces.
(() => {
  'use strict';

  const CHATGPT = 'https://chatgpt.com';
  const READY = 'AURORA_DATA_WIDGET_READY';
  const MATERIAL = 'AURORA_DATA_WIDGET_MATERIAL';
  const TOKENS = {
    '--aurora-glass-fill': 'background-color',
    '--aurora-glass-border': 'border-top-color',
    '--aurora-glass-shadow': 'box-shadow',
    '--aurora-glass-backdrop': 'backdrop-filter',
  };
  const tokenNames = Object.keys(TOKENS);

  function isSandbox(url) {
    return url.protocol === 'https:' && !url.port &&
      /(?:^|\.)web-sandbox\.oaiusercontent\.com$/.test(url.hostname);
  }

  if (location.origin === CHATGPT) {
    const A = window.AuroraExt;
    const knownFrames = new Map();
    const scope = 'main, [data-app-shell-focus-area="main"], dialog, [role="dialog"]';
    const dataPanel = '[role="tabpanel"], [data-app-shell-inline-page-header], [class~="@container/app-shell-detail-panel"], [data-side-pane-shell-rail], aside, dialog, [role="dialog"]';

    function send(frame) {
      let src;
      try {
        src = new URL(frame.src, location.href);
      } catch {
        knownFrames.delete(frame);
        return;
      }
      if (!isSandbox(src)) {
        knownFrames.delete(frame);
        return;
      }
      const root = document.documentElement;
      // Record details can be portalled outside the main focus area. Only pass
      // material settings to the same validated widget origin as the overview.
      const readable = root.hasAttribute('data-aurora-health') && !!frame.closest(dataPanel);
      const enabled = root.classList.contains('cgpt-ambient-on') && (readable || !!frame.closest(scope));
      if (!enabled && !knownFrames.has(frame)) return;
      const style = enabled ? getComputedStyle(root) : null;
      const tokens = style && Object.fromEntries(tokenNames.map(name => [name, style.getPropertyValue(name).trim()]));
      if (tokens && readable) {
        const base = style.getPropertyValue('--theme-bg-color').trim();
        tokens['--aurora-glass-fill'] = `color-mix(in srgb, ${base} 52%, ${tokens['--aurora-glass-fill']})`;
      }
      const key = JSON.stringify([tokens, readable]);
      if (knownFrames.get(frame) !== key) frame.contentWindow?.postMessage({ type: MATERIAL, tokens, readable }, src.origin);
      if (enabled) knownFrames.set(frame, key);
      else knownFrames.delete(frame);
    }

    function sync() {
      for (const frame of knownFrames.keys()) if (!frame.isConnected) knownFrames.delete(frame);
      if (document.documentElement.classList.contains('cgpt-ambient-on')) {
        document.querySelectorAll('iframe[src]').forEach(send);
      } else {
        knownFrames.forEach((_, frame) => send(frame));
      }
    }

    A.chatGPTDataWidgets = { sync };
    document.addEventListener('load', event => {
      if (event.target?.tagName !== 'IFRAME') return;
      knownFrames.delete(event.target);
      send(event.target);
    }, true);
    window.addEventListener('message', event => {
      if (event.data?.type !== READY) return;
      for (const frame of document.querySelectorAll('iframe[src]')) {
        let origin;
        try {
          origin = new URL(frame.src, location.href).origin;
        } catch {
          continue;
        }
        if (frame.contentWindow !== event.source || origin !== event.origin) continue;
        knownFrames.delete(frame);
        send(frame);
        break;
      }
    });
    return;
  }

  if (window.parent === window || !isSandbox(new URL(location.href))) return;

  const PAINT = 'data-aurora-widget-paint';
  const GLASS = `[${PAINT}="glass"]`;
  const CAST = '--aurora-cast-glass';
  const paintTokens = [...tokenNames, CAST];
  const PREVIEW = 'iframe';
  const SURFACES = 'div, main, section, article, table, ul, li';
  const PANEL_SURFACES = SURFACES + ', aside, header, footer, figure, ol, dl, fieldset, button';
  const DATA_MARKS = 'svg, canvas, [role="meter"], [role="progressbar"], [role="slider"], [data-chart], [data-range], [aria-valuenow]';
  const NATIVE_CONTROLS = 'button, a, [role="img"], [role="switch"], [role="tablist"], [role="tab"], [role="option"], [aria-checked], [aria-pressed], [aria-selected], [contenteditable], [hidden], [aria-hidden="true"]';
  const CANVAS_CSS = ':root, body { background-color: transparent !important; }';
  const PREVIEW_CSS = `${CANVAS_CSS}
    [${PAINT}="canvas"] { background-color: transparent !important; }
    ${GLASS} {
      background-color: var(--aurora-glass-fill) !important;
      box-shadow: inset 0 0 0 1px var(--aurora-glass-border), var(--aurora-cast-glass) !important;
    }
    ${GLASS}:not(:where(${GLASS} *)) {
      backdrop-filter: var(--aurora-glass-backdrop) !important;
    }`;

  let tokens = null;
  let readable = false;
  let canvasSheet = null;
  let pending = 0;
  const previews = new Map();

  function addSheet(doc, css) {
    const sheet = new doc.defaultView.CSSStyleSheet();
    sheet.replaceSync(css);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    return sheet;
  }

  function removeSheet(doc, sheet) {
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(item => item !== sheet);
  }

  function detach(key, state) {
    state.observer.disconnect();
    state.shadows.stop();
    removeSheet(state.doc, state.sheet);
    for (const node of state.marked) node.removeAttribute(PAINT);
    for (const name of paintTokens) state.root?.style.removeProperty(name);
    previews.delete(key);
  }

  function solid(color) {
    if (color === 'transparent') return false;
    const alpha = color.includes('/') ? color.split('/').pop().slice(0, -1).trim() :
      color.startsWith('rgba(') ? color.slice(5, -1).split(',').pop().trim() : '1';
    return parseFloat(alpha) >= (alpha.endsWith('%') ? 50 : 0.5);
  }

  function paint(state) {
    const { doc, sheet } = state;
    const root = doc.documentElement;
    if (!root || !doc.body) return;
    if (root !== state.root) {
      for (const name of paintTokens) state.root?.style.removeProperty(name);
      state.root = root;
    }
    const marker = getComputedStyle(document.documentElement).getPropertyValue(CAST).trim();
    if (root.style.getPropertyValue(CAST) !== marker) root.style.setProperty(CAST, marker);
    for (const name of tokenNames) {
      if (root.style.getPropertyValue(name) !== tokens[name]) root.style.setProperty(name, tokens[name]);
    }

    const next = new Map();
    // Only unbroken app wrappers can own the full preview canvas. Rounded or
    // bordered owners retain their own translucent fill, including nested cards.
    const shells = new Set();
    for (let node = doc.body; node;) {
      const children = [...node.children].filter(child => !child.matches('script, style, link, template, [hidden]'));
      node = children.length === 1 && children[0].matches(SURFACES) ? children[0] : null;
      if (!node) break;
      shells.add(node);
    }
    sheet.disabled = true;
    try {
      for (const node of doc.body.querySelectorAll(readable ? PANEL_SURFACES : SURFACES)) {
        if (!node.firstElementChild) continue;
        const control = node.closest(NATIVE_CONTROLS);
        if (control && !(readable && node === control && node.matches('button:not([aria-pressed], [aria-checked], [role], [hidden])'))) continue;
        if (readable && node.closest(DATA_MARKS)) continue;
        const style = doc.defaultView.getComputedStyle(node);
        if (style.display === 'none' || style.display === 'contents' || style.backgroundImage !== 'none') continue;
        if (readable) {
          // Range tracks, sparkline points and swatches can also be rounded
          // divs. Only replace neutral panel-sized backplates, never their ink.
          if (node.offsetWidth < 144 || node.offsetHeight < 40) continue;
          const rgb = style.backgroundColor.match(/^rgba?\((\d+), (\d+), (\d+)/);
          if (rgb && Math.max(...rgb.slice(1)) - Math.min(...rgb.slice(1)) > 32) continue;
        }
        if (!solid(style.backgroundColor)) continue;
        const rounded = ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].some(corner =>
          parseFloat(style[`border${corner}Radius`]) > 0);
        const bordered = ['Top', 'Right', 'Bottom', 'Left'].every(side => parseFloat(style[`border${side}Width`]) > 0);
        if (rounded || bordered) next.set(node, 'glass');
        else if (shells.has(node) || node.parentElement === doc.body || shells.has(node.parentElement) ||
            (readable && node.offsetWidth >= doc.documentElement.clientWidth * 0.9)) next.set(node, 'canvas');
      }
    } finally {
      sheet.disabled = false;
    }
    for (const node of state.marked) if (!next.has(node)) node.removeAttribute(PAINT);
    for (const [node, value] of next) if (node.getAttribute(PAINT) !== value) node.setAttribute(PAINT, value);
    state.marked = new Set(next.keys());
  }

  function ensurePainted(key, doc) {
    if (!doc?.defaultView || !doc.body) return;
    let state = previews.get(key);
    if (!state) {
      const shadows = window.AuroraExt.createGlassShadows({ document: doc, selectors: { element: GLASS }, scrollContentShadows: true });
      state = { doc, sheet: addSheet(doc, PREVIEW_CSS), observer: new MutationObserver(schedule),
        marked: new Set(), shadows };
      state.observer.observe(doc, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'aria-checked', 'aria-pressed', 'aria-selected'] });
      previews.set(key, state);
      shadows.start();
    }
    paint(state);
  }

  function updatePreviews() {
    pending = 0;
    if (!tokens) return;
    const nestedFrames = [];
    for (const frame of document.querySelectorAll(PREVIEW)) {
      try {
        if (frame.contentDocument?.defaultView && frame.contentDocument.body) nestedFrames.push(frame);
      } catch {}
    }
    for (const [key, state] of previews) {
      if (key === document) {
        if (nestedFrames.length) detach(key, state);
      } else if (!key.isConnected || key.contentDocument !== state.doc) {
        detach(key, state);
      }
    }
    if (nestedFrames.length) {
      for (const frame of nestedFrames) ensurePainted(frame, frame.contentDocument);
    } else {
      ensurePainted(document, document);
    }
  }

  function schedule() {
    if (tokens && !pending) pending = requestAnimationFrame(updatePreviews);
  }

  const observer = new MutationObserver(schedule);
  window.addEventListener('message', event => {
    if (event.origin !== CHATGPT || event.source !== window.parent || event.data?.type !== MATERIAL) return;
    const incoming = event.data.tokens;
    if (incoming && !tokenNames.every(name => typeof incoming[name] === 'string' &&
        incoming[name].length <= 1000 && CSS.supports(TOKENS[name], incoming[name]))) return;
    tokens = incoming;
    readable = event.data.readable === true;
    if (tokens) {
      canvasSheet ??= addSheet(document, CANVAS_CSS);
      observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-preview-ready'] });
      document.addEventListener('load', schedule, true);
      schedule();
    } else if (canvasSheet) {
      observer.disconnect();
      document.removeEventListener('load', schedule, true);
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      for (const [frame, state] of previews) detach(frame, state);
      removeSheet(document, canvasSheet);
      canvasSheet = null;
    }
  });
  window.parent.postMessage({ type: READY }, CHATGPT);
})();
