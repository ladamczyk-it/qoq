import { type APIResponse, expect, type Page, test } from '@playwright/test';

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

const boxOfCanvasNode = async (
  page: Page,
  id: string
): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await page
    .locator(`[data-flow-canvas] .react-flow__node[data-id="${id}"]`)
    .boundingBox();

  if (box === null) throw new Error(`canvas node ${id} has no bounding box`);

  return box;
};

const deliveryFrameId = (): string => {
  const deliveryFrame = frames.find(({ linkTo }) => linkTo === '/delivery');

  if (deliveryFrame === undefined) throw new Error('no home frame links to /delivery');

  return deliveryFrame.id;
};

// the frame's top-right corner: its centre is covered by its children, its top-left by its title link
const clickCanvasFrame = async (page: Page, id: string): Promise<void> => {
  const { width } = await boxOfCanvasNode(page, id);

  await page
    .locator(`[data-flow-canvas] .react-flow__node[data-id="${id}"]`)
    .click({ position: { x: width - 8, y: 8 } });
};

// the zoom is animated: wait until the transform holds across several frames, then read its scale
const settledViewportScale = async (page: Page): Promise<number> =>
  page.locator('[data-flow-canvas] .react-flow__viewport').evaluate(
    async (viewport) =>
      new Promise<number>((resolve) => {
        const STABLE_FRAMES = 10;
        let last = '';
        let stableFrames = 0;

        const check = (): void => {
          const { transform } = getComputedStyle(viewport);

          stableFrames = transform === last && transform !== 'none' ? stableFrames + 1 : 0;
          last = transform;

          if (stableFrames >= STABLE_FRAMES) {
            resolve(new DOMMatrix(transform).a);
          } else {
            requestAnimationFrame(check);
          }
        };

        requestAnimationFrame(check);
      })
  );

test.describe('home hero flow canvas on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('shows three frame nodes', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('[data-flow-canvas] .react-flow__node-frame')).toHaveCount(3);
  });

  test("draws every non-frame node inside its parent frame's box", async ({ page }) => {
    await page.goto('/');

    for (const { id, parentId } of home.nodes.filter(({ role }) => role !== 'frame')) {
      const child = await boxOfCanvasNode(page, id);
      const parent = await boxOfCanvasNode(page, parentId ?? '');

      expect(child.x, id).toBeGreaterThanOrEqual(parent.x);
      expect(child.y, id).toBeGreaterThanOrEqual(parent.y);
      expect(child.x + child.width, id).toBeLessThanOrEqual(parent.x + parent.width);
      expect(child.y + child.height, id).toBeLessThanOrEqual(parent.y + parent.height);
    }
  });

  test("links each canvas frame's title to its linkTo", async ({ page }) => {
    await page.goto('/');

    for (const { id, label, linkTo } of frames) {
      await expect(
        page.locator(`[data-flow-canvas] .react-flow__node[data-id="${id}"] a[href="${linkTo}"]`)
      ).toHaveText(label);
    }
  });

  // the gate frame spans six rows; the reviewer to its right must start past its real width
  test('draws the node right of the gate frame clear of it', async ({ page }) => {
    await page.goto('/');

    const gateFrame = await boxOfCanvasNode(page, gateFrameId());
    const reviewer = await boxOfCanvasNode(page, 'test-reviewer');

    expect(reviewer.x).toBeGreaterThanOrEqual(gateFrame.x + gateFrame.width);
  });

  test('marks the canvas zoomed to the /delivery frame when it is clicked', async ({ page }) => {
    await page.goto('/');
    await clickCanvasFrame(page, deliveryFrameId());

    await expect(page.locator('[data-flow-canvas]')).toHaveAttribute(
      'data-zoomed-frame',
      deliveryFrameId()
    );
  });

  test('zooms the viewport in when the /delivery frame is clicked', async ({ page }) => {
    await page.goto('/');

    const scaleBefore = await settledViewportScale(page);

    await clickCanvasFrame(page, deliveryFrameId());
    await expect(page.locator('[data-flow-canvas]')).toHaveAttribute(
      'data-zoomed-frame',
      deliveryFrameId()
    );

    expect(await settledViewportScale(page)).toBeGreaterThan(scaleBefore);
  });

  test('clears the zoomed frame when zoom-out is clicked', async ({ page }) => {
    await page.goto('/');
    await clickCanvasFrame(page, deliveryFrameId());
    await expect(page.locator('[data-flow-canvas]')).toHaveAttribute('data-zoomed-frame');

    await page.locator('button[data-flow-zoom-out]').click();

    await expect(page.locator('[data-flow-canvas]')).not.toHaveAttribute('data-zoomed-frame');
  });

  test('returns the viewport to its initial scale when zoom-out is clicked', async ({ page }) => {
    await page.goto('/');

    const initialScale = await settledViewportScale(page);

    await clickCanvasFrame(page, deliveryFrameId());
    await expect(page.locator('[data-flow-canvas]')).toHaveAttribute('data-zoomed-frame');
    await settledViewportScale(page);
    await page.locator('button[data-flow-zoom-out]').click();
    await expect(page.locator('[data-flow-canvas]')).not.toHaveAttribute('data-zoomed-frame');

    expect(await settledViewportScale(page)).toBe(initialScale);
  });
});
