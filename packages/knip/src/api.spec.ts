import { createRequire } from 'module';

import { describe, it, expect } from 'vitest';

import { createOptions, main } from './api';

describe('knip api subpath', () => {
  it("exposes knip's main", () => {
    expect(main).toBeTypeOf('function');
  });

  it("exposes knip's createOptions", () => {
    expect(createOptions).toBeTypeOf('function');
  });

  it('refuses require()', () => {
    const require = createRequire(__filename);

    expect(() => {
      require('@ladamczyk/qoq-knip/api');
    }).toThrow(expect.objectContaining({ code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' }));
  });
});
