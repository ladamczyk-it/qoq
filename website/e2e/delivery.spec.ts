import { type APIResponse, expect, type Page, test } from '@playwright/test';

import { delivery } from '../src/flows/delivery';

import type { IFlowNode } from '../src/components/Flow/types';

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

// read from the server-rendered HTML: mid-hydration the browser's title briefly falls back to the bare site title
const titleOf = async (response: APIResponse): Promise<string | undefined> =>
  /<title[^>]*>([^<]*)<\/title>/u.exec(await response.text())?.[1];

test('delivery page title differs from the home page title', async ({ request }) => {
  const home = await request.get('/');
  const delivery = await request.get('/delivery');

  const deliveryTitle = await titleOf(delivery);

  expect(delivery.status()).toBe(200);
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

test('delivery page links "Read the docs" to the qoq skill docs', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.getByRole('link', { name: 'Read the docs' })).toHaveAttribute(
    'href',
    '/docs/skills/qoq/'
  );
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

test.describe('delivery flow canvas on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('shows the canvas after load', async ({ page }) => {
    const response = await page.goto('/delivery');

    expect(response?.status()).toBe(200);
    await expect(page.locator('[data-flow-canvas]')).toBeVisible();
  });

  test('renders one canvas node per flow node', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('[data-flow-canvas] .react-flow__node')).toHaveCount(
      delivery.nodes.length
    );

    for (const { id } of delivery.nodes) {
      await expect(
        page.locator(`[data-flow-canvas] .react-flow__node[data-id="${id}"]`)
      ).toHaveCount(1);
    }
  });

  test('hides the canvas from assistive technology', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('[data-flow-canvas]')).toHaveAttribute('aria-hidden', 'true');
  });

  test('keeps the flow list attached', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('[data-flow-canvas]')).toBeVisible();
    await expect(page.locator('[data-flow-list]')).toBeAttached();
  });

  test('does not move a node dragged by 100px', async ({ page }) => {
    await page.goto('/delivery');

    const node = page.locator(`.react-flow__node[data-id="${delivery.nodes[0].id}"]`);
    const before = await node.boundingBox();

    if (before === null) throw new Error('the node has no bounding box');

    const centerX = before.x + before.width / 2;
    const centerY = before.y + before.height / 2;

    await page.mouse.move(centerX, centerY);
    await page.mouse.down();
    await page.mouse.move(centerX + 100, centerY, { steps: 10 });
    await page.mouse.up();

    expect(await node.boundingBox()).toStrictEqual(before);
  });

  test('does not zoom or pan the canvas on a mouse-wheel scroll', async ({ page }) => {
    await page.goto('/delivery');

    const viewport = page.locator('[data-flow-canvas] .react-flow__viewport');

    await expect(viewport).toBeAttached();

    const transformBefore = await viewport.evaluate(
      (element) => getComputedStyle(element).transform
    );

    await page.locator('[data-flow-canvas]').hover();
    // both directions: at a zoom limit one of them would leave the transform unchanged even if wheel zoom were on
    await page.mouse.wheel(0, 300);
    await page.mouse.wheel(0, -300);

    // two animation frames: a wheel zoom applies its transform within the frame after the event
    await page.evaluate(
      async () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        })
    );

    expect(await viewport.evaluate((element) => getComputedStyle(element).transform)).toBe(
      transformBefore
    );
  });

  test('scrolls the page on a mouse-wheel scroll over the canvas', async ({ page }) => {
    await page.goto('/delivery');

    const canvas = page.locator('[data-flow-canvas]');

    await canvas.hover();

    const scrollBefore = await page.evaluate(() => window.scrollY);

    await page.mouse.wheel(0, 300);

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBefore);
  });
});

test.describe('delivery flow canvas on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('does not render the canvas', async ({ page }) => {
    await page.goto('/delivery');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('[data-flow-list]')).toBeVisible();
    await expect(page.locator('[data-flow-canvas]')).toHaveCount(0);
  });
});

test('delivery page logs no hydration error', async ({ page }) => {
  const errors: string[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/delivery');
  await page.waitForLoadState('networkidle');

  // React 19's production build reports hydration mismatches as minified errors #418, #423 and #425
  expect(errors.filter((error) => /hydrat|#4(?:18|23|25)\b/iu.test(error))).toStrictEqual([]);
});

const nodeById = (id: string): IFlowNode => {
  const node = delivery.nodes.find((candidate) => candidate.id === id);

  if (node === undefined) throw new Error(`no delivery node with id ${id}`);

  return node;
};

// distinct explanations and linkTo values, so a panel showing the wrong node fails every assertion
const firstNode = nodeById('gate-fix');
const secondNode = nodeById('sheriff');

const clickCanvasNode = async (page: Page, { id }: IFlowNode): Promise<void> => {
  await page.locator(`[data-flow-canvas] .react-flow__node[data-id="${id}"]`).click();
};

test.describe('delivery flow node panel on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('shows the panel when a canvas node is clicked', async ({ page }) => {
    await page.goto('/delivery');
    await clickCanvasNode(page, firstNode);

    await expect(page.locator('[data-flow-panel]')).toBeVisible();
  });

  test("shows the clicked node's explanation", async ({ page }) => {
    await page.goto('/delivery');
    await clickCanvasNode(page, firstNode);

    await expect(page.locator('[data-flow-panel]')).toContainText(firstNode.explanation);
  });

  test("links to the clicked node's linkTo", async ({ page }) => {
    await page.goto('/delivery');
    await clickCanvasNode(page, firstNode);

    await expect(page.locator('[data-flow-panel]').getByRole('link')).toHaveAttribute(
      'href',
      firstNode.linkTo
    );
  });

  test('removes the panel when its close button is clicked', async ({ page }) => {
    await page.goto('/delivery');
    await clickCanvasNode(page, firstNode);
    await expect(page.locator('[data-flow-panel]')).toBeVisible();

    await page.locator('[data-flow-panel-close]').click();

    await expect(page.locator('[data-flow-panel]')).toHaveCount(0);
  });

  test('removes the panel when Escape is pressed', async ({ page }) => {
    await page.goto('/delivery');
    await clickCanvasNode(page, firstNode);
    await expect(page.locator('[data-flow-panel]')).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(page.locator('[data-flow-panel]')).toHaveCount(0);
  });

  test("shows the second clicked node's explanation", async ({ page }) => {
    await page.goto('/delivery');
    await clickCanvasNode(page, firstNode);
    await expect(page.locator('[data-flow-panel]')).toContainText(firstNode.explanation);

    await clickCanvasNode(page, secondNode);

    await expect(page.locator('[data-flow-panel]')).toContainText(secondNode.explanation);
  });
});
