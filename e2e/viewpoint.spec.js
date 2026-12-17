const { test, expect } = require('@playwright/test');
const { openPlayer, openPopup, expectScale, menuOf, choose, setFullscreen } = require('./helpers.js');

const FACE_AT_TOP = { kind: 'face', x: 0.4, y: 0.05, width: 0.1, height: 0.15 };
const FACE_AT_BOTTOM = { ...FACE_AT_TOP, y: 0.8 };

const showSubjects = (page, subjects) => page.evaluate((value) => {
  window.looks = 0;
  window.findSubjects = async () => {
    window.looks += 1;
    return { subjects: value };
  };
}, subjects);
const cutTo = (page, frameColour) =>
  page.evaluate((colour) => { window.mock.frameColour = colour; }, frameColour);

// How far the picture has moved down from the middle, in pixels. Positive shows more of the top.
const shiftOf = (page) => page.locator('#movie_player video').evaluate((video) => {
  const box = video.getBoundingClientRect();
  return Math.round(box.top + box.height / 2 - innerHeight / 2);
});
const expectShift = (page, pixels) =>
  expect.poll(() => shiftOf(page), { timeout: 8000 }).toBe(pixels);
const LIMIT = 280; // the picture is 2160 px high on a 1600 px screen
const adaptiveSwitch = (page) => menuOf(page).getByRole('checkbox', { name: 'Adaptive viewpoint' });

test.describe('adaptive viewpoint on YouTube', () => {
  test.beforeEach(({ page }) => openPlayer(page, 'youtube'));

  test('shows a face near the top, and follows it after a scene cut', async ({ page }) => {
    await showSubjects(page, [FACE_AT_TOP]);
    await setFullscreen(page, true);
    await expectShift(page, LIMIT);
    await showSubjects(page, [FACE_AT_BOTTOM]);
    await cutTo(page, '#eee');
    await expectShift(page, -LIMIT);
  });

  test('pans gently within a scene', async ({ page }) => {
    await showSubjects(page, [FACE_AT_TOP]);
    await setFullscreen(page, true);
    await expectShift(page, LIMIT);
    await showSubjects(page, [FACE_AT_BOTTOM]);
    await expect.poll(() => shiftOf(page)).toBeLessThan(LIMIT);
    expect(await shiftOf(page)).toBeGreaterThan(-LIMIT);
    await expectShift(page, -LIMIT);
  });

  test('switching it off crops to the middle and stops looking', async ({ page }) => {
    await showSubjects(page, [FACE_AT_TOP]);
    await setFullscreen(page, true);
    await expectShift(page, LIMIT);
    await page.locator('#ultrawide-experience-button').click();
    await adaptiveSwitch(page).uncheck();
    await expectShift(page, 0);
    await expectScale(page, 1.35);
    const looks = await page.evaluate(() => window.looks);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.looks)).toBe(looks);
    expect(await page.evaluate(() => window.savedSettings())).toEqual({ 'youtube-adaptive': false });
    await adaptiveSwitch(page).check();
    await expectShift(page, LIMIT);
  });

  test('does not look at video that is paused or not cropped', async ({ page }) => {
    await showSubjects(page, [FACE_AT_TOP]);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.looks)).toBe(0);
    await page.evaluate(() => { window.mock.paused = true; });
    await setFullscreen(page, true);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.looks)).toBe(0);
  });

  test('goes back to the middle when the detector keeps failing', async ({ page }) => {
    await showSubjects(page, [FACE_AT_TOP]);
    await setFullscreen(page, true);
    await expectShift(page, LIMIT);
    await page.evaluate(() => { window.findSubjects = async () => ({ error: 'unavailable' }); });
    await expectShift(page, 0);
  });

  test('is only offered while zoomed', async ({ page }) => {
    await setFullscreen(page, true);
    await choose(page, 'Original');
    await expect(adaptiveSwitch(page)).toBeHidden();
    await choose(page, 'Fill');
    await expect(adaptiveSwitch(page)).toBeVisible();
  });
});

test('Netflix stays in the middle and does not offer it', async ({ page }) => {
  await openPlayer(page, 'netflix');
  await showSubjects(page, [FACE_AT_TOP]);
  await setFullscreen(page, true);
  await expectScale(page, 1.35);
  await page.locator('#ultrawide-experience-button').click();
  await expect(adaptiveSwitch(page)).toBeHidden();
  expect(await page.evaluate(() => window.looks)).toBe(0);
});

test('the toolbar menu can switch it off', async ({ page }) => {
  await openPopup(page, 'https://www.youtube.com/watch');
  await page.getByRole('checkbox', { name: 'Adaptive viewpoint' }).uncheck();
  expect(await page.evaluate(() => window.savedSettings())).toEqual({ 'youtube-adaptive': false });
});
