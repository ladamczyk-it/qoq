import { type APIResponse, expect, type Page, test } from '@playwright/test';

interface IFaqPage {
  '@type'?: unknown;
  mainEntity?: { name: string }[];
}

test('why page responds', async ({ page }) => {
  const response = await page.goto('/why');

  expect(response?.status()).toBe(200);
});

// the 404 page also renders one h1 and its own title, so this first proves /why itself was served
test('why page has one h1', async ({ page }) => {
  const response = await page.goto('/why');

  expect(response?.status()).toBe(200);

  await expect(page.locator('h1')).toHaveCount(1);
});

// read from the server-rendered HTML: mid-hydration the browser's title briefly falls back to the bare site title
const titleOf = async (response: APIResponse): Promise<string | undefined> =>
  /<title[^>]*>([^<]*)<\/title>/u.exec(await response.text())?.[1];

test('why page title differs from the home, delivery and fullstack page titles', async ({
  request,
}) => {
  const whyResponse = await request.get('/why');
  const whyTitle = await titleOf(whyResponse);

  expect(whyResponse.status()).toBe(200);
  expect(whyTitle).toBeTruthy();

  for (const path of ['/', '/delivery', '/fullstack']) {
    expect(whyTitle, path).not.toBe(await titleOf(await request.get(path)));
  }
});

// from the server-rendered HTML for the same hydration reason as the title
const descriptionOf = async (response: APIResponse): Promise<string | undefined> =>
  /<meta[^>]*name="?description"?[^>]*content="([^"]*)"/u.exec(await response.text())?.[1];

test('why page has a non-empty meta description that differs from the other pages', async ({
  request,
}) => {
  const whyResponse = await request.get('/why');
  const whyDescription = await descriptionOf(whyResponse);

  expect(whyResponse.status()).toBe(200);
  expect(whyDescription).toMatch(/\S/u);

  for (const path of ['/', '/delivery', '/fullstack']) {
    expect(whyDescription, path).not.toBe(await descriptionOf(await request.get(path)));
  }
});

test('comparison table has a "Claude Code out of the box" column header', async ({ page }) => {
  await page.goto('/why');

  await expect(page.locator('table th', { hasText: 'Claude Code out of the box' })).toHaveCount(1);
});

test('comparison table has a "hand-wired toolchain" column header', async ({ page }) => {
  await page.goto('/why');

  await expect(page.locator('table th', { hasText: 'hand-wired toolchain' })).toHaveCount(1);
});

test('every link inside the comparison table responds 200', async ({ page, request }) => {
  await page.goto('/why');

  const hrefs = await page
    .locator('table a')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));

  expect(hrefs.length).toBeGreaterThan(0);

  for (const href of hrefs) {
    expect(href, 'a table link without an href').not.toBeNull();
    expect((await request.get(href ?? '')).status(), href ?? '').toBe(200);
  }
});

// polled: hydration removes and re-adds the page's own <Head> tags, so a single read can miss them
const pollFaqPage = async (page: Page): Promise<IFaqPage | undefined> => {
  let faqPage: IFaqPage | undefined;

  await expect
    .poll(async () => {
      const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();

      faqPage = scripts
        .map((script) => JSON.parse(script) as IFaqPage)
        .find((json) => json['@type'] === 'FAQPage');

      return faqPage?.['@type'];
    })
    .toBe('FAQPage');

  return faqPage;
};

test('why page has FAQPage structured data', async ({ page }) => {
  await page.goto('/why');

  expect((await pollFaqPage(page))?.['@type']).toBe('FAQPage');
});

test('every FAQPage question appears as an h3', async ({ page }) => {
  await page.goto('/why');

  const questions = (await pollFaqPage(page))?.mainEntity ?? [];

  expect(questions.length).toBeGreaterThan(0);

  for (const { name } of questions) {
    await expect(page.locator('h3', { hasText: name })).toHaveCount(1);
  }
});

test('why page shows the qoq install command', async ({ page }) => {
  await page.goto('/why');

  await expect(page.locator('body')).toContainText('/plugin install qoq@qoq-agent-skills');
});
