import { expect, type Locator, type Page, test } from '@playwright/test';

import { deliveryPerMilestone, deliveryPerTicket } from '../src/flows/delivery';

import { titleOf } from './head';

const deliveryNodes = [...deliveryPerTicket.nodes, ...deliveryPerMilestone.nodes];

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
    await expect(page.locator('[data-flow-list]')).toHaveCount(2);
  });

  test('has one list item per flow node', async ({ page }) => {
    await page.goto('/delivery');

    for (const { id } of deliveryNodes) {
      await expect(page.locator(`li[data-node-id="${id}"]`)).toHaveCount(1);
    }
  });

  test("shows each node's label inside its list item", async ({ page }) => {
    await page.goto('/delivery');

    for (const { id, label } of deliveryNodes) {
      await expect(page.locator(`li[data-node-id="${id}"]`)).toContainText(label);
    }
  });

  test("links each node's list item to its linkTo", async ({ page }) => {
    await page.goto('/delivery');

    for (const { id, linkTo } of deliveryNodes) {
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
  for (const { linkTo } of deliveryNodes) {
    expect((await request.get(linkTo)).status(), linkTo).toBe(200);
  }
});

test.describe('delivery flow list on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('shows the flow list', async ({ page }) => {
    const response = await page.goto('/delivery');

    expect(response?.status()).toBe(200);
    await expect(page.locator('[data-flow-list]').first()).toBeVisible();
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

    await expect(page.locator('[data-flow-list]').first()).toBeVisible();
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

const TITLE = 'qoq delivery loop: plan, execute, gate every ticket | QoQ';

test('delivery page h1 reads the hero title', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('h1')).toHaveText('Plan, execute, gate every ticket');
});

test('delivery page h1 wraps "gate every ticket" in an em', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('h1 em')).toHaveText('gate every ticket');
});

test('delivery page title is unchanged', async ({ request }) => {
  expect(await titleOf(await request.get('/delivery'))).toBe(TITLE);
});

test.describe('delivery page at 1280px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('h1 is 48px', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('h1')).toHaveCSS('font-size', '48px');
  });

  test('hero padding is 56px 48px 40px', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('[data-hero]')).toHaveCSS('padding', '56px 48px 40px');
  });

  test('Per milestone label has a 34px top margin', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('h2[data-section-label]', { hasText: 'Per milestone' })).toHaveCSS(
      'margin-top',
      '34px'
    );
  });

  test('first list items share one top', async ({ page }) => {
    await page.goto('/delivery');

    const items = page.locator('[data-flow-list]').first().locator('li');
    const tops = await items.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().top)
    );

    expect(tops).toHaveLength(5);
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
  });

  test('first list spans x 89 to 1169', async ({ page }) => {
    await page.goto('/delivery');

    const items = page.locator('[data-flow-list]').first().locator('li');
    const first = await items.first().boundingBox();
    const last = await items.last().boundingBox();

    expect(first?.x).toBeCloseTo(89, 0);
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeCloseTo(1169, 0);
  });
});

test.describe('delivery page at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('h1 is 38px', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('h1')).toHaveCSS('font-size', '38px');
  });

  test('first list stacks its items', async ({ page }) => {
    await page.goto('/delivery');

    const items = page.locator('[data-flow-list]').first().locator('li');
    const first = await items.nth(0).boundingBox();
    const second = await items.nth(1).boundingBox();

    expect(second?.y ?? 0).toBeGreaterThan((first?.y ?? 0) + (first?.height ?? 0));
  });

  test('does not overflow horizontally', async ({ page }) => {
    await page.goto('/delivery');

    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
});

test('delivery page lists the five nodes of each row in order', async ({ page }) => {
  await page.goto('/delivery');

  const idsOf = (index: number): Promise<(string | null)[]> =>
    page
      .locator('[data-flow-list]')
      .nth(index)
      .locator('li')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-node-id')));

  expect(await idsOf(0)).toStrictEqual([
    'tickets',
    'developer',
    'gate-fix',
    'gate-test-reviewer',
    'commit',
  ]);
  expect(await idsOf(1)).toStrictEqual(['refactor', 'suite', 'sheriff', 'reviewer', 'delivered']);
});

test('delivery page puts Per ticket and Per milestone labels around the lists', async ({
  page,
}) => {
  await page.goto('/delivery');

  const order = await page
    .locator('h2[data-section-label], [data-flow-list]')
    .evaluateAll((elements) =>
      elements.map((element) =>
        element.matches('[data-flow-list]') ? 'list' : element.textContent
      )
    );

  expect(order.slice(0, 4)).toStrictEqual(['Per ticket', 'list', 'Per milestone', 'list']);
});

test('delivery page main has no ol outside the flow lists', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('main ol')).toHaveCount(2);
  await expect(page.locator('main ol:not([data-flow-list])')).toHaveCount(0);
});

test('delivery page main holds four sections', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('main section[data-section]')).toHaveCount(4);
});

test('delivery playback follows the second flow list', async ({ page }) => {
  await page.goto('/delivery');

  const follows = await page
    .locator('[data-flow-list]')
    .nth(1)
    .evaluate((list) =>
      Boolean(
        list.compareDocumentPosition(document.querySelector('[data-playback]')!) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
    );

  expect(follows).toBe(true);
});

const EXPECTED_STEPS = [
  'Requirements',
  'Grilling',
  'Plan with qoq-architect',
  'Acceptance criteria',
  'qoq-developer',
  'qoq fix',
  'qoq-test-reviewer',
  'Commit',
  'qoq refactor',
  'Build + tests',
  'qoq-sheriff',
  'qoq-reviewer',
  'Retro',
  'Delivered',
];

const howToSteps = async (page: Page): Promise<{ name: string; text: string }[]> => {
  const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
  const howTo = scripts
    .map(
      (script) =>
        JSON.parse(script) as { '@type'?: string; step?: { name: string; text: string }[] }
    )
    .find((data) => data['@type'] === 'HowTo');

  return howTo?.step ?? [];
};

test('delivery HowTo has the 14 stages in order', async ({ page }) => {
  await page.goto('/delivery');

  await expect
    .poll(async () => (await howToSteps(page)).map(({ name }) => name))
    .toStrictEqual(EXPECTED_STEPS);
});

test('delivery HowTo qoq fix step keeps its full sentence', async ({ page }) => {
  await page.goto('/delivery');

  await expect
    .poll(async () => (await howToSteps(page)).find(({ name }) => name === 'qoq fix')?.text)
    .toBe("The ticket's files must pass the qoq CLI's deterministic checks.");
});

test('every flow label is a HowTo step name', async ({ page }) => {
  await page.goto('/delivery');

  await expect
    .poll(async () => {
      const names = (await howToSteps(page)).map(({ name }) => name);

      return deliveryNodes.filter(({ label }) => !names.includes(label)).map(({ label }) => label);
    })
    .toStrictEqual([]);
});
