const path = require('node:path');
const { expect } = require('@playwright/test');
const manifest = require('../extension/manifest.json');

const EXTENSION = path.join(__dirname, '../extension');
const FIXTURES = path.join(__dirname, 'fixtures');
const HOSTS = { youtube: 'https://www.youtube.com', netflix: 'https://www.netflix.com' };
const PLAYER_VIDEO = '#movie_player video, .watch-video video';

// Adds the content scripts listed in the manifest, in order, as Safari would.
async function injectExtension(page) {
  const { hostname } = new URL(page.url());
  const domain = hostname.replace(/^www\./, '');
  await page.addScriptTag({ path: path.join(FIXTURES, 'browser-api.js') });
  for (const { matches, css = [], js } of manifest.content_scripts) {
    if (!matches.some((pattern) => pattern.includes(domain))) continue;
    for (const file of css) await page.addStyleTag({ path: path.join(EXTENSION, file) });
    for (const file of js) await page.addScriptTag({ path: path.join(EXTENSION, file) });
  }
}

async function openPlayer(page, site) {
  await page.route(`${HOSTS[site]}/**`, (route) => {
    const name = new URL(route.request().url()).pathname;
    return route.fulfill({ path: path.join(FIXTURES, name === '/mock.js' ? 'mock.js' : `${site}.html`) });
  });
  await page.goto(`${HOSTS[site]}/watch`);
  await injectExtension(page);
  await expect(page.locator('#ultrawide-experience-button')).toBeVisible();
}

async function openPopup(page, tabUrl) {
  await page.route('https://popup.test/**', (route) =>
    route.fulfill({ path: path.join(EXTENSION, new URL(route.request().url()).pathname) }));
  await page.addInitScript({ path: path.join(FIXTURES, 'browser-api.js') });
  await page.addInitScript((url) => { window.mockTabUrl = url; }, tabUrl);
  await page.goto('https://popup.test/popup.html');
}

// How much bigger the picture is than when fitted inside the player, and how far off centre.
// YouTube's full-screen player can itself scroll, to show more videos, so allow for that.
const measurePicture = (page) => page.locator(PLAYER_VIDEO).evaluate((video) => {
  const box = video.getBoundingClientRect();
  const playerElement = video.closest('#movie_player, .watch-video');
  const player = playerElement.getBoundingClientRect();
  const fit = (area) => Math.min(area.width / video.videoWidth, area.height / video.videoHeight);
  const centre = ({ left, top, width, height }) => [left + width / 2, top + height / 2];
  const [x, y] = centre(box);
  const [playerX, playerY] = centre(player);
  return {
    scale: fit(box) / fit(player),
    offCentre: Math.max(Math.abs(x - playerX), Math.abs(y + playerElement.scrollTop - playerY)),
  };
});

async function expectScale(page, scale) {
  await expect(async () => {
    const picture = await measurePicture(page);
    expect(picture.scale).toBeCloseTo(scale, 2);
    expect(picture.offCentre).toBeLessThan(2);
  }).toPass({ timeout: 5000 });
}

const menuOf = (page) => page.locator('#ultrawide-experience-menu');

async function choose(page, name) {
  if (!(await menuOf(page).isVisible())) await page.locator('#ultrawide-experience-button').click();
  await menuOf(page).getByRole('button', { name }).click();
}

const setSize = (page, width, height) =>
  page.evaluate((size) => window.mock.setSize(...size), [width, height]);
const setFullscreen = (page, on) => page.evaluate((value) => window.mock.setFullscreen(value), on);

module.exports = {
  injectExtension, openPlayer, openPopup, expectScale, menuOf, choose, setSize, setFullscreen,
};
