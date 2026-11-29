import { expect, type Page, test } from '@playwright/test';

import { descriptionOf, titleOf } from './head';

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

test('comparison table has a "Claude Code on its own" column header', async ({ page }) => {
  await page.goto('/why');

  await expect(page.locator('table th', { hasText: 'Claude Code on its own' })).toHaveCount(1);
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

test.describe('why page at 1280px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('hero h1 reads the pitch headline', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('h1')).toHaveText(
      'A gate, a loop and a record on top of Claude Code'
    );
  });

  test('hero h1 emphasises "a record"', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('h1 em')).toHaveText('a record');
  });

  test('hero links Get started to the docs', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('[data-hero] a[href="/docs/"]')).toHaveText('Get started →');
  });

  test('hero links Read the docs to the qoq skill docs', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('[data-hero] a[href="/docs/skills/qoq/"]')).toHaveText(
      'Read the docs'
    );
  });

  test('hero h1 is 48px', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('h1')).toHaveCSS('font-size', '48px');
  });

  test('a body td has 16px 18px padding', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('tbody td').first()).toHaveCSS('padding', '16px 18px');
  });

  test('a qoq td has a 1px left border', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('td[data-column="qoq"]').first()).toHaveCSS(
      'border-left-width',
      '1px'
    );
  });

  test('a qoq link is 13px', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('td[data-column="qoq"] a').first()).toHaveCSS('font-size', '13px');
  });

  test('qoq links read in row order', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('td[data-column="qoq"] a')).toHaveText([
      'fix docs →',
      'execute docs →',
      'plan docs →',
      'review docs →',
      'configuration →',
      'fullstack docs →',
    ]);
  });

  test('a thead th is 12px', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('thead th').first()).toHaveCSS('font-size', '12px');
  });

  test('the table section has 40px 48px padding', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('section[data-section]', { has: page.locator('table') })).toHaveCSS(
      'padding',
      '40px 48px'
    );
  });

  test('the comparison table has exactly six body rows', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('tbody tr')).toHaveCount(6);
  });

  test('every qoq cell holds exactly one link', async ({ page }) => {
    await page.goto('/why');

    const cells = await page.locator('td[data-column="qoq"]').all();

    expect(cells).toHaveLength(6);

    for (const cell of cells) {
      await expect(cell.locator('a')).toHaveCount(1);
    }
  });

  test('every qoq cell is marked yes', async ({ page }) => {
    await page.goto('/why');

    const marks = await page
      .locator('td[data-column="qoq"]')
      .evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-mark')));

    expect(marks).toEqual(Array.from({ length: 6 }, () => 'yes'));
  });

  test('every body td is marked yes, partial or no', async ({ page }) => {
    await page.goto('/why');

    const marks = await page
      .locator('tbody td')
      .evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-mark')));

    expect(marks).toHaveLength(18);

    for (const mark of marks) {
      expect(['yes', 'partial', 'no']).toContain(mark);
    }
  });

  test('every mark has accessible text', async ({ page }) => {
    await page.goto('/why');

    const labels = await page
      .locator('td[data-mark] [data-mark-label]')
      .evaluateAll((marks) => marks.map((mark) => mark.textContent?.trim() ?? ''));

    expect(labels).toHaveLength(18);

    for (const label of labels) {
      expect(label).not.toBe('');
    }
  });

  test('no Claude Code cell claims it cannot do something', async ({ page }) => {
    await page.goto('/why');

    const texts = await page
      .locator('td[data-column="claude-code"]')
      .evaluateAll((cells) => cells.map((cell) => cell.textContent ?? ''));

    expect(texts).toHaveLength(6);

    for (const text of texts) {
      expect(text).not.toMatch(/can't|cannot|nothing (turns|stops)/iu);
    }
  });

  test('main no longer says nothing stops an agent from committing', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('main')).not.toContainText('stops an agent from committing');
  });
});

test.describe('why page at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the table scrolls inside its own wrapper', async ({ page }) => {
    await page.goto('/why');

    const { clientWidth, scrollWidth } = await page
      .locator('[data-comparison-wrapper]')
      .evaluate((wrapper) => ({
        clientWidth: wrapper.clientWidth,
        scrollWidth: wrapper.scrollWidth,
      }));

    expect(scrollWidth).toBeGreaterThan(clientWidth);
  });

  test('the document does not scroll sideways', async ({ page }) => {
    await page.goto('/why');

    const { innerWidth, scrollWidth } = await page.evaluate(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));

    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
});
