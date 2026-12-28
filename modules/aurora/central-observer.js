// modules/aurora/central-observer.js
// Centralized DOM Event Bus to prevent observer multiplication overhead.
(() => {
  'use strict';

  // Ensure namespace exists early
  const A = (window.AuroraExt = window.AuroraExt || {});
  const ownUI = A.ownedUI;
  // Keep class/style off the document-wide observer; scoped observers handle them.
  const chatgptDiscoveryAttributes = ['role', 'aria-haspopup', 'aria-pressed', 'aria-selected',
    'aria-current', 'data-color', 'data-variant', 'popover', 'open'];
  const chatgptDiscoverySet = new Set([...chatgptDiscoveryAttributes, 'class', 'style']);

  class AuroraCentralObserver {
    constructor() {
      this.callbacks = new Set();
      this.attributeScopes = new Map();
      this.observer = new MutationObserver(this.handleMutations.bind(this));
      this.attributeObserver = new MutationObserver(this.handleMutations.bind(this));
      this.running = false;
    }

    subscribe(fn) {
      this.callbacks.add(fn);
      return () => this.unsubscribe(fn);
    }

    unsubscribe(fn) {
      this.callbacks.delete(fn);
    }

    // Await host state through the existing event bus. The timeout bounds the
    // operation, while cancellation immediately releases its subscription.
    waitFor(getter, { timeout = 1200, signal, valid = () => true } = {}) {
      return new Promise(resolve => {
        let timer;
        const finish = value => {
          clearTimeout(timer);
          this.unsubscribe(probe);
          signal?.removeEventListener('abort', abort);
          resolve(value);
        };
        const abort = () => finish(null);
        const probe = () => {
          if (signal?.aborted || !valid()) { finish(null); return; }
          const value = getter();
          if (value) finish(value);
        };
        this.subscribe(probe);
        signal?.addEventListener('abort', abort, { once: true });
        timer = setTimeout(abort, timeout);
        probe();
      });
    }

    observeTargets() {
      // Observe semantic and structural attributes document-wide; class/style
      // subscriptions stay scoped to their owners via setAttributeScope.
      this.observer.observe(document.documentElement, {
        childList: true, characterData: true, subtree: true, attributes: true,
        attributeFilter: ['data-state', 'contenteditable', 'hidden', 'aria-hidden', 'disabled', 'aria-disabled', 'aria-busy', 'aria-expanded', 'aria-checked', 'aria-valuenow', 'data-selected-reasoning-effort', 'aria-label', 'title', ...(A.site?.id === 'chatgpt' ? ['href', 'data-testid', 'data-assistant-ads', 'data-assistant-ads-unit', 'data-ad-card-root', 'data-partial-island', 'data-conversation-control', ...chatgptDiscoveryAttributes] : [])]
      });
      // observe() replaces options on an existing target. Merge shared scopes
      // first so one feature cannot overwrite another feature's subscription.
      const targets = new Map();
      for (const { target, attributes, subtree } of this.attributeScopes.values()) {
        if (!target.isConnected) continue;
        const options = targets.get(target) || { attributes: true, subtree: false, attributeFilter: [] };
        options.subtree ||= subtree;
        options.attributeFilter = [...new Set([...options.attributeFilter, ...attributes])];
        targets.set(target, options);
      }
      for (const [target, options] of targets) this.attributeObserver.observe(target, options);
    }

    setAttributeScope(name, target, attributes = [], filter = null, subtree = true) {
      const previous = this.attributeScopes.get(name);
      if ((previous?.target === target && previous.subtree === subtree &&
          previous.attributes.join('|') === attributes.join('|')) || (!previous && !target)) return;
      if (target) this.attributeScopes.set(name, { target, attributes, attrSet: new Set(attributes), filter, subtree });
      else this.attributeScopes.delete(name);
      if (!this.running) return;
      const pending = [...this.observer.takeRecords(), ...this.attributeObserver.takeRecords()];
      this.observer.disconnect();
      this.attributeObserver.disconnect();
      this.observeTargets();
      if (pending.length) this.handleMutations(pending);
    }

    start() {
      if (!this.running) {
        const target = document.documentElement;
        if (target) {
            this.running = true;
            this.observeTargets();
        }
      }
    }

    stop() {
      if (this.running) {
        this.observer.disconnect();
        this.attributeObserver.disconnect();
        this.running = false;
      }
    }

    handleMutations(mutations) {
      if (this.callbacks.size === 0) return;

      const relevant = [];
      const addedElements = new Set();
      const addedTexts = new Set();
      const textParents = new Set();
      const ownership = new Map();
      const states = new Map();
      let structuralChange = false;
      const bgId = A.config.ID;
      const hasScopes = this.attributeScopes.size > 0;

      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        const target = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (!target) continue;
        if (m.type === 'attributes' && chatgptDiscoverySet.has(m.attributeName) &&
            !A.glass?.tracksDiscoveryState?.(target)) {
          let scoped = false;
          if (hasScopes) {
            for (const scope of this.attributeScopes.values()) {
              if (scope.attrSet.has(m.attributeName) &&
                  (scope.target === target || (scope.subtree && scope.target.contains(target))) &&
                  (!scope.filter || scope.filter(target, m))) {
                scoped = true;
                break;
              }
            }
          }
          if (!scoped) continue;
        }
        let isOwn = ownership.get(target);
        if (isOwn === undefined) {
          isOwn = !!target.closest(ownUI);
          ownership.set(target, isOwn);
        }
        if (isOwn) continue;
        if (m.type === 'childList') {
          const added = m.addedNodes;
          const removed = m.removedNodes;
          let lostBackground = false;
          for (let j = 0; j < removed.length; j++) {
            if (removed[j].id === bgId) { lostBackground = true; break; }
          }
          if (lostBackground) lostBackground = !document.getElementById(bgId) && A.isActive();
          if (!lostBackground && (added.length || removed.length)) {
            let allOwn = true;
            for (let j = 0; j < added.length; j++) {
              const node = added[j];
              if (node.nodeType !== 1 || (!node.matches(ownUI) && !node.closest(ownUI))) { allOwn = false; break; }
            }
            if (allOwn) {
              for (let j = 0; j < removed.length; j++) {
                const node = removed[j];
                if (node.nodeType !== 1 || (!node.matches(ownUI) && !node.closest(ownUI))) { allOwn = false; break; }
              }
            }
            if (allOwn) continue;
          }
        }
        // Subscribers read the final DOM state. Repeated writes to one text
        // node or attribute in a host commit need one notification each.
        if (m.type !== 'childList') {
          const key = m.type === 'attributes' ? m.attributeName : '#text';
          let seen = states.get(m.target);
          if (!seen) states.set(m.target, seen = new Set());
          if (seen.has(key)) continue;
          seen.add(key);
        }
        relevant.push(m);
        if (m.type === 'characterData') {
          textParents.add(target);
          if (m.target.nodeValue && m.target.nodeValue.trim()) addedTexts.add(m.target);
        } else if (m.type === 'attributes') {
          structuralChange = true;
        } else {
          const added = m.addedNodes;
          const removed = m.removedNodes;
          if (removed.length) {
            textParents.add(target);
            if (!structuralChange) {
              for (let j = 0; j < removed.length; j++) {
                if (removed[j].nodeType === 1) { structuralChange = true; break; }
              }
            }
          }
          for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if (n.nodeType === 1) {
              structuralChange = true;
              if (!n.matches(ownUI)) addedElements.add(n);
            } else if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim()) {
              addedTexts.add(n);
              if (n.parentElement) textParents.add(n.parentElement);
            }
          }
        }
      }

      // Real removals still matter, but extension UI updates must never pulse themselves.
      if (!relevant.length) return;
      const event = { mutations: relevant, addedElements: addedElements.size ? A.utils.minimalRoots(addedElements) : [],
        addedTexts: addedTexts.size ? [...addedTexts] : [], textParents, structuralChange };
      this.callbacks.forEach(cb => {
        try {
          cb(event);
        } catch (e) {
          // ignore
        }
      });
    }
  }

  A.centralObserver ||= new AuroraCentralObserver();

  // The orchestrator starts observation at document_start and owns shutdown.
})();
