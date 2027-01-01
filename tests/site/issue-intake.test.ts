import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const read = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('issue labelling workflow', () => {
  const workflow = read('.github/workflows/label-issues.yml');
  const jobs = workflow.split('\njobs:\n')[1].split(/^(?= {2}\S)/m);

  it.each([
    ['[Bug]: ', 'bug'],
    ['[Feature]: ', 'enhancement'],
  ])('labels a "%s" title %s', (prefix, label) => {
    const guard = `\n    if: "startsWith(github.event.issue.title, '${prefix}')"\n`;
    const matching = jobs.filter((job) => job.includes(guard));

    expect(matching).toHaveLength(1);
    expect(matching[0].match(/--add-label .*/g)).toStrictEqual([`--add-label ${label}`]);
  });

  // the marker is what learn.mjs writes: learn-issues.test.ts holds the other end
  it.each([
    ['contains', 'enhancement'],
    ['!contains', 'bug'],
  ])('labels a learning whose body %s the missing coverage %s', (test, label) => {
    const guard = `\n    if: "startsWith(github.event.issue.title, '[Learning]: ') && ${test}(github.event.issue.body, 'missing, planned: ')"\n`;
    const matching = jobs.filter((job) => job.includes(guard));

    expect(matching).toHaveLength(1);
    expect(matching[0].match(/--add-label .*/g)).toStrictEqual([`--add-label ${label}`]);
  });

  it('runs only when an issue is opened', () => {
    expect(workflow).toContain('\non:\n  issues:\n    types: [opened]\n\n');
  });

  it('may only write issues, and runs no action', () => {
    expect(workflow.match(/permissions:.*\n(?: +\S.*\n)*/g)).toStrictEqual([
      'permissions:\n  issues: write\n',
    ]);
    expect(workflow).not.toMatch(/\buses:/);
  });

  // the title and body are attacker-controlled: in env or run they can reach a shell
  it('reads the title and the body only in guards', () => {
    const textLines = workflow.split('\n').filter((line) => /issue\.(title|body)/.test(line));

    expect(textLines.filter((line) => !/^ +if: /.test(line))).toStrictEqual([]);
  });

  it('takes only the issue number from the event, and expands expressions only in env', () => {
    const references = workflow.match(/github\.event\b(?!\.issue\.(?:title|body)\b)[\w.]*/g);
    const expressionLines = workflow.split('\n').filter((line) => line.includes('${{'));

    expect(references).toStrictEqual(['github.event.issue.number']);
    expect(expressionLines.filter((line) => !/^ {2}[A-Z_]+: \$\{\{/.test(line))).toStrictEqual([]);
  });

  it('is not copied into the skill with the bug and feature templates', () => {
    const script = read('scripts/sync-issue-templates.js');

    expect(script).toContain(
      "const TEMPLATES = { 'bug.yml': 'bug', 'feature.yml': 'enhancement' };"
    );
    expect(
      existsSync(new URL('../../skills/qoq/assets/issue-templates/learning.yml', import.meta.url))
    ).toBe(false);
  });
});

describe('learning issue form', () => {
  const form = read('.github/ISSUE_TEMPLATE/learning.yml');
  const fields = form.split(/^ {2}- (?=type: )/m).slice(1);
  const pick = (pattern: RegExp): (string | undefined)[] =>
    fields.map((field) => pattern.exec(field)?.[1]);

  it('has the title, no label and six fields, all required but coverage', () => {
    expect(form).toContain("\ntitle: '[Learning]: '\n");
    expect(form).not.toMatch(/^labels:/m);
    expect(pick(/^ {4}id: (.+)$/m)).toStrictEqual([
      'kind',
      'source',
      'category',
      'version',
      'incident',
      'coverage',
    ]);
    expect(pick(/^ {6}required: (.+)$/m)).toStrictEqual([
      'true',
      'true',
      'true',
      'true',
      'true',
      'false',
    ]);
  });

  it('labels the fields as learn.mjs writes its headings', () => {
    expect(pick(/^ {6}label: (.+)$/m)).toStrictEqual([
      'Kind',
      'Command / gate / feature',
      'Category',
      'qoq version',
      'Incident',
      'Coverage',
    ]);
  });

  it('offers one of retro or unstable, and a textarea for the incident', () => {
    expect(fields[0]).toMatch(/^type: dropdown\n/);
    expect(fields[0]).not.toContain('multiple: true');
    expect(fields[0]).toContain('options:\n        - retro\n        - unstable\n    validations:');
    expect(fields[4]).toMatch(/^type: textarea\n/);
  });
});
