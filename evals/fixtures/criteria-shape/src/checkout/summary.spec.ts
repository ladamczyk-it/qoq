import { describe, expect, it } from 'vitest';

import { summaryLabel } from './summary';

describe('summaryLabel', () => {
  it('labels the total', () => {
    expect(summaryLabel({ cents: 1999 })).toContain('checkout.total');
  });
});
