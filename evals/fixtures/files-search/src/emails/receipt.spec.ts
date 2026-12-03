import { describe, expect, it } from 'vitest';
import { receiptBody } from './receipt';

describe('receiptBody', () => {
  it('states the amount paid', () => {
    expect(receiptBody('A1', 1999)).toBe('Thanks for order A1. You paid 19.99.');
  });
});
