// plan.md grew by a few hundred words with every batch of lessons while lessons
// it already covered kept coming back. The cap is its size when that was
// noticed: a new rule merges with an old one or replaces it. Lower it after a
// trim; don't raise it to fit a batch.

import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

const PLAN = new URL('../../../skills/qoq/references/plan.md', import.meta.url);
const MAX_WORDS = 7666;

it('keeps plan.md within its word cap', () => {
  expect(readFileSync(PLAN, 'utf8').trim().split(/\s+/).length).toBeLessThanOrEqual(MAX_WORDS);
});
