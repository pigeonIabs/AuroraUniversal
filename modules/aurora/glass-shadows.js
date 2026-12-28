// Paint Aurora's outer shadows outside native clip trees and hit areas.
(() => {
  'use strict';
  const A = window.AuroraExt ||= {};
  const planeId = 'aurora-glass-shadows';
  const nativeAttribute = 'data-aurora-self-shadow';
  const transcriptClip = '[data-aurora-transcript-clip]';
  const messageCast = 108;
  const shadowTokens = {
    101: '--aurora-glass-shadow',
    102: '--sidebar-glass-shadow',
    103: '--glass-shadow',
    104: '--composer-shadow',
    105: '--aurora-control-shadow',
    106: '--aurora-detail-shadow',
    107: '--switch-glider-shadow',
    [messageCast]: '--aurora-glass-shadow',
  };
  const castMarker = /0px 0px 0px -(\d+)px\b/;
  const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];
  const geometryProperty = /^(?:--aurora-shadow-pulse|transform(?:-origin)?|translate|rotate|scale|opacity|visibility|zoom|(?:min-|max-)?(?:width|height)|top|right|bottom|left|inset(?:-.+)?|margin(?:-.+)?|padding(?:-.+)?|border-(?:(?:top|right|bottom|left)-width|(?:top|bottom)-(?:left|right)-radius))$/;
  const planeStyle = {
    all: 'initial', position: 'fixed', inset: '0', 'z-index': '2147483647',
    overflow: 'clip', 'pointer-events': 'none',
  };
  // Firefox can ignore adopted sheets assigned from a content script.
  // Anchor each detached shadow at the plane origin, out of normal flow.
  const layerStyle = 'position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;';
  const occludingDialog = ':is([role="dialog"], [role="alertdialog"])[aria-modal="true"]';
  const revealAttributes = new Set([
    'open', 'hidden', 'aria-hidden', 'aria-modal', 'data-state', 'data-aurora-glass',
    'data-aurora-surface', 'data-aurora-code-block', 'data-aurora-image-viewer',
    'data-aurora-image-toolbar', 'data-aurora-image-top-control',
    'data-aurora-discovered-surface', 'data-aurora-data-surface', 'data-aurora-transcript-clip',
    'data-aurora-pricing-overlay', 'data-aurora-image-tab', 'data-aurora-image-lightbox',
  ]);
  const skipClassScope = '.markdown, .prose, pre, code';

  const parentOf = node => node.assignedSlot || node.parentElement || node.getRootNode().host;
  const px = value => parseFloat(value) || 0;
  const selfPaintedCast = ({ pseudo, marker }) => !pseudo && (marker === 101 || marker === 105);

  function boxSize(style, axis, fallback) {
    const size = style[axis];
    if (!size.endsWith('px')) return fallback;
    const edges = axis === 'width' ? ['Left', 'Right'] : ['Top', 'Bottom'];
    return px(size) + (style.boxSizing === 'border-box' ? 0 : edges.reduce((sum, edge) =>
      sum + px(style[`padding${edge}`]) + px(style[`border${edge}Width`]), 0));
  }

  function linearTransform(style, inherited) {
    if (style.transform === 'none' && style.rotate === 'none' && style.scale === 'none') return inherited;
    const matrix = style.transform === 'none' ? new DOMMatrix() : new DOMMatrix(style.transform);
    if (!matrix.is2D) return inherited;
    const scale = style.scale === 'none' ? [] : style.scale.split(' ').map(Number);
    const angle = style.rotate.match(/^(?:z )?(-?[\d.]+)(deg|grad|rad|turn)$/);
    const degrees = angle ? Number(angle[1]) * { deg: 1, grad: .9, rad: 180 / Math.PI, turn: 360 }[angle[2]] : 0;
    return (inherited || new DOMMatrix()).rotate(degrees).scale(scale[0] ?? 1, scale[1] ?? scale[0] ?? 1)
      .multiply(new DOMMatrix([matrix.a, matrix.b, matrix.c, matrix.d, 0, 0]));
  }

  function shadowGeometry(node, style, box, matrix, pseudo, rect, fragment, count, origin) {
    const width = fragment ? rect.width : boxSize(box, 'width', node.offsetWidth);
    const height = fragment ? rect.height : boxSize(box, 'height', node.offsetHeight);
    if (!(width > 0 && height > 0 && rect.width > 0 && rect.height > 0)) return '';
    let { a, b, c, d } = matrix || { a: 1, b: 0, c: 0, d: 1 };
    const extentX = Math.abs(a * width) + Math.abs(c * height);
    const extentY = Math.abs(b * width) + Math.abs(d * height);
    if (!extentX || !extentY) return '';
    const sx = rect.width / extentX;
    const sy = rect.height / extentY;
    a *= sx; c *= sx; b *= sy; d *= sy;
    let x = rect.left - (origin?.left ?? 0) - Math.min(0, a * width) - Math.min(0, c * height);
    let y = rect.top - (origin?.top ?? 0) - Math.min(0, b * width) - Math.min(0, d * height);
    let w = width, h = height;
    if (pseudo) {
      const borderLeft = px(box.borderLeftWidth), borderTop = px(box.borderTopWidth);
      const innerWidth = width - borderLeft - px(box.borderRightWidth);
      const innerHeight = height - borderTop - px(box.borderBottomWidth);
      w = boxSize(style, 'width', innerWidth);
      h = boxSize(style, 'height', innerHeight);
      const left = borderLeft + (style.left === 'auto' ? innerWidth - w - px(style.right) : px(style.left)) + px(style.marginLeft);
      const top = borderTop + (style.top === 'auto' ? innerHeight - h - px(style.bottom) : px(style.top)) + px(style.marginTop);
      x += a * left + c * top;
      y += b * left + d * top;
    }
    const rtl = style.direction === 'rtl';
    const radii = corners.map(corner => {
      if (fragment && style.boxDecorationBreak !== 'clone') {
        const firstSide = corner.endsWith('Left') !== rtl;
        if (firstSide ? count.first : count.last) return style[`border${corner}Radius`].split(' ');
        return ['0px'];
      }
      return style[`border${corner}Radius`].split(' ');
    });
    const horizontal = radii.map(radius => radius[0]).join(' ');
    const vertical = radii.map(radius => radius[1] || radius[0]).join(' ');
    const scaleX = origin?.scaleX || 1, scaleY = origin?.scaleY || 1;
    return `width:${w}px;height:${h}px;transform:matrix(${a/scaleX},${b/scaleY},${c/scaleX},${d/scaleY},${x/scaleX},${y/scaleY});border-radius:${horizontal}/${vertical};`;
  }

  function extractCast(source, pseudo) {
    const boxShadow = source.boxShadow;
    if (!boxShadow || boxShadow === 'none' || !boxShadow.includes('-10')) return null;
    const layers = boxShadow.split(/,(?![^()]*\))/);
    let result = null;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (!layer.includes('-10')) continue;
      const match = layer.match(castMarker);
      if (!match) continue;
      const marker = Number(match[1]);
      const token = shadowTokens[marker];
      if (token && (layer.includes('transparent') || /rgba\([^)]*,\s*0\)/.test(layer))) {
        (result ||= []).push({ pseudo, source, token, marker });
      }
    }
    return result;
  }

  function create({ selectors = {}, document: doc = document, scrollContentShadows = false, siteModal } = {}) {
    const view = doc.defaultView;
    const getComputedStyle = view.getComputedStyle.bind(view);
    const scrollPlanes = new Map();
    const nativeSources = new Set();
    const planeNodes = new WeakSet();
    const roots = new Map();
    const modalSelector = [occludingDialog, siteModal].filter(Boolean).join(', ');
    const closedDialog = '[hidden], [inert], [aria-hidden="true"], [data-state="closed"], [data-ending-style]';

    function makeSelectors(parts) {
      const entries = Object.entries(parts).filter(([, selector]) => selector)
        .map(([part, selector]) => [part, `:is(${selector})`]);
      const candidates = entries.map(([, selector]) => selector).join(',');
      // Extract only semantic/data attributes (never 'class' or 'style') so high-frequency
      // host class/style churn never wakes the shadow observer.
      const attributes = new Set(['id', 'open', 'hidden', 'aria-hidden', 'aria-modal', 'role', 'slot',
        'aria-controls', 'aria-describedby', 'aria-expanded', 'data-state', 'data-aurora-transcript-clip']);
      if (scrollContentShadows) {
        attributes.add('data-is-intersecting');
        attributes.add('data-composer-utility-bar-variant');
        attributes.add('data-composer-layout');
        attributes.add('data-composer-radius-variant');
      }
      for (const [, attribute] of `${candidates},${modalSelector},${closedDialog}`.matchAll(/\[([a-z_][\w-]*)/gi)) {
        if (attribute !== 'style' && attribute !== 'class') attributes.add(attribute);
      }
      const hasPseudoBefore = entries.some(([part]) => part === 'before');
      const hasPseudoAfter = entries.some(([part]) => part === 'after');
      return { entries, candidates, attributes: [...attributes], hasPseudoBefore, hasPseudoAfter };
    }

    const documentSelectors = makeSelectors(selectors);
    const partsFor = node => roots.get(node.getRootNode()) || documentSelectors;
    // owners: node -> { layers: Map, scrollHost: Element|null }
    const owners = new Map();
    const visible = new Set();
    const viewportOwners = new Set();
    const dirtyOwners = new Set();
    const pending = new Set();
    const animations = new Set();
    let observedSizes = new WeakMap();
    let ownersSnapshot = null;
    let detachedState = null;
    let controller, plane, paintRoot, lastModal, frame = 0;
    let promote = false, prune = false, fullPaint = true, modalDirty = true;
    let layoutChanged = false, watchLayout = true;
    let cachedForeground = new Set();

    function sizeKey(entry) {
      const box = entry.borderBoxSize?.[0];
      if (box) return `${Math.round(box.inlineSize)}x${Math.round(box.blockSize)}`;
      const r = entry.contentRect;
      return `${Math.round(r.width)}x${Math.round(r.height)}`;
    }

    const resize = new view.ResizeObserver(entries => {
      let dirty = false;
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const target = entry.target;
        const key = sizeKey(entry);
        const prev = observedSizes.get(target);
        observedSizes.set(target, key);
        // Initial ResizeObserver delivery right after observe() reports current size;
        // skip redundant repaint unless dimensions actually changed.
        if (prev === undefined || prev === key) continue;
        if (target === doc.documentElement) fullPaint = true;
        else if (scrollPlanes.has(target)) dirtyBranch(target);
        else if (visible.has(target)) dirtyOwners.add(target);
        dirty = true;
      }
      if (dirty) { layoutChanged = true; schedule(); }
    });
    const intersection = new view.IntersectionObserver(entries => {
      let dirty = false;
      for (let i = 0; i < entries.length; i++) {
        const { target, isIntersecting } = entries[i];
        const state = owners.get(target);
        if (!state) continue;
        if (isIntersecting) {
          if (!visible.has(target)) {
            visible.add(target);
            dirtyOwners.add(target);
            dirty = true;
          }
        } else if (visible.delete(target)) {
          viewportOwners.delete(target);
          dirtyOwners.delete(target);
          clear(state);
          if (nativeSources.delete(target)) target.removeAttribute(nativeAttribute);
          dirty = true;
        }
      }
      if (dirty) { watchLayout = true; schedule(); }
    }, scrollContentShadows ? { rootMargin: '48px', scrollMargin: '48px' } : {});

    function clear(state) {
      for (const shadow of state.layers.values()) shadow.element.remove();
      state.layers.clear();
      state.scrollHost = null;
    }

    function localPlane(host, inFlow = false) {
      let entry = scrollPlanes.get(host);
      if (entry && entry.element.parentNode === host && entry.inFlow === inFlow) return entry;
      entry?.element.remove();
      const element = doc.createElement('div');
      planeNodes.add(element);
      element.setAttribute('data-aurora-shadow-plane', '');
      element.setAttribute('aria-hidden', 'true');
      element.inert = true;
      // Only the viewport plane is clipped. Local shadows paint beyond their
      // zero-size origin and scroll with the native transcript.
      const properties = { ...planeStyle, position: 'absolute', inset: '0 auto auto 0', overflow: 'visible',
        width: '0', height: '0', 'z-index': 'auto' };
      // A static reverse flex scroller isn't an absolute containing block.
      // A zero-size flex item gives ink a native scroll origin without
      // repositioning the host or changing its absolute descendants.
      if (inFlow) Object.assign(properties, {
        position: 'relative', inset: 'auto', flex: 'none', 'align-self': 'flex-start', 'overflow-anchor': 'none',
      });
      for (const [name, value] of Object.entries(properties)) element.style.setProperty(name, value, 'important');
      const root = element.attachShadow({ mode: 'closed' });
      host.append(element);
      entry = { root, element, inFlow };
      scrollPlanes.set(host, entry);
      return entry;
    }

    function discover(root) {
      if (!modalDirty && (root.matches?.(modalSelector) || root.querySelector(modalSelector))) modalDirty = true;
      const selector = partsFor(root).candidates;
      if (!selector) return;
      if (root.matches?.(selector)) track(root);
      const found = root.querySelectorAll(selector);
      for (let i = 0; i < found.length; i++) track(found[i]);
    }

    function track(node) {
      if (owners.has(node)) {
        if (visible.has(node)) dirtyOwners.add(node);
        return;
      }
      if (scrollContentShadows) {
        if (node.hasAttribute('data-aurora-nested')) return;
        if (node.getAttribute('role') === 'status' && node.closest('.app-shell-left-panel')) return;
        if ((node.hasAttribute('data-d-component') || node.hasAttribute('data-aurora-code-block') ||
            node.getAttribute('data-markdown-copy') === 'code-block') &&
            node.closest('[data-message-author-role="assistant"]')) return;
      }
      owners.set(node, { layers: new Map(), scrollHost: null });
      intersection.observe(node);
    }

    function schedule() {
      if (controller && !doc.hidden && !frame) frame = view.requestAnimationFrame(paint);
    }

    function refresh(roots = doc) {
      if (!controller) return;
      if (roots === doc) {
        fullPaint = true;
        modalDirty = true;
        pending.add(doc);
      } else {
        const list = Array.isArray(roots) ? roots : [roots];
        for (let i = 0; i < list.length; i++) {
          const root = list[i];
          if (!root?.querySelectorAll) continue;
          pending.add(root);
          if (visible.has(root)) dirtyOwners.add(root);
        }
      }
      schedule();
    }

    function mount() {
      if (!plane.isConnected) doc.documentElement.append(plane);
      if (promote && plane.matches(':popover-open')) plane.hidePopover();
      if (!plane.matches(':popover-open')) {
        try { plane.showPopover(); }
        catch { return false; }
        if (!plane.matches(':popover-open')) return false;
      }
      return true;
    }

    function foregroundSurfaces() {
      if (!modalDirty) return cachedForeground;
      modalDirty = false;
      const nativeModal = doc.fullscreenElement || doc.querySelector('dialog:modal:focus-within') ||
        [...doc.querySelectorAll('dialog:modal')].at(-1);
      const dialogs = nativeModal ? [] : [...doc.querySelectorAll(modalSelector)]
        .filter(dialog => !dialog.closest(closedDialog) &&
          dialog.checkVisibility({ visibilityProperty: true }));
      const modal = nativeModal || dialogs.findLast(dialog => dialog.matches(':focus-within')) ||
        (dialogs.includes(lastModal) ? lastModal : dialogs.at(-1));
      if (modal !== lastModal) {
        lastModal = modal;
        fullPaint = true;
      }
      const surfaces = new Set();
      if (modal) {
        surfaces.add(modal);
        for (const trigger of modal.querySelectorAll('[aria-expanded="true"][aria-controls], [aria-describedby]')) {
          const controls = trigger.getAttribute('aria-expanded') === 'true' ? trigger.getAttribute('aria-controls') : '';
          const descriptions = trigger.getAttribute('aria-describedby');
          for (const id of `${controls || ''} ${descriptions || ''}`.trim().split(/\s+/)) {
            const popup = doc.getElementById(id)?.closest('[data-radix-popper-content-wrapper], :popover-open');
            if (popup) surfaces.add(popup);
          }
        }
      }
      cachedForeground = surfaces;
      return surfaces;
    }

    function paint() {
      frame = 0;
      if (!mount()) return;
      promote = false;

      if (pending.size) {
        for (const root of pending) {
          if (!root.isConnected) continue;
          const tree = root.getRootNode();
          if (tree !== root && pending.has(tree)) continue;
          let covered = false;
          for (let ancestor = root.parentElement; ancestor; ancestor = ancestor.parentElement) {
            if (!pending.has(ancestor)) continue;
            covered = true;
            break;
          }
          if (!covered) discover(root);
        }
        pending.clear();
      }

      if (prune) {
        for (const [node, state] of owners) {
          if (!node.isConnected || node.ownerDocument !== doc) {
            if (nativeSources.delete(node)) node.removeAttribute(nativeAttribute);
            clear(state);
            intersection.unobserve(node);
            visible.delete(node);
            watchLayout = true;
            viewportOwners.delete(node);
            dirtyOwners.delete(node);
            owners.delete(node);
          }
        }
        prune = false;
      }

      const foreground = foregroundSurfaces();
      if (watchLayout) {
        watchLayout = false;
        observeLayout();
      }
      // A sibling insertion or resize can move an unchanged owner. Only
      // remeasure its paint when it moved relative to its own shadow plane.
      if (layoutChanged && !fullPaint) {
        const origins = new Map();
        for (const node of visible) {
          const state = owners.get(node);
          if (!state.layers.size || dirtyOwners.has(node)) continue;
          const rect = node.getBoundingClientRect();
          const host = state.scrollHost;
          if (host && !origins.has(host)) {
            const element = scrollPlanes.get(host)?.element;
            origins.set(host, element?.isConnected && element.getBoundingClientRect());
          }
          const origin = origins.get(host);
          if (rect.left - (origin?.left || 0) !== state.x || rect.top - (origin?.top || 0) !== state.y ||
              !rect.width || !rect.height || (host && !origin)) dirtyOwners.add(node);
        }
      }
      layoutChanged = false;
      const targets = fullPaint ? visible : dirtyOwners;
      const wasFull = fullPaint;
      fullPaint = false;

      if (!targets.size) { followAnimations(); return; }

      const clippedTranscript = scrollContentShadows ? null : doc.querySelector(transcriptClip);
      const planeBounds = plane.getBoundingClientRect();
      const planeZoom = plane.currentCSSZoom || 1;
      const viewportOrigin = { left: planeBounds.left, top: planeBounds.top, scaleX: planeZoom, scaleY: planeZoom };
      const context = new Map();
      const origins = new Map();
      const reads = [];

      function readContext(node) {
        if (context.has(node)) return context.get(node);
        const parent = parentOf(node);
        const inherited = parent ? readContext(parent) : { opacity: 1, inForeground: !foreground.size };
        const style = getComputedStyle(node);
        const matrix = linearTransform(style, inherited.matrix);
        const independent = scrollContentShadows && (style.position === 'sticky' || style.position === 'fixed' ||
          node.matches(':popover-open, :modal'));
        const host = independent ? null : inherited.childHost;
        let childHost = host;
        let transcriptHost = independent ? null : inherited.transcriptHost;
        let scrollport = independent ? null : inherited.scrollport;
        let blocked = !independent && inherited.blocked;
        if (scrollContentShadows) {
          // Shadow regression: overflow-x:hidden also computes overflow-y:auto.
          // Treating that tight wrapper as a scrollport cuts the blur exactly at
          // the bubble/card edge. Only real scroll ranges need a new origin.
          const root = node === doc.scrollingElement;
          const isScroller = ((root || style.overflowY === 'auto' || style.overflowY === 'scroll') &&
              node.scrollHeight > node.clientHeight) ||
            ((root || style.overflowX === 'auto' || style.overflowX === 'scroll') &&
              node.scrollWidth > node.clientWidth);
          if (isScroller) { scrollport = node; childHost = null; blocked = false; }
          const positioned = style.position !== 'static' && style.display !== 'contents';
          const transcript = node.hasAttribute('data-thread-user-message-navigation-content') ||
            (node.className && typeof node.className === 'string' && node.className.includes('transcriptContent-'));
          const paintsWithClip = style.clipPath !== 'none' || style.maskImage !== 'none' ||
            style.contentVisibility !== 'visible' || (style.contain !== 'none' && /\b(?:paint|content|strict)\b/.test(style.contain));
          // Keep the FIRST safe host above turn clips. A transcript marker
          // cannot undo an ancestor's paint containment, mask or overflow.
          // With no safe host, null intentionally selects the viewport plane.
          // The native full-width x-only rail leaves vertical ink unrestricted.
          const rail = style.overflowX === 'clip' && style.overflowY === 'visible' &&
            scrollport && node.clientWidth >= scrollport.clientWidth;
          if (paintsWithClip || (!isScroller && !rail &&
              (style.overflowX !== 'visible' || style.overflowY !== 'visible'))) blocked = true;
          const reverseThread = isScroller && !positioned && node.matches('.thread-scroll-container, [data-app-action-timeline-scroll]') &&
            style.display === 'flex' && style.flexDirection === 'column-reverse' && !px(style.rowGap);
          if (!childHost && !blocked && (scrollport || (transcript && !independent)) && (positioned || reverseThread) &&
              (!matrix || (!matrix.b && !matrix.c && matrix.a > 0 && matrix.d > 0))) childHost = node;
          if (transcript && !independent) transcriptHost = childHost;
        }
        const result = {
          opacity: inherited.opacity * Number(style.opacity),
          matrix, host, childHost, transcriptHost, scrollport, blocked,
          inForeground: inherited.inForeground || foreground.has(node),
        };
        context.set(node, result);
        return result;
      }

      const pendingScrollPlanes = [];
      for (const node of targets) {
        if (!visible.has(node)) continue;
        const state = owners.get(node);
        if (!state) continue;
        const layers = new Map();
        const read = { node, state, layers, scrollHost: null };
        reads.push(read);
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility !== 'visible' || style.contentVisibility === 'hidden') continue;
        const parts = partsFor(node);
        let cast = extractCast(style, '');
        if (parts.hasPseudoBefore) {
          for (const [part, selector] of parts.entries) {
            if (part !== 'before' || !node.matches(selector)) continue;
            const ps = getComputedStyle(node, '::before');
            if (ps.content === 'none' || ps.content === 'normal' || ps.display === 'none') continue;
            const pc = extractCast(ps, '::before');
            if (pc) cast = cast ? cast.concat(pc) : pc;
          }
        }
        if (parts.hasPseudoAfter) {
          for (const [part, selector] of parts.entries) {
            if (part !== 'after' || !node.matches(selector)) continue;
            const ps = getComputedStyle(node, '::after');
            if (ps.content === 'none' || ps.content === 'normal' || ps.display === 'none') continue;
            const pc = extractCast(ps, '::after');
            if (pc) cast = cast ? cast.concat(pc) : pc;
          }
        }
        if (!cast || !cast.length) continue;
        const { opacity, matrix, inForeground, host, transcriptHost } = readContext(node);
        if (!inForeground || opacity <= 0) continue;
        const castsMessageShadow = cast.some(({ marker }) => marker === messageCast);
        const scrollHost = castsMessageShadow && transcriptHost !== undefined ? transcriptHost : host;
        read.scrollHost = scrollHost;
        const nativeShadow = !castsMessageShadow && clippedTranscript?.contains(node);
        if (nativeShadow) {
          read.native = cast.some(selfPaintedCast);
          if (cast.every(selfPaintedCast)) continue;
        }
        const rect = node.getBoundingClientRect();
        if (!scrollHost && (rect.right <= 0 || rect.bottom <= 0 ||
            rect.left >= view.innerWidth || rect.top >= view.innerHeight)) continue;
        let origin = viewportOrigin;
        if (scrollHost) {
          let entry = scrollPlanes.get(scrollHost);
          if (!origins.has(scrollHost)) {
            const inFlow = getComputedStyle(scrollHost).position === 'static';
            if (inFlow || entry?.inFlow) entry = localPlane(scrollHost, inFlow);
            const axes = readContext(scrollHost).matrix;
            const zoom = scrollHost.currentCSSZoom || 1;
            const scaleX = (axes?.a || 1) * zoom;
            const scaleY = (axes?.d || 1) * zoom;
            if (entry && entry.element.parentNode === scrollHost) {
              const point = entry.element.getBoundingClientRect();
              origins.set(scrollHost, { left: point.left, top: point.top, scaleX, scaleY });
            } else {
              // The absolute plane starts at the scrolled padding origin,
              // including negative scrollTop in a reversed transcript.
              const hostRect = scrollHost.getBoundingClientRect();
              origins.set(scrollHost, {
                left: hostRect.left + (scrollHost.clientLeft - scrollHost.scrollLeft) * scaleX,
                top: hostRect.top + (scrollHost.clientTop - scrollHost.scrollTop) * scaleY,
                scaleX, scaleY,
              });
              pendingScrollPlanes.push(scrollHost);
            }
          }
          origin = origins.get(scrollHost);
        }
        state.x = rect.left - origin.left;
        state.y = rect.top - origin.top;
        for (let layerIndex = 0; layerIndex < cast.length; layerIndex++) {
          const layer = cast[layerIndex];
          const { pseudo, source, token } = layer;
          if (nativeShadow && selfPaintedCast(layer)) continue;
          const shadow = source.getPropertyValue(token).trim();
          if (!shadow || shadow === 'none') continue;
          const fragments = !pseudo && !matrix && style.display === 'inline' ? [...node.getClientRects()] : [];
          const fragmented = fragments.length > 1;
          const boxes = fragmented ? fragments : [rect];
          for (let index = 0; index < boxes.length; index++) {
            const bounds = boxes[index];
            const geometry = shadowGeometry(node, source, style, matrix, pseudo, bounds, fragmented,
              { first: index === 0, last: index === boxes.length - 1 }, origin);
            if (geometry) layers.set(`${layerIndex}:${index}`,
              `${geometry}box-shadow:${shadow};color:${source.color};opacity:${opacity * (pseudo ? Number(source.opacity) : 1)};`);
          }
        }
      }
      dirtyOwners.clear();

      // Create any new scroll planes in the write phase (zero read-write-read thrash).
      for (let i = 0; i < pendingScrollPlanes.length; i++) localPlane(pendingScrollPlanes[i]);

      for (let i = 0; i < reads.length; i++) {
        const { node, state, layers, native, scrollHost } = reads[i];
        const root = scrollHost ? (scrollPlanes.get(scrollHost)?.root || paintRoot) : paintRoot;
        state.scrollHost = scrollHost;
        if (layers.size && !scrollHost) viewportOwners.add(node);
        else viewportOwners.delete(node);
        if (!!native !== nativeSources.has(node)) {
          node.toggleAttribute(nativeAttribute, !!native);
          if (native) nativeSources.add(node);
          else nativeSources.delete(node);
        }
        if (!layers.size) {
          clear(state);
          continue;
        }
        for (const [key, shadow] of state.layers) if (!layers.has(key)) {
          shadow.element.remove();
          state.layers.delete(key);
        }
        for (const [key, css] of layers) {
          let shadow = state.layers.get(key);
          if (!shadow) {
            shadow = { element: doc.createElement('div'), css: '' };
            state.layers.set(key, shadow);
          }
          if (shadow.element.parentNode !== root) root.append(shadow.element);
          if (css === shadow.css) continue;
          shadow.element.style.cssText = layerStyle + css;
          shadow.css = css;
        }
      }

      if (wasFull && scrollPlanes.size) {
        const usedHosts = new Set();
        for (const node of visible) {
          const h = owners.get(node)?.scrollHost;
          if (h) usedHosts.add(h);
        }
        for (const [host, { element }] of scrollPlanes) {
          if (!usedHosts.has(host) || !host.isConnected) {
            element.remove();
            scrollPlanes.delete(host);
          }
        }
      }

      followAnimations();
    }

    function followAnimations() {
      for (const animation of animations) {
        const target = animation.effect?.target;
        if (!target?.isConnected || (!animation.pending && animation.playState !== 'running') ||
            !dirtyBranch(target)) animations.delete(animation);
      }
      if (animations.size) schedule();
    }

    function dirtyBranch(target) {
      let found = false;
      for (const node of visible) {
        if (target.contains(node)) {
          dirtyOwners.add(node);
          found = true;
        }
      }
      return found;
    }

    // Watch only the paths to on-screen owners. ResizeObserver doesn't
    // report translations, visibility changes or a switch of paint owner.
    const inlineLayout = new WeakMap();
    function nativeStyle(node) {
      // Exclude the scrolling lens offsets and large generated rim images.
      const style = node.style;
      let value = '';
      for (let i = 0; i < style.length; i++) {
        const key = style[i];
        if (!key.startsWith('--lg-') && !key.startsWith('--aurora-')) value += key + ':' + style.getPropertyValue(key) + ';';
      }
      return value;
    }
    const layoutObserver = new view.MutationObserver(records => {
      const changed = new Set();
      for (const { target, attributeName } of records) {
        if (attributeName === 'style' && target.hasAttribute('data-aurora-lg')) {
          const value = nativeStyle(target);
          if (inlineLayout.get(target) === value) continue;
          inlineLayout.set(target, value);
        }
        changed.add(target);
      }
      if (!changed.size) return;
      for (const target of changed) dirtyBranch(target);
      layoutChanged = true;
      schedule();
    });
    let layoutPath = new Set();
    function observeLayout() {
      layoutObserver.disconnect();
      const watched = new Set();
      for (const node of visible) {
        for (let parent = node; parent && !watched.has(parent); parent = parentOf(parent)) {
          watched.add(parent);
          if (!layoutPath.has(parent)) resize.observe(parent, { box: 'border-box' });
          const attributeFilter = parent === doc.documentElement ? ['class'] : ['class', 'style'];
          layoutObserver.observe(parent, { attributes: true, attributeFilter });
        }
      }
      for (const node of layoutPath) {
        if (!watched.has(node) && node !== doc.documentElement) resize.unobserve(node);
      }
      layoutPath = watched;
    }

    function onChanges(mutations) {
      let changed = false;
      for (let i = 0; i < mutations.length; i++) {
        const { target, type, attributeName, addedNodes, removedNodes } = mutations[i];
        if (target === plane || planeNodes.has(target)) continue;
        if (type === 'attributes') {
          if (attributeName === 'data-is-intersecting' || attributeName.startsWith('data-composer-')) {
            changed = dirtyBranch(target) || changed;
            if (attributeName === 'data-composer-surface-variant') { pending.add(target); changed = true; }
            continue;
          }
          if (attributeName === 'open' && target.matches('dialog:modal')) {
            promote = true;
            modalDirty = true;
            changed = true;
          }
          if (attributeName === 'aria-modal' || attributeName === 'role' || attributeName === 'data-state' ||
              attributeName === 'hidden' || attributeName === 'aria-hidden') {
            changed = dirtyBranch(target) || changed;
            if (target.matches?.(modalSelector) || lastModal?.contains(target)) {
              modalDirty = true;
              changed = true;
            }
          }
          if (owners.has(target)) {
            if (visible.has(target)) { dirtyOwners.add(target); changed = true; }
            continue;
          }
          if (attributeName === 'class' && target.closest?.(skipClassScope)) continue;
          const selector = partsFor(target).candidates;
          if (selector && target.matches(selector)) {
            track(target);
            changed = true;
          }
          if (target.childElementCount && revealAttributes.has(attributeName)) {
            pending.add(target);
            changed = true;
          }
          continue;
        }
        // childList
        let allPlane = true;
        for (let j = 0; j < addedNodes.length; j++) if (!planeNodes.has(addedNodes[j])) { allPlane = false; break; }
        if (allPlane) {
          for (let j = 0; j < removedNodes.length; j++) if (!planeNodes.has(removedNodes[j])) { allPlane = false; break; }
        }
        if (allPlane) continue;
        if (target.closest?.('#aurora-lg-defs, #cgpt-ambient-bg')) continue;
        if (siteModal && target.closest?.('[role="dialog"], dialog')) modalDirty = true;
        for (let j = 0; j < addedNodes.length; j++) {
          const node = addedNodes[j];
          if (node.nodeType !== 1 || node === plane || planeNodes.has(node) || node.id === 'cgpt-ambient-bg') continue;
          pending.add(node);
          layoutChanged = true;
          changed = true;
          if (node.matches?.('dialog, [role="dialog"], [role="alertdialog"], [popover]')) modalDirty = true;
        }
        if (removedNodes.length) {
          for (let j = 0; j < removedNodes.length; j++) {
            const node = removedNodes[j];
            if (node.nodeType === 1) {
              prune = true;
              layoutChanged = true;
              if (node.isConnected) watchLayout = true;
              changed = true;
              if (lastModal && (node === lastModal || node.contains(lastModal))) modalDirty = true;
            }
          }
        }
      }
      if (prune) {
        for (const node of visible) {
          if (!node.isConnected) clear(owners.get(node));
        }
      }
      if (changed || promote) schedule();
    }

    const observer = new view.MutationObserver(onChanges);
    const observe = root => observer.observe(root, {
      subtree: true, childList: true, attributes: true, attributeFilter: partsFor(root).attributes,
    });

    function observeShadowRoot(root, selectors) {
      if (!controller || roots.has(root)) return;
      roots.set(root, makeSelectors(selectors));
      observe(root);
      refresh(root);
    }

    function onAnimation(event) {
      const target = event.target;
      if (!target || planeNodes.has(target)) return;
      if (event.type.startsWith('transition') && !geometryProperty.test(event.propertyName)) return;
      if (!dirtyBranch(target)) return;
      if (event.type === 'transitionrun' || event.type === 'animationstart') {
        for (const animation of target.getAnimations()) {
          if (animation.transitionProperty ? geometryProperty.test(animation.transitionProperty) :
            animation.effect?.getKeyframes().some(keyframe => Object.keys(keyframe).some(property =>
              geometryProperty.test(property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`))))) {
            animations.add(animation);
          }
        }
      }
      layoutChanged = true;
      schedule();
    }

    function onScroll(event) {
      if (!viewportOwners.size) return;
      const scroller = event.target === doc ? doc.scrollingElement : event.target;
      if (!scroller) return;
      let dirty = false;
      const isDoc = scroller === doc.scrollingElement || scroller === doc.documentElement;
      for (const node of viewportOwners) {
        if (isDoc || scroller.contains(node)) {
          dirtyOwners.add(node);
          dirty = true;
        }
      }
      if (dirty) schedule();
    }

    function start() {
      if (controller) { refresh(); return; }
      controller = new view.AbortController();
      const options = { capture: true, passive: true, signal: controller.signal };
      const canReattach = detachedState &&
        detachedState.url === location.href &&
        detachedState.body === doc.body &&
        detachedState.width === view.innerWidth &&
        detachedState.height === view.innerHeight &&
        detachedState.scrollX === view.scrollX &&
        detachedState.scrollY === view.scrollY;
      if (canReattach) {
        const saved = detachedState;
        detachedState = null;
        plane = saved.plane;
        paintRoot = saved.paintRoot;
        for (const [host, entry] of saved.scrollPlanes) {
          if (host.isConnected) {
            host.append(entry.element);
            scrollPlanes.set(host, entry);
          }
        }
        for (const [node, state] of saved.owners) {
          if (!node.isConnected) continue;
          owners.set(node, state);
          if (saved.visible.has(node)) {
            visible.add(node);
          }
          if (saved.viewportOwners.has(node)) viewportOwners.add(node);
          intersection.observe(node);
        }
        // A wrapper can start clipping while Aurora is off without changing
        // the window size. Revalidate the saved hosts on the first frame.
        fullPaint = modalDirty = true;
        cachedForeground = saved.cachedForeground;
        lastModal = saved.lastModal;
        mount();
        schedule();
        const qsBtn = doc.getElementById('cgpt-qs-btn');
        if (qsBtn && !owners.has(qsBtn)) track(qsBtn);
      } else {
        detachedState = null;
        plane = doc.createElement('div');
        plane.id = planeId;
        plane.popover = 'manual';
        plane.inert = true;
        plane.setAttribute('aria-hidden', 'true');
        for (const [name, value] of Object.entries(planeStyle)) plane.style.setProperty(name, value, 'important');
        paintRoot = plane.attachShadow({ mode: 'closed' });
      }
      observe(doc.documentElement);
      resize.observe(doc.documentElement);
      doc.addEventListener('scroll', onScroll, options);
      doc.addEventListener('focusin', event => {
        if (lastModal || event.target?.matches?.('dialog, [role="dialog"], [role="alertdialog"]')) {
          modalDirty = true;
          schedule();
        } else if (visible.has(event.target)) {
          dirtyOwners.add(event.target);
          schedule();
        }
      }, options);
      doc.addEventListener('focusout', event => {
        if (lastModal) { modalDirty = true; schedule(); }
        else if (visible.has(event.target)) { dirtyOwners.add(event.target); schedule(); }
      }, options);
      for (const type of ['transitionrun', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationcancel']) {
        doc.addEventListener(type, onAnimation, options);
      }
      doc.addEventListener('beforetoggle', event => {
        if (event.target === plane || !event.target.matches?.('dialog, [popover]')) return;
        promote ||= event.newState === 'open';
        modalDirty = true;
        refresh(event.target);
      }, options);
      doc.addEventListener('fullscreenchange', () => { promote = true; modalDirty = true; fullPaint = true; schedule(); }, options);
      doc.addEventListener('visibilitychange', () => {
        if (!doc.hidden) refresh();
      }, options);
      view.addEventListener('resize', () => { fullPaint = true; schedule(); }, options);
      view.visualViewport?.addEventListener('resize', () => { fullPaint = true; schedule(); }, options);
      view.visualViewport?.addEventListener('scroll', () => {
        if (viewportOwners.size) {
          for (const node of viewportOwners) dirtyOwners.add(node);
          schedule();
        }
      }, options);
      doc.fonts?.addEventListener('loadingdone', () => { fullPaint = true; schedule(); }, options);
      if (canReattach) return;
      // Fast-path re-enable: restore previously tracked shadow owners without re-scanning
      // the full DOM with shadowSelectors.
      if (ownersSnapshot && ownersSnapshot.url === location.href && ownersSnapshot.body === doc.body) {
        const saved = ownersSnapshot.nodes;
        ownersSnapshot = null;
        fullPaint = true;
        modalDirty = true;
        for (let i = 0; i < saved.length; i++) {
          if (saved[i].isConnected) track(saved[i]);
        }
        schedule();
      } else {
        ownersSnapshot = null;
        refresh();
      }
    }

    function stop() {
      const canDetach = !!plane && owners.size > 0;
      if (canDetach) {
        detachedState = {
          url: location.href,
          body: doc.body,
          width: view.innerWidth,
          height: view.innerHeight,
          scrollX: view.scrollX,
          scrollY: view.scrollY,
          plane,
          paintRoot,
          scrollPlanes: new Map(scrollPlanes),
          owners: new Map(owners),
          visible: new Set(visible),
          viewportOwners: new Set(viewportOwners),
          cachedForeground,
          lastModal,
        };
      } else if (owners.size) {
        const nodes = [];
        for (const node of owners.keys()) if (node.isConnected) nodes.push(node);
        ownersSnapshot = nodes.length ? { url: location.href, body: doc.body, nodes } : null;
      }
      controller?.abort();
      controller = null;
      observer.disconnect();
      layoutObserver.disconnect();
      layoutPath.clear();
      resize.disconnect();
      intersection.disconnect();
      view.cancelAnimationFrame(frame);
      frame = 0;
      promote = prune = layoutChanged = false;
      watchLayout = true;
      fullPaint = modalDirty = true;
      lastModal = null;
      cachedForeground = new Set();
      observedSizes = new WeakMap();
      pending.clear();
      dirtyOwners.clear();
      viewportOwners.clear();
      owners.clear();
      for (const node of nativeSources) node.removeAttribute(nativeAttribute);
      nativeSources.clear();
      visible.clear();
      roots.clear();
      animations.clear();
      for (const { element } of scrollPlanes.values()) element.remove();
      scrollPlanes.clear();
      plane?.remove();
      plane = paintRoot = null;
    }

    return { start, refresh, observeShadowRoot, stop };
  }

  A.createGlassShadows = create;
  if (A.site) A.glassShadows = create({
    selectors: A.shadowSelectors?.[location.hostname],
    scrollContentShadows: A.site.id === 'chatgpt',
    siteModal: A.site.shadowModal,
  });
})();
