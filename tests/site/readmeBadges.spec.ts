import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const PACKAGES = fileURLToPath(new URL('../../packages', import.meta.url));

const badgesOf = (dir: string): string[] => {
  const { name } = JSON.parse(readFileSync(`${PACKAGES}/${dir}/package.json`, 'utf8')) as {
    name: string;
  };

  return readFileSync(`${PACKAGES}/${dir}/README.md`, 'utf8')
    .split('\n')
    .filter((line) => /^\[?!\[/.test(line))
    .map((line) => line.replace(encodeURIComponent(name), '<package>').toLowerCase());
};

describe('package READMEs', () => {
  it.each(readdirSync(PACKAGES))('%s has the shared badges, under its own name', (dir) => {
    expect(badgesOf(dir)).toHaveLength(8);
    expect(badgesOf(dir)).toStrictEqual(badgesOf('knip'));
  });
});
