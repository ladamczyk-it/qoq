// node --test website/scripts/screenshots.node-test.mjs

import assert from 'node:assert/strict';
import test from 'node:test';

import { readFileSync } from 'node:fs';

import { shotsFor, shotUrl } from './screenshots.mjs';

test('shotsFor returns four entries per path', () => {
  assert.equal(shotsFor(['/delivery']).length, 4);
});

test('shotsFor covers both widths in both colour modes', () => {
  const combos = shotsFor(['/delivery']).map((s) => `${s.width}-${s.colorMode}`);
  assert.deepEqual(combos.sort(), ['1280-dark', '1280-light', '390-dark', '390-light']);
});

test('shotsFor names the home page files home-<width>-<colorMode>.png', () => {
  for (const { file, width, colorMode } of shotsFor(['/'])) {
    assert.equal(file, `home-${width}-${colorMode}.png`);
  }
});

test('shotsFor slugs nested paths with dashes', () => {
  for (const { file } of shotsFor(['/docs/skills/qoq'])) {
    assert.ok(file.startsWith('docs-skills-qoq-'), file);
  }
});

test('shotsFor returns eight entries for two paths', () => {
  assert.equal(shotsFor(['/', '/why']).length, 8);
});

test('shotUrl appends the docusaurus-theme query to the page URL', () => {
  assert.equal(
    shotUrl('/delivery', 'light', 'http://localhost:3000'),
    'http://localhost:3000/delivery?docusaurus-theme=light'
  );
});

test('shotUrl carries the colour mode in the docusaurus-theme search param', () => {
  const url = new URL(shotUrl('/', 'dark', 'http://localhost:3000'));
  assert.equal(url.searchParams.get('docusaurus-theme'), 'dark');
});

test('screenshots.mjs sets no localStorage key', () => {
  const source = readFileSync(new URL('./screenshots.mjs', import.meta.url), 'utf8');
  assert.ok(!source.includes('localStorage'));
});
