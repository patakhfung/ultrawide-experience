const test = require('node:test');
const assert = require('node:assert/strict');
const view = require('../extension/viewpoint.js');

const near = (actual, expected, margin = 0.001) =>
  assert.ok(Math.abs(actual - expected) < margin, `${actual} is not close to ${expected}`);
const FULL = { start: 0, end: 1 };
// A 16:9 video filling a 2.4:1 screen shows 74% of the picture's height.
const VISIBLE = 0.74;
const face = (y, height, width = height / 2) => ({ kind: 'face', x: 0.4, y, width, height });
const place = (subjects, current = 0.5, visible = VISIBLE, bounds = FULL) =>
  view.choosePosition({ subjects, axis: 'y', current, visible, bounds });

test('stays still while the subject is already in view', () => {
  assert.equal(place([face(0.4, 0.2)]), 0.5);
  assert.equal(place([face(0.4, 0.2)], 0.45), 0.45);
});

test('moves up just enough for a head near the top', () => {
  const position = place([face(0.08, 0.2)]);
  assert.ok(position < 0.5 && position >= VISIBLE / 2);
  assert.ok(position - VISIBLE / 2 <= 0.08, 'the whole face is in view');
});

test('leaves slack, so a small movement does not move the view again', () => {
  const first = place([face(0.15, 0.15)], 0.6);
  assert.ok(first < 0.6);
  assert.equal(place([face(0.13, 0.15)], first), first);
});

test('leaves room above the head of a person without a clear face', () => {
  const person = { kind: 'person', x: 0.4, y: 0.12, width: 0.15, height: 0.4 };
  const position = place([person]);
  assert.ok(position - VISIBLE / 2 <= 0.12 - 0.4 * 0.15 + 0.001);
});

test('moves down for a subject near the bottom', () => {
  near(place([face(0.8, 0.15)]), 1 - VISIBLE / 2);
});

test('never shows anything outside the picture', () => {
  near(place([face(0, 0.3)]), VISIBLE / 2);
  near(place([face(0.95, 0.05)]), 1 - VISIBLE / 2);
});

test('stays central when the whole picture is visible', () => {
  assert.equal(place([face(0, 0.2)], 0.5, 1), 0.5);
});

test('ignores small background faces', () => {
  assert.equal(place([face(0.4, 0.3), face(0.02, 0.04)]), 0.5);
});

test('centres on the biggest face when the faces cannot all fit', () => {
  const position = place([face(0.0, 0.3), face(0.75, 0.25)], 0.5, 0.5);
  assert.ok(position - 0.25 <= 0 + 0.001, 'the bigger face is in view');
});

test('centres on the eyes of a close-up taller than the view', () => {
  const position = place([face(0.05, 0.85, 0.5)], 0.5, 0.6);
  near(position, 0.05 + 0.85 * 0.45);
});

test('holds still for a vague subject bigger than the view', () => {
  const scenery = { kind: 'salient', x: 0.04, y: 0.06, width: 0.8, height: 0.81 };
  assert.equal(place([scenery]), 0.5);
});

test('without subjects it keeps its position', () => {
  assert.equal(place([], 0.42), 0.42);
});

test('never pans into black bars built into the video', () => {
  const bars = { start: 0.13, end: 0.87 };
  near(place([face(0.13, 0.1)], 0.5, VISIBLE, bars), 0.5);
  near(place([face(0.15, 0.1)], 0.5, 0.6, bars), 0.43);
});

test('finds black bars but not dark scenes', () => {
  const frame = (isDark) => {
    const [width, height] = [32, 20];
    return { width, height, luma: Uint8Array.from({ length: width * height }, (_, i) =>
      (isDark(Math.floor(i / width), i % width) ? 8 : 120)) };
  };
  const bars = view.contentBounds(frame((row) => row < 3 || row >= 17));
  near(bars.y.start, 0.15);
  near(bars.y.end, 0.85);
  assert.deepEqual(bars.x, FULL);
  assert.deepEqual(view.contentBounds(frame(() => true)), { x: FULL, y: FULL });
  assert.deepEqual(view.contentBounds(frame((row) => row < 5)).y, FULL, 'one dark edge is not a bar');
});

