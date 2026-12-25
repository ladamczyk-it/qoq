// A plugin registers only the agent files its marketplace entry lists, so an
// unlisted one silently never exists.
import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const root = new URL('../../../', import.meta.url);

describe('plugin agents', () => {
  it('lists every skill agent on the qoq entry', () => {
    const { plugins } = JSON.parse(
      readFileSync(new URL('.claude-plugin/marketplace.json', root), 'utf8')
    ) as { plugins: { name: string; agents?: string[] }[] };
    const files = readdirSync(new URL('skills/qoq/agents/', root))
      .filter((name) => name.endsWith('.md'))
      .map((name) => `./skills/qoq/agents/${name}`);

    expect(plugins.find(({ name }) => name === 'qoq')?.agents?.toSorted()).toStrictEqual(
      files.toSorted()
    );
  });
});
