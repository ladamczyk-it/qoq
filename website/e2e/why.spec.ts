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

test('why page title starts with the new title', async ({ request }) => {
  expect(await titleOf(await request.get('/why'))).toMatch(
    /^A gate, a loop and a record on top of Claude Code/u
  );
});

test('why page meta description does not say leave out', async ({ request }) => {
  expect(await descriptionOf(await request.get('/why'))).not.toContain('leave out');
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

const FAQ_QUESTIONS = [
  'Does qoq replace ESLint?',
  'Do I need Claude Code for the CLI?',
  'What does the gate check?',
  'Can it work across several repos?',
  'Is it free?',
  'Which projects does it support?',
];

test('why page has exactly six FAQ details', async ({ page }) => {
  await page.goto('/why');

  await expect(page.locator('main details')).toHaveCount(6);
});

test('the six FAQ questions are level 3 headings', async ({ page }) => {
  await page.goto('/why');

  await expect(page.getByRole('heading', { level: 3 })).toHaveText(FAQ_QUESTIONS);
});

test('the FAQPage question names equal the six h3 texts in order', async ({ page }) => {
  await page.goto('/why');

  const names = ((await pollFaqPage(page))?.mainEntity ?? []).map(({ name }) => name);

  expect(names).toEqual(await page.locator('main details h3').allTextContents());
});

test('every FAQ answer is non-empty and has no ellipsis', async ({ page }) => {
  await page.goto('/why');

  const answers = await page.locator('main details p').allTextContents();

  expect(answers).toHaveLength(6);

  for (const answer of answers) {
    expect(answer).toMatch(/\S/u);
    expect(answer).not.toContain('…');
  }
});

test('clicking a closed FAQ question shows its answer', async ({ page }) => {
  await page.goto('/why');

  const item = page.locator('main details').nth(2);

  await expect(item.locator('p')).toBeHidden();

  await item.locator('summary').click();

  await expect(item.locator('p')).toBeVisible();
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

  test('in dark mode the qoq header cell has the qoq body cells gradient', async ({ page }) => {
    await page.goto('/why?docusaurus-theme=dark');

    const bodyGradient = await page
      .locator('td[data-column="qoq"]')
      .first()
      .evaluate((cell) => getComputedStyle(cell).backgroundImage);

    expect(bodyGradient).not.toBe('none');
    await expect(page.locator('thead th', { hasText: /^qoq$/u })).toHaveCSS(
      'background-image',
      bodyGradient
    );
  });

  test('in dark mode the qoq header cell is teal', async ({ page }) => {
    await page.goto('/why?docusaurus-theme=dark');

    const teal = await page.locator('table').evaluate((table) => {
      const probe = document.createElement('span');

      probe.style.color = 'var(--cv-color-teal)';
      table.append(probe);

      return getComputedStyle(probe).color;
    });

    await expect(page.locator('thead th', { hasText: /^qoq$/u })).toHaveCSS('color', teal);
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

  test('the first two FAQ items share a top', async ({ page }) => {
    await page.goto('/why');

    const first = await page.locator('main details').nth(0).boundingBox();
    const second = await page.locator('main details').nth(1).boundingBox();

    expect(Math.abs((first?.y ?? 0) - (second?.y ?? 1000))).toBeLessThanOrEqual(1);
  });

  test('the first FAQ details is 599 wide', async ({ page }) => {
    await page.goto('/why');

    const box = await page.locator('main details').first().boundingBox();

    expect(Math.abs((box?.width ?? 0) - 599)).toBeLessThanOrEqual(1);
  });

  test('a FAQ question h3 has its summary line-height', async ({ page }) => {
    await page.goto('/why');

    const summary = page.locator('main details summary').first();
    const lineHeight = await summary.evaluate((element) => getComputedStyle(element).lineHeight);

    await expect(summary.locator('h3')).toHaveCSS('line-height', lineHeight);
  });

  test('a FAQ question h3 has its summary colour', async ({ page }) => {
    await page.goto('/why');

    const summary = page.locator('main details summary').first();
    const color = await summary.evaluate((element) => getComputedStyle(element).color);

    await expect(summary.locator('h3')).toHaveCSS('color', color);
  });

  test('a FAQ details has 22px 40px padding', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('main details').first()).toHaveCSS('padding', '22px 40px');
  });

  test('the FAQ band h2 reads FAQ at 40px', async ({ page }) => {
    await page.goto('/why');

    const heading = page.locator('main h2', { hasText: /^FAQ$/u });

    await expect(heading).toHaveText('FAQ');
    await expect(heading).toHaveCSS('font-size', '40px');
  });

  test('main holds exactly five sections', async ({ page }) => {
    await page.goto('/why');

    await expect(page.locator('main section[data-section]')).toHaveCount(5);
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

  test('the second FAQ item sits below the first', async ({ page }) => {
    await page.goto('/why');

    const first = await page.locator('main details').nth(0).boundingBox();
    const second = await page.locator('main details').nth(1).boundingBox();

    expect(second?.y ?? 0).toBeGreaterThanOrEqual((first?.y ?? 0) + (first?.height ?? 0) - 1);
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
