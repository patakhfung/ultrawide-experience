const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['build/', 'test-results/', 'playwright-report/', 'viewpoint-reviews/'] },
  js.configs.recommended,
  {
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules: { 'prefer-const': 'error', eqeqeq: 'error' },
  },
  {
    files: ['extension/**/*.js', 'e2e/fixtures/**/*.js', 'Ultrawide Experience/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, browser: 'readonly', mock: 'readonly' } },
  },
  {
    // Functions passed to page.evaluate() run in the browser.
    files: ['e2e/**/*.js', 'scripts/**/*.js', 'demo/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  { files: ['extension/zoom.js'], languageOptions: { globals: { module: 'readonly' } } },
];
