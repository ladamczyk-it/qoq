import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { fullstackInputs, fullstackLanes, fullstackOutputs } from '../src/flows/fullstack';
import { fullstackRun } from '../src/flows/fullstack-run';

import { descriptionOf, titleOf } from './head';

import type { Locator, Page } from '@playwright/test';

const allNodes = [fullstackInputs, ...fullstackLanes, fullstackOutputs].flatMap(
  ({ nodes }) => nodes
);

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

test('fullstack page title differs from the home and delivery page titles', async ({ request }) => {
  const home = await request.get('/');
  const deliveryResponse = await request.get('/delivery');
  const fullstackResponse = await request.get('/fullstack');

  const fullstackTitle = await titleOf(fullstackResponse);

  expect(fullstackResponse.status()).toBe(200);
  expect(fullstackTitle).toBeTruthy();
  expect(fullstackTitle).not.toBe(await titleOf(home));
  expect(fullstackTitle).not.toBe(await titleOf(deliveryResponse));
});

test('fullstack page has a non-empty meta description that differs from the delivery page', async ({
  request,
}) => {
  const deliveryResponse = await request.get('/delivery');
  const fullstackResponse = await request.get('/fullstack');

  const fullstackDescription = await descriptionOf(fullstackResponse);

  expect(fullstackResponse.status()).toBe(200);
  expect(fullstackDescription).toMatch(/\S/u);
  expect(fullstackDescription).not.toBe(await descriptionOf(deliveryResponse));
});

test.describe('fullstack flow list without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test("has one list item per flow node, containing the node's label", async ({ page }) => {
    const response = await page.goto('/fullstack');

    expect(response?.status()).toBe(200);

    for (const { id, label } of allNodes) {
      await expect(page.locator(`li[data-node-id="${id}"]`)).toHaveCount(1);
      await expect(page.locator(`li[data-node-id="${id}"]`)).toContainText(label);
    }
  });

  test("links each node's list item to its linkTo", async ({ page }) => {
    await page.goto('/fullstack');

    for (const { id, linkTo } of allNodes) {
      await expect(
        page.locator(`li[data-node-id="${id}"] a[href="${linkTo}"]`).first()
      ).toBeAttached();
    }
  });
});

test('every fullstack flow linkTo responds 200', async ({ request }) => {
  for (const { linkTo } of allNodes) {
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
  for (const { linkTo } of allNodes.filter((node) => node.linkTo.includes('#'))) {
    const [path, anchor] = linkTo.split('#');
    const html = await (await request.get(path)).text();

    expect(html, linkTo).toMatch(new RegExp(`<h[1-6][^>]*\\sid="?${anchor}[\\s">]`, 'u'));
  }
});

test('the fullstack plan-a item has no explanation element', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.locator('li[data-node-id="plan-a"] a')).toHaveCount(1);
  await expect(page.locator('li[data-node-id="plan-a"] [data-node-explanation]')).toHaveCount(0);
});

test('the fullstack integration item explains itself from the mockup', async ({ page }) => {
  await page.goto('/fullstack');

  await expect(page.locator('li[data-node-id="integration"] [data-node-explanation]')).toHaveText(
    'once every repo is clean'
  );
});

