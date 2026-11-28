import { expect, test } from '@playwright/test';

test('navbar on /docs/ has a "Why qoq" link to /why', async ({ page }) => {
  await page.goto('/docs/');

  await expect(page.locator('.navbar a[href="/why"]', { hasText: 'Why qoq' })).toHaveCount(1);
});

test('navbar has a "How it works" dropdown containing a link to /delivery', async ({ page }) => {
  await page.goto('/docs/');

  const dropdown = page.locator('.navbar .dropdown', { hasText: 'How it works' });

  await expect(dropdown.locator('.dropdown__menu a[href="/delivery"]')).toHaveCount(1);
});

test('"How it works" dropdown contains a link to /fullstack', async ({ page }) => {
  await page.goto('/docs/');

  const dropdown = page.locator('.navbar .dropdown', { hasText: 'How it works' });

  await expect(dropdown.locator('.dropdown__menu a[href="/fullstack"]')).toHaveCount(1);
});

test('navbar still has the "Docs" link and the version dropdown', async ({ page }) => {
  await page.goto('/docs/');

  await expect(page.locator('.navbar a[href="/docs/"]', { hasText: 'Docs' })).toHaveCount(1);

  // the version dropdown is the one navbar dropdown whose menu links into /docs/
  const docsVersionLink = page.locator('.dropdown__menu a[href^="/docs/"]');

  await expect(page.locator('.navbar .dropdown', { has: docsVersionLink })).toHaveCount(1);
});
