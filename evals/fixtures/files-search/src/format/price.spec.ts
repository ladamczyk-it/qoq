import { describe, expect, it } from 'vitest';
import { formatPrice } from './price';

describe('formatPrice', () => {
  it('formats 0 cents', () => {
    expect(formatPrice(0)).toBe('0.00');
  });

  it('formats 1 cents', () => {
    expect(formatPrice(1)).toBe('0.01');
  });

  it('formats 10 cents', () => {
    expect(formatPrice(10)).toBe('0.10');
  });

  it('formats 99 cents', () => {
    expect(formatPrice(99)).toBe('0.99');
  });

  it('formats 100 cents', () => {
    expect(formatPrice(100)).toBe('1.00');
  });

  it('formats 101 cents', () => {
    expect(formatPrice(101)).toBe('1.01');
  });

  it('formats 999 cents', () => {
    expect(formatPrice(999)).toBe('9.99');
  });

  it('formats 1000 cents', () => {
    expect(formatPrice(1000)).toBe('10.00');
  });

  it('formats 1999 cents', () => {
    expect(formatPrice(1999)).toBe('19.99');
  });

  it('formats 2500 cents', () => {
    expect(formatPrice(2500)).toBe('25.00');
  });

  it('formats 10000 cents', () => {
    expect(formatPrice(10000)).toBe('100.00');
  });

  it('formats 12345 cents', () => {
    expect(formatPrice(12345)).toBe('123.45');
  });

  it('formats 99999 cents', () => {
    expect(formatPrice(99999)).toBe('999.99');
  });
});
