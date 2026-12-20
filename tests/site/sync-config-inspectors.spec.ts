import { execFile } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { syncConfigInspectors } from '../../website/scripts/sync-config-inspectors.mjs';

const run = promisify(execFile);
const SCRIPT = fileURLToPath(
  new URL('../../website/scripts/sync-config-inspectors.mjs', import.meta.url)
);
const SHELL =
  '<head><script type="importmap">{"imports":{"#entry":"/_nuxt/x.js"}}</script>' +
  '<link href="/_nuxt/x.js"><link href="/favicon.svg"></head>{baseURL:"/",buildAssetsDir:"/_nuxt/"}';

const exists = (filePath: string): Promise<boolean> =>
  access(filePath).then(
    () => true,
    () => false
  );

describe('syncConfigInspectors', () => {
  let root: string;
  let packagesDir: string;
  let outputDir: string;
  let log: MockInstance<typeof console.log>;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'sync-inspectors-'));
    packagesDir = join(root, 'packages');
    outputDir = join(root, 'out');
    await mkdir(join(packagesDir, 'eslint-v9-a', 'stats'), { recursive: true });
    await writeFile(join(packagesDir, 'eslint-v9-a', 'stats', 'index.html'), SHELL);
    await mkdir(join(packagesDir, 'eslint-v9-b'), { recursive: true });
    await mkdir(join(packagesDir, 'prettier', 'stats'), { recursive: true });
    log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(root, { force: true, recursive: true });
  });

  it('syncs variants and rebases the html shell', async () => {
    const synced = await syncConfigInspectors({ packagesDir, outputDir, baseUrl: '/' });

    expect(synced).toStrictEqual(['eslint-v9-a']);
    const html = await readFile(join(outputDir, 'eslint-v9-a', 'index.html'), 'utf8');
    expect(html).toContain('="/config-inspector/eslint-v9-a/_nuxt/x.js"');
    expect(html).toContain('="/config-inspector/eslint-v9-a/favicon.svg"');
    expect(html).toContain('baseURL:"/config-inspector/eslint-v9-a/"');
    expect(html).toContain('"#entry":"/config-inspector/eslint-v9-a/_nuxt/x.js"');
    expect(html).toContain('buildAssetsDir:"/_nuxt/"');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"></head>');
  });

  it('does not duplicate a robots meta tag that is already present', async () => {
    const withRobots = '<head><meta name="robots" content="noindex"></head>';
    await writeFile(join(packagesDir, 'eslint-v9-a', 'stats', 'index.html'), withRobots);

    await syncConfigInspectors({ packagesDir, outputDir, baseUrl: '/' });

    const html = await readFile(join(outputDir, 'eslint-v9-a', 'index.html'), 'utf8');
    expect(html.match(/name="robots"/g)).toHaveLength(1);
  });

  it('throws when required is true and packagesDir is missing or has no stats', async () => {
    await expect(
      syncConfigInspectors({
        packagesDir: join(root, 'nope'),
        outputDir,
        baseUrl: '/',
        required: true,
      })
    ).rejects.toThrow(/Packages directory not found/);

    await rm(join(packagesDir, 'eslint-v9-a', 'stats'), { recursive: true });
    await expect(
      syncConfigInspectors({ packagesDir, outputDir, baseUrl: '/', required: true })
    ).rejects.toThrow(/No "eslint-v9-\*\/stats" inspectors/);
  });

  it('prefixes the site baseUrl', async () => {
    await syncConfigInspectors({ packagesDir, outputDir, baseUrl: '/docs-site/' });

    const html = await readFile(join(outputDir, 'eslint-v9-a', 'index.html'), 'utf8');
    expect(html).toContain('="/docs-site/config-inspector/eslint-v9-a/_nuxt/x.js"');
  });

  it('removes stale variants', async () => {
    await mkdir(join(outputDir, 'eslint-v9-old'), { recursive: true });

    await syncConfigInspectors({ packagesDir, outputDir, baseUrl: '/' });

    expect(await exists(join(outputDir, 'eslint-v9-old'))).toBe(false);
  });

  it('logs once and leaves outputDir alone when packagesDir is missing', async () => {
    const missing = join(root, 'nope');
    await mkdir(outputDir, { recursive: true });
    await writeFile(join(outputDir, 'keep.txt'), 'x');

    const synced = await syncConfigInspectors({ packagesDir: missing, outputDir, baseUrl: '/' });

    expect(synced).toStrictEqual([]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toContain(missing);
    expect(await exists(join(outputDir, 'keep.txt'))).toBe(true);
  });

  it('resolves [] and logs once when no variant has stats', async () => {
    await rm(join(packagesDir, 'eslint-v9-a', 'stats'), { recursive: true });

    const synced = await syncConfigInspectors({ packagesDir, outputDir, baseUrl: '/' });

    expect(synced).toStrictEqual([]);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('rejects on errors other than ENOENT', async () => {
    const file = join(root, 'file');
    await writeFile(file, 'x');

    await expect(
      syncConfigInspectors({ packagesDir: file, outputDir, baseUrl: '/' })
    ).rejects.toMatchObject({ code: 'ENOTDIR' });
  });

  it('exits 0 when run directly with a missing QOQ_PACKAGES_DIR', async () => {
    const result = await run('node', [SCRIPT], {
      env: { ...process.env, QOQ_PACKAGES_DIR: join(root, 'nope') },
    });

    expect(result.stdout).toContain(join(root, 'nope'));
  });
});
