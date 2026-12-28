// modules/aurora/disable.js
// Cleanup helpers when the extension is disabled.
(() => {
  'use strict';

  const A = (window.AuroraExt = window.AuroraExt || {});
  A.disable = A.disable || {};

  const cfg = A.config || {};

  const ID = cfg.ID || 'cgpt-ambient-bg';
  const HTML_CLASS = cfg.HTML_CLASS || 'cgpt-ambient-on';
  const LEGACY_CLASS = cfg.LEGACY_CLASS || 'cgpt-legacy-composer';
  const LIGHT_CLASS = cfg.LIGHT_CLASS || 'cgpt-light-mode';
  const ANIMATIONS_DISABLED_CLASS = cfg.ANIMATIONS_DISABLED_CLASS || 'cgpt-animations-disabled';
  const CLEAR_APPEARANCE_CLASS = cfg.CLEAR_APPEARANCE_CLASS || 'cgpt-appearance-clear';
  const QS_BUTTON_ID = cfg.QS_BUTTON_ID || 'cgpt-qs-btn';
  const QS_PANEL_ID = cfg.QS_PANEL_ID || 'cgpt-qs-panel';
  const HIDE_UPGRADE_CLASS = cfg.HIDE_UPGRADE_CLASS || 'cgpt-hide-upgrade';

  function disableAllFeatures() {
    A.textFrost?.stop?.();
    A.site?.composerOverlap?.stop();
    A.glassShadows?.stop?.();
    A.liquidGlass?.stop?.();
    const root = document.documentElement;

    root.classList.remove(
      HTML_CLASS,
      LEGACY_CLASS,
      ANIMATIONS_DISABLED_CLASS,
      CLEAR_APPEARANCE_CLASS,
      LIGHT_CLASS,
      'cgpt-cute-voice-on',
      'cgpt-focus-mode-on',
      'cgpt-cinema-mode',
      'cgpt-blur-chat-history',
      'cgpt-blur-avatar',
      'cgpt-hide-upgrade',
      'cgpt-hide-rate-limits',
      'cgpt-hide-ai-warnings',
      'cgpt-block-ads',
      'cgpt-theme-transitioning',
      'cgpt-tab-hidden',
      'cgpt-snapshot-mode',
      'cgpt-glass-user-messages'
    );

    root.removeAttribute('data-aurora-site');
    root.removeAttribute('data-aurora-qwen-coder');
    root.removeAttribute('data-aurora-hub-settings');
    root.removeAttribute('data-aurora-gemini-bloom');
    A.embeddedGems?.sync?.();
    A.chatGPTDataWidgets?.sync();
    root.removeAttribute('data-custom-font');
    root.removeAttribute('data-aurora-custom-font');
    root.removeAttribute('data-voice-color');
    root.removeAttribute('data-glass-intensity');
    root.removeAttribute('data-aurora-glass-material');
    root.removeAttribute('data-aurora-lg-mode');
    root.removeAttribute('data-aurora-zero-blur');
    root.removeAttribute('data-aurora-codex');
    root.removeAttribute('data-aurora-claude-upgrade');
    root.removeAttribute('data-aurora-space');
    root.removeAttribute('data-aurora-health');
    root.removeAttribute('data-aurora-chatgpt-settings');
    root.removeAttribute('data-aurora-chatgpt-pricing-page');
    root.removeAttribute('data-aurora-temporary-chat');
    A.defaultModel?.cancel?.();
    A.queue?.shutdown?.();
    // Passive data-aurora-* tags are 100% gated by html.cgpt-ambient-on in CSS.
    // Preserving them across disable/re-enable on the same page avoids stripping
    // and re-applying hundreds of DOM attributes and makes toggling instant.
    const s = A.getSettings?.() || {};
    A.tagsPreserved = {
      url: location.href,
      body: document.body,
      key: `${!!s.hideAIWarnings}|${!!s.blockAds}|${!!s.hideUpgradeButtons}|${!!s.hideRateLimitMessages}|${!!s.blurChatHistory}|${!!s.blurAvatar}|${!!s.cinemaMode}|${!!s.focusMode}`,
    };
    A.glass?.pause?.();

    // Optional engines / UI.
    A.fonts?.cleanup?.();
    A.audio?.detach?.();

    try {
      if (A.background?.detach) A.background.detach();
      else {
        document.getElementById(ID)?.remove();
        if (A.background?.reset) A.background.reset();
      }
    } catch (e) {
      // ignore
    }

    A.quickSettings?.remove?.();

    document.getElementById('aurora-welcome-overlay')?.remove();
    document.getElementById('aurora-success-overlay')?.remove();
    document.getElementById('aurora-style-bar')?.remove();
    document.getElementById('aurora-support-screen')?.remove();

    // Data masking engine.
    A.masking?.stop?.();
  }

  A.disable.all = A.disable.all || disableAllFeatures;
})();

