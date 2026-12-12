import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const SCRIPT = new URL('future-flags.mjs', import.meta.url).pathname;
const MOCK = new URL('future-flags.mock-qoq.mjs', import.meta.url).pathname;

const project = (config) => {
  const dir = mkdtempSync(join(tmpdir(), 'qoq-flags-'));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  if (config !== undefined) {
    writeFileSync(join(dir, 'qoq.config.js'), config);
  }
  return dir;
};

const run = (dir, keys, env = { QOQ_BIN: MOCK }) => {
  const rest = { ...process.env };
  delete rest.QOQ_BIN;
  delete rest.MOCK_QOQ;
  const out = spawnSync(process.execPath, [SCRIPT, '--project', dir, ...keys], {
    encoding: 'utf8',
    env: { ...rest, ...env },
  });
  assert.equal(out.status, 0);
  return out.stdout;
};

test('a commented-out key is off; a real one is on', () => {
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
  assert.equal(
    run(dir, [
      'unstable_skill_agy_explore',
      'unstable_skill_docs',
      'unstable_skill_bump_with_scan',
      'unstable_skill_diagrams',
    ]),
    'unstable_skill_agy_explore: off\nunstable_skill_docs: off\nunstable_skill_bump_with_scan: off\nunstable_skill_diagrams: on\n'
  );
});

test('the last duplicate wins, and only a literal true is on', () => {
  const dir = project(`const isCi = 'yes';
export default { future: {
  unstable_skill_docs: true, unstable_skill_docs: false,
  unstable_skill_diagrams: isCi,
  unstable_skill_agy_review_x: true,
} };
`);
  assert.equal(
    run(dir, ['unstable_skill_docs', 'unstable_skill_diagrams', 'unstable_skill_agy_review']),
    'unstable_skill_docs: off\nunstable_skill_diagrams: off\nunstable_skill_agy_review: off\n'
  );
});

test('transport prints its value, acp unless ipc', () => {
  assert.equal(
    run(project(`export default { future: { unstable_skill_agy_transport: 'ipc' } };`), [
      'unstable_skill_agy_transport',
    ]),
    'unstable_skill_agy_transport: ipc\n'
  );
  assert.equal(
    run(project(), ['unstable_skill_agy_transport']),
    'unstable_skill_agy_transport: acp\n'
  );
});

test('no config file: every key off, no notice', () => {
  assert.equal(run(project(), ['unstable_skill_docs']), 'unstable_skill_docs: off\n');
});

test('an old CLI: off with the upgrade notice, and `config` never runs', () => {
  const out = run(
    project(`export default { future: { unstable_skill_docs: true } };`),
    ['unstable_skill_docs'],
    {
      QOQ_BIN: MOCK,
      MOCK_QOQ: 'old',
    }
  );
  assert.match(
    out,
    /^unstable_skill_docs: off\nnotice: future flags off: qoq CLI lacks `config --json` \(needs ≥ 7\.8\.1\)/
  );
});

test('a failing config: off, with the error in the notice', () => {
  const out = run(project('export default {};'), ['unstable_skill_docs'], {
    QOQ_BIN: MOCK,
    MOCK_QOQ: 'fail',
  });
  assert.match(
    out,
    /^unstable_skill_docs: off\nnotice: future flags off: `qoq config --json` failed \(SyntaxError/
  );
});

test('no QOQ_BIN: the nearest node_modules/.bin/qoq, walking up; none gives the notice', () => {
  const root = project();
  mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true });
  symlinkSync(MOCK, join(root, 'node_modules', '.bin', 'qoq'));
  const pkg = join(root, 'packages', 'a');
  mkdirSync(pkg, { recursive: true });
  writeFileSync(
    join(pkg, 'qoq.config.js'),
    'export default { future: { unstable_skill_docs: true } };'
  );
  assert.equal(run(pkg, ['unstable_skill_docs'], {}), 'unstable_skill_docs: on\n');
  assert.match(
    run(project(), ['unstable_skill_docs'], {}),
    /notice: future flags off: qoq CLI lacks/
  );
});
