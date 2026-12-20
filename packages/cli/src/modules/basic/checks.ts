import isEqual from 'react-fast-compare';

import { DEFAULT_SRC } from '../../helpers/constants.ts';
import { QoqConfig } from '../../helpers/types.ts';
import { DEFAULT_FORMAT_ENGINE, getFormatConfigPath } from '../format/types.ts';
import { JscpdConfigHandler } from '../jscpd/JscpdConfigHandler.ts';
import { DEFAULT_LINT_ENGINE, getLintConfigPath } from '../lint/types.ts';
import { PeriodicConfigHandler } from '../periodic/PeriodicConfigHandler.ts';
import { StylelintConfigHandler } from '../stylelint/StylelintConfigHandler.ts';

// Stylelint and justify-disable have no standalone default constant in their handlers.
const STYLELINT_DEFAULT_STRICT = false;
const JUSTIFY_DISABLE_DEFAULT_SEVERITY = 'off';
const DEFAULT_HINTS = true;

type TRuleSeverity = 0 | 1 | 2 | 'off' | 'warn' | 'error' | (string & {});
type TRuleEntry = TRuleSeverity | [TRuleSeverity, ...unknown[]];
export type TRulesRecord = Record<string, TRuleEntry>;

type TRedundancyReason = 'default' | 'base-config' | 'removed';

export interface IRedundancyWarning {
  tool: string;
  path: string;
  value: string;
  reason: TRedundancyReason;
  // Only set for `base-config` warnings — the qoq-eslint-v9-* or qoq-oxlint-* template
  // the rule is already declared in.
  template?: string;
}

const NUMERIC_SEVERITY: Record<number, string> = { 0: 'off', 1: 'warn', 2: 'error' };

// Collapse ESLint's interchangeable severities to a single canonical string so a
// user-supplied `0`/`'off'` compares equal to a template's `'off'`/`0`.
const normalizeSeverity = (severity: unknown): string | undefined => {
  if (typeof severity === 'number') {
    return NUMERIC_SEVERITY[severity];
  }

  if (typeof severity === 'string') {
    return severity.toLowerCase();
  }

  return undefined;
};

// Normalize a rule entry to `[severity, ...options]` with a canonical severity so
// shorthand (`'off'`) and array (`['off']`) forms compare equal.
export const normalizeRuleEntry = (entry: unknown): [string | undefined, ...unknown[]] => {
  const [severity, ...options] = Array.isArray(entry) ? entry : [entry];

  return [normalizeSeverity(severity), ...options];
};

export const areRulesEqual = (a: unknown, b: unknown): boolean =>
  isEqual(normalizeRuleEntry(a), normalizeRuleEntry(b));

const formatValue = (value: unknown): string => JSON.stringify(value);

const defaultWarning = (tool: string, path: string, value: unknown): IRedundancyWarning => ({
  tool,
  path,
  value: formatValue(value),
  reason: 'default',
});

const collectConfigPathRedundancies = (config: QoqConfig): IRedundancyWarning[] => {
  const warnings: IRedundancyWarning[] = [];
  const { configPaths } = config;

  if (!configPaths) {
    return warnings;
  }

  if (configPaths.lint === getLintConfigPath(config.lint?.engine)) {
    warnings.push(defaultWarning('lint', 'configPaths.lint', configPaths.lint));
  }

  if (configPaths.format === getFormatConfigPath(config.format?.engine)) {
    warnings.push(defaultWarning('format', 'configPaths.format', configPaths.format));
  }

  if (configPaths.stylelint === StylelintConfigHandler.CONFIG_FILE_PATH) {
    warnings.push(defaultWarning('stylelint', 'configPaths.stylelint', configPaths.stylelint));
  }

  return warnings;
};

