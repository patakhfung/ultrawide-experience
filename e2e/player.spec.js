const { test, expect } = require('@playwright/test');
const { openPlayer, expectScale, menuOf, choose, setSize, setFullscreen } = require('./helpers.js');

// WebKit has built-in YouTube caption code, which logs this because the mock has no captions.
const WEBKIT_CAPTIONS = 'this._player.getOption';

let pageErrors = [];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on('pageerror', ({ message }) => {
    if (!message.includes(WEBKIT_CAPTIONS)) pageErrors.push(message);
  });
});
test.afterEach(() => expect(pageErrors).toEqual([]));

for (const site of ['youtube', 'netflix']) {
  test.describe(site, () => {
    test.beforeEach(({ page }) => openPlayer(page, site));

    test('fills widescreen video in full screen only', async ({ page }) => {
      await expectScale(page, 1);
      await setFullscreen(page, true);
      await expectScale(page, 1.35);
      await setFullscreen(page, false);
      await expectScale(page, 1);
    });

    test('keeps 4:3 video at its original shape until told otherwise', async ({ page }) => {
      await setFullscreen(page, true);
      await setSize(page, 1440, 1080);
      await expectScale(page, 1);
      await choose(page, 'Fill');
      await expectScale(page, 1.8);
      await choose(page, 'Original');
      await setSize(page, 1920, 1080);
      await expectScale(page, 1.35);
    });

    test('keeps window and full-screen choices apart', async ({ page }) => {
      await choose(page, 'Custom');
      await expect(menuOf(page)).toContainText('Window: widescreen videos');
      await menuOf(page).getByRole('slider').fill('1.1');
      await expectScale(page, 1.1);
      await setFullscreen(page, true);
      await expectScale(page, 1.35);
      await choose(page, 'Original');
      await expect(menuOf(page)).toContainText('Full screen: widescreen videos');
      await expectScale(page, 1);
      await setFullscreen(page, false);
      await expectScale(page, 1.1);
      const saved = await page.evaluate(() => window.savedSettings());
      expect(Object.keys(saved).sort()).toEqual([site, `${site}-windowed`]);
    });

    test('menu clicks do not reach the player, and a click outside closes it', async ({ page }) => {
      await setFullscreen(page, true);
      await choose(page, 'Original');
      await page.mouse.click(400, 400);
      await expect(menuOf(page)).toHaveCount(0);
      expect(await page.evaluate(() => window.mock.playerClicks)).toBe(0);
    });

    test('Escape closes the menu and other keys still reach the player', async ({ page }) => {
      await choose(page, 'Fill');
      await page.keyboard.press('f');
      await expectScale(page, 1.35);
      await page.locator('#ultrawide-experience-button').click();
      await page.keyboard.press('Escape');
      await expect(menuOf(page)).toHaveCount(0);
    });

    test('has no keyboard shortcuts', async ({ page }) => {
      await setFullscreen(page, true);
      await expectScale(page, 1.35);
      for (const key of ['Alt+KeyZ', 'Alt+Equal', 'Alt+Minus']) await page.keyboard.press(key);
      expect(await page.evaluate(() => window.savedSettings())).toEqual({});
    });
  });
}

test('YouTube button sits just before Settings', async ({ page }) => {
  await openPlayer(page, 'youtube');
  await expect(page.locator('#ultrawide-experience-button + .ytp-settings-button')).toBeVisible();
});

test('menu opens below the button when there is no room above', async ({ page }) => {
  // YouTube's full screen scrolls to show more videos, which takes the controls to the top.
  await openPlayer(page, 'youtube');
  await page.evaluate(() => {
    document.body.style.minHeight = '4000px';
    scrollTo(0, 960);
  });
  await page.locator('#ultrawide-experience-button').click();
  await expect(menuOf(page)).toBeInViewport({ ratio: 1 });
  await choose(page, 'Custom');
  await expect(menuOf(page)).toBeInViewport({ ratio: 1 });
});

test('YouTube preview videos are never zoomed in a window', async ({ page }) => {
  await openPlayer(page, 'youtube');
  await choose(page, 'Custom');
  await expectScale(page, 1.35);
  await expect(page.locator('#preview')).not.toHaveAttribute('data-ultrawide-experience');
});

test('Netflix button comes back when the controls are rebuilt', async ({ page }) => {
  await openPlayer(page, 'netflix');
  await page.evaluate(() => window.mock.hideControls());
  await expect(page.locator('#ultrawide-experience-button')).toHaveCount(0);
  await page.evaluate(() => window.mock.showControls());
  await expect(page.locator('#ultrawide-experience-button')).toBeVisible();
  await choose(page, 'Fill');
  await expectScale(page, 1.35);
});

test('Netflix button matches the size and position of its neighbours', async ({ page }) => {
  await openPlayer(page, 'netflix');
  const boxes = (selector) => page.locator(selector).evaluate((button) => {
    const round = ({ y, width, height }) => [y, width, height].map(Math.round);
    return [button, button.querySelector('svg')].map((part) => round(part.getBoundingClientRect()));
  });
  const ours = await boxes('#ultrawide-experience-button');
  expect(ours).toEqual(await boxes('[data-uia="control-fullscreen-enter"]'));
  expect(ours[1].slice(1)).toEqual([54, 54]);
  await expect(page.locator('[data-uia="control-fullscreen-enter"]')).toHaveCount(1);
});

test('Netflix video is enlarged without a transform', async ({ page }) => {
  // Transforming Netflix's protected video in Safari put it in a corner of the screen.
  await openPlayer(page, 'netflix');
  await setFullscreen(page, true);
  await expectScale(page, 1.35);
  await expect(page.locator('.watch-video video')).toHaveCSS('transform', 'none');
});

test('Netflix zoom keeps the positioning the player already uses', async ({ page }) => {
  await openPlayer(page, 'netflix');
  await page.locator('.watch-video video').evaluate((video) => Object.assign(video.style, {
    position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
  }));
  await setFullscreen(page, true);
  await expectScale(page, 1.35);
  await setFullscreen(page, false);
  await expectScale(page, 1);
});

test('menu closes by itself when left alone', async ({ page }) => {
  await page.clock.install();
  await openPlayer(page, 'youtube');
  await page.locator('#ultrawide-experience-button').click();
  await expect(menuOf(page)).toBeVisible();
  await page.clock.runFor(4500);
  await expect(menuOf(page)).toHaveCount(0);
});
