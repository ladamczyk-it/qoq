import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { cosmiconfig } from 'cosmiconfig';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadUserConfig } from './index.ts';

describe('qoq.config.ts loading', () => {
  let dir = '';

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('loads a type-only-import config natively and leaves no temp file', async () => {
    dir = mkdtempSync(join(tmpdir(), 'qoq-cfg-'));
    writeFileSync(
      join(dir, 'qoq.config.ts'),
      "import type { QoqConfig } from '@ladamczyk/qoq-cli';\nexport default { srcPath: './src' } satisfies QoqConfig;\n"
    );

    const result = await cosmiconfig('qoq', {
      searchStrategy: 'project',
      searchPlaces: ['qoq.config.ts'],
    }).search(dir);

    expect(result?.config).toStrictEqual({ srcPath: './src' });
    expect(readdirSync(dir)).toStrictEqual(['qoq.config.ts']);
  });

  it('loadUserConfig resolves the file, so a commented-out future key is absent', async () => {
    dir = mkdtempSync(join(tmpdir(), 'qoq-cfg-'));
    writeFileSync(
      join(dir, 'qoq.config.ts'),
      [
        'export default {',
        '  future: {',
        '    // unstable_skill_agy_explore: true,',
        '    /* unstable_skill_docs: true, */',
        '    unstable_skill_diagrams: false,',
        '    unstable_skill_diagrams: true,',
        '  },',
        '};',
        '',
      ].join('\n')
    );
    vi.spyOn(process, 'cwd').mockReturnValue(dir);

    expect(await loadUserConfig()).toStrictEqual({
      filepath: join(dir, 'qoq.config.ts'),
      config: { future: { unstable_skill_diagrams: true } },
    });
    vi.restoreAllMocks();
  });

  it('loadUserConfig gives a null filepath and an empty config without a file', async () => {
    dir = mkdtempSync(join(tmpdir(), 'qoq-cfg-'));
    vi.spyOn(process, 'cwd').mockReturnValue(dir);

    expect(await loadUserConfig()).toStrictEqual({ filepath: null, config: {} });
    vi.restoreAllMocks();
  });
});
