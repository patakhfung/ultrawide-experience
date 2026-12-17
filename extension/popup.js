// The toolbar button's menu, where every setting for the current site can be changed.
(() => {
  const zoom = globalThis.UltrawideExperience;
  const SITE_NAMES = { youtube: 'YouTube', netflix: 'Netflix' };
  const byId = (id) => document.getElementById(id);
  const controls = byId('controls');
  const slider = byId('zoom');

  const showMessage = (text) => {
    byId('message').textContent = text;
    byId('message').hidden = !text;
  };

  async function currentSite() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab?.url ? zoom.siteForHost(new URL(tab.url).hostname) : null;
  }

  function render(settings) {
    controls.elements.mode.value = zoom.choiceOf(settings);
    slider.value = String(settings.customZoom);
    byId('zoom-value').textContent = zoom.formatZoom(settings.customZoom);
    byId('zoom-row').hidden = !(settings.enabled && settings.mode === 'custom');
  }

  function readForm(previous) {
    return zoom.normalizeSettings({
      ...zoom.chooseMode(previous, controls.elements.mode.value),
      customZoom: Number(slider.value),
    });
  }

  async function save(items) {
    try {
      await browser.storage.local.set(items);
      showMessage('');
    } catch (error) {
      console.error('[Ultrawide Experience] Saving settings failed', error);
      showMessage('Could not save this change. Try again.');
    }
  }

  async function start() {
    const site = await currentSite();
    if (!site) return;
    const stored = await browser.storage.local.get([...zoom.storageKeys(site), ...zoom.OPTION_KEYS]);
    let profiles = zoom.loadProfiles(site, stored);
    Object.entries(zoom.OPTIONS).forEach(([name, key]) => {
      controls.elements[name].checked = zoom.isOptionOn(stored, key);
    });
    byId('options').hidden = site !== 'youtube';

    const viewSelect = byId('view');
    const shapeSelect = byId('shape');
    const fillSelect = (select, names) =>
      select.append(...Object.entries(names).map(([value, name]) => new Option(name, value)));
    fillSelect(viewSelect, zoom.VIEWS);
    fillSelect(shapeSelect, zoom.SHAPES);
    const selectedKey = () =>
      zoom.storageKey(site, { shape: shapeSelect.value, view: viewSelect.value });

    slider.min = String(zoom.MIN_ZOOM);
    slider.max = String(zoom.MAX_ZOOM);
    byId('title').textContent = `Ultrawide Experience: ${SITE_NAMES[site]}`;
    showMessage('');
    controls.hidden = false;
    render(profiles[selectedKey()]);

    controls.addEventListener('submit', (event) => event.preventDefault());
    controls.addEventListener('input', (event) => {
      const optionKey = zoom.OPTIONS[event.target.name];
      if (optionKey) {
        save({ [optionKey]: event.target.checked });
        return;
      }
      const key = selectedKey();
      if (event.target !== viewSelect && event.target !== shapeSelect) {
        profiles = { ...profiles, [key]: readForm(profiles[key]) };
        save({ [key]: profiles[key] });
      }
      render(profiles[key]);
    });
  }

  start().catch((error) => {
    console.error('[Ultrawide Experience] Popup failed to load', error);
    showMessage('Could not load settings. Close this and try again.');
  });
})();
