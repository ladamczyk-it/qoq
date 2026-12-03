import { describe, expect, it } from 'vitest';

import { helpText } from './help';

describe('helpText', () => {
  it('lists --json', () => {
    expect(helpText()).toContain('--json');
  });
});
