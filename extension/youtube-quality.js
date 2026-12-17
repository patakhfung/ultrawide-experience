// Starts each YouTube video at its highest quality. Runs in the page's own world,
// because YouTube's player functions are not visible to normal extension scripts.
(() => {
  const ENABLED_ATTRIBUTE = 'data-ultrawide-experience-quality';
  let handledVideo = null;

  function highestQuality(player) {
    const playable = player.getAvailableQualityData()
      .find(({ quality, isPlayable }) => isPlayable && quality !== 'auto');
    return playable?.quality ?? null;
  }

  function apply() {
    if (!document.documentElement.hasAttribute(ENABLED_ATTRIBUTE)) {
      handledVideo = null;
      return;
    }
    const player = document.querySelector('#movie_player');
    // These functions are undocumented, so do nothing if YouTube removes them.
    const isSupported = ['getVideoData', 'getAvailableQualityData', 'setPlaybackQualityRange']
      .every((name) => typeof player?.[name] === 'function');
    if (!isSupported || player.classList.contains('ad-showing')) return;

    // Once per video, so a quality picked by hand is left alone.
    const video = player.getVideoData()?.video_id;
    if (!video || video === handledVideo) return;
    const quality = highestQuality(player);
    if (!quality) return;
    player.setPlaybackQualityRange(quality, quality);
    handledVideo = video;
  }

  ['loadedmetadata', 'playing'].forEach((name) => document.addEventListener(name, apply, true));
  new MutationObserver(apply).observe(document.documentElement, { attributeFilter: [ENABLED_ATTRIBUTE] });
  apply();
})();
