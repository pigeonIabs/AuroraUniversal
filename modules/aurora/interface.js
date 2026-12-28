// Functional DOM ownership is independent of native surface paint.
(() => {
  'use strict';
  const A = window.AuroraExt;
  const selectors = A.site.selectors || {};
  const chatgpt = {
    sidebar: '#app-shell-sidebar, #stage-slideover-sidebar, #stage-sidebar-tiny-bar, [data-testid="sidebar"]',
    avatar: '[data-testid="accounts-profile-button"] :is(img, [class*="avatar"]), button[aria-label="Open profile menu"] :is(img, [class*="avatar"])',
    content: '[data-thread-user-message-navigation-content], [data-pip-obstacle="thread-footer"], [data-testid="conversation-turn"], [data-testid^="conversation-turn-"] > .mx-auto, main :is([class*="max-w-3xl"], [class*="max-w-thread"]), #thread :is([class*="max-w-"], [data-composer-body])',
    toolbar: '[data-app-shell-titlebar], header#page-header, [data-testid="chat-header"]',
  };
  const roles = ['sidebar', 'history', 'avatar', 'content', 'composer', 'toolbar'];
  const roleSelector = role => selectors[role] || chatgpt[role] || (role === 'composer' ? 'form[data-chatgpt-composer], #thread-bottom-container form' : '');
  const matching = (root, selector) => A.utils.matchingElements(root, selector);
  const taggedByRole = new Map(roles.map(r => [r, new Set()]));
  const widthTagged = new Set();
  let widthOwners = new WeakSet();
  let roleSnapshot = null;

  function restoreSnapshot() {
    if (!roleSnapshot || roleSnapshot.url !== location.href || roleSnapshot.body !== document.body) {
      roleSnapshot = null;
      return false;
    }
    const s = A.getSettings();
    const key = `${!!s.blurChatHistory}|${!!s.blurAvatar}|${!!s.cinemaMode}|${!!s.focusMode}`;
    if (roleSnapshot.key !== key) {
      roleSnapshot = null;
      return false;
    }
    const { entries, widths } = roleSnapshot;
    roleSnapshot = null;
    for (let i = 0; i < entries.length; i++) {
      const [role, node] = entries[i];
      if (!node.isConnected) continue;
      A.utils.toggleAttribute(node, `data-aurora-${role}`, true);
      taggedByRole.get(role).add(node);
    }
    for (let i = 0; i < widths.length; i++) {
      if (!widths[i].isConnected) continue;
      A.utils.toggleAttribute(widths[i], 'data-aurora-width', true);
      widthTagged.add(widths[i]);
      widthOwners.add(widths[i]);
    }
    return true;
  }
  function tagWidth(node) {
    if (!A.getSettings().cinemaMode) return;
    for (let owner = node, depth = 0; owner && owner !== document.body && depth < 8; owner = owner.parentElement) {
      if (A.site.appRoot && owner.matches(A.site.appRoot)) break;
      // Native display-contents wrappers do not consume the layout ancestor budget.
      if (!owner.classList.contains('contents')) depth++;
      if (widthOwners.has(owner)) continue;
      widthOwners.add(owner);
      const limit = getComputedStyle(owner).maxWidth;
      if (limit && limit !== 'none' && limit !== '100%') {
        A.utils.toggleAttribute(owner, 'data-aurora-width', true);
        widthTagged.add(owner);
      }
    }
  }

  function tagElements(root = document, useSnapshot = false) {
    if (!A.isActive() || root.closest?.(A.ownedUI)) return;
    if (useSnapshot && root === document && restoreSnapshot()) return;
    roleSnapshot = null;
    const settings = A.getSettings();
    for (const role of roles) {
      if (role === 'history' && !settings.blurChatHistory) continue;
      if (role === 'avatar' && !settings.blurAvatar) continue;
      if ((role === 'content' || role === 'composer') && !settings.cinemaMode) continue;
      if (role === 'sidebar' && !settings.focusMode) continue;
      const selector = roleSelector(role);
      const attr = `data-aurora-${role}`;
      const set = taggedByRole.get(role);
      const query = set.size ? `${selector || ':not(*)'}, [${attr}]` : selector;
      if (query) {
        for (const node of matching(root, query)) {
          if (node.closest(A.ownedUI)) continue;
          if (role === 'toolbar' && node.tagName === 'FOOTER') continue;
          const active = !!selector && node.matches(selector);
          A.utils.toggleAttribute(node, attr, active);
          if (active) {
            set.add(node);
            if (role === 'content' || role === 'composer') tagWidth(node);
          } else {
            set.delete(node);
          }
        }
      }
      // Editors, history labels and avatars can mount inside an existing owner.
      const owner = selector && root.closest?.(selector);
      if (owner && !owner.closest(A.ownedUI)) {
        A.utils.toggleAttribute(owner, attr, true);
        set.add(owner);
      }
    }
  }

  function readCapabilities() {
    const supported = A.site.isSupportedRoute(location.pathname);
    const presence = new Map();
    const present = role => {
      if (!presence.has(role)) presence.set(role, !!document.querySelector(roleSelector(role) || ':not(*)'));
      return presence.get(role);
    };
    const editor = A.dom.findActiveComposer();
    const workflow = A.site.workflow;
    const composer = A.dom.getComposerForm(editor);
    const queue = !!editor && !!composer && (A.site.id === 'chatgpt' || !!workflow?.send && !!workflow?.stop) &&
      !!(A.dom.findComposerButton(editor, 'send') || A.dom.findComposerButton(editor, 'stop'));
    const result = {
      // Privacy must be configurable before the first history row mounts.
      focusMode: present('sidebar') || present('toolbar'), blurChatHistory: !!selectors.history, blurAvatar: present('avatar'),
      cinemaMode: !!editor || present('content'), glassUserMessages: !!editor || present('content'),
      queueWhileGenerating: queue,
      defaultModel: !!A.dom.findModelSwitcher() && !!editor,
      hideRateLimitMessages: !!editor || !!document.querySelector('[data-aurora-rate-limit]'),
      autoContrast: !['__pure_black__', '__gpt5_animated__', ...Object.keys(A.preferences.scenicBackgrounds)].includes(A.getSettings().customBgUrl) &&
        !A.background?.manager?.isVideo?.(A.background.manager.currentUrl),
    };
    for (const key of Object.keys(result)) result[key] = supported && result[key] && A.sites.supports(A.site, key);
    if (!supported) for (const key of Object.keys(A.preferences.defaults)) result[key] = false;
    return result;
  }

  const capabilities = () => A.dom.readScope(readCapabilities);

  function snapshot() {
    return { site: A.site.id, url: location.href, capabilities: capabilities(),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      models: [], currentModel: '', ...A.defaultModel?.snapshot?.() };
  }

  function untag() {
    const entries = [];
    for (const role of roles) {
      const attr = `data-aurora-${role}`;
      const set = taggedByRole.get(role);
      for (const node of set) {
        if (node.isConnected) {
          entries.push([role, node]);
          node.removeAttribute(attr);
        }
      }
      set.clear();
    }
    const widths = [];
    for (const node of widthTagged) {
      if (node.isConnected) {
        widths.push(node);
        node.removeAttribute('data-aurora-width');
      }
    }
    const s = A.getSettings();
    roleSnapshot = {
      url: location.href,
      body: document.body,
      key: `${!!s.blurChatHistory}|${!!s.blurAvatar}|${!!s.cinemaMode}|${!!s.focusMode}`,
      entries,
      widths,
    };
    widthTagged.clear();
    widthOwners = new WeakSet();
  }

  chrome.runtime.onMessage.addListener((request, _sender, respond) => {
    if (request.type === 'GET_SITE_STATE') respond(snapshot());
    if (request.type === 'GET_STARTUP_TIMING') respond({ ...A.startupTimings, enabled: A.isActive() });
  });
  A.interface = { tagElements, capabilities, snapshot, untag };
})();
