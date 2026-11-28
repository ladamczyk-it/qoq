import { expect, test } from '@playwright/test';

test('home page responds', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
});

test('home page has one h1', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('h1')).toHaveCount(1);
});
