// The rules for where to point the crop, like a camera operator would. No page access.
// Positions are the centre of the visible area, as a fraction of the picture's width or height.
(() => {
  const CENTRE = 0.5;
  const MAX_SPEED = 0.2; // of the picture per second
  const CALM = 0.9; // pace for following a subject
  const BRISK = 0.5; // pace for finding the subject of a new shot
  const LONGEST_STEP = 0.05; // seconds
  const SETTLED = 0.0005;
  const STEP_MS = 1000 / 60;
  const LONGEST_GLIDE = 600; // steps
  const MINOR_FACE = 0.35; // faces smaller than this share of the biggest are background
  // Space to leave above and below, in heights of the detected box.
  const HEADROOM = { face: { before: 0.5, after: 0.35 }, person: { before: 0.15, after: 0 } };
  const SLACK = 0.04; // of the picture: how much further to move than strictly needed
  const EYE_LEVEL = 0.45; // down from the top of the face
  // Bars are dark and even all the way along, unlike dark scenes, which have some detail.
  const BAR_DARKNESS = 24; // luma, 0 to 255
  const BAR_EVENNESS = 5; // luma
  const SMALLEST_BAR = 0.02; // of the picture
  const EDGE_MEMORY = 9; // looks, so about 4 seconds
  const CUT_SIMILARITY = 0.5; // 1 is the same picture, 0 is unrelated
  const FLAT_CUT = 28; // change in luma between frames with no pattern
  const SAME_SUBJECT = 0.25; // shared area
  const SIZE = { x: 'width', y: 'height' };

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const areaOf = (subject) => subject.width * subject.height;
  const biggestOf = (subjects) =>
    subjects.reduce((best, subject) => (areaOf(subject) > areaOf(best) ? subject : best));

  // The part of one axis that a subject needs, with space around a face.
  function spanOf(subject, axis) {
    const start = subject[axis];
    const size = subject[SIZE[axis]];
    const room = axis === 'y' ? HEADROOM[subject.kind] : undefined;
    if (!room) return { start, end: start + size };
    return { start: start - size * room.before, end: start + size * (1 + room.after) };
  }

  const joinSpans = (spans) => ({
    start: Math.max(0, Math.min(...spans.map(({ start }) => start))),
    end: Math.min(1, Math.max(...spans.map(({ end }) => end))),
  });

  // Stays still while everything is in view. Otherwise moves a little further than needed,
  // so that small movements of the subject do not keep dragging the view along.
  function moveIntoView({ start, end }, current, visible) {
    const [lowest, highest] = [end - visible / 2, start + visible / 2];
    if (current >= lowest && current <= highest) return current;
    const slack = Math.min(SLACK, (highest - lowest) / 2);
    return current < lowest ? lowest + slack : highest - slack;
  }

  function aimAt(subjects, axis, current, visible) {
    const biggest = biggestOf(subjects);
    const important = subjects.filter((subject) => areaOf(subject) >= areaOf(biggest) * MINOR_FACE);
    const fits = ({ start, end }) => end - start <= visible;
    const span = [joinSpans(important.map((subject) => spanOf(subject, axis))), joinSpans([spanOf(biggest, axis)])]
      .find(fits);
    if (span) return moveIntoView(span, current, visible);
    if (biggest.kind !== 'face') {
      // Too big to aim at, such as a whole landscape: just stay somewhere inside it.
      const { start, end } = spanOf(biggest, axis);
      return clamp(current, start + visible / 2, end - visible / 2);
    }
    return biggest[axis] + biggest[SIZE[axis]] * (axis === 'y' ? EYE_LEVEL : CENTRE);
  }

  function choosePosition({ subjects, axis, current, visible, isHeld = false }) {
    if (isHeld || visible >= 1) return CENTRE;
    const wanted = subjects.length > 0 ? aimAt(subjects, axis, current, visible) : current;
    return clamp(wanted, visible / 2, 1 - visible / 2);
  }

  // How far the black reaches in from each end, or null if everything is black.
  function blackEdges(lineCount, isBlackLine) {
    const lines = Array.from({ length: lineCount }, (_, line) => isBlackLine(line));
    const before = lines.indexOf(false);
    if (before < 0) return null;
    return { before: before / lineCount, after: [...lines].reverse().indexOf(false) / lineCount };
  }

  // Adds what one frame shows to what recent frames showed. Any single frame can mislead: dark scenes
  // make bars look bigger, and subtitles make them look smaller.
  function rememberEdges(remembered, { luma, width, height }) {
    const isBlackLine = (first, step, count) => {
      let [darkest, brightest] = [255, 0];
      for (let i = 0; i < count; i += 1) {
        const value = luma[first + i * step];
        darkest = Math.min(darkest, value);
        brightest = Math.max(brightest, value);
        if (brightest > BAR_DARKNESS || brightest - darkest > BAR_EVENNESS) return false;
      }
      return true;
    };
    const x = blackEdges(width, (column) => isBlackLine(column, width, height));
    const y = blackEdges(height, (row) => isBlackLine(row * width, 1, width));
    return x && y ? [...remembered, { x, y }].slice(-EDGE_MEMORY) : remembered;
  }

  function hasBars(remembered, axis) {
    if (remembered.length === 0) return false;
    const usual = (end) => remembered.map((edges) => edges[axis][end])
      .sort((a, b) => a - b)[Math.floor(remembered.length / 2)];
    return Math.min(usual('before'), usual('after')) >= SMALLEST_BAR;
  }

  const meanOf = (values) => values.reduce((total, value) => total + value, 0) / values.length;

  // Compares patterns rather than brightness, because stage lights and flashes are not cuts.
  function looksLikeCut(before, after) {
    const [meanBefore, meanAfter] = [meanOf(before), meanOf(after)];
    let [shared, spreadBefore, spreadAfter] = [0, 0, 0];
    for (let i = 0; i < before.length; i += 1) {
      const [a, b] = [before[i] - meanBefore, after[i] - meanAfter];
      shared += a * b;
      spreadBefore += a * a;
      spreadAfter += b * b;
    }
    const isFlat = Math.min(spreadBefore, spreadAfter) < before.length;
    if (isFlat) return Math.abs(meanBefore - meanAfter) > FLAT_CUT;
    return shared / Math.sqrt(spreadBefore * spreadAfter) < CUT_SIMILARITY;
  }

  function overlapOf(a, b) {
    const shared = ['x', 'y'].map((axis) => Math.max(0,
      Math.min(a[axis] + a[SIZE[axis]], b[axis] + b[SIZE[axis]]) - Math.max(a[axis], b[axis])));
    const area = shared[0] * shared[1];
    return area / (areaOf(a) + areaOf(b) - area);
  }

  // After a real cut, the main subject is almost never still in the same place.
  function isSameShot(before, after) {
    if (before.length === 0) return false;
    const main = biggestOf(before);
    return after.some((subject) => subject.kind === main.kind && overlapOf(main, subject) > SAME_SUBJECT);
  }

  // Moves like a damped spring, so speed builds up and fades away instead of changing at once.
  // `pace` is roughly how many seconds a move takes to get most of the way.
  function glide({ position, velocity }, target, seconds, pace) {
    const distance = position - target;
    if (Math.abs(distance) < SETTLED && Math.abs(velocity) < SETTLED * 10) {
      return { position: target, velocity: 0 };
    }
    const time = Math.min(seconds, LONGEST_STEP);
    const stiffness = 2 / pace;
    const decay = Math.exp(-stiffness * time);
    const limited = clamp(distance, -MAX_SPEED * pace, MAX_SPEED * pace);
    const push = (velocity + stiffness * limited) * time;
    const next = position - limited + (limited + push) * decay;
    const isPast = (target - position > 0) === (next > target);
    if (isPast && distance !== 0) return { position: target, velocity: 0 };
    return { position: next, velocity: (velocity - stiffness * push) * decay };
  }

  // Works out a whole move in advance, as the state at each step until it settles.
  function planGlide(start, target, pace) {
    const states = [start];
    for (let i = 0; i < LONGEST_GLIDE; i += 1) {
      const state = glide(states.at(-1), target, STEP_MS / 1000, pace);
      states.push(state);
      if (state.position === target && state.velocity === 0) break;
    }
    return states;
  }

  // The state part-way through a planned move. `step` can fall between two steps.
  function alongGlide(states, step) {
    const last = states.length - 1;
    const place = clamp(step, 0, last);
    const [before, after] = [states[Math.floor(place)], states[Math.ceil(place)]];
    const between = (key) => before[key] + (after[key] - before[key]) * (place % 1);
    return { position: between('position'), velocity: between('velocity') };
  }

  function readSubjects(answer) {
    if (!Array.isArray(answer?.subjects)) {
      throw new Error(answer?.error ?? 'The subject detector gave no answer');
    }
    return answer.subjects.filter((subject) =>
      ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(subject?.[key]))
      && subject.width > 0 && subject.height > 0);
  }

  const api = Object.freeze({
    CENTRE, MAX_SPEED, CALM, BRISK, STEP_MS, choosePosition, rememberEdges, hasBars, looksLikeCut, isSameShot, glide, planGlide, alongGlide, readSubjects,
  });

  globalThis.UltrawideExperienceViewpoint = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
