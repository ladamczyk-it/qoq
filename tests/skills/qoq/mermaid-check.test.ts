// Extraction is pure and always runs. The parse tests drive the script as a
// subprocess, the way qoq-artist does, and skip on exit 2: the first run per
// machine installs the validator, and an offline pre-push must not fail on it.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { blocks } from '../../../skills/qoq/scripts/mermaid-check.mjs';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/mermaid-check.mjs', import.meta.url)
);

const check = (name: string, text: string): SpawnSyncReturns<string> => {
  const filePath = join(mkdtempSync(join(tmpdir(), 'mermaid-check-')), name);
  writeFileSync(filePath, text);
  return spawnSync(process.execPath, [SCRIPT, filePath], { encoding: 'utf8' });
};

const validatorProbe = check('probe.mmd', 'stateDiagram-v2\n  [*] --> Idle\n');

describe('mermaid-check', () => {
  it('finds each block with its fence line and the marker id above it across a blank line', () => {
    const md = [
      '# Doc',
      '<!-- qoq-artist id: token-lifecycle unvalidated -->',
      '',
      '```mermaid',
      'stateDiagram-v2',
      '```',
      '',
      '<!-- qoq-artist id: not-this-one -->',
      'A paragraph a person wrote.',
      '',
      '```mermaid',
      'flowchart TD',
      '```',
    ].join('\n');

    expect(blocks(md)).toStrictEqual([
      { line: 4, id: 'token-lifecycle', code: 'stateDiagram-v2' },
      { line: 11, id: null, code: 'flowchart TD' },
    ]);
  });

  it('ignores other fences and keeps an unclosed one to the end of the file', () => {
    expect(blocks('```js\nconst a = 1;\n```\n```mermaid\nflowchart TD\n  A --> B')).toStrictEqual([
      { line: 4, id: null, code: 'flowchart TD\n  A --> B' },
    ]);
  });

  it('passes a file with no mermaid blocks without loading the validator', () => {
    const result = check('plain.md', '# Nothing to draw\n');
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/no mermaid blocks/);
  });

  it.skipIf(validatorProbe.status === 2)(
    'passes a valid chart and fails a broken one with its location',
    () => {
      expect(validatorProbe.status).toBe(0);

      const bad = check(
        'bad.md',
        '<!-- qoq-artist id: broken -->\n```mermaid\nflowchart TD\n  A --> --> B(\n```\n'
      );
      expect(bad.status).toBe(1);
      expect(bad.stdout).toMatch(/^FAIL .*bad\.md:2 \[broken\]/m);
    }
  );

  it.skipIf(validatorProbe.status === 2)(
    'reads stdin holding a fenced chart for its fence instead of parsing fence and all',
    () => {
      const result = spawnSync(process.execPath, [SCRIPT, '-'], {
        encoding: 'utf8',
        input: '```mermaid\nstateDiagram-v2\n  [*] --> Idle\n```\n',
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/^ok {3}-:1$/m);
    }
  );
});
