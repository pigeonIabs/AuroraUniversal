// Release backdrop filters on offscreen conversation surfaces for non-ChatGPT sites.
// ChatGPT already culls its virtualized transcript natively, so it needs zero work here.
(() => {
  'use strict';
  const A = window.AuroraExt;
  const isChatGPT = A.site?.id === 'chatgpt';
  const CULL_SELECTOR = '[data-aurora-surface="message"], [data-aurora-surface="code"], [data-aurora-code-block], [data-user-message-bubble], .user-message-bubble-color';

  if (isChatGPT) {
    const noop = () => {};
    A.textFrost = { start: noop, stop: noop, schedule: noop, refresh: noop, refreshState: noop };
    return;
  }

  const tracked = new Set();
  const offscreen = new Set();
  let running = false;

  const observer = new IntersectionObserver(entries => {
    for (let i = 0; i < entries.length; i++) {
      const { target, isIntersecting } = entries[i];
      if (!target.isConnected) {
        observer.unobserve(target);
        tracked.delete(target);
        offscreen.delete(target);
        continue;
      }
      if (isIntersecting) {
        if (offscreen.delete(target)) target.removeAttribute('data-aurora-offscreen');
      } else {
        if (!offscreen.has(target)) {
          offscreen.add(target);
          target.setAttribute('data-aurora-offscreen', '');
        }
      }
    }
  }, { rootMargin: '96px' });

  function observeTree(root) {
    if (!running || !root) return;
    if (root.nodeType === 1 && root.matches(CULL_SELECTOR) && !tracked.has(root)) {
      tracked.add(root);
      observer.observe(root);
    }
    if (root.querySelectorAll) {
      const nodes = root.querySelectorAll(CULL_SELECTOR);
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (!tracked.has(node)) {
          tracked.add(node);
          observer.observe(node);
        }
      }
    }
  }

  function start() {
    if (running) {
      observeTree(document.body);
      return;
    }
    running = true;
    observeTree(document.body);
  }

  function stop() {
    running = false;
    observer.disconnect();
    for (const node of offscreen) {
      if (node.isConnected) node.removeAttribute('data-aurora-offscreen');
    }
    offscreen.clear();
    tracked.clear();
  }

  function refresh(roots) {
    if (!running || !A.isActive() || document.hidden) return;
    if (!roots) { observeTree(document.body); return; }
    if (Array.isArray(roots)) {
      for (let i = 0; i < roots.length; i++) observeTree(roots[i]);
    } else {
      observeTree(roots);
    }
  }

  A.textFrost = { start, stop, schedule() {}, refresh, refreshState: refresh };
})();
