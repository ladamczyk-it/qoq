import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { type APIRequestContext, expect, test } from '@playwright/test';

const llmsTxt = async (request: APIRequestContext): Promise<string> => {
  const response = await request.get('/llms.txt');

  expect(response.status()).toBe(200);

  return response.text();
};

test('llms.txt has a Product pages heading', async ({ request }) => {
  expect(await llmsTxt(request)).toMatch(/^## Product pages$/mu);
});

test('llms.txt puts Product pages before Docs', async ({ request }) => {
  const text = await llmsTxt(request);

  const productPages = text.indexOf('\n## Product pages\n');

  expect(productPages).toBeGreaterThan(-1);
  expect(productPages).toBeLessThan(text.indexOf('\n## Docs\n'));
});

test('llms.txt links the delivery page', async ({ request }) => {
  expect(await llmsTxt(request)).toContain('(https://qoq.adamczyk.ovh/delivery)');
});

test('llms.txt links the fullstack page', async ({ request }) => {
  expect(await llmsTxt(request)).toContain('(https://qoq.adamczyk.ovh/fullstack)');
});

test('llms.txt links the why page', async ({ request }) => {
  expect(await llmsTxt(request)).toContain('(https://qoq.adamczyk.ovh/why)');
});

test('llms.txt is under 8192 bytes', async ({ request }) => {
  const response = await request.get('/llms.txt');

  expect(response.status()).toBe(200);
  expect((await response.body()).byteLength).toBeLessThan(8192);
});

// the docs agent rewrites llms.txt from scratch on every release; this rules file is what keeps the section
test('the docs agent rules keep a Product pages section', () => {
  const rules = readFileSync(resolve(__dirname, '../../.docs-agent/local-llms.md'), 'utf8');

  expect(rules).toContain('## Product pages');
});

test('llms.txt links the why page by the new title', async ({ request }) => {
  expect(await llmsTxt(request)).toContain(
    '[A gate, a loop and a record on top of Claude Code](https://qoq.adamczyk.ovh/why)'
  );
});

test('llms.txt does not say leave out', async ({ request }) => {
  expect(await llmsTxt(request)).not.toContain('leave out');
});
