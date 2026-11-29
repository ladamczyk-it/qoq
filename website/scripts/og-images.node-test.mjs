// node --test website/scripts/og-images.node-test.mjs

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { OG_TARGETS } from './og-images.mjs';

const ogDir = fileURLToPath(new URL('../static/img/og/', import.meta.url));

test('OG_TARGETS has four entries', () => {
  assert.equal(OG_TARGETS.length, 4);
});

test('OG_TARGETS maps each page to its image file', () => {
  assert.deepEqual(
    OG_TARGETS.map(({ path, file }) => [path, file]),
    [
      ['/', 'home.png'],
      ['/delivery', 'delivery.png'],
      ['/fullstack', 'fullstack.png'],
      ['/why', 'why.png'],
    ]
  );
});

test('each OG_TARGETS file exists under static/img/og', () => {
  for (const { file } of OG_TARGETS) {
    assert.ok(existsSync(ogDir + file), file);
  }
});

test('each OG_TARGETS PNG reads 1200x630 in its IHDR', () => {
  for (const { file } of OG_TARGETS) {
    const png = readFileSync(ogDir + file);
    assert.equal(png.readUInt32BE(16), 1200, `${file} width`);
    assert.equal(png.readUInt32BE(20), 630, `${file} height`);
  }
});
