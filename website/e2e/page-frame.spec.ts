import { expect, test } from '@playwright/test';

const PAGES = ['/', '/delivery', '/fullstack', '/why'];

test.describe('page frame at 1280px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  for (const path of PAGES) {
    test(`${path} page frame is 1200 wide`, async ({ page }) => {
      await page.goto(path);

      const box = await page.locator('[data-page-frame]').boundingBox();

      expect(Math.abs((box?.width ?? 0) - 1200)).toBeLessThanOrEqual(1);
    });
  }
});

test.describe('page frame at 390px', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  for (const path of PAGES) {
    test(`${path} page frame is no wider than the viewport`, async ({ page }) => {
      await page.goto(path);

      const box = await page.locator('[data-page-frame]').boundingBox();
      const innerWidth = await page.evaluate(() => window.innerWidth);

      expect(box?.width).toBeLessThanOrEqual(innerWidth);
    });
  }
});
