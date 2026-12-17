const test = require('node:test');
const assert = require('node:assert/strict');
const zoom = require('../extension/zoom.js');

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 0.001, `${actual} is not close to ${expected}`);

const SCREEN = { width: 3840, height: 1600 };
const HD = { width: 1920, height: 1080 };

test('fills when the video element is sized to the picture (YouTube)', () => {
  near(zoom.computeFillScale({ container: SCREEN, element: { width: 2844.44, height: 1600 }, video: HD }), 1.35);
});

test('fills when the video element is letterboxed inside the screen (Netflix)', () => {
  near(zoom.computeFillScale({ container: SCREEN, element: SCREEN, video: HD }), 1.35);
});

test('does not zoom a video that already fills the screen', () => {
  near(zoom.computeFillScale({ container: SCREEN, element: SCREEN, video: { width: 1920, height: 800 } }), 1);
});

test('fills vertically when the video is wider than the screen', () => {
  near(zoom.computeFillScale({ container: HD, element: HD, video: { width: 1920, height: 800 } }), 1.35);
});

test('returns 1 for missing sizes and caps extreme ones', () => {
  assert.equal(zoom.computeFillScale({ container: SCREEN, element: SCREEN, video: { width: 0, height: 0 } }), 1);
  assert.equal(zoom.computeFillScale({ container: SCREEN, element: SCREEN, video: { width: 9, height: 16 } }), zoom.MAX_ZOOM);
});

test('options are on unless switched off', () => {
  const { adaptive } = zoom.OPTIONS;
  assert.equal(zoom.isOptionOn({}, adaptive), true);
  assert.equal(zoom.isOptionOn({ [adaptive]: false }, adaptive), false);
});

test('works out how much of a zoomed picture can be seen', () => {
  const visible = zoom.visibleFraction({ container: SCREEN, element: SCREEN, video: HD }, 1.35);
  near(visible.x, 1);
  near(visible.y, 0.7407);
});

test('recognises only supported sites', () => {
  assert.equal(zoom.siteForHost('www.youtube.com'), 'youtube');
  assert.equal(zoom.siteForHost('netflix.com'), 'netflix');
  assert.equal(zoom.siteForHost('notyoutube.com'), null);
  assert.equal(zoom.siteForHost(undefined), null);
});

test('normalises damaged settings to safe values', () => {
  assert.deepEqual(zoom.normalizeSettings(undefined), zoom.DEFAULT_SETTINGS);
  assert.deepEqual(zoom.normalizeSettings({ enabled: 'x', mode: 'y', customZoom: 'z' }), zoom.DEFAULT_SETTINGS);
  assert.equal(zoom.normalizeSettings({ customZoom: 99 }).customZoom, zoom.MAX_ZOOM);
  assert.equal(zoom.normalizeSettings({ customZoom: 0.2 }).customZoom, zoom.MIN_ZOOM);
});

test('resolveScale honours off, fill and custom', () => {
  const sizes = { container: SCREEN, element: SCREEN, video: HD };
  const s = zoom.DEFAULT_SETTINGS;
  near(zoom.resolveScale(s, sizes), 1.35);
  assert.equal(zoom.resolveScale({ ...s, enabled: false }, sizes), 1);
  assert.equal(zoom.resolveScale({ ...s, mode: 'custom', customZoom: 1.2 }, sizes), 1.2);
});

test('choosing a mode keeps the custom zoom and remembers the mode while off', () => {
  const custom = zoom.chooseMode(Object.freeze({ ...zoom.DEFAULT_SETTINGS, customZoom: 1.2 }), 'custom');
  assert.deepEqual(custom, { ...zoom.DEFAULT_SETTINGS, mode: 'custom', customZoom: 1.2 });
  const off = zoom.chooseMode(custom, 'off');
  assert.deepEqual(off, { ...custom, enabled: false });
  assert.deepEqual([custom, off].map(zoom.choiceOf), ['custom', 'off']);
});

test('sorts videos into widescreen and narrow shapes', () => {
  assert.equal(zoom.shapeOf(HD), 'wide');
  assert.equal(zoom.shapeOf({ width: 1920, height: 800 }), 'wide');
  assert.equal(zoom.shapeOf({ width: 640, height: 480 }), 'narrow');
  assert.equal(zoom.shapeOf({ width: 1080, height: 1920 }), 'narrow');
  assert.equal(zoom.shapeOf({ width: 0, height: 0 }), 'wide');
});

const HD_FULL = { shape: 'wide', view: 'fullscreen' };
const HD_WINDOW = { shape: 'wide', view: 'windowed' };
const SD_FULL = { shape: 'narrow', view: 'fullscreen' };
const SD_WINDOW = { shape: 'narrow', view: 'windowed' };

test('only widescreen video in full screen fills by default', () => {
  const choice = (context) => zoom.choiceOf(zoom.normalizeSettings(undefined, context));
  assert.deepEqual([HD_FULL, HD_WINDOW, SD_FULL, SD_WINDOW].map(choice), ['fill', 'off', 'off', 'off']);
});

test('4:3 video can still be filled', () => {
  const sizes = { container: SCREEN, element: SCREEN, video: { width: 640, height: 480 } };
  near(zoom.resolveScale(zoom.chooseMode(zoom.normalizeSettings(undefined, SD_FULL), 'fill'), sizes), 1.8);
});

test('each shape and view has its own key, and version 1.1 keys become the full-screen ones', () => {
  assert.deepEqual([HD_FULL, SD_FULL, HD_WINDOW, SD_WINDOW].map((c) => zoom.storageKey('youtube', c)),
    ['youtube', 'youtube-narrow', 'youtube-windowed', 'youtube-narrow-windowed']);
  assert.equal(new Set(zoom.storageKeys('netflix')).size, 4);
});

test('loads saved settings and fills the gaps with defaults', () => {
  const saved = { enabled: true, mode: 'custom', customZoom: 1.1, fullscreenOnly: true };
  const profiles = zoom.loadProfiles('youtube', { 'youtube-windowed': saved });
  assert.deepEqual(profiles['youtube-windowed'], { enabled: true, mode: 'custom', customZoom: 1.1 });
  assert.equal(profiles.youtube.mode, 'fill');
  assert.equal(profiles['youtube-narrow'].enabled, false);
});
