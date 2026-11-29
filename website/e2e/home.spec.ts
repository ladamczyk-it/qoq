import { type APIResponse, expect, test } from '@playwright/test';

import { homePipeline } from '../src/flows/home';

import { descriptionOf } from './head';

// the 404 page also renders one h1, so this first proves / itself was served
test('home page h1 reads "AI quality gate for Claude Code"', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('AI quality gate for Claude Code');
});

test('home page meta description mentions "AI quality gate"', async ({ request }) => {
  const response = await request.get('/');

  expect(response.status()).toBe(200);
  expect(await descriptionOf(response)).toContain('AI quality gate');
});

test('descriptionOf reads a description whose content attribute is unquoted', async () => {
  const response = {
    text: () => Promise.resolve('<meta data-rh=true name=description content=Gate-for-Claude />'),
  } as unknown as APIResponse;

  expect(await descriptionOf(response)).toBe('Gate-for-Claude');
});

for (const path of ['/delivery', '/fullstack', '/why']) {
  test(`home page links to ${path}`, async ({ page }) => {
    await page.goto('/');

    await expect(page.locator(`main a[href="${path}"]`).first()).toBeAttached();
  });
}

test('home page shows the CLI install command', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('body')).toContainText('npx -y @ladamczyk/qoq-cli --init');
});

test('home page shows the qoq plugin install command', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('body')).toContainText('/plugin install qoq@qoq-agent-skills');
});

test('home page shows the qoq --check terminal animation', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('[aria-label^="Animation: qoq --check"]')).toHaveCount(1);
});

test('home page keeps the "Included tools" heading', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 2, name: 'Included tools' })).toBeVisible();
});

const STRIP_IDS = [
  'spec',
  'plan',
  'developer',
  'gate-fix',
  'gate-test-reviewer',
  'milestone-gate',
  'delivered',
];

const stripItems = 'main [data-flow-list] > li';

test('home pipeline strip has exactly seven items', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator(stripItems)).toHaveCount(7);
});

test('home pipeline strip lists the ticket stages in order', async ({ page }) => {
  await page.goto('/');

  const ids = await page
    .locator(stripItems)
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-node-id')));

  expect(ids).toEqual(STRIP_IDS);
});

test('home pipeline gate-fix item badge reads PASS', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('li[data-node-id="gate-fix"] [data-node-badge]')).toHaveText('PASS');
});

test('home pipeline gate-test-reviewer item badge reads APPROVED', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('li[data-node-id="gate-test-reviewer"] [data-node-badge]')).toHaveText(
    'APPROVED'
  );
});

test('home pipeline has no badge on any other item', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator(`${stripItems} [data-node-badge]`)).toHaveCount(2);
});

test('every home pipeline item has an eyebrow', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator(stripItems)).toHaveCount(7);
  await expect(page.locator(`${stripItems}:not(:has([data-node-eyebrow]))`)).toHaveCount(0);
});

test('home page has no frame list item', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('li[data-role="frame"]')).toHaveCount(0);
});

test('home page links to /delivery after the pipeline strip', async ({ page }) => {
  await page.goto('/');

  const isAfter = await page
    .locator('main [data-flow-list]')
    .evaluate((list) =>
      [...document.querySelectorAll('a[href="/delivery"]')].some(
        (link) => list.compareDocumentPosition(link) === Node.DOCUMENT_POSITION_FOLLOWING
      )
    );

  expect(isAfter).toBe(true);
});

test('every home pipeline linkTo responds 200', async ({ request }) => {
  for (const { linkTo } of homePipeline.nodes) {
    expect((await request.get(linkTo)).status(), linkTo).toBe(200);
  }
});

test.describe('home flow on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('has no zoom-out button after load', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('[data-flow-zoom-out]')).toHaveCount(0);
  });
});
