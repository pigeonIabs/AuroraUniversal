// One native range with a circular glass thumb for Aurora-owned sliders.
(() => {
  'use strict';
  const A = window.AuroraExt;
  const message = key => A.i18n?.getMessage?.(key) || chrome.i18n.getMessage(key) || key;

  function styleRange(input) {
    const range = document.createElement('div');
    range.className = 'aurora-glass-range';
    const thumb = document.createElement('span');
    thumb.className = 'aurora-glass-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    if (input.parentNode) input.replaceWith(range);
    range.append(input, thumb);
    range.syncRange = () => {
      const min = Number(input.min) || 0;
      const max = Number(input.max) || 100;
      const fraction = Math.max(0, Math.min(1, (Number(input.value) - min) / (max - min || 1)));
      range.style.setProperty('--glass-position', `${fraction * 100}%`);
      range.style.setProperty('--glass-offset', `${-20 * fraction}px`);
    };
    input.addEventListener('input', range.syncRange);
    input.addEventListener('change', range.syncRange);
    range.syncRange();
    return range;
  }

  function render(control, settings) {
    const amount = A.preferences.glassAmount(settings);
    const input = control.querySelector('input');
    input.value = String(amount);
    input.setAttribute('aria-valuetext', amount === 0 ? message('glassAppearanceOptionClear') :
      amount === 100 ? message('glassAppearanceOptionDimmed') : `${amount}% ${message('glassAppearanceOptionDimmed')}`);
    control.querySelector('.aurora-glass-range').syncRange();
    control.style.setProperty('--aurora-glass-fill-opacity', `${amount}%`);
  }

  function bind(control, settings, onInput, onCommit) {
    const input = control.querySelector('input');
    let dragging = false;
    let pending;
    const update = () => {
      const patch = A.preferences.glassPatch(input.value);
      pending = patch;
      render(control, patch);
      onInput?.(patch);
    };
    input.addEventListener('pointerdown', () => { dragging = true; });
    input.addEventListener('pointerup', () => { dragging = false; });
    input.addEventListener('input', update);
    input.addEventListener('change', () => {
      dragging = false;
      if (pending) onCommit(pending);
      pending = null;
    });
    input.addEventListener('pointercancel', () => {
      dragging = false;
      if (pending) onCommit(pending);
      pending = null;
    });
    control.syncGlass = next => {
      if (!dragging && !pending) render(control, next);
    };
    render(control, settings);
  }

  function create(id, settings, onInput, onCommit) {
    const control = document.createElement('div');
    control.className = 'aurora-glass-control';
    const input = document.createElement('input');
    Object.assign(input, { id, type: 'range', min: '0', max: '100', step: '1', value: '0' });
    input.setAttribute('aria-label', message('labelGlassStyle'));
    const range = styleRange(input);
    const ends = document.createElement('div');
    ends.className = 'aurora-glass-ends';
    ends.setAttribute('aria-hidden', 'true');
    for (const key of ['glassAppearanceOptionClear', 'glassAppearanceOptionDimmed']) {
      const label = document.createElement('span');
      label.textContent = message(key);
      ends.append(label);
    }
    control.append(range, ends);
    bind(control, settings, onInput, onCommit);
    return control;
  }

  function createMaterialSwitch(id, settings, onChange) {
    const toggle = document.createElement('div');
    toggle.id = id;
    toggle.className = 'aurora-material-toggle';
    toggle.setAttribute('role', 'radiogroup');
    toggle.setAttribute('aria-label', message('labelGlassMaterial'));

    const pill = document.createElement('span');
    pill.className = 'aurora-material-pill';
    pill.setAttribute('aria-hidden', 'true');
    toggle.append(pill);

    const options = [
      { value: 'flat', key: 'glassMaterialFlat', fallback: 'Flat' },
      { value: 'liquid', key: 'glassMaterialLiquid', fallback: 'Liquid' },
    ];
    const buttons = options.map(({ value, key, fallback }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'aurora-material-option';
      btn.setAttribute('role', 'radio');
      btn.dataset.value = value;
      const text = message(key);
      btn.textContent = text === key ? fallback : text;
      toggle.append(btn);
      return btn;
    });

    let current = '';
    const applyState = (nextSettings, animate = false) => {
      const value = nextSettings?.glassMaterial === 'flat' ? 'flat' : 'liquid';
      const changed = current && current !== value;
      current = value;
      toggle.dataset.material = value;
      for (const btn of buttons) {
        const active = btn.dataset.value === value;
        btn.setAttribute('aria-checked', String(active));
        btn.tabIndex = active ? 0 : -1;
      }
      if (value === 'liquid') {
        A.liquidGlass?.attachPill?.(pill);
        if (animate && changed) A.liquidGlass?.trackPillMotion?.(pill, 400);
      } else {
        A.liquidGlass?.detachPill?.(pill);
      }
    };

    const select = value => {
      if (value === current) return;
      applyState({ glassMaterial: value }, true);
      onChange?.({ glassMaterial: value });
    };

    toggle.addEventListener('click', event => {
      const btn = event.target.closest('.aurora-material-option');
      if (btn) select(btn.dataset.value);
    });
    toggle.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        const next = current === 'flat' ? 'liquid' : 'flat';
        select(next);
        buttons.find(b => b.dataset.value === next)?.focus();
      }
    });

    toggle.syncMaterial = next => applyState(next, false);
    toggle.refreshLens = () => {
      if (current === 'liquid') A.liquidGlass?.attachPill?.(pill);
    };
    applyState(settings, false);
    return toggle;
  }

  A.glassControl = { create, createMaterialSwitch, bind, render, styleRange };
})();
