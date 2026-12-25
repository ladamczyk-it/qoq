import { type Locator, type Page, expect, test } from '@playwright/test';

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

for (const path of ['/delivery', '/fullstack']) {
  test(`no ${path} flow item's text is longer than 60 characters`, async ({ page }) => {
    await page.goto(path);

    const items = page.locator('[data-flow-list] li');
    const texts = await items.evaluateAll((elements) =>
      elements.map((element) => element.textContent)
    );

    expect(texts.length).toBeGreaterThan(0);

    for (const text of texts) {
      expect(text?.length, text ?? '').toBeLessThanOrEqual(60);
    }
  });
}

test('clicking a home strip item away from its label follows its link at 1280px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const item = page.locator('[data-flow-list] li').first();
  const href = await item.locator('a').getAttribute('href');
  const box = await item.boundingBox();

  expect(href).toBeTruthy();
  expect(box).not.toBeNull();

  await item.click({ position: { x: (box?.width ?? 0) - 4, y: (box?.height ?? 0) - 4 } });

  await expect(page).toHaveURL((url) => url.pathname === href?.split('#')[0]);
});

test("a home strip item's label link takes the item's own text colour at 1280px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const item = page.locator('[data-flow-list] li').first();
  await expect(item).toBeVisible();

  const colorOf = (selector: string): Promise<string> =>
    item.locator(selector).evaluate((element) => getComputedStyle(element).color);
  const itemColor = await item.evaluate((element) => getComputedStyle(element).color);

  expect(await colorOf('a')).toBe(itemColor);
});

test.describe('the home strip stage cards at 1280px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
  });

  const item = (page: Page): Locator => page.locator('main [data-flow-list] li').first();

  test('li padding is 16px 12px', async ({ page }) => {
    await expect(item(page)).toHaveCSS('padding', '16px 12px');
  });

  test('li border-radius is 10px', async ({ page }) => {
    await expect(item(page)).toHaveCSS('border-radius', '10px');
  });

  test('eyebrow font-size is 11px', async ({ page }) => {
    await expect(item(page).locator('[data-node-eyebrow]')).toHaveCSS('font-size', '11px');
  });

  test('eyebrow letter-spacing is 1.1px', async ({ page }) => {
    await expect(item(page).locator('[data-node-eyebrow]')).toHaveCSS('letter-spacing', '1.1px');
  });

  test('label font-size is 15px', async ({ page }) => {
    await expect(item(page).locator('a')).toHaveCSS('font-size', '15px');
  });

  test('label font-weight is 700', async ({ page }) => {
    await expect(item(page).locator('a')).toHaveCSS('font-weight', '700');
  });

  test('explanation font-size is 13px', async ({ page }) => {
    await expect(item(page).locator('[data-node-explanation]')).toHaveCSS('font-size', '13px');
  });

  test('explanation line-height is 18.2px', async ({ page }) => {
    await expect(item(page).locator('[data-node-explanation]')).toHaveCSS('line-height', '18.2px');
  });

  test('explanation colour equals the eyebrow colour', async ({ page }) => {
    const colorOf = (selector: string): Promise<string> =>
      item(page)
        .locator(selector)
        .evaluate((element) => getComputedStyle(element).color);

    expect(await colorOf('[data-node-explanation]')).toBe(await colorOf('[data-node-eyebrow]'));
  });

  test('the gap between the first two items is 22px', async ({ page }) => {
    const items = page.locator('main [data-flow-list] li');
    const first = await items.nth(0).boundingBox();
    const second = await items.nth(1).boundingBox();

    expect((second?.x ?? 0) - (first?.x ?? 0) - (first?.width ?? 0)).toBeCloseTo(22, 0);
  });
});

test.describe('the home strip stage cards at 390px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
  });

  test('the gap between the first two items is 14px', async ({ page }) => {
    const items = page.locator('main [data-flow-list] li');
    const first = await items.nth(0).boundingBox();
    const second = await items.nth(1).boundingBox();

    expect((second?.y ?? 0) - (first?.y ?? 0) - (first?.height ?? 0)).toBeCloseTo(14, 0);
  });

  test("the first item's ::after is 14px tall", async ({ page }) => {
    const height = await page
      .locator('main [data-flow-list] li')
      .first()
      .evaluate((element) => getComputedStyle(element, '::after').height);

    expect(height).toBe('14px');
  });
});
