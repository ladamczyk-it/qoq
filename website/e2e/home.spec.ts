import { type APIResponse, expect, test } from '@playwright/test';

import { home } from '../src/flows/home';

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

const frames = home.nodes.filter(({ role }) => role === 'frame');

const frameLinkingTo = (linkTo: string): string => {
  const frame = frames.find((candidate) => candidate.linkTo === linkTo);

  if (frame === undefined) throw new Error(`no home frame links to ${linkTo}`);

  return `li[data-role="frame"][data-node-id="${frame.id}"]`;
};

const gateFrameId = (): string => {
  // the one frame linking to neither page is the gate's
  const gateFrame = frames.find(({ linkTo }) => !['/delivery', '/fullstack'].includes(linkTo));

  if (gateFrame === undefined) throw new Error('no home gate frame');

  return gateFrame.id;
};

test.describe('home hero flow list without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('contains three frames', async ({ page }) => {
    const response = await page.goto('/');

    expect(response?.status()).toBe(200);
    await expect(page.locator('li[data-role="frame"]')).toHaveCount(3);
  });

  test('nests the /delivery frame inside the /fullstack frame', async ({ page }) => {
    await page.goto('/');

    await expect(
      page.locator(`${frameLinkingTo('/fullstack')} ${frameLinkingTo('/delivery')}`)
    ).toHaveCount(1);
  });

  test('nests the gate frame inside the /delivery frame', async ({ page }) => {
    await page.goto('/');

    await expect(
      page.locator(`${frameLinkingTo('/delivery')} li[data-node-id="${gateFrameId()}"]`)
    ).toHaveCount(1);
  });

  test("shows each node's label and a link to its linkTo inside its list item", async ({
    page,
  }) => {
    await page.goto('/');

    for (const { id, label, linkTo } of home.nodes) {
      const item = page.locator(`li[data-node-id="${id}"]`);

      await expect(item).toHaveCount(1);
      await expect(item).toContainText(label);
      await expect(item.locator(`a[href="${linkTo}"]`).first()).toBeAttached();
    }
  });
});

test('every home flow linkTo responds 200', async ({ request }) => {
  for (const { linkTo } of home.nodes) {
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
