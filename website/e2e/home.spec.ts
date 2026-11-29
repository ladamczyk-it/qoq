import { type APIResponse, expect, type Page, test } from '@playwright/test';

import { homePipeline } from '../src/flows/home';

import { descriptionOf, titleOf } from './head';

// the 404 page also renders one h1, so this first proves / itself was served
test('home page h1 reads "The AI quality gate for Claude Code"', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('The AI quality gate for Claude Code');
});

test('home page h1 wraps "AI quality gate" in an em', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('h1 em')).toHaveText('AI quality gate');
});

test('home hero links "Get started →" to /docs/', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('[data-hero] a[href="/docs/"]')).toHaveText('Get started →');
});

test('home hero links "How delivery works" to /delivery', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('[data-hero] a[href="/delivery"]')).toHaveText('How delivery works');
});

test('home hero holds the install block', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('[data-hero] [data-install]')).toHaveCount(1);
});

test('home hero holds the terminal animation', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('[data-hero] [aria-label^="Animation: qoq --check"]')).toHaveCount(1);
});

test('home page title is unchanged', async ({ request }) => {
  expect(await titleOf(await request.get('/'))).toBe(
    'qoq: an AI quality gate for Claude Code and JavaScript/TypeScript projects | QoQ'
  );
});

test('home page meta description does not claim a PASS/FAIL verdict', async ({ request }) => {
  expect(await descriptionOf(await request.get('/'))).not.toContain('PASS/FAIL');
});

test('home main has no "Why qoq?" link', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('main').getByRole('link', { name: 'Why qoq?' })).toHaveCount(0);
});

test('home main has no "See the delivery loop" link', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.locator('main').getByRole('link', { name: 'See the delivery loop' })
  ).toHaveCount(0);
});

test('home pipeline label "How a ticket ships" is a section label h2', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.locator('h2[data-section-label]', { hasText: 'How a ticket ships' })
  ).toHaveCount(1);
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

for (const path of ['/delivery', '/fullstack']) {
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

const style = (page: Page, selector: string, property: string): Promise<string> =>
  page
    .locator(selector)
    .first()
    .evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property);

const TERMINAL = '[aria-label^="Animation: qoq --check"]';

test.describe('home layout at 1280px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('page frame sits at x 40 and is 1200 wide', async ({ page }) => {
    await page.goto('/');

    const box = await page.locator('[data-page-frame]').boundingBox();

    expect([box?.x, box?.width]).toStrictEqual([40, 1200]);
  });

  test('page frame has a 1px left border', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-page-frame]', 'border-left-width')).toBe('1px');
  });

  test('hero padding is 72px 48px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-hero]', 'padding')).toBe('72px 48px');
  });

  test('install block starts at x 89', async ({ page }) => {
    await page.goto('/');

    const box = await page.locator('[data-install]').boundingBox();

    expect(box?.x).toBeCloseTo(89, 0);
  });

  test('animation terminal right edge is at 1191', async ({ page }) => {
    await page.goto('/');

    const box = await page.locator(TERMINAL).boundingBox();

    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeCloseTo(1191, 0);
  });

  test('install block and terminal sit side by side', async ({ page }) => {
    await page.goto('/');

    const install = await page.locator('[data-install]').boundingBox();
    const terminal = await page.locator(TERMINAL).boundingBox();
    const overlaps =
      (install?.y ?? 0) < (terminal?.y ?? 0) + (terminal?.height ?? 0) &&
      (terminal?.y ?? 0) < (install?.y ?? 0) + (install?.height ?? 0);

    expect(overlaps).toBe(true);
  });

  test('h1 font-size is 60px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'h1', 'font-size')).toBe('60px');
  });

  test('h1 letter-spacing is -2.1px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'h1', 'letter-spacing')).toBe('-2.1px');
  });

  test('h1 font-weight is 600', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'h1', 'font-weight')).toBe('600');
  });

  test('hero eyebrow font-size is 13px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-hero-eyebrow]', 'font-size')).toBe('13px');
  });

  test('hero pitch font-size is 19px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-hero-pitch]', 'font-size')).toBe('19px');
  });

  test('"Get started →" link is 44px high', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-hero] a[href="/docs/"]', 'height')).toBe('44px');
  });

  test('"Get started →" link does not float', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-hero] a[href="/docs/"]', 'float')).toBe('none');
  });

  test('"How a ticket ships" label is 13px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'h2[data-section-label]', 'font-size')).toBe('13px');
  });

  test('"How a ticket ships" label is uppercase', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'h2[data-section-label]', 'text-transform')).toBe('uppercase');
  });

  test('strip last item right edge is at 1191', async ({ page }) => {
    await page.goto('/');

    const box = await page.locator(stripItems).last().boundingBox();

    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeCloseTo(1191, 0);
  });

  test('every section has a 1px bottom border', async ({ page }) => {
    await page.goto('/');

    const widths = await page
      .locator('section[data-section]')
      .evaluateAll((sections) => sections.map((s) => getComputedStyle(s).borderBottomWidth));

    expect(new Set(widths)).toStrictEqual(new Set(['1px']));
  });
});

