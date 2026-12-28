// modules/aurora/glass.js
// Tags dynamic ChatGPT UI nodes with `data-aurora-glass="true"` so CSS can apply a glass effect.
(() => {
  'use strict';

  const A = (window.AuroraExt = window.AuroraExt || {});
  A.glass = A.glass || {};

  const isEnabled = () => (A.isEnabled ? A.isEnabled() : true);

  const GLASS_SELECTORS_FAST = [
    // The signed-out Octane shell also runs at desktop widths.
    '#web-mobile-root form[data-mobile-composer]',
    /* Popups, Menus, Dialogs */
    // Shopping and entity details share the floating summary panel.
    '[data-summary-panel-variant], [class~="group/summary-panel"]',
    // Library/storage owns separate painted category and bulk-action shells.
    // Resolve their native paint instead of changing the tabs or their geometry.
    '[data-testid="artifacts-surface-top-controls"]',
    '[class*="_toolbarShell"]',
    '[class*="_refreshedStickyToolbarShell"]',
    '[data-testid="artifacts-surface-floating-selection-controls"]',
    '[data-testid="artifacts-surface-floating-selection-controls"] button',
    '[data-testid="artifacts-surface-top-controls"] button',
    '[data-theme="dark"][class*="Container-"] > [role="toolbar"][class*="Toolbar-"]',
    '[data-theme="dark"][class*="Container-"] > [role="toolbar"][class*="Toolbar-"] button',
    '[role="menu"]',
    '[role="dialog"]',
    '[role="listbox"][data-state="open"]',
    '[data-radix-menu-content][data-state="open"]',
    '[data-radix-popper-content-wrapper] > [role="menu"]',
    '[data-radix-popper-content-wrapper] > [role="dialog"]',
    '.popover.bg-token-main-surface-primary[data-radix-menu-content]',
    '.popover.bg-token-main-surface-primary[role="dialog"]',
    'div[role="dialog"][class*="shadow-long"]',
    '.popover.bg-token-main-surface-primary.max-w-xs',
    'div.sticky.top-14.bg-token-main-surface-primary',
    'textarea.bg-token-main-surface-primary.border-token-border-default',
    '.bg-token-main-surface-primary.sticky.top-\\[-1px\\]',
    'div.absolute.top-full > div.bg-surface-primary',
    'div.absolute.top-full > div[class*="bg-surface"]',
    /* Composer & Code Blocks */
    // Modern composers consume native material tokens in app-skin.css.
    // Their home layout wrapper has square corners; its inner body owns paint.
    '[data-composer-dark][data-composer-layout][role="presentation"]:not([data-composer-surface-variant])',
    '[class*="composer-surface-primary"]',
    '[data-testid="chatgpt-writing-block"]',
    '[data-markdown-copy="code-block"]',
    // DIL renders generated icon backplates and numeric summaries as native
    // boxes/cards, independently of Markdown and its utility-class surfaces.
    // The shared paint gate leaves transparent layout boxes untouched and
    // applies material only to the existing component that owns the fill.
    '[data-d-component="box"]',
    '[data-d-component="card"]',
    '[data-d-component="badge"]',
    '[data-d-component="button"]',
    '[data-d-component="pressable"]',
    '[data-composer-overlay-floating-ui] > div',
    'dialog[open]',
    '#octane-mobile-composer-actions-popover',
    '[class*="showcaseEmptyState-"]',
    '[class~="group/plugin"] > [class*="surface-"]',
    '[class~="group/plugin"] [class~="bg-surface"]',
    'button.bg-composer-primary',
    'button.bg-primary-solid',
    'button.btn-primary',
    'button[data-color="primary"][data-variant="solid"]',
    'form[data-chatgpt-composer] button:is([data-testid="send-button"], [data-testid="stop-button"], [data-testid*="stop-generating"], [aria-label="Start Voice" i], [aria-label="Send prompt" i], [aria-label="Send message" i], [aria-label="Send" i], [aria-label="Stop generating" i], [aria-label="Stop streaming" i], [aria-label="Stop response" i], [aria-label="Stop" i])',
    'div.relative.z-10.grow div.rounded-md',
    'button.btn.relative.btn-secondary.w-full',
    'div.bg-token-bg-primary.sticky.top-14.z-30',
    'div.absolute.start-0.top-2.hidden.h-full.items-end.bg-linear-to-r.from-white button',
    'div.absolute.end-0.top-2.hidden.h-full.bg-linear-to-l.from-white button',
    'div.bg-token-main-surface-primary.sticky.top-14.z-10 .absolute.end-0 button',
    'div.bg-token-main-surface-primary.sticky.top-14.z-10 .absolute.start-0 button',
    'a.gizmo-link, a[class*="gizmo-link"], div.grid a.group',
    /* Buttons & UI Elements */
    '#cgpt-qs-panel',
    '.py-3.px-3.rounded-3xl.bg-token-main-surface-tertiary',
    '.divide-token-border-default.bg-token-main-surface-primary.mx-1.mt-1',
    '.active\\:opacity-1.border-none.rounded-xl.flex.shadow-long.btn-secondary.relative.btn',
    '.shrink-0.btn-secondary.relative.btn',
    '.shrink-0.btn-danger-outline.relative.btn',
    '.justify-between.items-center.flex > .btn-small.btn-secondary.relative.btn',
    '.hover\\:cursor-pointer.cursor-default.me-0.my-0.btn-small.btn.btn-secondary',
    '.p-4.rounded-lg.justify-stretch.items-center.flex-col.w-full.flex.relative.bg-token-main-surface-primary',
    '.p-4.rounded-xl.my-4.bg-token-bg-tertiary.text-token-text-secondary',
    '.p-3.border.rounded-\\[10px\\].w-full.btn-secondary',
    'div.flex.w-full.items-center.gap-6.rounded-2xl.border.text-sm:not([class*="bg-token-surface-error"], [class*="bg-orange-400"], [class*="bg-green-500"])',
    '[role="tooltip"]',
    '.bg-token-bg-tooltip',
    /* Toast Notifications */
    '[data-sonner-toast]',
    '[data-radix-toast-viewport] > li',
    '[data-swipe-direction][role="status"]',
    '[data-toast]',
    '[data-testid="toast"]',
    '.Toastify__toast',
    /* Voice Mode Buttons (Icon & Expanded Pill) */
    'button.h-9.w-9.rounded-full.bg-black',
    '.h-9.rounded-full.bg-token-bg-accent-static',
  ];

  const GLASS_SELECTOR_FAST = GLASS_SELECTORS_FAST.join(',');

  const DISCOVERED = 'data-aurora-discovered-surface';
  const DATA_SURFACE = 'data-aurora-data-surface';
  const DATA_ROUTE = /^\/(?:(?:(?:[a-z]{2}(?:-[a-z]{2,8})?|g)\/)?health|finances?)(?:\/|$)/i;
  const IN_CHAT = '[data-message-author-role], [data-message-id]';
  const CHROME = 'header, [role="banner"], [role="toolbar"], [data-app-shell-titlebar], [data-app-shell-header-obstacle], [data-testid="chat-header"]';
  const ACTION = ':is(button, [role="button"], summary)';
  const DISCOVERABLE = [
    `:is(${CHROME}) ${ACTION}`,
    `${ACTION}[aria-haspopup]:not([aria-haspopup="false"], [aria-haspopup=""])`,
    '[role="alertdialog"], [role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"]',
    'dialog[open], :popover-open, [data-radix-popper-content-wrapper] > :first-child',
  ].join(',');
  const DISCOVERY_SCOPE = `${DISCOVERABLE}, [${DISCOVERED}]`;
  const DISCOVERY_EXCLUDED = `${A.ownedUI}, #history, [data-aurora-history], [data-message-author-role], [data-message-id], [data-dil-message-id], .markdown, .prose, pre, code, [contenteditable], [data-aurora-offscreen], [data-composer-surface-variant]`;
  // The titlebar wrapper already paints behind this icon button.
  const isWrappedTitlebarControl = node => {
    if (node.tagName !== 'BUTTON' || !node.classList.contains('rounded-lg')) return false;
    const parent = node.parentElement;
    if (!parent || parent.tagName !== 'DIV' || !parent.classList.contains('rounded-lg')) return false;
    if (!parent.classList.contains('bg-surface') && !parent.classList.contains('bg-surface/60')) return false;
    if (!parent.closest('[data-app-shell-titlebar]')) return false;
    const label = node.getAttribute('aria-label');
    if (!label) return false;
    if (/^new chat$/i.test(label)) return true;
    const path = node.querySelector('svg path');
    const d = path?.getAttribute('d') || '';
    return d.startsWith('M8.16675 2.50115') || d.startsWith('M6.33325 1.80775');
  };
  const EXISTING_GLASS = `[data-aurora-glass], [data-aurora-code-block], [data-aurora-surface], [data-aurora-image-viewer], [data-aurora-image-toolbar], [data-aurora-image-top-control], [data-composer-surface-variant], [${DATA_SURFACE}], .app-shell-left-panel`;
  A.glass.isDataRoute = () => DATA_ROUTE.test(location.pathname);

  let siteMarkerSnapshot = null;
  const siteMarkerNodes = new Map();
  function markNode(node, attr, val = 'true') {
    if (!node) return;
    A.utils.setAttribute(node, attr, val);
    let set = siteMarkerNodes.get(attr);
    if (!set) { set = new Set(); siteMarkerNodes.set(attr, set); }
    set.add(node);
  }

  const OPTIONAL_SITE_MARKERS = [
    '[data-app-shell-tab-panel-controller][data-tab-id^="image:"]',
    '[data-testid="modal-image-gen-lightbox"]',
    '[data-testid="image-preview-dismiss-area"]',
    '[data-floating-chat-surface]',
    '[data-testid="screen-threadFlyOut"]',
    '[class~="group/settings"]',
    '[data-codex-pricing-overlay]',
    'input[name="settings-search"]',
    'input[type="file"][accept*="webp" i]',
  ].join(',');

  function nonTranscriptRoots(transcript) {
    const roots = [];
    for (let cur = transcript; cur && cur !== document.body; cur = cur.parentElement) {
      const parent = cur.parentElement;
      if (!parent) break;
      for (let sib = parent.firstElementChild; sib; sib = sib.nextElementSibling) {
        if (sib !== cur && sib.id !== (A.config?.ID || 'cgpt-ambient-bg')) roots.push(sib);
      }
    }
    return roots;
  }

  function syncSiteMarkers(root = document, shellRoots = null) {
    const html = document.documentElement;
    const scopes = shellRoots || [root];
    const queryFirst = (sel) => {
      for (let i = 0; i < scopes.length; i++) {
        const s = scopes[i];
        const hit = s.matches?.(sel) ? s : s.querySelector?.(sel);
        if (hit) return hit;
      }
      return null;
    };

    const footer = queryFirst('[data-thread-scroll-footer]');
    if (footer?.parentElement) markNode(footer.parentElement, 'data-aurora-scroll-footer-host', '1');

    const track = queryFirst('.bg-background-mode-toggle-track');
    if (track?.parentElement?.getAttribute('role') === 'group') {
      markNode(track.parentElement, 'data-aurora-native-control', 'true');
      markNode(track.parentElement, 'data-aurora-mode-toggle', 'true');
    }

    // Header title host, title trigger, and New Chat wrapper (replaces heavy CSS :has()).
    const titlebar = root !== document && root.closest?.('[data-app-shell-titlebar]') || queryFirst('[data-app-shell-titlebar]');
    if (titlebar) {
      const titleBtn = titlebar.querySelector('button.text-conversation-title.px-conversation-title-inline');
      if (titleBtn) {
        const toolbar = titleBtn.closest('[data-app-shell-header-toolbar]');
        if (toolbar) {
          for (let cur = titleBtn.parentElement; cur && cur !== toolbar; cur = cur.parentElement) {
            if (cur.parentElement === toolbar && cur.tagName === 'DIV') {
              markNode(cur, 'data-aurora-title-host', 'true');
              break;
            }
          }
        }
      }
      const menuBtns = titlebar.querySelectorAll('button[aria-haspopup="menu"]');
      for (let i = 0; i < menuBtns.length; i++) {
        const b = menuBtns[i];
        const first = b.firstElementChild;
        if (first?.tagName === 'SPAN' && first.classList.contains('truncate') &&
            first.nextElementSibling?.tagName === 'SPAN' && first.nextElementSibling.classList.contains('size-3.5')) {
          markNode(b, 'data-aurora-title-trigger', 'true');
        }
      }
      const newChatBtns = titlebar.querySelectorAll('button.rounded-lg[aria-label]');
      for (let i = 0; i < newChatBtns.length; i++) {
        if (isWrappedTitlebarControl(newChatBtns[i])) {
          markNode(newChatBtns[i].parentElement, 'data-aurora-new-chat-wrap', 'true');
        }
      }
    }

    if (!shellRoots) {
      const bubbles = A.utils.matchingElements(root, '[data-user-message-bubble]');
      for (let i = 0; i < bubbles.length; i++) {
        const host = bubbles[i].parentElement?.closest('.user-message-bubble-color');
        if (host) markNode(host, 'data-aurora-bubble-host', '1');
      }
    }

    const unifiedForm = queryFirst('form[data-type="unified-composer"]');
    if (unifiedForm) {
      const legacy = !unifiedForm.querySelector('[data-composer-surface-variant]');
      if (legacy) markNode(unifiedForm, 'data-aurora-legacy-unified', 'true');
      else unifiedForm.removeAttribute('data-aurora-legacy-unified');
    }

    const settingsSearchById = document.getElementById('settings-search');
    if (settingsSearchById) {
      const panel = settingsSearchById.closest('.app-shell-left-panel');
      if (panel) markNode(panel, 'data-aurora-settings-sidebar', 'true');
    }

    // Single combined scan over shell scopes (skipping thousands of transcript nodes).
    let imageTab = null, hasLightboxModal = false, hasImagePreview = false, hasFloatingChat = false;
    let hasSettingsGroup = false, hasPetDialog = false, pricing = null;
    for (let s = 0; s < scopes.length; s++) {
      const scope = scopes[s];
      const found = scope.querySelectorAll ? scope.querySelectorAll(OPTIONAL_SITE_MARKERS) : [];
      for (let i = 0; i < found.length; i++) {
        const n = found[i];
        if (n.hasAttribute('data-app-shell-tab-panel-controller')) imageTab = n;
        else if (n.getAttribute('data-testid') === 'modal-image-gen-lightbox') hasLightboxModal = true;
        else if (n.getAttribute('data-testid') === 'image-preview-dismiss-area') hasImagePreview = true;
        else if (n.hasAttribute('data-floating-chat-surface')) hasFloatingChat = true;
        else if (n.getAttribute('data-testid') === 'screen-threadFlyOut') {
          const rail = n.closest('[data-side-pane-shell-rail], .bg-token-sidebar-surface-primary');
          if (rail) markNode(rail, 'data-aurora-flyout-rail', 'true');
        } else if (n.hasAttribute('data-codex-pricing-overlay')) pricing = n;
        else if (n.tagName === 'INPUT' && n.getAttribute('name') === 'settings-search') {
          const panel = n.closest('.app-shell-left-panel');
          if (panel) markNode(panel, 'data-aurora-settings-sidebar', 'true');
        } else if (n.tagName === 'INPUT' && n.type === 'file') hasPetDialog = true;
        else hasSettingsGroup = true;
      }
    }

    A.utils.toggleAttribute(html, 'data-aurora-image-tab', !!imageTab);
    const activeImageTab = imageTab && !imageTab.inert && imageTab.getAttribute('aria-hidden') !== 'true';
    A.utils.toggleAttribute(html, 'data-aurora-image-lightbox', !!(activeImageTab || hasLightboxModal));
    A.utils.toggleAttribute(html, 'data-aurora-image-preview', hasImagePreview);
    A.utils.toggleAttribute(html, 'data-aurora-floating-chat', hasFloatingChat);
    A.utils.toggleAttribute(html, 'data-aurora-pet-dialog', hasPetDialog);
    A.utils.toggleAttribute(html, 'data-aurora-settings-group', hasSettingsGroup);
    A.utils.toggleAttribute(html, 'data-aurora-mobile-root', !!document.getElementById('web-mobile-root'));

    if (pricing) {
      A.utils.setAttribute(html, 'data-aurora-pricing-overlay', pricing.getAttribute('data-state') === 'open' ? 'open' : '1');
      const hostRoot = pricing.closest('#root, #__next, #web-mobile-root');
      if (hostRoot) markNode(hostRoot, 'data-aurora-pricing-host', '1');
    } else if (html.hasAttribute('data-aurora-pricing-overlay')) {
      html.removeAttribute('data-aurora-pricing-overlay');
      const hosts = siteMarkerNodes.get('data-aurora-pricing-host');
      if (hosts) {
        for (const n of hosts) n.removeAttribute('data-aurora-pricing-host');
        hosts.clear();
      }
    }
  }

  function restoreSiteMarkers() {
    if (!siteMarkerSnapshot || siteMarkerSnapshot.url !== location.href || siteMarkerSnapshot.body !== document.body) {
      siteMarkerSnapshot = null;
      return false;
    }
    const { htmlAttrs, nodeAttrs } = siteMarkerSnapshot;
    siteMarkerSnapshot = null;
    const html = document.documentElement;
    for (let i = 0; i < htmlAttrs.length; i++) html.setAttribute(htmlAttrs[i][0], htmlAttrs[i][1]);
    for (let i = 0; i < nodeAttrs.length; i++) {
      const [node, attr, val] = nodeAttrs[i];
      if (!node.isConnected) continue;
      markNode(node, attr, val);
    }
    return true;
  }

  function tracksDiscoveryState(node) {
    return node.hasAttribute(DISCOVERED) ||
      (node.matches(`${CHROME}, ${DISCOVERABLE}`) && !node.closest(DISCOVERY_EXCLUDED));
  }

  function discoveryCandidates(root) {
    if (root.closest?.(DISCOVERY_EXCLUDED)) return A.utils.matchingElements(root, `[${DISCOVERED}]`);
    const found = new Set();
    // Query chrome containers first (1-2 small nodes) instead of matching every
    // button across the sidebar and conversation transcript.
    if (root.matches?.(DISCOVERY_SCOPE)) found.add(root);
    const chromeNodes = A.utils.matchingElements(root, CHROME);
    for (let i = 0; i < chromeNodes.length; i++) {
      const btns = chromeNodes[i].querySelectorAll(ACTION);
      for (let j = 0; j < btns.length; j++) found.add(btns[j]);
    }
    const popups = root.querySelectorAll?.(`${ACTION}[aria-haspopup]:not([aria-haspopup="false"], [aria-haspopup=""]) , [role="alertdialog"], [role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"], dialog[open], :popover-open, [data-radix-popper-content-wrapper] > :first-child, [${DISCOVERED}]`);
    if (popups) {
      for (let i = 0; i < popups.length; i++) {
        const p = popups[i];
        if (!p.closest('#history, [data-aurora-history]')) found.add(p);
      }
    }
    const enclosing = root.parentElement?.closest(DISCOVERY_SCOPE);
    if (enclosing) found.add(enclosing);
    const result = [];
    for (const node of found) {
      if (node.hasAttribute(DISCOVERED) || (!node.closest(DISCOVERY_EXCLUDED) && !node.hasAttribute('data-aurora-plane'))) {
        result.push(node);
      }
    }
    return result;
  }

  function tagDiscovered(nodes) {
    for (const node of nodes) {
      // Explicit integrations win. Only the element with a real fill can own
      // fallback glass, and a nested popup keeps its own fill without a filter.
      if (node.matches(DISCOVERABLE) && !node.matches(`[data-aurora-plane], ${EXISTING_GLASS}`) &&
          !isWrappedTitlebarControl(node) &&
          !node.closest(DISCOVERY_EXCLUDED) && A.material.hasSolidFill(node) && A.material.owner(node)) {
        A.utils.setAttribute(node, DISCOVERED, 'true');
        const nested = !!node.parentElement?.closest(OUTER_BLUR_HOST);
        if (nested) A.utils.setAttribute(node, 'data-aurora-nested', 'true');
        else node.removeAttribute('data-aurora-nested');
        A.material.trackTagged?.(node);
      } else if (node.hasAttribute(DISCOVERED)) {
        node.removeAttribute(DISCOVERED);
        node.removeAttribute('data-aurora-nested');
        if (!node.matches(EXISTING_GLASS)) node.removeAttribute('data-aurora-surface-edge');
      }
    }
  }

  function refreshDiscovery(root) {
    const nodes = discoveryCandidates(root);
    A.material.prepare(nodes, true, nodes);
    tagDiscovered(nodes);
    A.textFrost?.refreshState?.(nodes);
  }

  // Native popovers can toggle without a mutation. A transient hover or focus
  // fill measured during a DOM update must be released when the state ends.
  const interactionSurfaces = new Set();
  let discoveryFrame = 0;
  function refreshAfterInteraction(event) {
    if (!A.isActive()) return;
    const node = event.type === 'toggle' ? event.target.closest?.('[popover], dialog') :
      event.target.closest?.(`[${DISCOVERED}]${ACTION}`);
    if (!node || node.contains(event.relatedTarget)) return;
    interactionSurfaces.add(node);
    if (discoveryFrame) return;
    discoveryFrame = requestAnimationFrame(() => {
      discoveryFrame = 0;
      if (A.isActive()) {
        const nodes = [...interactionSurfaces].filter(node => node.isConnected);
        A.material.prepare(nodes, true, nodes);
        tagDiscovered(nodes);
        A.textFrost?.refreshState?.(nodes);
      }
      interactionSurfaces.clear();
    });
  }
  for (const event of ['toggle', 'pointerout', 'focusout']) {
    document.addEventListener(event, refreshAfterInteraction, { capture: true, passive: true });
  }

  const OUTER_BLUR_HOST = '.app-shell-left-panel, [data-composer-surface-variant], [data-aurora-glass="true"], [data-aurora-image-viewer="glass"], [role="dialog"], [role="menu"]';
  function tagPaintOwner(node, attribute = 'data-aurora-glass') {
    const owner = A.material.owner(node);
    if (owner !== node) {
      node.removeAttribute(attribute);
      node.removeAttribute('data-aurora-surface-edge');
      node.removeAttribute('data-aurora-nested');
    }
    if (owner) {
      A.utils.setAttribute(owner, attribute, 'true');
      const nested = !!owner.parentElement?.closest(OUTER_BLUR_HOST);
      if (nested) A.utils.setAttribute(owner, 'data-aurora-nested', 'true');
      else owner.removeAttribute('data-aurora-nested');
    }
    return owner;
  }

  const CODE_CONTENT_SELECTOR = [
    'div[data-message-author-role="assistant"] pre',
    '.agent-turn pre',
    '[data-chatgpt-search-unit-key$=":assistant"] pre',
    '[data-testid="chatgpt-writing-block"] pre',
    'div[data-message-author-role="assistant"] code[class*="language-"]',
    '.agent-turn code[class*="language-"]',
    '[data-chatgpt-search-unit-key$=":assistant"] code[class*="language-"]',
    '[data-testid="chatgpt-writing-block"] code[class*="language-"]',
    'div[data-message-author-role="assistant"] [class*="code-block"]',
    '.agent-turn [class*="code-block"]',
  ].join(',');

  const IMAGE_EDITOR_ACTION = /\bremove\s*(?:bg|background)\b/i;
  const IMAGE_CONTROL_SELECTOR = 'button, [role="button"], a[download]';
  let activeImageAction = null;
  let activeImageScope = null;
  let imageViewerFrame = 0;
  const imageViewerResizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (imageViewerFrame || !isEnabled()) return;
    imageViewerFrame = requestAnimationFrame(() => {
      imageViewerFrame = 0;
      if (activeImageAction?.isConnected && isEnabled()) tagImageViewer(activeImageAction);
      else clearImageViewerTracking();
    });
  }) : null;

  function clearImageViewerTracking() {
    if (imageViewerFrame) cancelAnimationFrame(imageViewerFrame);
    imageViewerFrame = 0;
    activeImageAction = null;
    activeImageScope = null;
    imageViewerResizeObserver?.disconnect();
    A.centralObserver?.setAttributeScope?.('image-viewer', null);
  }

  function trackImageViewer(action) {
    if (activeImageAction === action && activeImageScope?.contains(action)) return;
    activeImageAction = action;
    imageViewerResizeObserver?.disconnect();
    for (let node = action; node && node !== document.body && node.id !== 'root'; node = node.parentElement) {
      activeImageScope = node;
      imageViewerResizeObserver?.observe(node);
    }
    // Watch the viewer's own layout and backdrop updates through the shared observer.
    A.centralObserver?.setAttributeScope?.('image-viewer', activeImageScope, ['class', 'style'], (node) =>
      node.contains(activeImageAction) || node.hasAttribute('data-aurora-image-viewer') ||
      /(?:^|\s)bg-black(?:\/[^\s]+)?(?:\s|$)/.test(node.getAttribute('class') || '') ||
      (node.getAttribute('class') || '').includes('bg-[#000') || !!node.style?.backgroundColor);
  }

  function backgroundAlpha(node) {
    const channels = getComputedStyle(node).backgroundColor.match(/[\d.]+/g)?.map(Number);
    return channels?.length >= 3 ? (channels[3] ?? 1) : 0;
  }

  function tagImageToolbar(action, viewerRoot) {
    const compactAncestors = [];
    for (let node = action.parentElement; node && node !== viewerRoot && node !== document.body; node = node.parentElement) {
      const rect = node.getBoundingClientRect();
      if (rect.width > Math.min(innerWidth * 0.85, 1200) || rect.height > 96) break;
      if (rect.width >= 180 && rect.height >= 28 && node.querySelectorAll(IMAGE_CONTROL_SELECTOR).length >= 4) {
        compactAncestors.push(node);
      }
    }
    compactAncestors.reverse();
    const toolbar = compactAncestors.find(node => A.material.owner(node) === node);
    if (!toolbar) return;
    toolbar.dataset.auroraImageToolbar = 'glass';
    const toolbarRect = toolbar.getBoundingClientRect();
    for (const node of toolbar.querySelectorAll('div, section')) {
      const rect = node.getBoundingClientRect();
      if (rect.width >= toolbarRect.width * 0.7 && rect.height >= toolbarRect.height * 0.7 && backgroundAlpha(node) > 0.3) {
        node.dataset.auroraImageToolbar = 'clear';
      }
    }
  }

  function tagImageTopControls(root = document) {
    if (innerWidth < 700) return;
    const controls = [];
    if (root?.nodeType === 1) {
      const ownControl = root.closest?.(IMAGE_CONTROL_SELECTOR);
      if (ownControl) controls.push(ownControl);
    }
    root?.querySelectorAll?.(IMAGE_CONTROL_SELECTOR).forEach((control) => controls.push(control));
    for (const control of controls) {
      if (control.querySelector(IMAGE_CONTROL_SELECTOR) || control.closest('[data-aurora-image-toolbar]')) continue;
      const header = control.closest('[data-testid="viewer-header"]');
      const rect = control.getBoundingClientRect();
      const onLeft = rect.left >= 42 && rect.left <= Math.min(350, innerWidth * 0.28);
      const onRight = rect.right >= innerWidth - 380;
      if (!header) {
        if (rect.top < 0 || rect.top > 70 || rect.width < 20 || rect.width > 180 ||
            rect.height < 20 || rect.height > 56 || (!onLeft && !onRight)) continue;
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (!hit || !control.contains(hit)) continue;
      }
      const owner = A.material.owner(control);
      if (owner !== control) control.removeAttribute('data-aurora-image-top-control');
      if (!owner) continue;
      owner.dataset.auroraImageTopControl = 'true';
      if (header) {
        for (let node = control.parentElement; node && node !== header; node = node.parentElement) {
          if (!node.matches(IMAGE_CONTROL_SELECTOR)) node.dataset.auroraImageControlGroup = 'clear';
        }
        continue;
      }
      for (let node = control.parentElement, depth = 0; node && depth < 3; node = node.parentElement, depth += 1) {
        const parentRect = node.getBoundingClientRect();
        if (parentRect.width > 190 || parentRect.height > 60 || parentRect.top > 70) break;
        const style = getComputedStyle(node);
        const hasSurface = backgroundAlpha(node) > 0.01 || style.boxShadow !== 'none' ||
          style.backdropFilter !== 'none' || style.webkitBackdropFilter !== 'none' ||
          style.outlineStyle !== 'none' || parseFloat(style.borderTopWidth) > 0;
        if (parentRect.width > 0 && hasSurface) node.dataset.auroraImageControlGroup = 'clear';
      }
    }
  }

  function tagImageViewer(root = document, candidates = null) {
    if (activeImageAction && !activeImageAction.isConnected) clearImageViewerTracking();
    const buttons = new Set();
    if (root?.nodeType === 1) {
      const ownButton = root.closest?.('button, [role="button"]');
      if (ownButton) buttons.add(ownButton);
    }
    const discovered = candidates || root?.querySelectorAll?.('button, [role="button"]') || [];
    for (const button of discovered) {
      if (button.matches('button, [role="button"]')) buttons.add(button);
    }
    if (activeImageAction && !buttons.has(activeImageAction) &&
        (root === document || activeImageScope?.contains(root) || root?.contains?.(activeImageAction))) {
      buttons.add(activeImageAction);
    }

    let foundViewer = false;
    for (const button of buttons) {
      const aria = button.getAttribute('aria-label');
      const title = button.getAttribute('title');
      let matched = (aria && IMAGE_EDITOR_ACTION.test(aria)) || (title && IMAGE_EDITOR_ACTION.test(title));
      if (!matched) {
        const text = button.textContent;
        if (text && text.length < 64 && IMAGE_EDITOR_ACTION.test(text)) matched = true;
      }
      if (!matched) continue;
      trackImageViewer(button);

      const imagePanel = button.closest('[data-app-shell-tab-panel-controller][data-tab-id^="image:"]');
      const paneFrame = imagePanel?.closest('[data-app-shell-pane-frame]');
      let viewerRoot = imagePanel || button;
      while (!imagePanel && viewerRoot && viewerRoot !== document.body && viewerRoot.id !== 'root') {
        const rect = viewerRoot.getBoundingClientRect();
        if ((viewerRoot.offsetWidth || rect.width) >= innerWidth * 0.65 &&
            (viewerRoot.offsetHeight || rect.height) >= innerHeight * 0.65) break;
        viewerRoot = viewerRoot.parentElement;
      }
      if (!viewerRoot || viewerRoot === document.body || viewerRoot.id === 'root') continue;

      foundViewer = true;
      tagImageToolbar(button, viewerRoot);

      if (paneFrame) {
        // The pane frame is the opaque outer backdrop. It owns the only viewer blur.
        paneFrame.dataset.auroraImageViewer = 'glass';
        for (let node = button.parentElement; node && node !== paneFrame; node = node.parentElement) {
          const rect = node.getBoundingClientRect();
          if ((node.offsetWidth || rect.width) >= innerWidth * 0.65 &&
              (node.offsetHeight || rect.height) >= innerHeight * 0.65) {
            node.dataset.auroraImageViewer = 'clear';
          }
        }
        paneFrame.querySelectorAll('[data-aurora-image-viewer="glass"]').forEach(node => {
          node.dataset.auroraImageViewer = 'clear';
        });
        break;
      }

      const darkStages = [];
      let searchRoot = viewerRoot;
      while (searchRoot && searchRoot.id !== 'root' && searchRoot !== document.body) {
        for (const node of [searchRoot, ...searchRoot.querySelectorAll('div, main, section')]) {
          const rect = node.getBoundingClientRect();
          if ((node.offsetWidth || rect.width) < innerWidth * 0.65 ||
              (node.offsetHeight || rect.height) < innerHeight * 0.65) continue;
          const className = node.getAttribute('class') || '';
          const nativeBlack = /(?:^|\s)bg-black(?:\/[^\s]+)?(?:\s|$)/.test(className) || className.includes('bg-[#000');
          const channels = getComputedStyle(node).backgroundColor.match(/[\d.]+/g)?.map(Number);
          const opaqueDark = channels?.length >= 3 && channels.slice(0, 3).every((value) => value <= 48) &&
            (channels.length === 3 || channels[3] >= 0.9);
          if (!nativeBlack && !opaqueDark && !node.hasAttribute('data-aurora-image-viewer')) continue;
          if (!darkStages.includes(node)) darkStages.push(node);
        }
        searchRoot = searchRoot.parentElement;
      }
      darkStages.forEach((node) => {
        const hasNestedStage = darkStages.some((other) => other !== node && node.contains(other));
        node.dataset.auroraImageViewer = hasNestedStage ? 'clear' : 'glass';
      });
      break;
    }
    const activeToolbar = document.querySelector('[data-aurora-image-toolbar="glass"]');
    if (foundViewer || activeToolbar) {
      const toolbarRect = activeToolbar?.getBoundingClientRect();
      if (foundViewer || (toolbarRect?.width >= 180 && toolbarRect?.height >= 28)) {
        tagImageTopControls(foundViewer ? document : root);
      }
    }
  }

  function codePaintCandidates(root) {
    const groups = [];
    const starts = new Set();
    const candidates = new Map();
    for (const content of A.utils.matchingElements(root, CODE_CONTENT_SELECTOR)) {
      if (content.closest('[data-testid="chatgpt-writing-block"]')) continue;
      const turn = content.closest('div[data-message-author-role="assistant"]') ||
        content.closest('.agent-turn') || content.closest('[data-chatgpt-search-unit-key$=":assistant"]');
      const wrappers = [];
      let wrapper = content.tagName === 'PRE' ? content.parentElement : content;
      if (starts.has(wrapper)) continue;
      starts.add(wrapper);
      for (let depth = 0; wrapper && wrapper !== turn && depth < 5; depth += 1, wrapper = wrapper.parentElement) {
        if (!candidates.has(wrapper)) candidates.set(wrapper,
          /(code|contain-inline-size|bg-token|bg-surface)/i.test(wrapper.getAttribute('class') || '') ||
          !!wrapper.querySelector('button[aria-label*="copy" i], button[title*="copy" i], button[aria-label*="download" i], button[title*="download" i], button[aria-label*="edit" i], button[title*="edit" i]'));
        if (candidates.get(wrapper)) wrappers.push(wrapper);
      }
      groups.push(wrappers);
    }
    return groups;
  }

  function tagCodeBlocks(root = document, groups = codePaintCandidates(root)) {
    for (const wrappers of groups) {
      for (const wrapper of wrappers) {
        const owner = A.material.owner(wrapper);
        if (!owner) continue;
        A.utils.setAttribute(owner, 'data-aurora-code-block', 'true');
        break;
      }
    }
  }

  // Work's Outputs/Sources panel uses ordinary native rows. Surface discovery
  // stays independent of the promotion scanner's protected-content boundaries.
  function workContextPanels(root, controls) {
    const panels = new Set();
    const sourceRow = '[class~="group/add-source-row"]';
    const excluded = `${A.ownedUI}, #app-shell-sidebar, nav, #history, [data-message-author-role], [data-message-id], .prose, .markdown, pre, code`;
    const anchors = new Set(A.utils.matchingElements(root, sourceRow));
    for (const node of controls) {
      if (node.closest(excluded)) continue;
      const text = node.textContent;
      if (!text || text.length > 40) continue;
      const label = text.replace(/\s+/g, ' ').trim();
      if (/^(?:Outputs|Sources|Create file or site)$/i.test(label)) anchors.add(node);
    }
    if (root?.nodeType === 1) {
      const panel = root.closest('[data-aurora-work-context="panel"]');
      if (panel) panels.add(panel);
    }
    for (const anchor of anchors) {
      if (anchor.closest(excluded)) continue;
      const nativeSourceRow = anchor.matches(sourceRow);
      for (let node = anchor.parentElement, depth = 0; node && depth < 6; node = node.parentElement, depth++) {
        if (node.matches('body, main, #root, #web-mobile-root, [data-app-shell-frame], [data-app-shell-main-surface]')) break;
        if (!node.matches('div, section, aside') || !node.classList.contains('border')) continue;
        const text = node.textContent || '';
        if (nativeSourceRow || (/\bOutputs\b/i.test(text) && /\bSources\b/i.test(text))) {
          panels.add(node);
          break;
        }
      }
    }
    return [...panels].map(panel => ({ panel, layers: [...panel.querySelectorAll(
      'div[class*="bg-"], section[class*="bg-"], header[class*="bg-"], button, [role="button"]'
    )].filter(node => !node.closest(excluded)) }));
  }

  function tagWorkContext(groups) {
    for (const { panel, layers } of groups) {
      const owner = tagPaintOwner(panel);
      if (!owner) continue;
      A.utils.setAttribute(owner, 'data-aurora-work-context', 'panel');
      for (const layer of layers) {
        const rowOwner = A.material.owner(layer);
        if (rowOwner && rowOwner !== owner && owner.contains(rowOwner)) {
          // The section owns the backdrop. Row fills retain their native shape
          // while revealing that glass instead of stacking multiple filters.
          A.utils.setAttribute(rowOwner, 'data-aurora-work-context', 'row');
        }
      }
    }
  }


  function tagLibraryHeader(root) {
    // Identify the Sites results panel. Page headers are painted directly in CSS.
    const stickyHeader = '[data-sticky="true"], [data-scroll-collapse][data-sticky]';
    const search = 'input[id^="library-search-"], input#appgen-site-search';
    const headers = new Set();
    if (root?.nodeType === 1) {
      const header = root.closest(stickyHeader);
      if (header) headers.add(header);
    }
    for (const input of A.utils.matchingElements(root, search)) {
      const header = input.closest(stickyHeader);
      if (header) headers.add(header);
    }
    for (const header of headers) {
      if (header.querySelector(search)) {
        A.utils.setAttribute(header, 'data-aurora-library-header', 'true');
      }
    }
  }

  // The model fallback notice is rendered inside a conversation turn without
  // a stable notice role. Follow its native text to the first painted ancestor.
  const FALLBACK_PRUNE = `${A.ownedUI}, #app-shell-sidebar, nav, aside, header, form, .markdown, .prose, pre, code, [contenteditable], [data-message-author-role="user"]`;
  function modelFallbackCandidates(root) {
    if (root.nodeType === 1 && root.closest(FALLBACK_PRUNE)) return [];
    const groups = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === 1) return node.matches(FALLBACK_PRUNE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        const v = node.nodeValue;
        return v && v.length >= 25 && (v.includes('demand') || v.includes('Demand')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!/advanced models are in high demand/i.test(text.nodeValue || '')) continue;
      const parent = text.parentElement;
      if (!parent) continue;
      const candidates = [];
      for (let node = parent, depth = 0; node && depth < 6; node = node.parentElement, depth++) {
        if (node.matches('article, main, body, [data-message-author-role]')) break;
        const copy = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (copy.length > 400) break;
        if (/different model was used/i.test(copy)) candidates.push(node);
      }
      if (candidates.length) groups.push(candidates);
    }
    return groups;
  }

  // Support and helpline notices can sit inside a conversation turn as native
  // cards or DIL widgets. Follow non-prose actions to their outer banner owner.
  const SUPPORT_BANNER_COPY = /(?:would it help to have extra support|adding a trusted contact|reach out to .+ trusted contact|help is available.*(?:988|crisis|lifeline|helpline))/i;
  const SUPPORT_EXCLUDED = `${A.ownedUI}, #app-shell-sidebar, nav, aside, header, form, .markdown, .prose, pre, code, [contenteditable], [aria-label="Response actions" i]`;
  function supportBannerCandidates(root) {
    const groups = [];
    const seen = new Set();
    const buttons = root.querySelectorAll?.('[data-message-author-role="assistant"] button, .agent-turn button') || [];
    for (let i = 0; i < buttons.length; i++) {
      const control = buttons[i];
      if (!control.isConnected || control.closest(SUPPORT_EXCLUDED)) continue;
      const turn = control.closest('[data-message-author-role], [data-message-id], [data-testid^="conversation-turn-"], article[data-turn]');
      if (!turn || turn.getAttribute('data-message-author-role') === 'user' || turn.getAttribute('data-turn') === 'user') continue;
      const candidates = [];
      for (let node = control.parentElement, depth = 0; node && node !== turn && depth < 8; node = node.parentElement, depth++) {
        if (node.matches('article, main, body, [data-message-author-role], [data-message-id], [data-testid^="conversation-turn-"], [data-turn-id], [data-turn-id-container], [data-virtualized-turn-content]')) break;
        if (seen.has(node)) break;
        const raw = node.textContent || '';
        if (raw.length > 750) break;
        if (SUPPORT_BANNER_COPY.test(raw) && node.matches('[class*="rounded-"], .border, [class*="bg-"]') &&
            !node.querySelector('[data-message-author-role], [data-message-id], [aria-label="Response actions" i]')) {
          candidates.push(node);
        }
      }
      if (candidates.length) {
        candidates.reverse();
        candidates.forEach(node => seen.add(node));
        groups.push(candidates);
      }
    }
    return groups;
  }

  function sectionSurfaceCandidates(root) {
    // These sections share native card/control components but not a fixed
    // utility or CSS-module name. Inspect their existing paint and edge rather
    // than turning transparent layout containers into new glass panels.
    const health = /^\/health(?:\/|$)/.test(location.pathname);
    if (!health && !/^\/(?:study(?:-mode)?|learn|plugins|skills)(?:\/|$)/.test(location.pathname)) return [];
    const selector = health ? 'a, button, span, input' : 'div, section, article, ul, li, a, button, span, input';
    return A.utils.matchingElements(root, selector).filter(node =>
      node.closest('main, [data-app-shell-focus-area="main"]') &&
      !node.closest(`${A.ownedUI}, pre, code, [data-message-author-role], [data-message-id], [data-dil-message-id]`) &&
      !node.matches('[data-app-shell-focus-area], [data-app-shell-main-surface]'));
  }

  function dataSurfaceCandidates(root, dataRoute) {
    if (!dataRoute) return A.utils.matchingElements(root, `[${DATA_SURFACE}]`);
    return A.utils.matchingElements(root, `div, section, article, table, ul, li, [${DATA_SURFACE}]`).filter(node =>
      node.hasAttribute(DATA_SURFACE) || isDataSurface(node));
  }

  function isDataSurface(node) {
    return node.closest('main, [data-app-shell-focus-area="main"]') &&
      !node.closest(`${A.ownedUI}, ${IN_CHAT}, pre, code, [role="img"]`) &&
      !node.matches('[data-aurora-plane], [data-app-shell-focus-area], [data-app-shell-main-surface], [role="tabpanel"]');
  }

  // Lightweight per-turn tagging: a conversation turn only contains DIL components,
  // code blocks, writing blocks, edit forms, or occasional support/fallback notices.
  const TURN_FAST_SELECTOR = [
    '[data-d-component="box"]', '[data-d-component="card"]', '[data-d-component="badge"]',
    '[data-d-component="button"]', '[data-d-component="pressable"]',
    '[data-markdown-copy="code-block"]', '[data-testid="chatgpt-writing-block"]',
    'pre', 'button.btn-secondary', 'button.btn-primary',
    '[data-testid="trusted-contact-disclaimer-actions"]',
    'textarea:not([readonly]):not([disabled])', '[contenteditable="true"]',
  ].join(',');

  function tagTurn(turn) {
    if (!turn?.isConnected) return;
    const isUser = turn.getAttribute('data-turn') === 'user';
    if (isUser) {
      const bubble = turn.querySelector('[data-user-message-bubble]');
      const host = bubble?.parentElement?.closest('.user-message-bubble-color');
      if (host) markNode(host, 'data-aurora-bubble-host', '1');
    }
    const isAssistant = !isUser;
    const found = turn.querySelectorAll(TURN_FAST_SELECTOR);
    if (!found.length) return;
    const glassTargets = [];
    const codeTargets = [];
    let hasEditor = false;
    let hasDisclaimer = false;
    for (let i = 0; i < found.length; i++) {
      const n = found[i];
      if (n.tagName === 'PRE') {
        if (isAssistant) codeTargets.push(n);
      } else if (n.tagName === 'TEXTAREA' || n.hasAttribute('contenteditable')) {
        hasEditor = true;
      } else if (n.getAttribute('data-testid') === 'trusted-contact-disclaimer-actions') {
        hasDisclaimer = true;
      } else {
        glassTargets.push(n);
      }
    }
    const editors = hasEditor ? A.material.editorCandidates(turn) : [];
    const code = codeTargets.length ? codePaintCandidates(turn) : [];
    const extras = hasDisclaimer ? [...hintOwners(turn, false)] : [];
    const allPrepare = [...glassTargets, ...extras];
    for (let i = 0; i < editors.length; i++) allPrepare.push(...editors[i]);
    for (let i = 0; i < code.length; i++) allPrepare.push(...code[i]);
    if (allPrepare.length) A.material.prepare(allPrepare, false);
    for (let i = 0; i < glassTargets.length; i++) tagPaintOwner(glassTargets[i]);
    for (let i = 0; i < extras.length; i++) tagPaintOwner(extras[i]);
    if (editors.length) A.material.tagEditors(editors);
    if (code.length) tagCodeBlocks(turn, code);
  }

  const deferredTurns = new Set();
  let deferredTurnsSnapshot = null;
  let turnIdleHandle = 0;
  const turnObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    if (!isEnabled()) return;
    for (let i = 0; i < entries.length; i++) {
      if (!entries[i].isIntersecting) continue;
      const turn = entries[i].target;
      turnObserver.unobserve(turn);
      if (deferredTurns.delete(turn) && turn.isConnected) tagTurn(turn);
    }
  }, { rootMargin: '500px 0px' }) : null;

  function drainDeferredTurns() {
    turnIdleHandle = 0;
    if (!isEnabled() || !deferredTurns.size) return;
    const deadline = performance.now() + 2;
    let count = 0;
    for (const turn of deferredTurns) {
      deferredTurns.delete(turn);
      turnObserver?.unobserve(turn);
      if (turn.isConnected) tagTurn(turn);
      if (++count >= 4 || performance.now() >= deadline) break;
    }
    if (deferredTurns.size && isEnabled()) {
      turnIdleHandle = A.utils.safeRequestIdleCallback(drainDeferredTurns, { timeout: 250 });
    }
  }

  function clearDeferredTurns() {
    turnObserver?.disconnect();
    deferredTurns.clear();
    if (turnIdleHandle) {
      A.utils.cancelIdleCallback(turnIdleHandle);
      turnIdleHandle = 0;
    }
  }

  function tagSubtree(root, initial) {
    const controls = A.upgrade.tagElements(root);
    const elements = new Set([...A.utils.matchingElements(root, GLASS_SELECTOR_FAST), ...hintOwners(root, initial)]);
    // Bottom-up tooltip wrapper lookup replaces the :has(> [role="tooltip"]) selector.
    for (const tip of A.utils.matchingElements(root, '[role="tooltip"]:not([data-side])')) {
      const parent = tip.parentElement;
      if (parent && parent.hasAttribute('data-side') &&
          parent.getAttribute('data-state')?.endsWith('open') &&
          parent.parentElement?.hasAttribute('data-radix-popper-content-wrapper')) {
        markNode(parent, 'data-aurora-tooltip-host', 'true');
        if (parent.classList.contains('bg-black')) elements.add(parent);
      }
    }
    const code = codePaintCandidates(root);
    const workContext = workContextPanels(root, controls);
    const modelFallback = modelFallbackCandidates(root);
    const supportBanners = supportBannerCandidates(root);
    const editors = A.material.editorCandidates(root);
    const sectionSurfaces = sectionSurfaceCandidates(root);
    const dataRoute = A.glass.isDataRoute();
    const dataSurfaces = dataSurfaceCandidates(root, dataRoute);
    const discovered = discoveryCandidates(root);
    A.material.prepare([...elements, ...editors.flat(), ...sectionSurfaces, ...dataSurfaces, ...code.flat(), ...modelFallback.flat(), ...supportBanners.flat(), ...workContext.flatMap(({ panel, layers }) => [panel, ...layers]), ...discovered], true);
    for (const el of elements) {
      tagPaintOwner(el);
    }

    A.material.tagEditors(editors);
    for (const node of sectionSurfaces) {
      if (A.material.isPainted(node, true)) tagPaintOwner(node);
    }
    for (const node of dataSurfaces) {
      if (dataRoute && isDataSurface(node) && !node.hasAttribute('data-aurora-glass') &&
          A.material.hasSolidFill(node) && A.material.isPainted(node, true)) {
        tagPaintOwner(node, DATA_SURFACE);
      } else if (node.hasAttribute(DATA_SURFACE)) {
        node.removeAttribute(DATA_SURFACE);
        if (!node.matches(EXISTING_GLASS)) node.removeAttribute('data-aurora-surface-edge');
      }
    }

    tagCodeBlocks(root, code);
    for (const candidates of modelFallback) {
      for (const candidate of candidates) if (tagPaintOwner(candidate)) break;
    }
    for (const candidates of supportBanners) {
      for (const candidate of candidates) if (tagPaintOwner(candidate)) break;
    }
    tagWorkContext(workContext);
    // Only scan image viewer when an image tab/dialog/button could actually exist.
    if (document.documentElement.hasAttribute('data-aurora-image-tab') ||
        document.documentElement.hasAttribute('data-aurora-image-lightbox') ||
        activeImageAction || root !== document) {
      tagImageViewer(root, controls);
    }
    tagLibraryHeader(root);
    tagDiscovered(discovered);
    tagMainCanvas();
  }

  function isOpaqueCanvasColor(color) {
    if (!color || color === 'transparent') return false;
    const alpha = color.includes('/') ? color.split('/').pop().slice(0, -1).trim() :
      color.startsWith('rgba(') ? color.slice(5, -1).split(',').pop().trim() : '1';
    return parseFloat(alpha) >= (alpha.endsWith('%') ? 50 : 0.5);
  }

  function tagMainCanvas() {
    const surface = document.querySelector('[data-app-shell-main-surface], [data-app-shell-focus-area="main"], main');
    if (!surface) return;
    const sr = surface.getBoundingClientRect();
    if (sr.width < 320 || sr.height < 320) return;
    const minW = sr.width * 0.85;
    const minH = sr.height * 0.85;
    const next = new Set();
    const walk = (parent, depth) => {
      if (depth > 6) return;
      for (let i = 0; i < parent.children.length; i++) {
        const node = parent.children[i];
        if (!node.matches('div, main, section')) continue;
        if (node.matches(`${A.ownedUI}, [data-aurora-glass], [data-composer-surface-variant], [role="dialog"], dialog, [data-message-author-role], [data-message-id], form`)) continue;
        const rect = node.getBoundingClientRect();
        if (rect.width < minW || rect.height < minH) continue;
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.backgroundImage !== 'none') continue;
        const rounded = parseFloat(style.borderTopLeftRadius) > 0 || parseFloat(style.borderTopRightRadius) > 0 ||
          parseFloat(style.borderBottomLeftRadius) > 0 || parseFloat(style.borderBottomRightRadius) > 0;
        if (!rounded && (node.getAttribute('data-aurora-canvas') === 'true' || isOpaqueCanvasColor(style.backgroundColor))) {
          next.add(node);
        }
        walk(node, depth + 1);
      }
    };
    walk(surface, 0);
    for (const prev of document.querySelectorAll('[data-aurora-canvas="true"]')) {
      if (!next.has(prev)) prev.removeAttribute('data-aurora-canvas');
    }
    for (const node of next) {
      A.utils.setAttribute(node, 'data-aurora-canvas', 'true');
    }
  }

  function tag(root = document, initial = false) {
    if (!isEnabled()) return;
    // Fast-path re-enable: restore previously computed native-paint tags & markers in O(tagged)
    // without running full-DOM queries or forcing style recalculations.
    if (initial && root === document && A.material.restoreSnapshot?.()) {
      if (!restoreSiteMarkers()) syncSiteMarkers(root);
      A.upgrade.tagElements(root, true);
      if (deferredTurnsSnapshot && deferredTurnsSnapshot.url === location.href && deferredTurnsSnapshot.body === document.body) {
        for (const turn of deferredTurnsSnapshot.turns) {
          if (turn.isConnected) {
            deferredTurns.add(turn);
            turnObserver?.observe(turn);
          }
        }
        if (deferredTurns.size) turnIdleHandle = A.utils.safeRequestIdleCallback(drainDeferredTurns, { timeout: 250 });
      }
      deferredTurnsSnapshot = null;
      return;
    }
    // Viewport-first O(1) tagging on conversations: find the transcript container
    // in O(1) so neither syncSiteMarkers nor tagSubtree scans thousands of offscreen turns.
    if (initial && root === document && turnObserver) {
      const transcript = document.querySelector('[data-thread-user-message-navigation-content]');
      const turns = transcript && transcript.children.length > 6 ? transcript.children : null;
      if (turns) {
        clearDeferredTurns();
        const shellRoots = nonTranscriptRoots(transcript);
        syncSiteMarkers(root, shellRoots);
        for (let i = 0; i < shellRoots.length; i++) tagSubtree(shellRoots[i], true);
        const edge = 3;
        for (let i = 0; i < edge; i++) tagTurn(turns[i]);
        for (let i = turns.length - edge; i < turns.length; i++) tagTurn(turns[i]);
        for (let i = edge; i < turns.length - edge; i++) {
          deferredTurns.add(turns[i]);
          turnObserver.observe(turns[i]);
        }
        turnIdleHandle = A.utils.safeRequestIdleCallback(drainDeferredTurns, { timeout: 250 });
        return;
      }
    }
    syncSiteMarkers(root);
    tagSubtree(root, initial);
  }

  let pausedDeferredTurns = null;
  function pause() {
    pausedDeferredTurns = deferredTurns.size ? [...deferredTurns] : null;
    clearDeferredTurns();
    if (discoveryFrame) cancelAnimationFrame(discoveryFrame);
    discoveryFrame = 0;
    interactionSurfaces.clear();
  }

  function resume() {
    if (!pausedDeferredTurns) return;
    const turns = pausedDeferredTurns;
    pausedDeferredTurns = null;
    for (let i = 0; i < turns.length; i++) {
      if (turns[i].isConnected) {
        deferredTurns.add(turns[i]);
        turnObserver?.observe(turns[i]);
      }
    }
    if (deferredTurns.size) turnIdleHandle = A.utils.safeRequestIdleCallback(drainDeferredTurns, { timeout: 250 });
  }

  const HTML_MARKERS = ['data-aurora-image-tab', 'data-aurora-image-lightbox', 'data-aurora-image-preview',
    'data-aurora-floating-chat', 'data-aurora-pet-dialog', 'data-aurora-settings-group', 'data-aurora-mobile-root', 'data-aurora-pricing-overlay'];
  function untag(root = document) {
    if (root === document || root?.contains?.(activeImageAction)) clearImageViewerTracking();
    if (root === document) {
      deferredTurnsSnapshot = deferredTurns.size ? { url: location.href, body: document.body, turns: [...deferredTurns] } : null;
      clearDeferredTurns();
      if (discoveryFrame) cancelAnimationFrame(discoveryFrame);
      discoveryFrame = 0;
      interactionSurfaces.clear();
      const html = document.documentElement;
      const htmlAttrs = [];
      for (let i = 0; i < HTML_MARKERS.length; i++) {
        const val = html.getAttribute(HTML_MARKERS[i]);
        if (val !== null) {
          htmlAttrs.push([HTML_MARKERS[i], val]);
          html.removeAttribute(HTML_MARKERS[i]);
        }
      }
      const nodeAttrs = [];
      for (const [attr, set] of siteMarkerNodes) {
        for (const node of set) {
          if (!node.isConnected) continue;
          const val = node.getAttribute(attr);
          if (val !== null) {
            nodeAttrs.push([node, attr, val]);
            node.removeAttribute(attr);
          }
        }
        set.clear();
      }
      siteMarkerSnapshot = { url: location.href, body: document.body, htmlAttrs, nodeAttrs };
    }
    A.material.clear(root, [...A.material.attributes, 'data-aurora-image-viewer', 'data-aurora-image-control-group', 'data-aurora-work-context', 'data-aurora-search-host', 'data-aurora-support-banner']);
  }

  // Find small identifying controls once, then follow their existing owners.
  // This replaces broad :has() queries and five repeated descendant scans.
  const HINTS = 'ul[class*="divide-y"], input#search, input[placeholder="Search plugins" i], #mobile-composer-prompt, [data-testid="project-modal-trigger"], [data-testid="trusted-contact-disclaimer-actions"]';
  function hintOwners(root, initial) {
    const owners = new Set();
    for (const node of A.utils.matchingElements(root, HINTS)) {
      let owner = null;
      if (node.matches('ul[class*="divide-y"]')) {
        if (initial) {
          for (let parent = node.parentElement; parent; parent = parent.parentElement) {
            if (parent.matches('div.bg-token-bg-primary.w-full.block')) owners.add(parent);
          }
        } else owner = node.closest('div.bg-token-bg-primary.w-full.block') || node.closest('div.bg-token-bg-primary');
      } else if (node.id === 'search') {
        owner = node.closest('div[role="dialog"]') || node.closest('.popover');
        const box = node.closest('.rounded-md.border') || node.parentElement?.parentElement;
        if (box?.tagName === 'DIV') A.utils.setAttribute(box, 'data-aurora-search-host', 'true');
      } else if (node.matches('input[placeholder="Search plugins" i]')) {
        if (node.parentElement?.matches('div, label')) owner = node.parentElement;
      } else if (node.id === 'mobile-composer-prompt') {
        const form = node.closest('#web-mobile-root form');
        if (form && !form.querySelector('[data-composer-surface-variant]')) owner = form;
      } else if (node.matches('[data-testid="trusted-contact-disclaimer-actions"]')) {
        for (let parent = node.parentElement, depth = 0; parent && depth < 8; parent = parent.parentElement, depth++) {
          if (parent.matches('article, main, body, [data-message-author-role], [data-message-id], [data-testid^="conversation-turn-"]')) break;
          if ((parent.textContent || '').length > 800) break;
          if (parent.matches('[class*="rounded-"], .border, [class*="bg-"]')) owner = parent;
        }
        if (owner) A.utils.setAttribute(owner, 'data-aurora-support-banner', 'true');
      } else {
        for (let parent = node.parentElement; parent; parent = parent.parentElement) {
          if (parent.matches('div.flex.justify-between')) owners.add(parent);
        }
      }
      if (owner) owners.add(owner);
    }
    return owners;
  }

  A.glass.tagFast = tag;
  A.glass.tagAll = (root = document) => tag(root, true);
  A.glass.untag = A.glass.untag || untag;
  A.glass.pause = pause;
  A.glass.resume = resume;
  A.glass.tracksDiscoveryState = tracksDiscoveryState;
  A.glass.refreshDiscovery = refreshDiscovery;
})();

