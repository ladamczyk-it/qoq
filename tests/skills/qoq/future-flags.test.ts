import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/future-flags.mjs', import.meta.url)
);
const MOCK = fileURLToPath(
  new URL('../../../skills/qoq/scripts/future-flags.mock-qoq.mjs', import.meta.url)
);

const project = (config?: string): string => {
  const dir = mkdtempSync(join(tmpdir(), 'qoq-flags-'));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  if (config !== undefined) {
    writeFileSync(join(dir, 'qoq.config.js'), config);
  }
  return dir;
};

const run = (
  dir: string,
  keys: string[],
  env: Record<string, string> = { QOQ_BIN: MOCK }
): string => {
  const rest = { ...process.env };
  delete rest['QOQ_BIN'];
  delete rest['MOCK_QOQ'];
  const out = spawnSync(process.execPath, [SCRIPT, '--project', dir, ...keys], {
    encoding: 'utf8',
    env: { ...rest, ...env },
  });
  expect(out.status).toBe(0);
  return out.stdout;
};

describe('future-flags', () => {
  it('treats a commented-out key as off and a real one as on', () => {
    const dir = project(`export default {
  homepage: 'https://example.com', // a // inside a string is not a comment
  future: {
    // unstable_skill_agy_explore: true,
    /* unstable_skill_docs: true, */
    /*
    unstable_skill_bump_with_scan: true,
    */
    unstable_skill_diagrams: true,
  },
};
`);
    expect(
      run(dir, [
        'unstable_skill_agy_explore',
        'unstable_skill_docs',
        'unstable_skill_bump_with_scan',
        'unstable_skill_diagrams',
      ])
    ).toBe(
      'unstable_skill_agy_explore: off\nunstable_skill_docs: off\nunstable_skill_bump_with_scan: off\nunstable_skill_diagrams: on\n'
    );
  });

  it('lets the last duplicate win and turns only a literal true on', () => {
    const dir = project(`const isCi = 'yes';
export default { future: {
  unstable_skill_docs: true, unstable_skill_docs: false,
  unstable_skill_diagrams: isCi,
  unstable_skill_agy_review_x: true,
} };
`);
    expect(
      run(dir, ['unstable_skill_docs', 'unstable_skill_diagrams', 'unstable_skill_agy_review'])
    ).toBe(
      'unstable_skill_docs: off\nunstable_skill_diagrams: off\nunstable_skill_agy_review: off\n'
    );
  });

  it('prints the transport value, defaulting to acp unless ipc', () => {
    expect(
      run(project(`export default { future: { unstable_skill_agy_transport: 'ipc' } };`), [
        'unstable_skill_agy_transport',
      ])
    ).toBe('unstable_skill_agy_transport: ipc\n');
    expect(run(project(), ['unstable_skill_agy_transport'])).toBe(
      'unstable_skill_agy_transport: acp\n'
    );
  });

  it('reports every key off with no notice when no config file exists', () => {
    expect(run(project(), ['unstable_skill_docs'])).toBe('unstable_skill_docs: off\n');
  });

  it('reports off with the upgrade notice on an old CLI without running config', () => {
    const out = run(
      project(`export default { future: { unstable_skill_docs: true } };`),
      ['unstable_skill_docs'],
      {
        QOQ_BIN: MOCK,
        MOCK_QOQ: 'old',
      }
    );
    expect(out).toMatch(
      /^unstable_skill_docs: off\nnotice: future flags off: qoq CLI lacks `config --json` \(needs ≥ 7\.8\.1\)/
    );
  });

  it('reports off with the error in the notice when config fails', () => {
    const out = run(project('export default {};'), ['unstable_skill_docs'], {
      QOQ_BIN: MOCK,
      MOCK_QOQ: 'fail',
    });
    expect(out).toMatch(
      /^unstable_skill_docs: off\nnotice: future flags off: `qoq config --json` failed \(SyntaxError/
    );
  });

  it('walks up to the nearest node_modules/.bin/qoq when QOQ_BIN is unset', () => {
    const root = project();
    mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true });
    symlinkSync(MOCK, join(root, 'node_modules', '.bin', 'qoq'));
    const pkg = join(root, 'packages', 'a');
    mkdirSync(pkg, { recursive: true });
    writeFileSync(
      join(pkg, 'qoq.config.js'),
      'export default { future: { unstable_skill_docs: true } };'
    );
    expect(run(pkg, ['unstable_skill_docs'], {})).toBe('unstable_skill_docs: on\n');
    expect(run(project(), ['unstable_skill_docs'], {})).toMatch(
      /notice: future flags off: qoq CLI lacks/
    );
  });
});
