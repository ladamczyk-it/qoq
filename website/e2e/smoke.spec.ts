import { expect, test } from '@playwright/test';

test('home page responds', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
});

test('home page has one h1', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('h1')).toHaveCount(1);
});

for (const path of ['/', '/delivery', '/fullstack']) {
  test(`${path} does not overflow horizontally at 390px`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(path);

    await expect(page.locator('[data-flow-list] li').first()).toBeVisible();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}

test('the home strip sits in one row at 1280px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const items = page.locator('[data-flow-list] li');
  await expect(items).toHaveCount(7);
  const first = await items.nth(0).boundingBox();
  const second = await items.nth(1).boundingBox();

  expect(Math.abs((first?.y ?? 0) - (second?.y ?? 99))).toBeLessThanOrEqual(1);
});

test('the home strip stacks at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');

  const items = page.locator('[data-flow-list] li');
  await expect(items).toHaveCount(7);
  const first = await items.nth(0).boundingBox();
  const second = await items.nth(1).boundingBox();

  expect(second?.y ?? 0).toBeGreaterThan((first?.y ?? 0) + (first?.height ?? 0));
});

test('a gate card is bordered differently from an agent card at 1280px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const borderOf = (role: string): Promise<string> =>
    page
      .locator(`li[data-role="${role}"]`)
      .first()
      .evaluate((element) => getComputedStyle(element).borderColor);
  await expect(page.locator('li[data-role="gate"]').first()).toBeVisible();
  await expect(page.locator('li[data-role="agent"]').first()).toBeVisible();

  expect(await borderOf('gate')).not.toBe(await borderOf('agent'));
});
