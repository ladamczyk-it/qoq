// node website/scripts/screenshots.mjs --out <dir> [--base-url <url>] <path…>
// Expects the built site to be served already (npm run serve --prefix website).

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const WIDTHS = [390, 1280];
const COLOR_MODES = ['dark', 'light'];

export function shotsFor(paths) {
  return paths.flatMap((path) => {
    const slug = path === '/' ? 'home' : path.slice(1).replaceAll('/', '-');
    return WIDTHS.flatMap((width) =>
      COLOR_MODES.map((colorMode) => ({
        path,
        width,
        colorMode,
        file: `${slug}-${width}-${colorMode}.png`,
      }))
    );
  });
}

export function shotUrl(path, colorMode, baseUrl) {
  const url = new URL(path, baseUrl);
  url.searchParams.set('docusaurus-theme', colorMode);
  return url.href;
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { out: { type: 'string' }, 'base-url': { type: 'string' } },
    allowPositionals: true,
  });
  if (!values.out || positionals.length === 0) {
    throw new Error('usage: screenshots.mjs --out <dir> [--base-url <url>] <path…>');
  }
  const baseUrl = values['base-url'] ?? 'http://localhost:3000';
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    for (const { path, width, colorMode, file } of shotsFor(positionals)) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      await page.goto(shotUrl(path, colorMode, baseUrl), { waitUntil: 'networkidle' });
      await page.waitForSelector(`html[data-theme="${colorMode}"]`);
      await page.screenshot({ path: join(values.out, file), fullPage: true });
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
