// Checks today's real YouTube page. Run with: npm run test:live
const { test, expect } = require('@playwright/test');
const { injectExtension, expectScale, choose } = require('../helpers.js');

test.use({ bypassCSP: true, launchOptions: { args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] } });

test('button and fill work on real YouTube', async ({ page }) => {
  await page.goto('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  // The cookie notice only appears in some countries.
  const reject = page.getByRole('button', { name: /reject (all|the use)/i }).first();
  await reject.click({ timeout: 8000 }).catch(() => {});
  await expect.poll(() => page.evaluate(() =>
    document.querySelector('#movie_player video')?.videoWidth ?? 0), { timeout: 30_000 }).toBeGreaterThan(0);
  await injectExtension(page);
  await expect(page.locator('#ultrawide-experience-button')).toHaveCount(1);
  await expectScale(page, 1);
  await expect.poll(() => page.evaluate(() =>
    document.querySelector('#movie_player video').videoHeight), { timeout: 20_000 }).toBe(2160);

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('f');
  // YouTube resizes its player a moment after full screen starts.
  await expect.poll(() => page.locator('#movie_player').evaluate((player) => player.offsetWidth)).toBe(3840);
  await expectScale(page, 1.35);
  await page.mouse.move(1500, 900);
  await page.mouse.move(1600, 950);
  await choose(page, 'Original');
  await expectScale(page, 1);
});