test.describe('fullstack page as the mockup', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  const item = (page: Page, id: string): Locator => page.locator(`li[data-node-id="${id}"]`);
  const box = async (
    locator: Locator
  ): Promise<NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>> => {
    const result = await locator.boundingBox();

    if (!result) {
      throw new Error('element has no box');
    }

    return result;
  };

  test('has a single h1 with the hero text', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('h1')).toHaveText('Parallel, guarded delivery across repos');
  });

  test('emphasises guarded delivery in the h1', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('h1 em')).toHaveText('guarded delivery');
  });

  test('sets the h1 at 48px', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('h1')).toHaveCSS('font-size', '48px');
  });

  test('has the One feature section label', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(
      page
        .locator('[data-section]', { has: page.locator('[data-fullstack]') })
        .locator('h2[data-section-label]')
    ).toHaveText('One feature');
  });

  test('draws three lanes', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('[data-fullstack-lanes] [data-lane]')).toHaveCount(3);
  });

  test('labels the lanes repo A, B, C in order', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('[data-lane] [data-lane-label]')).toHaveText([
      'repo A',
      'repo B',
      'repo C',
    ]);
  });

  test('gives each lane one list of four items ending in its hand-off', async ({ page }) => {
    await page.goto('/fullstack');

    const lanes = page.locator('[data-fullstack-lanes] [data-lane]');

    for (const [index, letter] of ['a', 'b', 'c'].entries()) {
      const lane = lanes.nth(index);

      await expect(lane.locator('[data-flow-list]')).toHaveCount(1);
      await expect(lane.locator('[data-flow-list] li')).toHaveCount(4);
      await expect(lane.locator('[data-flow-list] li').last()).toHaveAttribute(
        'data-node-id',
        `handoff-${letter}`
      );
    }
  });

  test('labels handoff-a repo-a:M1', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'handoff-a').locator('a')).toHaveText('repo-a:M1');
  });

  test('explains execute-b as waiting on repo-a:M1', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'execute-b').locator('[data-node-explanation]')).toHaveText(
      'waits on repo-a:M1'
    );
  });

  test('gives execute-a no explanation', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'execute-a').locator('[data-node-explanation]')).toHaveCount(0);
  });

  test('eyebrows the integration item master gate', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'integration').locator('[data-node-eyebrow]')).toHaveText(
      'master gate'
    );
  });

  test('labels the epic item Epic', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'epic').locator('a')).toHaveText('Epic');
  });

  test('has no grilling item', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'grilling')).toHaveCount(0);
  });

  test('puts the integration item once, after the lanes', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'integration')).toHaveCount(1);
    await expect(
      page.locator('xpath=//*[@data-fullstack-lanes]/following::li[@data-node-id="integration"]')
    ).toHaveCount(1);
  });

  test('makes the epic item 170px wide', async ({ page }) => {
    await page.goto('/fullstack');

    expect((await box(item(page, 'epic'))).width).toBeCloseTo(170, 0);
  });

  test('makes the integration item 190px wide', async ({ page }) => {
    await page.goto('/fullstack');

    expect((await box(item(page, 'integration'))).width).toBeCloseTo(190, 0);
  });

  test('places the lanes bracket at x 287, 686 wide', async ({ page }) => {
    await page.goto('/fullstack');

    const bracket = await box(page.locator('[data-fullstack-lanes]'));

    expect([bracket.x, bracket.width].map(Math.round)).toEqual([287, 686]);
  });

  test('draws the bracket with a 2px left border', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('[data-fullstack-lanes]')).toHaveCSS('border-left-width', '2px');
  });

  test('aligns the first lane items at x 381, one below another', async ({ page }) => {
    await page.goto('/fullstack');

    const [a, b, c] = await Promise.all(
      ['plan-a', 'plan-b', 'plan-c'].map((id) => box(item(page, id)))
    );

    expect([a?.x, b?.x, c?.x].map((x) => Math.round(x ?? 0))).toEqual([381, 381, 381]);
    expect(b?.y).toBeGreaterThan(a?.y ?? Infinity);
    expect(c?.y).toBeGreaterThan(b?.y ?? Infinity);
  });

  test('pads a lane item 12px', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'plan-a')).toHaveCSS('padding', '12px');
  });

  test('sets a lane item label at 14px', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(item(page, 'plan-a').locator('a')).toHaveCSS('font-size', '14px');
  });

  test('puts the integration item right of every lane item', async ({ page }) => {
    await page.goto('/fullstack');

    const integration = await box(item(page, 'integration'));
    const rightEdges = await Promise.all(
      ['handoff-a', 'handoff-b', 'handoff-c'].map(async (id) => {
        const handoff = await box(item(page, id));

        return handoff.x + handoff.width;
      })
    );

    expect(integration.x).toBeGreaterThan(Math.max(...rightEdges));
  });

  test('keeps the PageFrame 1200px wide', async ({ page }) => {
    await page.goto('/fullstack');

    const frame = page.locator('[data-page-frame]');

    expect((await box(frame)).width).toBeCloseTo(1200, 0);
  });

  test('keeps the intro paragraph out', async ({ page }) => {
    await page.goto('/fullstack');

    const stray = await page.evaluate(
      () =>
        [...document.querySelectorAll('main p')].filter(
          (p) => !p.closest('[data-hero], [data-flow-list], [data-install], [data-playback]')
        ).length
    );

    expect(stray).toBe(0);
  });

  test('declares no width or contain in the page stylesheet', () => {
    const css = readFileSync(join(__dirname, '../src/pages/fullstack.module.css'), 'utf8');

    expect(css).not.toMatch(/(?:^|[\s;{])(?:width|contain)\s*:/u);
  });
});

