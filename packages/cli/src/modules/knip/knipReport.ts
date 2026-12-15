import { relative } from 'path';

import pc from 'picocolors';

import { toPosix } from '../../helpers/paths.ts';

import type { createOptions, Issue, IssueType, Results } from '@ladamczyk/qoq-knip/api';

type TKnipOptions = Awaited<ReturnType<typeof createOptions>>;

interface IKnipItem {
  name: string;
  namespace?: string;
  line?: number;
  col?: number;
  pos?: number;
}

type TKnipRow = { file: string } & Partial<Record<IssueType, (IKnipItem | IKnipItem[])[]>>;

export interface IKnipReport {
  issues: TKnipRow[];
  suppressed: TKnipRow[];
}

export const KNIP_ISSUE_TITLES: Record<IssueType, string> = {
  files: 'Unused files',
  subpaths: 'Unused subpaths',
  dependencies: 'Unused dependencies',
  devDependencies: 'Unused devDependencies',
  optionalPeerDependencies: 'Referenced optional peerDependencies',
  unlisted: 'Unlisted dependencies',
  binaries: 'Unlisted binaries',
  unresolved: 'Unresolved imports',
  exports: 'Unused exports',
  nsExports: 'Exports in used namespace',
  types: 'Unused exported types',
  nsTypes: 'Exported types in used namespace',
  enumMembers: 'Unused exported enum members',
  namespaceMembers: 'Unused exported namespace members',
  duplicates: 'Duplicate exports',
  catalog: 'Unused catalog entries',
  catalogReferences: 'Unresolved catalog references',
  cycles: 'Circular dependencies',
};

const includedTypes = (knipOptions: TKnipOptions): IssueType[] =>
  Object.entries(knipOptions.includedIssueTypes)
    .filter(([, included]) => included)
    .map(([type]) => type as IssueType);

const flattenIssues = (results: Results, type: IssueType): Issue[] =>
  Object.values(results.issues[type] ?? {}).flatMap((bySymbol) => Object.values(bySymbol));

const toItem = ({
  symbol,
  parentSymbol,
  line,
  col,
  pos,
}: {
  symbol: string;
  parentSymbol?: string;
  line?: number;
  col?: number;
  pos?: number;
}): IKnipItem => ({
  name: symbol,
  ...(parentSymbol !== undefined && { namespace: parentSymbol }),
  ...(line !== undefined && { line }),
  ...(col !== undefined && { col }),
  ...(pos !== undefined && { pos }),
});

export const countKnipErrors = (knipOptions: TKnipOptions, results: Results): number =>
  includedTypes(knipOptions)
    .filter((type) => knipOptions.rules[type] === 'error')
    .reduce((sum, type) => sum + results.counters[type], 0);

const rowName = (issue: Issue): string => {
  const symbols = issue.symbols?.map(({ symbol }) => symbol) ?? [];

  if (issue.type === 'duplicates') {
    return symbols.join(', ');
  }
  if (issue.type === 'cycles') {
    return symbols.join(' → ');
  }

  return issue.symbol;
};

const sortByPosition = (a: Issue, b: Issue): number =>
  a.filePath.localeCompare(b.filePath) ||
  (a.line ?? 0) - (b.line ?? 0) ||
  (a.col ?? 0) - (b.col ?? 0);

const formatRow = (issue: Issue, cwd: string): string => {
  const file = toPosix(relative(cwd, issue.filePath));

  if (issue.type === 'files') {
    return `  ${file}`;
  }

  const position = issue.line === undefined ? '' : `:${issue.line}:${issue.col ?? 0}`;

  return `  ${file}${position}  ${rowName(issue)}`;
};

export const formatKnipIssues = (knipOptions: TKnipOptions, results: Results): string =>
  includedTypes(knipOptions)
    .filter((type) => knipOptions.rules[type] === 'error')
    .flatMap((type) => {
      const issues = flattenIssues(results, type).sort(sortByPosition);

      if (issues.length === 0) {
        return [];
      }

      const title = pc.underline(`${KNIP_ISSUE_TITLES[type]} (${issues.length})`);

      return [[title, ...issues.map((issue) => formatRow(issue, knipOptions.cwd))].join('\n')];
    })
    .join('\n');

export const formatConfigurationHints = (knipOptions: TKnipOptions, results: Results): string => {
  const { configurationHints } = results;

  if (knipOptions.isDisableConfigHints || configurationHints.length === 0) {
    return '';
  }

  const rows = configurationHints.map(({ type, identifier, filePath }) => {
    const file = filePath ? `${toPosix(relative(knipOptions.cwd, filePath))}  ` : '';

    return `  ${file}${String(identifier)}  ${type}`;
  });

  return [pc.underline(`Configuration hints (${rows.length})`), ...rows].join('\n');
};

export const buildKnipReport = (knipOptions: TKnipOptions, results: Results): IKnipReport => {
  const types = includedTypes(knipOptions);
  const rows = new Map<string, TKnipRow>();

  for (const type of types) {
    for (const issue of flattenIssues(results, type)) {
      const file = toPosix(relative(knipOptions.cwd, issue.filePath));
      const row: TKnipRow = rows.get(file) ?? {
        file,
        ...Object.fromEntries(types.map((t) => [t, []])),
      };

      rows.set(file, row);

      const items = row[type] as (IKnipItem | IKnipItem[])[];

      if (type === 'duplicates' || type === 'cycles') {
        if (issue.symbols) {
          items.push(issue.symbols.map(toItem));
        }
      } else if (type === 'binaries') {
        items.push({ name: issue.symbol });
      } else {
        items.push(toItem(issue));
      }
    }
  }

  return { issues: [...rows.values()], suppressed: [] };
};
