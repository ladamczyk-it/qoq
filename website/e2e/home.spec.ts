import { type APIResponse, expect, test } from '@playwright/test';

// the 404 page also renders one h1, so this first proves / itself was served
test('home page h1 reads "AI quality gate for Claude Code"', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('AI quality gate for Claude Code');
});

// read from the server-rendered HTML: hydration drops and re-adds the page's own <Head> tags
const descriptionOf = async (response: APIResponse): Promise<string | undefined> =>
  /<meta[^>]*name="?description"?[^>]*content="([^"]*)"/u.exec(await response.text())?.[1];

test('home page meta description mentions "AI quality gate"', async ({ request }) => {
  const response = await request.get('/');

  expect(response.status()).toBe(200);
  expect(await descriptionOf(response)).toContain('AI quality gate');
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