test.describe('fullstack page at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('stacks each lane under its label', async ({ page }) => {
    await page.goto('/fullstack');

    const label = await page.locator('[data-lane-label]').first().boundingBox();
    const plan = await page.locator('li[data-node-id="plan-a"]').boundingBox();
    const execute = await page.locator('li[data-node-id="execute-a"]').boundingBox();

    expect(plan?.y).toBeGreaterThan((label?.y ?? 0) + (label?.height ?? 0));
    expect(execute?.y).toBeGreaterThan((plan?.y ?? 0) + (plan?.height ?? 0));
  });

  test('has no sideways scroll', async ({ page }) => {
    await page.goto('/fullstack');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );

    expect(overflow).toBeLessThanOrEqual(0);
  });
});

// pinned from Playback/index.tsx, not imported: a spec that reads the interval from the code can't catch it changing
const PLAY_INTERVAL_IN_MILLISECONDS = 1500;

const runLines = fullstackRun.lines;
const runScopes = runLines.map(({ scope }) => scope);

test.describe('fullstack replay', () => {
  test('the note names the three repos', async ({ page }) => {
    await page.goto('/fullstack');

    const note = page.locator('[data-playback-note]');

    await expect(note).toContainText('justify-disable');
    await expect(note).toContainText('outdated');
    await expect(note).toContainText('skillslint');
  });

  test('the lines cover all three repo scopes', () => {
    expect(runScopes).toEqual(
      expect.arrayContaining(['justify-disable', 'outdated', 'skillslint'])
    );
  });

  test('two consecutive lines differ in scope', () => {
    expect(runScopes.some((scope, index) => index > 0 && scope !== runScopes[index - 1])).toBe(
      true
    );
  });

  test('no line mentions an integration check', () => {
    expect(runLines.filter(({ text }) => /integration check/iu.test(text))).toEqual([]);
  });

  test('no line claims a wait', () => {
    expect(runLines.filter(({ text }) => /waits on|unblocked/iu.test(text))).toEqual([]);
  });

  test('the last line is the docs-site master milestone', () => {
    expect(runLines.at(-1)?.scope).toBe('docs-site');
  });

  test('main says it had no integration check', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('main')).toContainText(
      'It had no integration check, so none is shown.'
    );
  });

  test('pressing play reveals lines up to the last line', async ({ page }) => {
    await page.clock.install({ time: 0 });
    await page.goto('/fullstack');
    await expect(page.locator('[data-playback-next]')).toBeVisible();
    await page.clock.pauseAt(60_000);

    await page.locator('[data-playback-play]').click();

    await expect(page.locator('[data-playback-line]')).toHaveCount(1);
    await expect(page.locator('[data-playback-caption]')).toHaveText(runLines[0]?.text ?? '');

    // one interval per step: each reveal schedules the next timer only after it renders
    for (let step = 1; step < runLines.length; step += 1) {
      await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS);
    }

    await expect(page.locator('[data-playback-line]')).toHaveCount(runLines.length);
    await expect(page.locator('[data-playback-caption]')).toHaveText(runLines.at(-1)?.text ?? '');
  });

  test('the replay heading is its section label', async ({ page }) => {
    await page.goto('/fullstack');

    await expect(page.locator('[data-playback] h2[data-section-label]')).toHaveText(
      'Replay a real feature'
    );
  });

  test('the replay sits between the flow and the install block', async ({ page }) => {
    await page.goto('/fullstack');

    const order = await page.evaluate(() => {
      const before = (a: string, b: string): boolean =>
        Boolean(
          document.querySelector(a)?.compareDocumentPosition(document.querySelector(b) as Node) &
          Node.DOCUMENT_POSITION_FOLLOWING
        );

      return [
        before('[data-fullstack]', '[data-playback]'),
        before('[data-playback]', '[data-install]'),
      ];
    });

    expect(order).toEqual([true, true]);
  });
});