const collectDefaultRedundancies = (config: QoqConfig): IRedundancyWarning[] => {
  const warnings: IRedundancyWarning[] = [];

  if (config.srcPath === DEFAULT_SRC) {
    warnings.push(defaultWarning('basic', 'srcPath', config.srcPath));
  }

  if (config.hints === DEFAULT_HINTS) {
    warnings.push(defaultWarning('basic', 'hints', config.hints));
  }

  if (config.lint?.engine === DEFAULT_LINT_ENGINE) {
    warnings.push(defaultWarning('lint', 'lint.engine', config.lint.engine));
  }

  if (config.format?.engine === DEFAULT_FORMAT_ENGINE) {
    warnings.push(defaultWarning('format', 'format.engine', config.format.engine));
  }

  if (isEqual(config.format?.sources, [config.srcPath ?? DEFAULT_SRC])) {
    warnings.push(defaultWarning('format', 'format.sources', config.format?.sources));
  }

  if (config.periodic?.every === PeriodicConfigHandler.DEFAULT_PERIOD_IN_DAYS) {
    warnings.push(defaultWarning('periodic', 'periodic.every', config.periodic.every));
  }

  if (config.jscpd?.threshold === JscpdConfigHandler.DEFAULT_THRESHOLD) {
    warnings.push(defaultWarning('jscpd', 'jscpd.threshold', config.jscpd.threshold));
  }

  // `stylelint` is an optional tool, but `strict` is not what activates it — its
  // `template`/`pattern` is. So `strict: false` is safely droppable while the block
  // (and the check) stays alive, which makes it genuinely redundant.
  if (config.stylelint?.strict === STYLELINT_DEFAULT_STRICT) {
    warnings.push(defaultWarning('stylelint', 'stylelint.strict', config.stylelint.strict));
  }

  if (config.justifyDisable?.severity === JUSTIFY_DISABLE_DEFAULT_SEVERITY) {
    warnings.push(
      defaultWarning('justifyDisable', 'justifyDisable.severity', config.justifyDisable.severity)
    );
  }

  warnings.push(...collectConfigPathRedundancies(config));

  return warnings;
};

// Compare each user-authored tool block against the defaults applied in the
// matching getModulesFromConfig, plus each lint rule against the base rules of
// the qoq-eslint-v9-* or qoq-oxlint-* template that entry declares.
export const collectRedundancies = (
  config: QoqConfig,
  baseRulesByIndex: Record<number, TRulesRecord | undefined> = {}
): IRedundancyWarning[] => {
  const warnings: IRedundancyWarning[] = [];

  // npm left QoqConfig, so a leftover block is untyped and is never a default to match.
  if (Object.hasOwn(config, 'npm')) {
    warnings.push({
      tool: 'npm',
      path: 'npm',
      value: formatValue((config as Record<string, unknown>).npm),
      reason: 'removed',
    });
  }

  warnings.push(...collectDefaultRedundancies(config));

  // Deliberately NOT checking `skillslint.path`: skillslint is an optional tool
  // activated solely by its block, and `path` is the required activating key —
  // remove it and the check can no longer run. Equal to the default or not, it is
  // mandatory, so it is never redundant. The same exemption applies to any future
  // optional tool's activation key. `periodic.tools` is one too: it is what turns the
  // periodic tools on, so it is never flagged either.

  (config.lint?.configs ?? []).forEach((entry, index) => {
    const baseRules = baseRulesByIndex[index];
    const rules = entry.rules as TRulesRecord | undefined;
    const { template } = entry;

    // Without a template there are no resolved base rules to compare against, so
    // the guard also narrows `template` to a defined string for the warning below.
    if (!baseRules || !rules || !template) {
      return;
    }

    Object.keys(rules).forEach((ruleName) => {
      if (
        Object.hasOwn(baseRules, ruleName) &&
        areRulesEqual(rules[ruleName], baseRules[ruleName])
      ) {
        warnings.push({
          tool: 'lint',
          path: `lint.configs[${index}].rules.${ruleName}`,
          value: formatValue(rules[ruleName]),
          reason: 'base-config',
          template,
        });
      }
    });
  });

  return warnings;
};
