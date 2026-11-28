import { expect, test } from '@playwright/test';

test('qoq docs install block adds the ponytail marketplace', async ({ page }) => {
  await page.goto('/docs/skills/qoq/');

  await expect(page.locator('article')).toContainText(
    '/plugin marketplace add DietrichGebert/ponytail'
  );
});

test('qoq docs name mattpocock-skills and ponytail as installed with qoq', async ({ page }) => {
  await page.goto('/docs/skills/qoq/');

  await expect(page.locator('article')).toContainText(
    /Installing qoq also installs the two plugins it depends on: mattpocock-skills\b[^.]*\bponytail\b/u
  );
});

test('qoq-fullstack docs say installing it brings qoq dependencies too', async ({ page }) => {
  await page.goto('/docs/skills/qoq-fullstack');

  await expect(page.locator('article')).toContainText(
    /Installing it also installs qoq[^.]*qoq's own dependencies/u
  );
});
