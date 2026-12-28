// One theme, with the same artwork picker in the popup and first-run setup.
(() => {
  'use strict';
  const A = (window.AuroraExt = window.AuroraExt || {});
  const labels = { passage: 'bgOceanPassage', canopy: 'bgOceanCanopy', drift: 'bgOceanDrift' };

  function artwork(value) {
    const variant = A.preferences.normalizeDeepOceanVariant(value);
    return variant === 'passage' ? 'deep-ocean' : `deep-ocean-${variant}`;
  }

  const thumbnail = variant => chrome.runtime.getURL(`assets/themes/${artwork(variant)}-preview.webp`);

  function bindVariants(host, getMessage, onChange) {
    host.setAttribute('role', 'radiogroup');
    host.setAttribute('aria-label', getMessage('bgPresetOptionDeepOcean'));
    const radios = A.preferences.deepOceanVariants.map(variant => {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = host.id;
      radio.value = variant;
      radio.addEventListener('change', () => { if (radio.checked) onChange(variant); });
      const image = document.createElement('img');
      image.src = thumbnail(variant);
      image.alt = '';
      const name = document.createElement('span');
      name.textContent = getMessage(labels[variant]);
      label.append(radio, image, name);
      host.appendChild(label);
      return radio;
    });
    return settings => {
      const selected = A.preferences.normalizeDeepOceanVariant(settings.deepOceanVariant);
      host.hidden = settings.customBgUrl !== '__deep_ocean__';
      for (const radio of radios) radio.checked = radio.value === selected;
    };
  }

  A.deepOcean = { ...A.wallpaperRenderer.forTheme('deep-ocean'), artwork, thumbnail, bindVariants };
})();
