import { expect, test } from '@playwright/test';

test('qoq docs install block adds the ponytail marketplace', async ({ page }) => {
  await page.goto('/docs/skills/qoq/');

  await expect(page.locator('article')).toContainText(
    '/plugin marketplace add DietrichGebert/ponytail'
  );
});

test('qoq docs name marketplace as preferred and mention mattpocock-skills and ponytail', async ({
  page,
}) => {
  await page.goto('/docs/skills/qoq/');

  const article = page.locator('article');

  await expect(article).toContainText(
    /preferred[^.]*install qoq's two plugin dependencies automatically by default[^.]*mattpocock-skills\b[^.]*\bponytail\b/iu
  );
  await expect(article).toContainText('npx skills add mattpocock/skills');
  await expect(article).toContainText('npx skills add DietrichGebert/ponytail');
});

test('qoq-fullstack docs say marketplace is preferred and brings qoq dependencies too', async ({
  page,
}) => {
  await page.goto('/docs/skills/qoq-fullstack');

  const article = page.locator('article');

  await expect(article).toContainText(
    /marketplace is preferred[^.]*install qoq along with qoq's own dependencies\s*\(mattpocock-skills\b[^)]*\bponytail\)/iu
  );
  await expect(article).toContainText('npx skills add mattpocock/skills');
  await expect(article).toContainText('npx skills add DietrichGebert/ponytail');
});
