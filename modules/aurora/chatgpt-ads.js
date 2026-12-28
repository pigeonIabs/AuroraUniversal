// Reversible ChatGPT ad and advertiser-promotion blocking.
(() => {
  'use strict';
  const A = window.AuroraExt;
  if (A.site.id !== 'chatgpt') return;

  const attribute = 'data-aurora-ad';
  const tagged = `[${attribute}]`;
  // Fast direct attribute/class selectors (zero :has() in JS).
  const directPlacements = [
    '[data-assistant-ads]', '[data-assistant-ads-unit]', '[data-ad-card-root]',
    '[data-partial-island="assistant-ads"]', '[data-conversation-control="assistant-ads"]',
    'aside[class*="_assistantAds"]', 'div[data-message-supplement][class*="_assistantAds"]',
    '[data-testid="bazaar-v2-elevated-box"]', '[data-testid="bazaar-single-card-container"]',
    'aside[aria-label="Advertisement" i]', 'aside[aria-label="Sponsored" i]',
  ].join(',');
  // Tiny inner triggers resolved bottom-up instead of top-down :has() queries.
  const innerAdMarkers = [
    'aside[data-partial-island="assistant-ads"]',
    'button[aria-label="Ad options"]',
    'button[aria-label="Sponsored options"]',
    '[aria-label="Sponsored"]',
    'a[href*="oppref="]',
  ].join(',');
  const notices = '[role="alert"], [role="status"], [role="dialog"], [data-testid*="banner" i], [class*="banner" i], [class*="callout" i]';
  const protectedBody = [
    A.ownedUI, 'pre, code, textarea, input, [contenteditable]',
    '.markdown, .prose, .markdown-body, [data-message-author-role="user"], [data-testid="user-message"]',
    '[data-aurora-history], #history', A.site.selectors?.history,
  ].filter(Boolean).join(',');
  const messages = '[data-message-author-role], [data-message-role], [data-message-id], [data-testid^="conversation-turn-"], [data-testid="assistant-message"], article[data-turn]';
  const protectedText = `${protectedBody}, ${messages}, #app-shell-sidebar, nav, header, [data-thread-user-message-navigation-content]`;
  const shells = 'html, body, main, nav, form, #root, #__next, #thread, [role="main"], [role="navigation"], [data-pip-obstacle="thread-footer"]';
  const unsafeChildren = `${protectedBody}, ${messages}, form, [role="tablist"]`;
  const normalize = text => String(text || '').replace(/\s+/g, ' ').trim();
  const fastAdHint = /(?:ads?\b|advertis|sponsor|anunciarse|publicit|реклам|广告)/i;
  const salesCopy = /(?:\b(?:new\s+to|try|introducing|explore|get\s+started\s+with)\s+chatgpt\s+ads\b|\badvertis(?:e|ing)\s+(?:on|in|with)\s+chatgpt\b|\b(?:create|launch|run|buy|start)\b.{0,100}\b(?:ads?\b|ad\s+campaign)\b.{0,100}\bchatgpt\b|\bchatgpt\s+ads\b.{0,180}(?:\b(?:create|launch|start|campaign|advertis)|\$\s*\d)|\b(?:anunciarse|publicitar)\s+en\s+chatgpt\b|\bpublicit[ée]\s+sur\s+chatgpt\b|\bреклам\S*\s+в\s+chatgpt\b|在\s*chatgpt\s*(?:投放|刊登)\s*广告)/i;
  const adAction = /\b(?:create|launch|run|buy|start|get\s+started|advertis(?:e|ing))\b/i;
  const blockedText = node => !node?.closest || !!node.closest(protectedText);
  const safe = node => node?.nodeType === 1 && !node.matches(shells) &&
    !node.closest(protectedBody) && !node.querySelector(unsafeChildren);
  const taggedSet = new Set();
  let snapshot = null;

  function restoreSnapshot() {
    if (!snapshot || snapshot.url !== location.href || snapshot.body !== document.body) {
      snapshot = null;
      return false;
    }
    const nodes = snapshot.nodes;
    snapshot = null;
    for (let i = 0; i < nodes.length; i++) {
      if (!nodes[i].isConnected) continue;
      A.utils.toggleAttribute(nodes[i], attribute, true);
      taggedSet.add(nodes[i]);
    }
    return true;
  }

  function resolvePlacementFromInner(node) {
    if (node.matches('aside[data-partial-island="assistant-ads"]')) {
      return node.closest('div[data-message-supplement]') || node;
    }
    if (node.matches('button[aria-label="Ad options"], button[aria-label="Sponsored options"]')) {
      return node.closest('.border-token-border-default.mt-2.border-t, div.opacity-100.transition-opacity.ease-out');
    }
    if (node.getAttribute('aria-label') === 'Sponsored') {
      return node.parentElement?.tagName === 'SECTION' ? node.parentElement : null;
    }
    if (node.tagName === 'A' && (node.getAttribute('href') || '').includes('oppref=')) {
      const comp = node.closest('div[role="complementary"]');
      if (comp) return comp;
      const list = node.closest('div[role="list"]');
      const ariaWrap = list?.parentElement;
      const sec = ariaWrap?.hasAttribute('aria-label') ? ariaWrap.parentElement : null;
      if (sec?.tagName === 'SECTION' && sec.hasAttribute('class') && sec.parentElement?.getAttribute('data-message-role') === 'assistant') {
        return sec;
      }
    }
    return null;
  }

  function isPlacement(node) {
    if (node.matches(directPlacements)) return true;
    const inner = node.querySelector(innerAdMarkers);
    return !!inner && resolvePlacementFromInner(inner) === node;
  }

  function advertiserLink(node) {
    if (!node?.matches('a[href]')) return false;
    try {
      const url = new URL(node.getAttribute('href'), location.href);
      return url.protocol === 'https:' && (url.hostname === 'ads.openai.com' ||
        (url.hostname === 'chatgpt.com' && /^\/(?:ads|advertise)(?:\/|$)/.test(url.pathname)));
    } catch { return false; }
  }

  function promotion(node) {
    if (!safe(node) || blockedText(node)) return false;
    const raw = node.textContent || '';
    if (!raw || raw.length > 1800) return false;
    if (fastAdHint.test(raw)) {
      const text = normalize(raw);
      if (text.length <= 1600 && salesCopy.test(text)) return true;
    }
    const links = node.tagName === 'A' && node.hasAttribute('href') ? [node] : node.querySelectorAll('a[href]');
    if (!links.length) return false;
    const text = normalize(raw);
    return text.length <= 1600 && [...links].some(advertiserLink) && (adAction.test(text) || /\bchatgpt\s+ads\b/i.test(text));
  }

  function promotionOwner(node) {
    if (blockedText(node)) return null;
    let result = null;
    for (let current = node, depth = 0; current && depth < 6; current = current.parentElement, depth++) {
      if (current.matches(shells) || blockedText(current)) break;
      const raw = current.textContent || '';
      if (raw.length > 1800) break;
      if (fastAdHint.test(raw) && promotion(current)) {
        result = current;
        // Prefer the site's entire banner to its title or CTA.
        if (current.matches(notices)) break;
      } else if (result && normalize(raw) !== normalize(result.textContent)) break;
    }
    return result;
  }

  function changedOwner(node) {
    if (!A.isActive() || !A.getSettings().blockAds || !node?.closest) return null;
    // Protected answer/editor text cannot own an ad. Structural placement
    // discovery still handles supplements mounted alongside that content.
    if (node.closest(protectedBody)) return null;
    const named = node.closest(`${directPlacements}, ${tagged}`);
    if (named && safe(named)) return named;
    const inner = node.closest(innerAdMarkers);
    if (inner) {
      const resolved = resolvePlacementFromInner(inner);
      if (resolved && safe(resolved)) return resolved;
    }
    return promotionOwner(node);
  }

  function tagElements(root = document, scanText = true) {
    if (!A.isActive() || !A.getSettings().blockAds) return;
    const candidates = new Set(A.utils.matchingElements(root, `${directPlacements}, ${tagged}`));
    for (const marker of A.utils.matchingElements(root, innerAdMarkers)) {
      const resolved = resolvePlacementFromInner(marker);
      if (resolved) candidates.add(resolved);
    }
    const named = root.closest?.(`${directPlacements}, ${tagged}`);
    if (named) candidates.add(named);
    const nearest = promotionOwner(root.nodeType === 3 ? root.parentElement : root);
    if (nearest) candidates.add(nearest);
    if (scanText) {
      for (const parent of A.utils.textParentsOutside(root, `${protectedText}, script, style, template`)) {
        const raw = parent.textContent || '';
        if (raw.length > 1800 || !fastAdHint.test(raw)) continue;
        const owner = promotionOwner(parent);
        if (owner) candidates.add(owner);
      }
    }
    for (const node of candidates) {
      const isAd = safe(node) && (isPlacement(node) || promotion(node));
      A.utils.toggleAttribute(node, attribute, isAd);
      if (isAd) taggedSet.add(node);
      else taggedSet.delete(node);
    }
  }

  function untag() {
    const nodes = [];
    for (const node of taggedSet) {
      if (node.isConnected) {
        nodes.push(node);
        node.removeAttribute(attribute);
      }
    }
    snapshot = { url: location.href, body: document.body, nodes };
    taggedSet.clear();
  }
  function apply() {
    if (A.isActive() && A.getSettings().blockAds) {
      if (!restoreSnapshot()) tagElements();
    } else untag();
  }
  A.ads = { tagElements, changedOwner, apply, untag };
})();
