import { type APIRequestContext, type APIResponse, expect } from '@playwright/test';

// read from the server-rendered HTML: hydration drops and re-adds the page's own head tags
// the build minifies HTML, so attribute values may be unquoted
const contentOf = (html: string, key: string): string | undefined => {
  const tag = (html.match(/<meta\b[^>]*>/gu) ?? []).find((candidate) =>
    new RegExp(`(?:property|name)="?${key}[\\s"/>]`, 'u').test(candidate)
  );

  return tag === undefined
    ? undefined
    : /content=(?:"([^"]*)"|([^\s>]+))/u.exec(tag)?.slice(1).find(Boolean);
};

export const titleOf = async (response: APIResponse): Promise<string | undefined> =>
  /<title[^>]*>([^<]*)<\/title>/u.exec(await response.text())?.[1];

export const descriptionOf = async (response: APIResponse): Promise<string | undefined> =>
  contentOf(await response.text(), 'description');

export const metaContent = async (
  request: APIRequestContext,
  path: string,
  key: string
): Promise<string | undefined> => {
  const response = await request.get(path);

  expect(response.status()).toBe(200);

  return contentOf(await response.text(), key);
};