test.describe('home layout at 390px', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('h1 font-size is 38px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'h1', 'font-size')).toBe('38px');
  });

  test('hero padding is 36px 20px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-hero]', 'padding')).toBe('36px 20px');
  });

  test('terminal is stacked below the install block', async ({ page }) => {
    await page.goto('/');

    const install = await page.locator('[data-install]').boundingBox();
    const terminal = await page.locator(TERMINAL).boundingBox();

    expect(terminal?.y).toBeGreaterThan((install?.y ?? 0) + (install?.height ?? 0));
  });

  test('first strip item is at x 21 and 348 wide', async ({ page }) => {
    await page.goto('/');

    const box = await page.locator(stripItems).first().boundingBox();

    expect([Math.round(box?.x ?? 0), Math.round(box?.width ?? 0)]).toStrictEqual([21, 348]);
  });
});

const INTRO_TITLE = 'Agents write the code. qoq decides if it ships.';
const FEATURE = '[data-features] [data-feature]';
const TOOL_IDS = [
  'prettier',
  'eslint',
  'knip',
  'jscpd',
  'stylelint',
  'structurelint',
  'skillslint',
  'justify-disable',
  'npm',
];
const toolLinks = (page: Page) =>
  page
    .locator('section[data-section]')
    .filter({ has: page.locator('h2[data-section-label]', { hasText: 'Included tools' }) })
    .locator('a');
const panelText = (page: Page, eyebrow: string): Promise<string | null> =>
  page.locator(FEATURE).filter({ hasText: eyebrow }).locator('[role="img"]').textContent();

test('home intro holds the "Agents write the code" h2', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('[data-intro] h2')).toHaveText(INTRO_TITLE);
});

test('home features grid holds exactly four features', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator(FEATURE)).toHaveCount(4);
});

test('every home feature has exactly one h3', async ({ page }) => {
  await page.goto('/');

  const counts = await page
    .locator(FEATURE)
    .evaluateAll((cells) => cells.map((c) => c.querySelectorAll('h3').length));

  expect(counts).toStrictEqual([1, 1, 1, 1]);
});

test('every home feature has exactly one terminal panel', async ({ page }) => {
  await page.goto('/');

  const counts = await page
    .locator(FEATURE)
    .evaluateAll((cells) => cells.map((c) => c.querySelectorAll('[role="img"]').length));

  expect(counts).toStrictEqual([1, 1, 1, 1]);
});

test('home "Per ticket" panel shows the commit 9a002767', async ({ page }) => {
  await page.goto('/');

  expect(await panelText(page, 'Per ticket')).toContain('9a002767');
});

test('home qoq-fullstack panel names the three repos', async ({ page }) => {
  await page.goto('/');

  const text = await panelText(page, 'qoq-fullstack');

  expect(['justify-disable', 'outdated', 'skillslint'].filter((r) => text?.includes(r))).toEqual([
    'justify-disable',
    'outdated',
    'skillslint',
  ]);
});

