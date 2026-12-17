// Runs on YouTube and Netflix: keeps the zoom in step with the video, the view and the settings.
(() => {
  const zoom = globalThis.UltrawideExperience;
  const videoZoom = globalThis.UltrawideExperienceVideo;
  const site = zoom.siteForHost(location.hostname);
  if (!site) return;

  const PLAYER_SELECTOR = '#movie_player, .watch-video';
  const allKeys = [...zoom.storageKeys(site), ...zoom.OPTION_KEYS];

  // `context` follows the video shape and view (full screen or window) now in use.
  let profiles = zoom.loadProfiles(site, {});
  let context = { shape: 'wide', view: 'windowed' };
  let options = {};
  let panned = { video: null, width: 0, height: 0 };
  let observedVideo = null;
  let frameRequest = 0;

  const logError = (action) => (error) => console.error(`[Ultrawide Experience] ${action} failed`, error);
  const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
  // Anything outside the full-screen element is hidden, so overlays must go inside it.
  const overlayHost = () => {
    const element = fullscreenElement();
    return element && element !== document.documentElement ? element : document.body;
  };
  const currentSettings = () => profiles[zoom.storageKey(site, context)];
  const layoutSize = (element) => ({ width: element.offsetWidth, height: element.offsetHeight });

  function findVideo() {
    const area = (video) => video.offsetWidth * video.offsetHeight;
    // In a window, leave hover previews and browse-page trailers alone.
    const isEligible = (video) => Boolean(fullscreenElement() ?? video.closest(PLAYER_SELECTOR));
    return [...document.querySelectorAll('video')]
      .filter((video) => area(video) > 0 && video.videoWidth > 0 && isEligible(video))
      .reduce((best, video) => (!best || area(video) > area(best) ? video : best), null);
  }

  function measure(video, isFullscreen) {
    const player = isFullscreen ? null : video.closest(PLAYER_SELECTOR);
    return {
      container: player ? layoutSize(player) : { width: innerWidth, height: innerHeight },
      element: layoutSize(video),
      video: { width: video.videoWidth, height: video.videoHeight },
    };
  }

  function observe(video) {
    if (video === observedVideo) return;
    resizeObserver.disconnect();
    if (video) resizeObserver.observe(video);
    observedVideo = video;
  }

  // Eases the zoom only when the viewer changes it. Entering full screen should not add an effect.
  function apply({ isEased = false } = {}) {
    const video = findVideo();
    observe(video);
    videoZoom.clearAllExcept(video);
    if (!video) {
      follower.stop();
      return;
    }
    videoZoom.prepareToMeasure(video);

    const isFullscreen = Boolean(fullscreenElement());
    const sizes = measure(video, isFullscreen);
    const next = { shape: zoom.shapeOf(sizes.video), view: isFullscreen ? 'fullscreen' : 'windowed' };
    if (next.shape !== context.shape || next.view !== context.view) {
      context = next;
      renderControls();
    }

    const scale = zoom.resolveScale(currentSettings(), sizes);
    videoZoom.set(video, scale, { site, isEased });
    updateViewpoint(video, sizes, { scale, isEased });
  }

  const follower = globalThis.UltrawideExperienceFollower.create({
    findSubjects: (image) => browser.runtime.sendMessage({ type: 'find-subjects', image }),
    onMove: ({ path, ...timing }) => videoZoom.pan(panned.video, {
      ...timing,
      points: path.map(({ x, y }) => ({ x: (0.5 - x) * panned.width, y: (0.5 - y) * panned.height })),
    }),
  });

  // Netflix protects its video, so there is nothing to look at and the crop stays in the middle.
  const isAdaptive = () => site === 'youtube' && zoom.isOptionOn(options, zoom.OPTIONS.adaptive);

  function updateViewpoint(video, sizes, { scale, isEased }) {
    const visible = zoom.visibleFraction(sizes, scale);
    const isCropped = scale > 1 && (visible.x < 1 || visible.y < 1);
    if (!isCropped && !isEased) {
      follower.stop();
      return;
    }
    panned = { video, ...zoom.pictureSize(sizes) };
    if (isCropped && isAdaptive()) follower.follow(video, visible);
    else follower.rest();
  }

  function scheduleApply() {
    cancelAnimationFrame(frameRequest);
    frameRequest = requestAnimationFrame(() => apply());
  }

  const resizeObserver = new ResizeObserver(scheduleApply);

  function update(next) {
    const key = zoom.storageKey(site, context); // apply() can switch context
    profiles = { ...profiles, [key]: next };
    apply({ isEased: true });
    renderControls();
    browser.storage.local.set({ [key]: next }).catch(logError('Saving settings'));
  }

  function setOptions(next) {
    options = next;
    // youtube-quality.js runs in the page itself, without access to settings, so it reads this.
    document.documentElement.toggleAttribute('data-ultrawide-experience-quality',
      site === 'youtube' && zoom.isOptionOn(options, zoom.OPTIONS.quality));
  }

  function saveOption(key, isOn) {
    setOptions({ ...options, [key]: isOn });
    apply({ isEased: true });
    renderControls();
    browser.storage.local.set({ [key]: isOn }).catch(logError('Saving settings'));
  }

  const controls = globalThis.UltrawideExperienceControls.create({
    site,
    overlayHost,
    getSettings: currentSettings,
    onChange: update,
    onAdaptiveChange: (isOn) => saveOption(zoom.OPTIONS.adaptive, isOn),
  });

  function renderControls() {
    controls.render({
      settings: currentSettings(),
      caption: `${zoom.VIEWS[context.view]}: ${zoom.SHAPES[context.shape]}`,
      canAdapt: site === 'youtube',
      isAdaptive: isAdaptive(),
    });
  }

  renderControls();

  addEventListener('resize', scheduleApply);
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((name) =>
    document.addEventListener(name, scheduleApply));
  // Media events do not bubble, so listen while they are captured on the way down.
  ['loadedmetadata', 'resize', 'playing'].forEach((name) =>
    document.addEventListener(name, scheduleApply, true));

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !allKeys.some((key) => changes[key])) return;
    const changed = Object.fromEntries(
      Object.entries(changes).map(([key, change]) => [key, change.newValue]),
    );
    profiles = zoom.loadProfiles(site, { ...profiles, ...changed });
    setOptions({ ...options, ...changed });
    renderControls();
    scheduleApply();
  });

  browser.storage.local.get(allKeys)
    .then((stored) => {
      profiles = zoom.loadProfiles(site, stored);
      setOptions(stored);
      renderControls();
      scheduleApply();
    })
    .catch(logError('Loading settings'));
})();
