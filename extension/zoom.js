// Pure zoom and settings logic, shared by the content script, the popup and the Node tests.
(() => {
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 2;

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    mode: 'fill',
    customZoom: 1.35,
  });

  // 4:3, square and vertical videos. Everything from 16:10 upwards counts as widescreen.
  const NARROW_BELOW = 1.59;
  const SHAPES = Object.freeze({ wide: 'widescreen videos', narrow: '4:3 and narrower' });

  const VIEWS = Object.freeze({ fullscreen: 'Full screen', windowed: 'Window' });

  const SITES = Object.freeze({ youtube: 'youtube.com', netflix: 'netflix.com' });

  const clampZoom = (value) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
  const hasArea = (size) => Boolean(size) && size.width > 0 && size.height > 0;

  function siteForHost(host) {
    if (typeof host !== 'string') return null;
    const match = Object.entries(SITES).find(
      ([, domain]) => host === domain || host.endsWith(`.${domain}`),
    );
    return match ? match[0] : null;
  }

  // `element` is the video element's unscaled box. The picture is fitted inside it.
  function pictureSize({ element, video }) {
    const fit = Math.min(element.width / video.width, element.height / video.height);
    return { width: video.width * fit, height: video.height * fit };
  }

  // How much of the zoomed picture can be seen, as a fraction of its width and height.
  function visibleFraction({ container, element, video }, scale) {
    const picture = pictureSize({ element, video });
    return {
      x: Math.min(1, container.width / (picture.width * scale)),
      y: Math.min(1, container.height / (picture.height * scale)),
    };
  }

  function computeFillScale({ container, element, video }) {
    if (![container, element, video].every(hasArea)) return 1;
    const picture = pictureSize({ element, video });
    return clampZoom(
      Math.max(container.width / picture.width, container.height / picture.height),
    );
  }

  const shapeOf = (video) =>
    (hasArea(video) && video.width / video.height < NARROW_BELOW ? 'narrow' : 'wide');

  // A context is a video shape plus a view. Each one has its own settings.
  const storageKey = (site, { shape, view }) =>
    [site, shape === 'narrow' && 'narrow', view === 'windowed' && 'windowed'].filter(Boolean).join('-');

  const CONTEXTS = Object.freeze(Object.keys(SHAPES).flatMap((shape) =>
    Object.keys(VIEWS).map((view) => Object.freeze({ shape, view }))));

  const storageKeys = (site) => CONTEXTS.map((context) => storageKey(site, context));

  // Only widescreen video in full screen fills by default. The rest keeps its original shape.
  function normalizeSettings(raw, { shape, view } = CONTEXTS[0]) {
    const input = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled: typeof input.enabled === 'boolean'
        ? input.enabled
        : shape === 'wide' && view === 'fullscreen',
      mode: ['fill', 'custom'].includes(input.mode) ? input.mode : DEFAULT_SETTINGS.mode,
      customZoom: Number.isFinite(input.customZoom)
        ? clampZoom(input.customZoom)
        : DEFAULT_SETTINGS.customZoom,
    };
  }

  const loadProfiles = (site, stored) => Object.fromEntries(CONTEXTS.map((context) => {
    const key = storageKey(site, context);
    return [key, normalizeSettings(stored[key], context)];
  }));

  // Switches that only exist on YouTube. All are on unless switched off.
  const OPTIONS = Object.freeze({ quality: 'youtube-quality', adaptive: 'youtube-adaptive' });
  const OPTION_KEYS = Object.freeze(Object.values(OPTIONS));
  const isOptionOn = (stored, key) => stored[key] !== false;

  const formatZoom = (scale) => `${Math.round(scale * 100)}%`;

  const choiceOf = (settings) => (settings.enabled ? settings.mode : 'off');

  const chooseMode = (settings, choice) => (choice === 'off'
    ? { ...settings, enabled: false }
    : { ...settings, enabled: true, mode: choice });

  function resolveScale(settings, sizes) {
    if (!settings.enabled) return 1;
    return settings.mode === 'custom' ? settings.customZoom : computeFillScale(sizes);
  }

  const api = Object.freeze({
    MIN_ZOOM, MAX_ZOOM, DEFAULT_SETTINGS, SHAPES, VIEWS,
    siteForHost, shapeOf, storageKey, storageKeys, loadProfiles, normalizeSettings,
    choiceOf, chooseMode, computeFillScale, pictureSize, visibleFraction, resolveScale,
    formatZoom,
    OPTIONS, OPTION_KEYS, isOptionOn,
  });

  globalThis.UltrawideExperience = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
