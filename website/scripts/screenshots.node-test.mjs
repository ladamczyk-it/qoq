// node --test website/scripts/screenshots.node-test.mjs

import assert from 'node:assert/strict';
import test from 'node:test';

import { shotsFor } from './screenshots.mjs';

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
