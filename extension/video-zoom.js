// Puts a zoom and a pan on a video element, in the way that works for each site.
(() => {
  const ATTRIBUTE = 'data-ultrawide-experience';
  const EASING_ATTRIBUTE = 'data-ultrawide-experience-easing';
  // Netflix video is copy-protected and did not survive a CSS transform in Safari,
  // so there the element itself is made larger, as if its player had resized it.
  const METHODS = { youtube: 'transform', netflix: 'resize' };
  let panning = null;

  // Set on the video only. On the page itself, every change would restyle the whole page.
  const setVariables = (video, values) => Object.entries(values).forEach(([name, value]) =>
    video.style.setProperty(`--ultrawide-experience-${name}`, value));

  const centreOf = (video) => {
    const { left, top, width, height } = video.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  };

  const clear = (video) => {
    video.removeAttribute(ATTRIBUTE);
    video.removeAttribute(EASING_ATTRIBUTE);
  };

  function clearAllExcept(video) {
    document.querySelectorAll(`video[${ATTRIBUTE}]`).forEach((other) => {
      if (other !== video) clear(other);
    });
  }

  // Resizing changes the video's layout, so undo it before measuring. A transform does not.
  function prepareToMeasure(video) {
    if (video.getAttribute(ATTRIBUTE) === METHODS.netflix) clear(video);
  }

  function resize(video, scale) {
    const before = centreOf(video);
    setVariables(video, {
      width: `${video.offsetWidth * scale}px`,
      height: `${video.offsetHeight * scale}px`,
      x: '0px',
      y: '0px',
    });
    video.setAttribute(ATTRIBUTE, METHODS.netflix);
    // Where it grew from depends on the player's own layout, so measure and re-centre.
    const after = centreOf(video);
    setVariables(video, { x: `${before.x - after.x}px`, y: `${before.y - after.y}px` });
  }

  function set(video, scale, { site, isEased }) {
    if (METHODS[site] === 'resize') {
      if (scale !== 1) resize(video, scale);
      return;
    }
    if (scale === 1 && !isEased) {
      clear(video);
      return;
    }
    video.toggleAttribute(EASING_ATTRIBUTE, isEased);
    setVariables(video, { scale: String(scale) });
    video.setAttribute(ATTRIBUTE, METHODS[site]);
  }

  // Moves a video through these points, in its own unzoomed pixels. The whole move is handed over at
  // once, so the browser's graphics system can run it even while the page is busy.
  function pan(video, { points, stepMs, startTime }) {
    const previous = panning;
    panning = null;
    const isCentred = points.every(({ x, y }) => x === 0 && y === 0);
    if (video && !isCentred) {
      const keyframes = points.map(({ x, y }) => ({ transform: `translate(${x}px, ${y}px)` }));
      panning = video.animate(
        keyframes.length > 1 ? keyframes : [...keyframes, ...keyframes],
        { duration: Math.max(1, (points.length - 1) * stepMs), fill: 'both' },
      );
      panning.startTime = startTime;
    }
    previous?.cancel();
  }

  globalThis.UltrawideExperienceVideo = Object.freeze({ clearAllExcept, prepareToMeasure, set, pan });
})();
