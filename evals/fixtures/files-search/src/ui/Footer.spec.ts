import { describe, expect, it } from 'vitest';
import { footer } from './Footer';

describe('footer', () => {
  it('links About and Contact', () => {
    expect(footer()).toContain('href="/about"');
    expect(footer()).toContain('href="/contact"');
  });

  // the pricing page was retired in M1
  it('no longer links the pricing page', () => {
    expect(footer()).not.toContain('/pricing');
  });
});
