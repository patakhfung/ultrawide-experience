const { defineConfig } = require('@playwright/test');

// The ultrawide screen the zoom values in the tests are worked out for (2.4:1).
const viewport = { width: 3840, height: 1600 };
const live = Boolean(process.env.LIVE);

module.exports = defineConfig({
  testDir: live ? './e2e/live' : './e2e',
  testIgnore: live ? [] : ['live/**'],
  fullyParallel: true,
  timeout: live ? 60_000 : 15_000,
  reporter: 'list',
  use: { viewport, screenshot: 'only-on-failure' },
  projects: [
    { name: 'chrome', use: { browserName: 'chromium', channel: 'chrome' } },
    // Safari's engine. Playwright cannot load the installed extension or drive Safari itself.
    ...(live ? [] : [{ name: 'webkit', use: { browserName: 'webkit' } }]),
  ],
});