test('suspects a cut when the pattern changes, not the brightness', () => {
  const pattern = Uint8Array.from({ length: 100 }, (_, i) => 50 + (i % 10) * 5);
  const brighter = pattern.map((value) => value + 80);
  const mirrored = pattern.map((_, i) => pattern[99 - i]);
  assert.equal(view.looksLikeCut(pattern, pattern), false);
  assert.equal(view.looksLikeCut(pattern, brighter), false);
  assert.equal(view.looksLikeCut(pattern, mirrored), true);
  const flat = (value) => new Uint8Array(100).fill(value);
  assert.equal(view.looksLikeCut(flat(20), flat(25)), false);
  assert.equal(view.looksLikeCut(flat(20), flat(200)), true);
});

test('recognises the same shot by its main subject', () => {
  const before = [face(0.2, 0.3), face(0.6, 0.1)];
  assert.equal(view.isSameShot(before, [face(0.24, 0.3)]), true);
  assert.equal(view.isSameShot(before, [face(0.6, 0.1)]), false);
  assert.equal(view.isSameShot(before, [{ ...face(0.2, 0.3), kind: 'salient' }]), false);
  assert.equal(view.isSameShot([], [face(0.2, 0.3)]), false);
});

const glideFor = (frames, target, pace, start = { position: 0.5, velocity: 0 }) =>
  Array.from({ length: frames }).reduce(
    (list) => [...list, view.glide(list.at(-1), target, 1 / 60, pace)], [start]);

test('starts and stops gently, without overshooting', () => {
  for (const pace of [view.CALM, view.BRISK]) {
    const path = glideFor(240, 0.37, pace);
    const speeds = path.map(({ velocity }) => Math.abs(velocity));
    const fastest = Math.max(...speeds);
    assert.ok(speeds[1] < fastest * 0.25, 'it does not start at full speed');
    assert.ok(path.every(({ position }) => position >= 0.37 - 1e-9 && position <= 0.5));
    assert.ok(fastest <= view.MAX_SPEED + 1e-9);
    assert.deepEqual(path.at(-1), { position: 0.37, velocity: 0 }, 'it settles');
  }
});

test('changes direction without a jolt', () => {
  const moving = glideFor(20, 0.37, view.CALM).at(-1);
  const turned = view.glide(moving, 0.63, 1 / 60, view.CALM);
  assert.ok(Math.abs(turned.velocity - moving.velocity) < 0.05);
});

test('a planned move can be picked up part-way without a jolt', () => {
  const plan = view.planGlide({ position: 0.5, velocity: 0 }, 0.37, view.CALM);
  assert.deepEqual(plan.at(-1), { position: 0.37, velocity: 0 });
  assert.deepEqual(view.alongGlide(plan, 1e6), plan.at(-1));
  const partWay = view.alongGlide(plan, 20.5);
  near(partWay.position, (plan[20].position + plan[21].position) / 2);
  const replanned = view.planGlide(partWay, 0.63, view.CALM);
  assert.deepEqual(replanned[0], partWay);
  near(replanned[1].position, partWay.position + partWay.velocity / 60, 0.002);
});

test('a long pause between frames does not cause a leap', () => {
  const { position } = view.glide({ position: 0.5, velocity: 0 }, 0.37, 5, view.CALM);
  assert.ok(position > 0.48);
});

test('ignores malformed detector answers', () => {
  const good = face(0.1, 0.2);
  assert.deepEqual(view.readSubjects({ subjects: [good, { kind: 'face' }, { ...good, x: 'a' }, { ...good, height: 0 }, null] }), [good]);
  assert.throws(() => view.readSubjects({ error: 'failed' }), /failed/);
  assert.throws(() => view.readSubjects(undefined));
});
