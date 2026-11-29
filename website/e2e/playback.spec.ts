import { expect, type Page, test } from '@playwright/test';

import { delivery } from '../src/flows/delivery';
import { deliveryRun } from '../src/flows/delivery-run';

// pinned from Playback.tsx, not imported: a spec that reads the interval from the code can't catch it changing
const PLAY_INTERVAL_IN_MILLISECONDS = 1500;

// a phone width, so the list is the visible view
test.use({ viewport: { width: 390, height: 844 } });

const [firstStep, secondStep] = deliveryRun.steps;
const lastStep = deliveryRun.steps.at(-1);

const listItem = (page: Page, nodeId: string | undefined) =>
  page.locator(`[data-flow-list] li[data-node-id="${nodeId}"]`);

// the controls render client-side only, so waiting for them also waits for hydration
const openDelivery = async (page: Page): Promise<void> => {
  await page.goto('/delivery');
  await expect(page.locator('[data-playback-next]')).toBeVisible();
};

// one click at a time: each depends on the previous step having rendered
const clickNext = async (page: Page, times: number): Promise<void> => {
  if (times === 0) {
    return;
  }

  await page.locator('[data-playback-next]').click();
  await clickNext(page, times - 1);
};

test('playback note names the capture date', async ({ page }) => {
  await openDelivery(page);

  await expect(page.locator('[data-playback-note]')).toContainText(deliveryRun.capturedOn);
});

test('next marks the first step node as the current step', async ({ page }) => {
  await openDelivery(page);

  await page.locator('[data-playback-next]').click();

  await expect(listItem(page, firstStep?.nodeId)).toHaveAttribute('aria-current', 'step');
});

test('next shows the first step caption', async ({ page }) => {
  await openDelivery(page);

  await page.locator('[data-playback-next]').click();

  await expect(page.locator('[data-playback-caption]')).toHaveText(firstStep?.caption ?? '');
});

test('second next moves the current step to the second step node', async ({ page }) => {
  await openDelivery(page);

  await page.locator('[data-playback-next]').click();
  await page.locator('[data-playback-next]').click();

  await expect(listItem(page, secondStep?.nodeId)).toHaveAttribute('aria-current', 'step');
  await expect(listItem(page, firstStep?.nodeId)).not.toHaveAttribute('aria-current');
});

test('prev moves the current step back to the first step node', async ({ page }) => {
  await openDelivery(page);

  await page.locator('[data-playback-next]').click();
  await page.locator('[data-playback-next]').click();
  await page.locator('[data-playback-prev]').click();

  await expect(listItem(page, firstStep?.nodeId)).toHaveAttribute('aria-current', 'step');
  await expect(listItem(page, secondStep?.nodeId)).not.toHaveAttribute('aria-current');
});

test('play reaches the last step caption and stops there', async ({ page }) => {
  await page.clock.install();
  await openDelivery(page);

  await page.locator('[data-playback-play]').click();

  const caption = page.locator('[data-playback-caption]');

  // one interval per step, each rendered before the next tick fires
  for (const step of deliveryRun.steps.slice(1)) {
    await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS);
    await expect(caption).toHaveText(step.caption);
  }

  // one more interval with nothing to advance to: still on the last step
  await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS * 2);

  await expect(caption).toHaveText(lastStep?.caption ?? '');
  await expect(listItem(page, lastStep?.nodeId)).toHaveAttribute('aria-current', 'step');
});

test('play does not advance under reduced motion', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDelivery(page);

  await page.locator('[data-playback-next]').click();
  await page.locator('[data-playback-play]').click();
  await page.clock.runFor(PLAY_INTERVAL_IN_MILLISECONDS * 2);

  await expect(page.locator('[data-playback-caption]')).toHaveText(firstStep?.caption ?? '');
  await expect(listItem(page, firstStep?.nodeId)).toHaveAttribute('aria-current', 'step');
});

test('every capture step names a node of the delivery flow', () => {
  const nodeIds = new Set(delivery.nodes.map(({ id }) => id));

  expect(deliveryRun.steps.filter(({ nodeId }) => !nodeIds.has(nodeId))).toStrictEqual([]);
});

test('a step with a verdict sets it on its gate node once reached', async ({ page }) => {
  const verdictStepIndex = deliveryRun.steps.findIndex(({ verdict }) => verdict !== undefined);
  const verdictStep = deliveryRun.steps[verdictStepIndex];

  expect(verdictStep?.verdict).toBeDefined();

  await openDelivery(page);

  const gateItem = listItem(page, verdictStep?.nodeId);

  await expect(gateItem).not.toHaveAttribute('data-verdict');

  await clickNext(page, verdictStepIndex + 1);

  await expect(gateItem).toHaveAttribute('data-verdict', verdictStep?.verdict ?? '');
});
