import { type APIRequestContext, expect, test } from '@playwright/test';

const PAGES = [
  { path: '/', image: '/img/og/home.png' },
  { path: '/delivery', image: '/img/og/delivery.png' },
  { path: '/fullstack', image: '/img/og/fullstack.png' },
  { path: '/why', image: '/img/og/why.png' },
];

// read from the server-rendered HTML: hydration drops and re-adds the page's own head tags
const metaContent = async (
  request: APIRequestContext,
  path: string,
  key: string
): Promise<string | undefined> => {
  const response = await request.get(path);

  expect(response.status()).toBe(200);

  // the build minifies HTML, so attribute values may be unquoted
  const tags = (await response.text()).match(/<meta\b[^>]*>/gu) ?? [];
  const tag = tags.find((candidate) =>
    new RegExp(`(?:property|name)="?${key}[\\s"/>]`, 'u').test(candidate)
  );

  return tag === undefined
    ? undefined
    : /content=(?:"([^"]*)"|([^\s>]+))/u.exec(tag)?.slice(1).find(Boolean);
};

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
