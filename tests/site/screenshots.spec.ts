import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { shotsFor, shotUrl } from '../../website/scripts/screenshots.mjs';

interface IShot {
  file: string;
  width: number;
  colorMode: string;
}

const getShots = (paths: string[]): IShot[] => shotsFor(paths) as IShot[];

describe('screenshots', () => {
  it('shotsFor returns four entries per path', () => {
    expect(getShots(['/delivery'])).toHaveLength(4);
  });

  it('shotsFor covers both widths in both colour modes', () => {
    const combos = getShots(['/delivery']).map((s) => `${s.width}-${s.colorMode}`);

    expect(combos.sort()).toStrictEqual(['1280-dark', '1280-light', '390-dark', '390-light']);
  });

  it('shotsFor names the home page files home-<width>-<colorMode>.png', () => {
    for (const { file, width, colorMode } of getShots(['/'])) {
      expect(file).toBe(`home-${width}-${colorMode}.png`);
    }
  });

  it('shotsFor slugs nested paths with dashes', () => {
    for (const { file } of getShots(['/docs/skills/qoq'])) {
      expect(file.startsWith('docs-skills-qoq-')).toBe(true);
    }
  });

  it('shotsFor returns eight entries for two paths', () => {
    expect(getShots(['/', '/why'])).toHaveLength(8);
  });

  it('shotUrl appends the docusaurus-theme query to the page URL', () => {
    expect(shotUrl('/delivery', 'light', 'http://localhost:3000')).toBe(
      'http://localhost:3000/delivery?docusaurus-theme=light'
    );
  });

  it('shotUrl carries the colour mode in the docusaurus-theme search param', () => {
    const url = new URL(shotUrl('/', 'dark', 'http://localhost:3000'));

    expect(url.searchParams.get('docusaurus-theme')).toBe('dark');
  });

  it('screenshots.mjs sets no localStorage key', () => {
    const source = readFileSync(
      new URL('../../website/scripts/screenshots.mjs', import.meta.url),
      'utf8'
    );

    expect(source).not.toContain('localStorage');
  });
});
