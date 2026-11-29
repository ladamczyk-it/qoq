import { type APIResponse, expect, test } from '@playwright/test';

import { fullstack } from '../src/flows/fullstack';

test('fullstack page responds', async ({ page }) => {
  const response = await page.goto('/fullstack');

  expect(response?.status()).toBe(200);
});

// the 404 page also renders one h1 and its own title, so this first proves /fullstack itself was served
test('fullstack page has one h1', async ({ page }) => {
  const response = await page.goto('/fullstack');

  expect(response?.status()).toBe(200);

  await expect(page.locator('h1')).toHaveCount(1);
});

// read from the server-rendered HTML: mid-hydration the browser's title briefly falls back to the bare site title
const titleOf = async (response: APIResponse): Promise<string | undefined> =>
  /<title[^>]*>([^<]*)<\/title>/u.exec(await response.text())?.[1];

test('fullstack page title differs from the home and delivery page titles', async ({ request }) => {
  const home = await request.get('/');
  const delivery = await request.get('/delivery');
  const fullstack = await request.get('/fullstack');

  const fullstackTitle = await titleOf(fullstack);

  expect(fullstack.status()).toBe(200);
  expect(fullstackTitle).toBeTruthy();
  expect(fullstackTitle).not.toBe(await titleOf(home));
  expect(fullstackTitle).not.toBe(await titleOf(delivery));
});

// from the server-rendered HTML for the same hydration reason as the title
const descriptionOf = async (response: APIResponse): Promise<string | undefined> =>
  /<meta[^>]*name="?description"?[^>]*content="([^"]*)"/u.exec(await response.text())?.[1];

test('fullstack page has a non-empty meta description that differs from the delivery page', async ({
  request,
}) => {
  const delivery = await request.get('/delivery');
  const fullstack = await request.get('/fullstack');

  const fullstackDescription = await descriptionOf(fullstack);

  expect(fullstack.status()).toBe(200);
  expect(fullstackDescription).toMatch(/\S/u);
  expect(fullstackDescription).not.toBe(await descriptionOf(delivery));
});

test.describe('fullstack flow list without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test("has one list item per flow node, containing the node's label", async ({ page }) => {
    const response = await page.goto('/fullstack');

    expect(response?.status()).toBe(200);

    for (const { id, label } of fullstack.nodes) {
      await expect(page.locator(`li[data-node-id="${id}"]`)).toHaveCount(1);
      await expect(page.locator(`li[data-node-id="${id}"]`)).toContainText(label);
    }
  });

  test("links each node's list item to its linkTo", async ({ page }) => {
    await page.goto('/fullstack');

    for (const { id, linkTo } of fullstack.nodes) {
      await expect(
        page.locator(`li[data-node-id="${id}"] a[href="${linkTo}"]`).first()
      ).toBeAttached();
    }
  });
});

test('every fullstack flow linkTo responds 200', async ({ request }) => {
  for (const { linkTo } of fullstack.nodes) {
    expect((await request.get(linkTo)).status(), linkTo).toBe(200);
  }
});

test('every item in the fullstack flow list has a non-empty eyebrow', async ({ page }) => {
  await page.goto('/fullstack');

  const items = page.locator('[data-flow-list] li');

  expect(await items.count()).toBeGreaterThan(0);

  for (const item of await items.all()) {
    await expect(item.locator('[data-node-eyebrow]')).toHaveText(/\S/u);
  }
});

test('every data-node-id on the fullstack page is unique', async ({ page }) => {
  await page.goto('/fullstack');

  const ids = await page
    .locator('[data-node-id]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-node-id')));

  expect(ids.length).toBeGreaterThan(0);
  expect(new Set(ids).size).toBe(ids.length);
});

test('fullstack page shows the qoq-fullstack install command', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.locator('body')).toContainText(
    '/plugin install qoq-fullstack@qoq-agent-skills'
  );
});

test('fullstack page links "Read the docs" to the qoq-fullstack docs', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.getByRole('link', { name: 'Read the docs' })).toHaveAttribute(
    'href',
    '/docs/skills/qoq-fullstack'
  );
});

test('fullstack page shows the ponytail marketplace command', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.locator('body')).toContainText(
    '/plugin marketplace add DietrichGebert/ponytail'
  );
});

test('fullstack page shows the qoq marketplace command', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.locator('body')).toContainText('/plugin marketplace add ladamczyk-it/qoq');
});

// a 200 says nothing about the fragment, so each heading anchor is checked on its page
test('every fullstack flow linkTo anchor names a heading on its page', async ({ request }) => {
  for (const { linkTo } of fullstack.nodes.filter((node) => node.linkTo.includes('#'))) {
    const [path, anchor] = linkTo.split('#');
    const html = await (await request.get(path)).text();

    expect(html, linkTo).toMatch(new RegExp(`<h[1-6][^>]*\\sid="?${anchor}[\\s">]`, 'u'));
  }
});

test('the fullstack plan-a item has no explanation element', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.locator('li[data-node-id="plan-a"] a')).toHaveCount(1);
  await expect(
    page.locator('li[data-node-id="plan-a"] > span:not([data-node-eyebrow]):not([data-node-badge])')
  ).toHaveCount(0);
});

test('the fullstack integration item explains itself from the mockup', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(
    page.locator(
      'li[data-node-id="integration"] > span:not([data-node-eyebrow]):not([data-node-badge])'
    )
  ).toHaveText('once every repo is clean');
});
