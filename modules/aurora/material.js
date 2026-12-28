// Native paint ownership shared by all adapters. Reads finish before glass writes.
(() => {
  'use strict';
  const A = window.AuroraExt;
  const attributes = ['data-aurora-glass', 'data-aurora-surface', 'data-aurora-code-block',
    'data-aurora-surface-edge', 'data-aurora-nested', 'data-aurora-image-toolbar', 'data-aurora-image-top-control', 'data-aurora-work-context',
    'data-aurora-library-header', 'data-aurora-editor', 'data-aurora-discovered-surface', 'data-aurora-data-surface'];
  const shells = '[role="menu"], [role="listbox"], [role="dialog"], [role="tooltip"], button, [role="button"]';
  // State is communicated by native paint, including thumbs and selected fills.
  // Keep control subtrees outside generic ownership. Explicit Chat/Work
  // material in app-skin.css paints only its existing native selection layer.
  const nativeControls = [
    '[role="switch"]', '[role="checkbox"]', '[role="radio"]',
    '[role="menuitemcheckbox"]', '[role="menuitemradio"]',
    '[role="tab"]', '[role="option"]', '[role="tablist"]', '[role="radiogroup"]',
    '[aria-checked]', '[aria-pressed]', '[aria-selected]', '[aria-current]',
    'input:is([type="checkbox" i], [type="radio" i], [type="range" i])',
    '[data-state="checked"]', '[data-state="unchecked"]',
    '[data-state="on"]', '[data-state="off"]',
    '[data-state="active"]:not([role="tabpanel"])', '[data-state="inactive"]:not([role="tabpanel"])',
    '[data-model-picker-power-slider]',
    '[data-aurora-native-control]',
  ].join(',');
  const isChatGPT = A.site?.id === 'chatgpt';
  const preservesNativePaint = node => {
    if (!isChatGPT || !node?.closest) return false;
    if (node.closest(A.ownedUI)) return false;
    if (node.closest(nativeControls)) return true;
    const group = node.closest('[role="group"]');
    if (group && group.querySelector(':scope > .bg-background-mode-toggle-track')) {
      A.utils.setAttribute(group, 'data-aurora-native-control', 'true');
      return true;
    }
    return false;
  };
  // Chat and Space titles stay clear even when mounted for editing.
  const clearTitles = [A.site.selectors?.conversationTitle, A.site.selectors?.pageTitle].filter(Boolean).join(',');
  // DIL uses empty painted boxes as data marks, including chart bars and
  // legend swatches. Their native fill is the content of the element.
  const excludesOwnedPaint = node => preservesNativePaint(node) ||
    (isChatGPT && node?.getAttribute?.('data-d-component') === 'box' && !node.firstChild) ||
    (clearTitles && node?.matches?.(clearTitles));
  let paint = new WeakMap();
  let pass = 0;
  let environment = '';
  const editorScopes = new Map();
  let editorSequence = 0;
  const taggedNodes = new Set();
  let tagSnapshot = null;

  function invalidate() {
    paint = new WeakMap();
    tagSnapshot = null;
  }

  function beginPass() {
    const next = `${innerWidth}|${innerHeight}|${document.documentElement.classList.contains('cgpt-light-mode')}`;
    if (next !== environment) { environment = next; invalidate(); }
    pass++;
  }

  function usable(node) {
    return node?.nodeType === 1 && !node.hidden && node.getAttribute('aria-hidden') !== 'true' &&
      !node.classList.contains('sr-only') && !excludesOwnedPaint(node);
  }

  function cachedPaint(node) {
    const cached = paint.get(node);
    const valid = cached && cached.className === node.getAttribute('class') &&
      cached.style === node.getAttribute('style') && cached.role === node.getAttribute('role');
    return valid ? cached : null;
  }

  function colorAlpha(color) {
    if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return 0;
    const slash = color.lastIndexOf('/');
    if (slash !== -1) {
      const a = color.slice(slash + 1, color.indexOf(')', slash)).trim();
      return parseFloat(a) / (a.endsWith('%') ? 100 : 1);
    }
    if (color.startsWith('rgba(')) {
      const comma = color.lastIndexOf(',');
      return parseFloat(color.slice(comma + 1));
    }
    return 1;
  }

  const FAST_OPAQUE_BG = new Set([
    'bg-surface', 'bg-surface-secondary', 'bg-surface-tertiary', 'bg-surface-primary',
    'bg-surface-elevated', 'bg-surface-elevated-secondary',
    'bg-token-main-surface-primary', 'bg-token-main-surface-secondary', 'bg-token-main-surface-tertiary',
    'bg-token-sidebar-surface-primary', 'bg-token-sidebar-surface-secondary',
    'bg-token-bg-primary', 'bg-token-bg-secondary', 'bg-token-bg-tertiary', 'bg-token-bg-tooltip',
    'bg-token-message-surface', 'bg-composer-primary', 'bg-primary-solid', 'bg-black',
    'btn-primary', 'btn-secondary', 'popover', 'composer-surface-primary',
  ]);

  function fastMeasure(node) {
    if (node.getAttribute('style')) return null;
    const cl = node.classList;
    if (!cl || !cl.length) return null;
    let hasBg = false;
    let hasEdge = false;
    for (let i = 0; i < cl.length; i++) {
      const c = cl[i];
      if (c === 'hidden' || c === 'contents' || c === 'bg-transparent' || c === 'bg-none') return null;
      if (FAST_OPAQUE_BG.has(c)) {
        hasBg = true;
        if (c === 'btn-primary' || c === 'btn-secondary' || c === 'popover') hasEdge = true;
      } else if (c === 'border' || (c.startsWith('rounded-') && c !== 'rounded-none')) {
        hasEdge = true;
      }
    }
    if (!hasBg || !hasEdge) return null;
    const value = { painted: true, solidFill: true, edge: true, pass,
      className: node.getAttribute('class'), style: null, role: node.getAttribute('role'), owner: undefined };
    paint.set(node, value);
    return value;
  }

  function measure(node) {
    const fast = fastMeasure(node);
    if (fast) return fast;
    const style = getComputedStyle(node);
    const display = style.display;
    const displayed = display !== 'none' && display !== 'contents';
    let bordered = false;
    let fill = 0;
    let painted = false;
    let solidFill = false;
    let edge = false;
    if (displayed) {
      fill = colorAlpha(style.backgroundColor);
      const hasBgImage = style.backgroundImage !== 'none';
      const btw = style.borderTopWidth;
      if (btw !== '0px' && parseFloat(btw) > 0 && style.borderTopStyle !== 'none' && style.borderTopStyle !== 'hidden') {
        if (style.borderRightWidth !== '0px' && style.borderBottomWidth !== '0px' && style.borderLeftWidth !== '0px' &&
            parseFloat(style.borderRightWidth) > 0 && parseFloat(style.borderBottomWidth) > 0 && parseFloat(style.borderLeftWidth) > 0 &&
            style.borderRightStyle !== 'none' && style.borderRightStyle !== 'hidden' &&
            style.borderBottomStyle !== 'none' && style.borderBottomStyle !== 'hidden' &&
            style.borderLeftStyle !== 'none' && style.borderLeftStyle !== 'hidden' &&
            colorAlpha(style.borderTopColor) > 0 && colorAlpha(style.borderRightColor) > 0 &&
            colorAlpha(style.borderBottomColor) > 0 && colorAlpha(style.borderLeftColor) > 0) {
          bordered = true;
        }
      }
      painted = fill > 0 || hasBgImage || bordered;
      solidFill = !hasBgImage && fill >= 0.5;
      edge = bordered ||
        (style.borderTopLeftRadius !== '0px' && parseFloat(style.borderTopLeftRadius) > 0) ||
        (style.borderTopRightRadius !== '0px' && parseFloat(style.borderTopRightRadius) > 0) ||
        (style.borderBottomLeftRadius !== '0px' && parseFloat(style.borderBottomLeftRadius) > 0) ||
        (style.borderBottomRightRadius !== '0px' && parseFloat(style.borderBottomRightRadius) > 0);
    }
    const value = { painted, solidFill, edge, pass, className: node.getAttribute('class'),
      style: node.getAttribute('style'), role: node.getAttribute('role'), owner: undefined };
    paint.set(node, value);
    return value;
  }

  function readBatch(nodes) {
    const pending = [];
    const seen = new Set();
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!node || seen.has(node)) continue;
      seen.add(node);
      if (!usable(node)) {
        if (excludesOwnedPaint(node)) {
          for (let j = 0; j < attributes.length; j++) node.removeAttribute(attributes[j]);
        }
        continue;
      }
      if (cachedPaint(node)) continue;
      const saved = [];
      for (let j = 0; j < attributes.length; j++) {
        const attribute = attributes[j];
        const value = node.getAttribute(attribute);
        if (value !== null) { saved.push([attribute, value]); node.removeAttribute(attribute); }
      }
      pending.push({ node, saved });
    }
    if (!pending.length) return;
    try {
      for (let i = 0; i < pending.length; i++) measure(pending[i].node);
    } finally {
      for (let i = 0; i < pending.length; i++) {
        const { node, saved } = pending[i];
        for (let j = 0; j < saved.length; j++) node.setAttribute(saved[j][0], saved[j][1]);
        const entry = paint.get(node);
        if (entry) entry.style = node.getAttribute('style');
      }
    }
  }

  function structuralLayers(node) {
    const bounds = node.getBoundingClientRect();
    const groups = [];
    if (!bounds.width || !bounds.height) return groups;
    let children = [...node.children];
    for (let depth = 0; depth < 3 && children.length; depth++) {
      const layers = children.filter(child => {
        const tag = child.tagName;
        if (tag !== 'DIV' && tag !== 'SECTION' && tag !== 'ARTICLE' && tag !== 'SPAN') return false;
        const role = child.getAttribute('role');
        if (role === 'button' || role === 'option' || role?.startsWith('menuitem')) return false;
        const rect = child.getBoundingClientRect();
        return Math.abs(rect.left - bounds.left) <= 2 && Math.abs(rect.top - bounds.top) <= 2 &&
          Math.abs(rect.width - bounds.width) <= 4 && Math.abs(rect.height - bounds.height) <= 4;
      });
      groups.push(layers);
      children = layers.flatMap(layer => [...layer.children]);
    }
    return groups;
  }

  function prepare(nodes, newPass = true, refresh = []) {
    if (!nodes || !nodes.length) return;
    if (newPass) beginPass();
    for (let i = 0; i < refresh.length; i++) paint.delete(refresh[i]);
    readBatch(nodes);
    const pending = [];
    const seen = new Set();
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!node || seen.has(node)) continue;
      seen.add(node);
      if (!usable(node)) continue;
      const entry = paint.get(node);
      if (entry && !entry.painted && entry.owner === undefined && node.matches(shells)) {
        pending.push(node);
      }
    }
    if (!pending.length) return;
    const layers = pending.map(node => [node, structuralLayers(node)]);
    const flatLayers = [];
    for (let i = 0; i < layers.length; i++) {
      const groups = layers[i][1];
      for (let j = 0; j < groups.length; j++) {
        for (let k = 0; k < groups[j].length; k++) flatLayers.push(groups[j][k]);
      }
    }
    readBatch(flatLayers);
    for (let i = 0; i < layers.length; i++) {
      const [node, groups] = layers[i];
      let found = null;
      outer: for (let j = 0; j < groups.length; j++) {
        for (let k = 0; k < groups[j].length; k++) {
          const layer = groups[j][k];
          if (usable(layer) && paint.get(layer)?.painted) { found = layer; break outer; }
        }
      }
      paint.get(node).owner = found;
    }
  }

  function trackTagged(node) {
    if (node) taggedNodes.add(node);
  }

  function owner(node, allowTransparent = false) {
    if (!usable(node)) return null;
    const nativeShell = A.site.surfaceShells?.[node.getAttribute('data-aurora-surface')];
    allowTransparent ||= !!nativeShell && node.matches(nativeShell);
    // Isolated legacy controls use the same transaction as a full adapter pass.
    if (!cachedPaint(node)) prepare([node], false);
    const value = paint.get(node);
    let target = value.painted || allowTransparent ? node : value.owner;
    if (target === undefined && node.matches(shells)) {
      prepare([node], false);
      target = paint.get(node).owner;
    }
    if (!target) return null;
    A.utils.setAttribute(target, 'data-aurora-surface-edge', paint.get(target).edge ? 'true' : 'false');
    taggedNodes.add(target);
    return target;
  }

  function clear(root, names = attributes) {
    if (root === document && taggedNodes.size) {
      const entries = [];
      for (const node of taggedNodes) {
        if (!node.isConnected) continue;
        const saved = [];
        for (let i = 0; i < names.length; i++) {
          const val = node.getAttribute(names[i]);
          if (val !== null) {
            saved.push([names[i], val]);
            node.removeAttribute(names[i]);
          }
        }
        if (saved.length) entries.push([node, saved]);
      }
      if (names.length >= attributes.length) {
        tagSnapshot = entries.length ? { url: location.href, body: document.body, entries } : null;
        taggedNodes.clear();
      }
    }
    // Also clean any non-tracked attributes (e.g. image-viewer/work-context/plane).
    const extra = root === document ? names.filter(n => !attributes.includes(n)) : names;
    if (extra.length) {
      for (const node of A.utils.matchingElements(root, extra.map(name => `[${name}]`).join(','))) {
        for (let i = 0; i < names.length; i++) node.removeAttribute(names[i]);
      }
    }
    if (names.includes('data-aurora-editor')) {
      for (const [node, name] of editorScopes) {
        if (root === document || root === node || root.contains?.(node)) {
          A.centralObserver?.setAttributeScope(name, null);
          editorScopes.delete(node);
        }
      }
    }
  }

  function restoreSnapshot() {
    if (!tagSnapshot || tagSnapshot.url !== location.href || tagSnapshot.body !== document.body) {
      tagSnapshot = null;
      return false;
    }
    const entries = tagSnapshot.entries;
    tagSnapshot = null;
    let restored = 0;
    for (let i = 0; i < entries.length; i++) {
      const [node, attrs] = entries[i];
      if (!node.isConnected) continue;
      for (let j = 0; j < attrs.length; j++) node.setAttribute(attrs[j][0], attrs[j][1]);
      taggedNodes.add(node);
      restored++;
    }
    return restored > 0;
  }

  const editorSelector = 'textarea:not([readonly]):not([disabled]), [contenteditable="true"], [contenteditable="plaintext-only"]';
  const editorBoundary = 'body, main, article, aside, nav, #root, #app, #__next, #web-mobile-root, [data-app-shell-main-surface], [data-app-shell-focus-area]';

  function editorCandidates(root) {
    const editors = new Set(A.utils.matchingElements(root, editorSelector));
    const enclosing = root.closest?.(editorSelector);
    if (enclosing) editors.add(enclosing);
    const groups = [];
    for (const editor of editors) {
      if (editor.closest(`${A.ownedUI}, pre, code, .cm-editor, .monaco-editor`)) continue;
      if (clearTitles && editor.matches(clearTitles)) continue;
      const composer = A.site.selectors?.composer;
      if ((composer && editor.closest(composer)) || editor.closest(
        'form[data-chatgpt-composer], [data-composer-surface-variant], [data-composer-dark], form[data-mobile-composer]'
      )) continue;
      const candidates = [];
      // Edit-message forms are independent of the bottom composer. Follow the
      // editor to its actual native fill, including when only its text arrives.
      for (let node = editor, depth = 0; node && depth < 8; node = node.parentElement, depth++) {
        if (node.matches(editorBoundary) || (A.site.selectors?.plane && node.matches(A.site.selectors.plane))) break;
        candidates.push(node);
        if (node.matches('form, [role="dialog"], [data-message-author-role], [data-message-id]')) break;
      }
      if (candidates.length) groups.push(candidates);
    }
    return groups;
  }

  function isPainted(node, requireEdge = false) {
    const value = paint.get(node);
    return usable(node) && !!value?.painted && (!requireEdge || value.edge);
  }

  function tagEditors(groups) {
    for (const [node, name] of editorScopes) {
      if (node.isConnected) continue;
      A.centralObserver?.setAttributeScope(name, null);
      editorScopes.delete(node);
    }
    for (const candidates of groups) {
      // Prefer the native rounded shell over legacy input rules that tint a
      // transparent textarea. Otherwise the old editor rectangle hides glass.
      const target = candidates.slice(1).find(node => isPainted(node, true)) ||
        candidates.find(node => isPainted(node));
      if (!target) continue;
      const surface = owner(target);
      if (!surface) continue;
      A.utils.setAttribute(surface, 'data-aurora-editor', 'true');
      A.utils.setAttribute(surface, 'data-aurora-glass', 'true');
      const scope = candidates[candidates.length - 1];
      if (!editorScopes.has(scope)) {
        const name = `material-editor-${++editorSequence}`;
        editorScopes.set(scope, name);
        // Only live editor branches observe paint changes. Sites may reuse an
        // existing textarea and change its wrapper without adding another node.
        A.centralObserver?.setAttributeScope(name, scope, ['class', 'style']);
      }
    }
  }

  const hasSolidFill = node => usable(node) && !!paint.get(node)?.solidFill;

  A.material = { prepare, owner, invalidate, clear, attributes, editorCandidates, tagEditors, isPainted, hasSolidFill, trackTagged, restoreSnapshot };

  // Responsive native geometry remains authoritative. Only current owners need
  // remeasurement when a breakpoint changes the surface's shape.
  window.addEventListener('resize', A.utils.debounce(() => {
    if (!A.isActive()) return;
    const nodes = document.querySelectorAll('[data-aurora-surface-edge]:not([data-aurora-discovered-surface])');
    prepare(nodes);
    for (const node of nodes) {
      const target = owner(node);
      if (target === node) continue;
      for (const attribute of attributes) {
        if (attribute === 'data-aurora-surface-edge') continue;
        const value = node.getAttribute(attribute);
        if (value !== null && target) A.utils.setAttribute(target, attribute, value);
        node.removeAttribute(attribute);
      }
      node.removeAttribute('data-aurora-surface-edge');
    }
    A.glass?.refreshDiscovery?.(document);
  }, 150), { passive: true });
})();
