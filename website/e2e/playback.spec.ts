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

test('at phone width the note stacks below the terminal', async ({ page }) => {
  await page.goto('/delivery');

  const terminal = await box(page, '[data-playback] [role="img"]');
  const note = await box(page, '[data-playback-note]');

  expect(note.y).toBeGreaterThanOrEqual(terminal.y + terminal.height);
});
