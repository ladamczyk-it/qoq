// node website/scripts/og-images.mjs [--base-url <url>]
// Expects the built site to be served already (npm run serve --prefix website).

import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { shotUrl } from './screenshots.mjs';

export const OG_TARGETS = [
  { path: '/', file: 'home.png' },
  { path: '/delivery', file: 'delivery.png' },
  { path: '/fullstack', file: 'fullstack.png' },
  { path: '/why', file: 'why.png' },
];

const OG_DIR = fileURLToPath(new URL('../static/img/og/', import.meta.url));

async function main() {
  const { values } = parseArgs({ options: { 'base-url': { type: 'string' } } });
  const baseUrl = values['base-url'] ?? 'http://localhost:3000';
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    for (const { path, file } of OG_TARGETS) {
      // Reduced motion disables the home animation, so the image is deterministic.
      const context = await browser.newContext({
        viewport: { width: 1200, height: 630 },
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await page.goto(shotUrl(path, 'dark', baseUrl), { waitUntil: 'networkidle' });
      await page.waitForSelector('html[data-theme="dark"]');
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: OG_DIR + file });
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
