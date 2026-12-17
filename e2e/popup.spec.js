const { test, expect } = require('@playwright/test');
const { openPopup } = require('./helpers.js');

test.use({ viewport: { width: 268, height: 260 } });

test('edits one rule at a time', async ({ page }) => {
  await openPopup(page, 'https://www.youtube.com/watch');
  const view = page.getByLabel('When in');
  const shape = page.getByLabel('For');
  const mode = (name) => page.getByRole('radio', { name });

  await expect(mode('Fill')).toBeChecked();
  await view.selectOption('windowed');
  await expect(mode('Original')).toBeChecked();
  await page.getByText('Custom', { exact: true }).click();
  await expect(page.getByRole('slider')).toBeVisible();
  await shape.selectOption('narrow');
  await expect(mode('Original')).toBeChecked();
  await shape.selectOption('wide');
  await expect(mode('Custom')).toBeChecked();

  const saved = await page.evaluate(() => window.savedSettings());
  expect(saved).toEqual({ 'youtube-windowed': { enabled: true, mode: 'custom', customZoom: 1.35 } });
});

test('a failed save is reported, then cleared by the next good one', async ({ page }) => {
  await openPopup(page, 'https://www.youtube.com/watch');
  await expect(page.locator('#controls')).toBeVisible();
  await page.evaluate(() => {
    const { local } = window.browser.storage;
    const realSet = local.set;
    local.set = async () => {
      local.set = realSet;
      throw new Error('storage is full');
    };
  });
  await page.getByText('Custom', { exact: true }).click();
  await expect(page.locator('#message')).toHaveText('Could not save this change. Try again.');
  await page.getByText('Fill', { exact: true }).click();
  await expect(page.locator('#message')).toBeHidden();
});

test('explains itself on other sites', async ({ page }) => {
  await openPopup(page, 'https://example.com/');
  await expect(page.getByRole('status')).toContainText('Open a YouTube or Netflix tab');
  await expect(page.locator('#controls')).toBeHidden();
});
