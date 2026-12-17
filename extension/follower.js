// Adaptive viewpoint: watches a zoomed video and moves the crop to keep its main subject in view.
// What to aim for is decided in viewpoint.js. This file handles the timing.
(() => {
  const view = globalThis.UltrawideExperienceViewpoint;
  const GLANCE_MS = 120;
  const LOOK_MS = 400;
  const SMALLEST_MOVE = 0.02;
  const MAX_FAILURES = 3;
  const READY = 2; // HTMLMediaElement.HAVE_CURRENT_DATA
  const AXES = ['x', 'y'];
  const mapAxes = (callback) => Object.fromEntries(AXES.map((axis) => [axis, callback(axis)]));
  const CENTRE = Object.freeze(mapAxes(() => view.CENTRE));
  const RESTING = Object.freeze(mapAxes(() => [{ position: view.CENTRE, velocity: 0 }]));
  // The same clock that animations run on, so a new move starts exactly where the last one is.
  const clock = () => Number(document.timeline.currentTime ?? 0);

  // `findSubjects` takes a JPEG and resolves to the detector's answer. `onMove` gets a whole move at
  // once: the positions to pass through, the time between them, and when it starts.
  function create({ findSubjects, onMove }) {
    const frames = globalThis.UltrawideExperienceFrames.create();
    let video = null;
    let lastVideo = null;
    let visible = { x: 1, y: 1 };
    let target = CENTRE;
    let plans = RESTING;
    let startedAt = 0;
    let pending = null; // a new aim, waiting to be confirmed by the next look
    let lastGlance = null;
    let lastLook = 0;
    let isGlancing = false;
    let isLooking = false;
    let scene = 0;
    let isSettled = false; // false from a suspected cut until a subject is found
    let needsLook = true; // look now, rather than at the next regular time
    let subjectsInShot = [];
    let edges = []; // black edges in recent frames
    let failures = 0;
    let timer = 0;

    const stateAt = (axis, time) => view.alongGlide(plans[axis], (time - startedAt) / view.STEP_MS);

    function show() {
      const now = clock();
      const length = Math.max(...AXES.map((axis) => plans[axis].length));
      const stepsLeft = Math.max(0, Math.ceil(length - 1 - (now - startedAt) / view.STEP_MS));
      const path = Array.from({ length: stepsLeft + 1 }, (_, step) =>
        mapAxes((axis) => stateAt(axis, now + step * view.STEP_MS).position));
      onMove({ path, stepMs: view.STEP_MS, startTime: now });
    }

    function aim(next, pace) {
      const now = clock();
      plans = mapAxes((axis) => view.planGlide(stateAt(axis, now), next[axis], pace));
      startedAt = now;
      target = next;
      show();
    }

    function consider(subjects) {
      // Nothing recognisable yet, such as during a flash or a fade, so hold still.
      if (!isSettled && subjects.length === 0) return;
      const isNewShot = !isSettled && !view.isSameShot(subjectsInShot, subjects);
      isSettled = true;
      if (subjects.length > 0) subjectsInShot = subjects;
      const next = mapAxes((axis) => view.choosePosition({
        subjects,
        axis,
        current: target[axis],
        visible: visible[axis],
        isHeld: view.hasBars(edges, axis), // filling the screen already removes the bars
      }));
      const isMove = (axis) => Math.abs(next[axis] - target[axis]) > SMALLEST_MOVE;
      if (!AXES.some(isMove)) {
        pending = null;
        return;
      }
      if (isNewShot) {
        pending = null;
        aim(next, view.BRISK);
        return;
      }
      // Two looks must agree on a direction, so one wrong answer does not move the view.
      const isConfirmed = pending && AXES.filter(isMove).every((axis) =>
        Math.sign(pending[axis] - target[axis]) === Math.sign(next[axis] - target[axis]));
      pending = isConfirmed ? null : next;
      if (isConfirmed) aim(next, view.CALM);
    }

    function onFailure(error) {
      failures += 1;
      if (failures < MAX_FAILURES) return;
      console.error('[Ultrawide Experience] Adaptive viewpoint stopped', error);
      clearInterval(timer);
      aim(CENTRE, view.CALM);
    }

    async function look() {
      const lookedAt = scene;
      isLooking = true;
      needsLook = false;
      lastLook = performance.now();
      try {
        const { frame, image } = await frames.look(video);
        const subjects = view.readSubjects(await findSubjects(image));
        failures = 0;
        if (lookedAt !== scene || !video) return;
        edges = view.rememberEdges(edges, frame);
        consider(subjects);
      } catch (error) {
        if (lookedAt === scene && video) onFailure(error);
      } finally {
        isLooking = false;
      }
    }

    function startScene() {
      scene += 1;
      isSettled = false;
      needsLook = true;
      pending = null;
    }

    async function watch() {
      if (isGlancing || document.hidden || video.paused || video.readyState < READY) return;
      const watched = video;
      isGlancing = true;
      try {
        const glance = await frames.glance(video);
        if (video !== watched) return;
        if (lastGlance && view.looksLikeCut(lastGlance, glance)) startScene();
        lastGlance = glance;
        if (!isLooking && (needsLook || performance.now() - lastLook >= LOOK_MS)) look();
      } catch (error) {
        if (video === watched) onFailure(error);
      } finally {
        isGlancing = false;
      }
    }

    function stopWatching() {
      clearInterval(timer);
      video = null;
      lastGlance = null;
      subjectsInShot = [];
      edges = [];
      failures = 0;
      startScene();
    }

    // Goes back to the middle at once, for when the layout changes anyway.
    function stop() {
      if (!lastVideo) return;
      stopWatching();
      lastVideo = null;
      target = CENTRE;
      plans = RESTING;
      show();
    }

    // Glides back to the middle, for when the viewer switches it off.
    function rest() {
      if (!video) return;
      stopWatching();
      aim(CENTRE, view.BRISK);
    }

    // Safe to call again whenever the layout changes.
    function follow(nextVideo, nextVisible) {
      visible = nextVisible;
      if (nextVideo !== lastVideo) stop();
      if (nextVideo !== video) {
        video = nextVideo;
        lastVideo = nextVideo;
        timer = setInterval(watch, GLANCE_MS);
      }
      show();
    }

    return Object.freeze({ follow, rest, stop });
  }

  globalThis.UltrawideExperienceFollower = Object.freeze({ create });
})();
