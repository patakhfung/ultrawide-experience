const { test, expect } = require('@playwright/test');
const { openPlayer, openPopup } = require('./helpers.js');

const expectQuality = (page, quality) =>
  expect.poll(() => page.evaluate(() => window.mock.quality.current)).toBe(quality);
const playVideo = (page, changes) =>
  page.evaluate((value) => window.mock.playVideo(value), changes);

test.describe('YouTube quality', () => {
  test.beforeEach(({ page }) => openPlayer(page, 'youtube'));

  test('starts each video at its highest quality', async ({ page }) => {
    await expectQuality(page, 'hd2160');
    await playVideo(page, { id: 'second', current: 'large', levels: ['hd1080', 'large'] });
    await expectQuality(page, 'hd1080');
  });

  test('keeps a quality picked by hand for the rest of that video', async ({ page }) => {
    await expectQuality(page, 'hd2160');
    await playVideo(page, { current: 'large' });
    await expectQuality(page, 'large');
  });

  test('skips qualities the account cannot play', async ({ page }) => {
    await expectQuality(page, 'hd2160');
    await playVideo(page, { id: 'second', current: 'large', locked: 'hd2160' });
    await expectQuality(page, 'hd1080');
  });

  test('waits for adverts to finish', async ({ page }) => {
    await expectQuality(page, 'hd2160');
    await page.locator('#movie_player').evaluate((player) => player.classList.add('ad-showing'));
    await playVideo(page, { id: 'second', current: 'large' });
    await expectQuality(page, 'large');
    await page.locator('#movie_player').evaluate((player) => player.classList.remove('ad-showing'));
    await playVideo(page, {});
    await expectQuality(page, 'hd2160');
  });

  test('does nothing when switched off', async ({ page }) => {
    await expectQuality(page, 'hd2160');
    await page.evaluate(() => window.browser.storage.local.set({ 'youtube-quality': false }));
    await playVideo(page, { id: 'second', current: 'large' });
    await expectQuality(page, 'large');
  });
});

test('the toolbar menu can switch highest quality off', async ({ page }) => {
  await openPopup(page, 'https://www.youtube.com/watch');
  const box = page.getByRole('checkbox', { name: 'Highest video quality' });
  await expect(box).toBeChecked();
  await box.uncheck();
  expect(await page.evaluate(() => window.savedSettings())).toEqual({ 'youtube-quality': false });
});

test('the toolbar menu does not offer it on Netflix', async ({ page }) => {
  await openPopup(page, 'https://www.netflix.com/watch');
  await expect(page.locator('#controls')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Highest video quality' })).toBeHidden();
});
