import { expect, type Page, test } from '@playwright/test';

import { deliveryRun } from '../src/flows/delivery-run';

// pinned from Playback/index.tsx, not imported: a spec that reads the interval from the code can't catch it changing
const PLAY_INTERVAL_IN_MILLISECONDS = 1500;

const DESKTOP = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };

test.use({ viewport: PHONE });

const lineCount = deliveryRun.lines.length;
const lastLine = deliveryRun.lines.at(-1);

const lines = (page: Page) => page.locator('[data-playback-line]');

// the controls render client-side only, so waiting for them also waits for hydration
const openDelivery = async (page: Page): Promise<void> => {
  await page.goto('/delivery');
  await expect(page.locator('[data-playback-next]')).toBeVisible();
};

const box = async (page: Page, selector: string) => {
  const rect = await page.locator(selector).first().boundingBox();

  expect(rect).not.toBeNull();

  return rect as NonNullable<typeof rect>;
};

const computed = (page: Page, selector: string, property: string): Promise<string> =>
  page
    .locator(selector)
    .evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every captured line is shown', async ({ page }) => {
    await page.goto('/delivery');

    await expect(lines(page)).toHaveCount(lineCount);
  });
});

test('playback note names the capture date', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-playback-note]')).toContainText(deliveryRun.capturedOn);
});

test('playback note names the qoq version', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-playback-note]')).toContainText(
    `qoq v${deliveryRun.qoqVersion}`
  );
});

test('play restarts at exactly one revealed line', async ({ page }) => {
  await page.clock.install();
  await openDelivery(page);

  await page.locator('[data-playback-play]').click();

  await expect(lines(page)).toHaveCount(1);
});

test('play reaches the full count and the last caption, then stops', async ({ page }) => {
  expect(lastLine).toBeDefined();

  await page.clock.install({ time: 0 });
  await openDelivery(page);
  // frozen from here: only runFor moves the clock, so the interval is pinned, not merely awaited
  await page.clock.pauseAt(60_000);

  await page.locator('[data-playback-play]').click();

  // each line appears exactly one interval after the previous one, not a millisecond sooner
  for (let revealed = 2; revealed <= lineCount; revealed += 1) {
    await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS - 1);
    await expect(lines(page)).toHaveCount(revealed - 1);

    await page.clock.runFor(1);
    await expect(lines(page)).toHaveCount(revealed);
  }

  await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS * 2);

  await expect(lines(page)).toHaveCount(lineCount);
  await expect(page.locator('[data-playback-caption]')).toHaveText(lastLine?.text ?? '');
});

test('next reveals a second line', async ({ page }) => {
  await page.clock.install();
  await openDelivery(page);
  await page.locator('[data-playback-play]').click();
  await page.locator('[data-playback-play]').click();

  await expect(lines(page)).toHaveCount(1);

  await page.locator('[data-playback-next]').click();

  await expect(lines(page)).toHaveCount(2);
});

test('prev leaves one of two revealed lines', async ({ page }) => {
  await page.clock.install();
  await openDelivery(page);
  await page.locator('[data-playback-play]').click();
  await page.locator('[data-playback-play]').click();
  await page.locator('[data-playback-next]').click();

  await expect(lines(page)).toHaveCount(2);

  await page.locator('[data-playback-prev]').click();

  await expect(lines(page)).toHaveCount(1);
});

test('play does not advance under reduced motion', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDelivery(page);

  await page.locator('[data-playback-play]').click();
  await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS * 2);

  await expect(lines(page)).toHaveCount(1);
});

test('caption is a polite live region', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-playback-caption]')).toHaveAttribute('aria-live', 'polite');
});

test('nothing inside the terminal image is a live region', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-playback] [role="img"] [aria-live]')).toHaveCount(0);
});

test('a revealed line with a verdict carries it', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-playback-line][data-verdict="pass"]').first()).toBeVisible();
});

test('the page does not scroll sideways while playing', async ({ page }) => {
  await page.clock.install();
  await openDelivery(page);
  await page.locator('[data-playback-play]').click();

  for (let tick = 0; tick < lineCount; tick += 1) {
    await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS);

    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  }
});

test('the heading is a section label', async ({ page }) => {
  await page.goto('/delivery');

  await expect(page.locator('[data-playback] h2[data-section-label]')).toHaveText(
    'Replay a real run'
  );
});

test('control labels', async ({ page }) => {
  await page.clock.install();
  await openDelivery(page);

  await expect(page.locator('[data-playback-play]')).toHaveText('▶ play');
  await expect(page.locator('[data-playback-prev]')).toHaveText('‹ prev');
  await expect(page.locator('[data-playback-next]')).toHaveText('next ›');

  await page.locator('[data-playback-play]').click();

  await expect(page.locator('[data-playback-play]')).toHaveText('❚❚ pause');
});

