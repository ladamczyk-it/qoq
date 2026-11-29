import { expect, type Locator, type Page, test } from '@playwright/test';

import { delivery } from '../src/flows/delivery';

import { titleOf } from './head';

test('delivery page responds', async ({ page }) => {
  const response = await page.goto('/delivery');

  expect(response?.status()).toBe(200);
});

// the 404 page also renders one h1 and its own title, so these two first prove /delivery itself was served
test('delivery page has one h1', async ({ page }) => {
  const response = await page.goto('/delivery');

  expect(response?.status()).toBe(200);

  await expect(page.locator('h1')).toHaveCount(1);
});

test('delivery page title differs from the home page title', async ({ request }) => {
  const home = await request.get('/');
  const deliveryResponse = await request.get('/delivery');

  const deliveryTitle = await titleOf(deliveryResponse);

  expect(deliveryResponse.status()).toBe(200);
  expect(deliveryTitle).toBeTruthy();
  expect(deliveryTitle).not.toBe(await titleOf(home));
});

test('delivery page has a non-empty meta description', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/u);
});

test('delivery page has HowTo structured data', async ({ page }) => {
  await page.goto('/delivery');

  // polled: hydration removes and re-adds the page's own <Head> tags, so a single read can miss them
  await expect
    .poll(async () => {
      const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();

      return scripts.map((script) => (JSON.parse(script) as { '@type'?: unknown })['@type']);
    })
    .toContain('HowTo');
});

test('delivery page shows the ponytail marketplace command', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('body')).toContainText(
    '/plugin marketplace add DietrichGebert/ponytail'
  );
});

test('delivery page shows the qoq marketplace command', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('body')).toContainText('/plugin marketplace add ladamczyk-it/qoq');
});

test('delivery page shows the qoq install command', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('body')).toContainText('/plugin install qoq@qoq-agent-skills');
});

test.describe('delivery flow list without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('contains the flow list', async ({ page }) => {
    const response = await page.goto('/delivery');

    expect(response?.status()).toBe(200);
    await expect(page.locator('[data-flow-list]')).toHaveCount(1);
  });

  test('has one list item per flow node', async ({ page }) => {
    await page.goto('/delivery');

    for (const { id } of delivery.nodes) {
      await expect(page.locator(`li[data-node-id="${id}"]`)).toHaveCount(1);
    }
  });

  test("shows each node's label inside its list item", async ({ page }) => {
    await page.goto('/delivery');

    for (const { id, label } of delivery.nodes) {
      await expect(page.locator(`li[data-node-id="${id}"]`)).toContainText(label);
    }
  });

  test("links each node's list item to its linkTo", async ({ page }) => {
    await page.goto('/delivery');

    for (const { id, linkTo } of delivery.nodes) {
      await expect(
        page.locator(`li[data-node-id="${id}"] a[href="${linkTo}"]`).first()
      ).toBeAttached();
    }
  });
});

test('every item in the delivery flow list has a non-empty eyebrow', async ({ page }) => {
  await page.goto('/delivery');

  const items = page.locator('[data-flow-list] li');

  expect(await items.count()).toBeGreaterThan(0);

  for (const item of await items.all()) {
    await expect(item.locator('[data-node-eyebrow]')).toHaveText(/\S/u);
  }
});

test('the delivery gate items name their gate in the eyebrow', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('li[data-node-id="gate-fix"] [data-node-eyebrow]')).toHaveText(
    'gate 1'
  );
  await expect(
    page.locator('li[data-node-id="gate-test-reviewer"] [data-node-eyebrow]')
  ).toHaveText('gate 2');
});

test('every delivery flow linkTo responds 200', async ({ request }) => {
  for (const { linkTo } of delivery.nodes) {
    expect((await request.get(linkTo)).status(), linkTo).toBe(200);
  }
});

test.describe('delivery flow list on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('shows the flow list', async ({ page }) => {
    const response = await page.goto('/delivery');

    expect(response?.status()).toBe(200);
    await expect(page.locator('[data-flow-list]')).toBeVisible();
  });
});

test.describe('delivery flow on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('has no canvas after load', async ({ page }) => {
    await page.goto('/delivery');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('[data-flow-canvas]')).toHaveCount(0);
  });

  test('shows the flow list', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('[data-flow-list]')).toBeVisible();
  });
});

test('delivery page logs no hydration error', async ({ page }) => {
  const errors: string[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/delivery');
  await page.waitForLoadState('networkidle');

  // React 19's production build reports hydration mismatches as minified errors #418, #423 and #425
  expect(errors.filter((error) => /hydrat|#4(?:18|23|25)\b/iu.test(error))).toStrictEqual([]);
});

const explanationOf = (page: Page, id: string): Locator =>
  page.locator(`li[data-node-id="${id}"] > [data-node-explanation]`);

test('the delivery gate-fix item reads eyebrow, label and explanation from the mockup', async ({
  page,
}) => {
  await page.goto('/delivery');

  const item = page.locator('li[data-node-id="gate-fix"]');

  await expect(item.locator('[data-node-eyebrow]')).toHaveText('gate 1');
  await expect(item.locator('a')).toHaveText('qoq fix');
  await expect(explanationOf(page, 'gate-fix')).toHaveText("on the ticket's files");
});

test('the delivery tickets item is labelled Acceptance criteria', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('li[data-node-id="tickets"] a')).toHaveText('Acceptance criteria');
});

test('the per-milestone delivery stages are gates', async ({ page }) => {
  await page.goto('/delivery');

  for (const id of ['refactor', 'suite', 'sheriff', 'reviewer']) {
    await expect(page.locator(`li[data-node-id="${id}"]`)).toHaveAttribute('data-role', 'gate');
  }
});

test.describe('delivery flow lists while the replay plays', () => {
  test('have no aria-current item after pressing next', async ({ page }) => {
    await page.goto('/delivery');
    // every line starts revealed, so next is disabled until prev hides one
    await page.locator('[data-playback-prev]').click();
    await page.locator('[data-playback-next]').click();

    await expect(page.locator('[data-flow-list] li[aria-current]')).toHaveCount(0);
  });

  test('have no verdict item after pressing play', async ({ page }) => {
    await page.goto('/delivery');
    await page.locator('[data-playback-play]').click();

    await expect(page.locator('[data-flow-list] li[data-verdict]')).toHaveCount(0);
  });
});

test('delivery page has exactly one playback', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-playback]')).toHaveCount(1);
});
