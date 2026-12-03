import { describe, expect, it } from 'vitest';
import { cartTotal } from './total';

describe('cartTotal', () => {
  it('sums quantities', () => {
    expect(
      cartTotal([
        { cents: 999, quantity: 2 },
        { cents: 1, quantity: 1 },
      ])
    ).toBe('19.99');
  });
});