test.describe('at desktop width', () => {
  test.use({ viewport: DESKTOP });

  test('the grid is the replay grid', async ({ page }) => {
    await openDelivery(page);

    expect(await computed(page, '[data-playback]', 'grid-template-columns')).toMatch(/280px$/u);
    expect(await computed(page, '[data-playback]', 'column-gap')).toBe('24px');
  });

  test('terminal and note sit side by side', async ({ page }) => {
    await openDelivery(page);

    const terminal = await box(page, '[data-playback] [role="img"]');
    const note = await box(page, '[data-playback-note]');

    expect(note.y).toBeLessThan(terminal.y + terminal.height);
    expect(note.x).toBeGreaterThanOrEqual(terminal.x + terminal.width);
  });

  test('note text and play button take the mockup sizes', async ({ page }) => {
    await openDelivery(page);

    expect(await computed(page, '[data-playback-note]', 'font-size')).toBe('14px');
    expect(await computed(page, '[data-playback-play]', 'height')).toBe('44px');
  });
});

const textsOf = (page: Page, selector: string): Promise<string[]> =>
  page.locator(selector).evaluateAll((elements) => elements.map((element) => element.textContent));

const lineColor = (page: Page, selector: string): Promise<string> =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => getComputedStyle(element).color);

const colorOfStyled = (page: Page, variable: string): Promise<string> =>
  page.locator('[data-playback]').evaluate((root, name) => {
    const probe = document.createElement('span');

    probe.style.color = `var(${name})`;
    root.append(probe);

    const { color } = getComputedStyle(probe);

    probe.remove();

    return color;
  }, variable);

test.describe('terminal colours at desktop width', () => {
  test.use({ viewport: DESKTOP });

  test('every line holds exactly one scope span naming its scope', async ({ page }) => {
    await page.goto('/delivery');

    const scopes = await page.locator('[data-playback-line]').evaluateAll((elements) =>
      elements.map((element) => ({
        expected: `[${element.getAttribute('data-scope')}]`,
        found: [...element.querySelectorAll('[data-playback-scope]')].map((s) => s.textContent),
      }))
    );

    expect(scopes.filter(({ expected, found }) => found.join('|') !== expected)).toEqual([]);
  });

  test('the scope prefix is muted like the note', async ({ page }) => {
    await page.goto('/delivery?docusaurus-theme=dark');

    expect(await lineColor(page, '[data-playback-scope]')).toBe(
      await lineColor(page, '[data-playback-note]')
    );
  });

  test('a verdict line is not green as a whole', async ({ page }) => {
    await page.goto('/delivery?docusaurus-theme=dark');

    expect(await lineColor(page, '[data-verdict="pass"]')).toBe(
      await lineColor(page, '[data-playback-line]')
    );
  });

  test('the ok tokens are the verdict words', async ({ page }) => {
    await page.goto('/delivery');

    expect(await textsOf(page, '[data-playback-token="ok"]')).toEqual([
      'PASS',
      'APPROVED',
      'PASS',
      'clean',
    ]);
  });

  test('an ok token is success green', async ({ page }) => {
    await page.goto('/delivery?docusaurus-theme=dark');

    expect(await lineColor(page, '[data-playback-token="ok"]')).toBe(
      await colorOfStyled(page, '--ifm-color-success')
    );
  });

  test('the hash tokens are the commit hashes', async ({ page }) => {
    await page.goto('/delivery');

    expect(await textsOf(page, '[data-playback-token="hash"]')).toEqual(['9a002767', 'b2b0f2c6']);
  });

  test('a hash token is teal', async ({ page }) => {
    await page.goto('/delivery?docusaurus-theme=dark');

    expect(await lineColor(page, '[data-playback-token="hash"]')).toBe(
      await colorOfStyled(page, '--cv-color-teal')
    );
  });

  test('every line reads as its scope, text and newline', async ({ page }) => {
    await page.goto('/delivery');

    expect(await textsOf(page, '[data-playback-line]')).toEqual(
      deliveryRun.lines.map(({ scope, text }) => `[${scope}] ${text}\n`)
    );
  });

  for (const mode of ['dark', 'light']) {
    test(`the terminal body is transparent in ${mode} mode`, async ({ page }) => {
      await page.goto(`/delivery?docusaurus-theme=${mode}`);

      expect(await computed(page, '[data-playback] pre', 'background-color')).toBe(
        'rgba(0, 0, 0, 0)'
      );
    });
  }

  test('terminal text colour is the same in light as in dark', async ({ page }) => {
    await page.goto('/delivery?docusaurus-theme=dark');
    const dark = await lineColor(page, '[data-playback-line]');

    await page.goto('/delivery?docusaurus-theme=light');

    expect(await lineColor(page, '[data-playback-line]')).toBe(dark);
  });
});

test('at phone width the note stacks below the terminal', async ({ page }) => {
  await page.goto('/delivery');

  const terminal = await box(page, '[data-playback] [role="img"]');
  const note = await box(page, '[data-playback-note]');

  expect(note.y).toBeGreaterThanOrEqual(terminal.y + terminal.height);
});