test('home qoq-fullstack panel has no "waits on" line', async ({ page }) => {
  await page.goto('/');

  expect(await panelText(page, 'qoq-fullstack')).not.toContain('waits on');
});

test('home "Included tools" is a section label h2', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('h2[data-section-label]', { hasText: 'Included tools' })).toHaveCount(
    1
  );
});

test('home "Included tools" section has exactly nine links', async ({ page }) => {
  await page.goto('/');

  await expect(toolLinks(page)).toHaveCount(9);
});

test('home tool links point at their configuration anchors', async ({ page }) => {
  await page.goto('/');

  const hrefs = await toolLinks(page).evaluateAll((links) =>
    links.map((a) => a.getAttribute('href'))
  );

  expect(hrefs).toStrictEqual(TOOL_IDS.map((id) => `/docs/configuration#${id}`));
});

test('every home tool anchor exists on /docs/configuration', async ({ page }) => {
  await page.goto('/docs/configuration');

  const found = await page.evaluate(
    (ids) => ids.filter((id) => document.getElementById(id) !== null),
    TOOL_IDS
  );

  expect(found).toStrictEqual(TOOL_IDS);
});

test('home main does not claim a "PASS/FAIL verdict"', async ({ page }) => {
  await page.goto('/');

  expect(await page.locator('main').innerText()).not.toContain('PASS/FAIL verdict');
});

test.describe('home bands at 1280px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('intro h2 font-size is 40px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-intro] h2', 'font-size')).toBe('40px');
  });

  test('intro text is centred', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-intro]', 'text-align')).toBe('center');
  });

  test('intro padding is 72px 48px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, '[data-intro]', 'padding')).toBe('72px 48px');
  });

  test('feature padding is 40px 40px 0px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, FEATURE, 'padding')).toBe('40px 40px 0px');
  });

  test('feature borders: first has a right border, second none', async ({ page }) => {
    await page.goto('/');

    const widths = await page
      .locator(FEATURE)
      .evaluateAll((cells) => cells.slice(0, 2).map((c) => getComputedStyle(c).borderRightWidth));

    expect(widths).toStrictEqual(['1px', '0px']);
  });

  test('first two features share a top', async ({ page }) => {
    await page.goto('/');

    const first = await page.locator(FEATURE).nth(0).boundingBox();
    const second = await page.locator(FEATURE).nth(1).boundingBox();

    expect(Math.abs((first?.y ?? 0) - (second?.y ?? 99))).toBeLessThanOrEqual(1);
  });

  test('first feature sits at x 41 and is 599 wide', async ({ page }) => {
    await page.goto('/');

    const box = await page.locator(FEATURE).first().boundingBox();

    expect([Math.round(box?.x ?? 0), Math.round(box?.width ?? 0)]).toStrictEqual([41, 599]);
  });

  test('feature h3 font-size is 22px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, `${FEATURE} h3`, 'font-size')).toBe('22px');
  });

  test('tool pill border-radius is 99px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'a[href="/docs/configuration#prettier"]', 'border-radius')).toBe(
      '99px'
    );
  });

  test('tool pill padding is 5px 14px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, 'a[href="/docs/configuration#prettier"]', 'padding')).toBe('5px 14px');
  });
});

test.describe('home bands at 390px', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('second feature sits below the first', async ({ page }) => {
    await page.goto('/');

    const first = await page.locator(FEATURE).nth(0).boundingBox();
    const second = await page.locator(FEATURE).nth(1).boundingBox();

    expect(second?.y).toBeGreaterThanOrEqual((first?.y ?? 0) + (first?.height ?? 0));
  });

  test('feature padding is 28px 20px 0px', async ({ page }) => {
    await page.goto('/');

    expect(await style(page, FEATURE, 'padding')).toBe('28px 20px 0px');
  });

  test('page does not scroll sideways', async ({ page }) => {
    await page.goto('/');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );

    expect(overflow).toBeLessThanOrEqual(0);
  });
});
