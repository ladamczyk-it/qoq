import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { OG_TARGETS } from '../../website/scripts/og-images.mjs';

const ogDir = fileURLToPath(new URL('../../website/static/img/og/', import.meta.url));

describe('og-images', () => {
  it('has four entries', () => {
    expect(OG_TARGETS).toHaveLength(4);
  });

  it('maps each page to its image file', () => {
    expect(OG_TARGETS.map(({ path, file }) => [path, file])).toStrictEqual([
      ['/', 'home.png'],
      ['/delivery', 'delivery.png'],
      ['/fullstack', 'fullstack.png'],
      ['/why', 'why.png'],
    ]);
  });

  it('each target file exists under static/img/og', () => {
    for (const { file } of OG_TARGETS) {
      expect(existsSync(ogDir + file)).toBe(true);
    }
  });

  it('each target PNG reads 1200x630 in its IHDR', () => {
    for (const { file } of OG_TARGETS) {
      const png = readFileSync(ogDir + file);
      expect(png.readUInt32BE(16), `${file} width`).toBe(1200);
      expect(png.readUInt32BE(20), `${file} height`).toBe(630);
    }
  });
});
