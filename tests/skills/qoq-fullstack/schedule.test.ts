import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { index, parent } from '../qoq/feature.fixture.ts';

interface IScheduleRepo {
  name: string;
  order: string[];
  reorder: boolean;
}

interface ISchedulePlan {
  repos: IScheduleRepo[];
  span: { chosen: number; planned: number };
}

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq-fullstack/scripts/schedule.mjs', import.meta.url)
);

describe('schedule', () => {
  it('moves the piece another repo needs first, and never breaks a hard dependency', () => {
    const root = parent({
      master: [['M1', 'todo', 'none']],
      be: index('approved', [
        ['M1', 'todo', 'none', 'M1'],
        ['M2', 'todo', 'none', 'M1'],
      ]),
      ui: index('approved', [
        ['M1', 'todo', 'be:M2', 'M1'],
        ['M2', 'todo', 'M1', 'M1'],
      ]),
    });
    const { status, stdout } = spawnSync(
      process.execPath,
      [SCRIPT, '--root', root, '--feature', 'track-io'],
      { encoding: 'utf8' }
    );
    expect(status).toBe(0);
    const plan = JSON.parse(stdout) as ISchedulePlan;
    const be = plan.repos.find((r) => r.name === 'be');
    const ui = plan.repos.find((r) => r.name === 'ui');

    // ui needs be:M2, so be delivers M2 first; ui's own M1 → M2 chain stays.
    expect(be?.order).toStrictEqual(['M2', 'M1']);
    expect(be?.reorder).toBe(true);
    expect(ui?.order).toStrictEqual(['M1', 'M2']);
    expect(plan.span.chosen).toBeLessThan(plan.span.planned);
  });
});
