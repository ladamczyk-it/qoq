import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import * as head from './head';
import { metaContent } from './head';

const PAGES = [
  { path: '/', image: '/img/og/home.png' },
  { path: '/delivery', image: '/img/og/delivery.png' },
  { path: '/fullstack', image: '/img/og/fullstack.png' },
  { path: '/why', image: '/img/og/why.png' },
];

for (const { path, image } of PAGES) {
  test(`${path} og:image ends with ${image}`, async ({ request }) => {
    expect(await metaContent(request, path, 'og:image')).toMatch(new RegExp(`${image}$`, 'u'));
  });

  test(`${path} twitter:image equals its og:image`, async ({ request }) => {
    const ogImage = await metaContent(request, path, 'og:image');

    expect(ogImage).toBeTruthy();
    expect(await metaContent(request, path, 'twitter:image')).toBe(ogImage);
  });

  test(`${image} is served as a PNG`, async ({ request }) => {
    const response = await request.get(image);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('image/png');
  });

  test(`${image} is 1200x630`, async ({ request }) => {
    const response = await request.get(image);

    expect(response.status()).toBe(200);

    const png = await response.body();

    // IHDR width and height are the big-endian 32-bit integers at bytes 16-23
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toStrictEqual([1200, 630]);
  });
}

test('the four pages have pairwise distinct og:image values', async ({ request }) => {
  const ogImages = await Promise.all(
    PAGES.map(({ path }) => metaContent(request, path, 'og:image'))
  );

  expect(ogImages).toHaveLength(4);
  expect(ogImages).not.toContain(undefined);
  expect(new Set(ogImages).size).toBe(4);
});

test('/docs/ og:image and twitter:image default to the home card', async ({ request }) => {
  expect(await metaContent(request, '/docs/', 'og:image')).toMatch(/\/img\/og\/home\.png$/u);
  expect(await metaContent(request, '/docs/', 'twitter:image')).toMatch(/\/img\/og\/home\.png$/u);
});

test('head.ts exports titleOf, descriptionOf and metaContent', () => {
  expect(Object.keys(head).sort()).toStrictEqual(['descriptionOf', 'metaContent', 'titleOf']);
});

test('no e2e file other than head.ts declares titleOf, descriptionOf or metaContent', () => {
  const offenders = readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && file !== 'head.ts')
    .filter((file) =>
      /(?:const|let|function)\s+(?:titleOf|descriptionOf|metaContent)\b/u.test(
        readFileSync(join(__dirname, file), 'utf8')
      )
    );

  expect(offenders).toStrictEqual([]);
});
