import { TJscpdFormat } from '../modules/jscpd/types.ts';
import { IModuleJustifyDisableConfig } from '../modules/justify-disable/types.ts';
import { IModuleLint } from '../modules/lint/types.ts';
import { PERIODIC_TOOL_PACKAGES } from '../modules/periodic/types.ts';
import { IScanConfig } from '../modules/scan/types.ts';
import { IModuleSkillslintConfig } from '../modules/skillslint/types.ts';
import { TModuleStructurelintConfig } from '../modules/structurelint/types.ts';
import { TModuleStylelintConfig } from '../modules/stylelint/types.ts';

export type TPeriodicToolName = keyof typeof PERIODIC_TOOL_PACKAGES;

export enum EConfigType {
  CJS = 'CJS',
  ESM = 'ESM',
}

// QoqConfig is a published type name, kept without the `I` prefix interfaces otherwise need
export interface QoqConfig {
  srcPath?: string;
  // Overrides the CJS/ESM format auto-detected from the consumer's package.json
  // "type" field. Not offered by the wizard — explicit config authoring only.
  configType?: `${EConfigType}`;
  // Consent for anonymous usage stats. Undefined means "not asked yet" — an
  // interactive run prompts once and writes the answer back here.
  stats?: boolean;
  // Lets the qoq skill offer to file its retro's lessons, and problems in
  // experimental skill features, as previewed issues on `ladamczyk-it/qoq`.
  // Defaults to true; `false` stops any attempt. Separate from `stats`, which
  // promises a count and nothing more. The CLI reads it not at all.
  learning?: boolean;
  // Changed lines per stacked pull request `qoq execute` opens (default 1000);
  // `false` turns the pull requests off. The CLI reads it not at all.
  prLines?: number | false;
  // `false` hides the qoq skill hint printed after a failing run and the wizard.
  hints?: boolean;
  // Opt-ins for experimental features. The CLI itself acts on none of them; the
  // qoq skill reads them through `qoq config --json`.
  future?: {
    // `qoq execute` documents each delivered milestone through qoq-scribe.
    unstable_skill_docs?: boolean;
    // `qoq bump` plans from `qoq scan` too, not just the outdated report.
    unstable_skill_bump_with_scan?: boolean;
    // `qoq plan`/`replan` chart the plan before approval, and `qoq execute` charts
    // the scribe's docs when docs are on too — through qoq-artist.
    unstable_skill_diagrams?: boolean;
    // `qoq plan --tool <tracker>` may raise the approved plan in that tracker, and
    // `qoq execute --source <tracker>` may import from it. The flag alone is
    // refused: only `local` is tested.
    unstable_skill_plan_jira?: boolean;
    unstable_skill_plan_linear?: boolean;
    unstable_skill_plan_trello?: boolean;
    // `qoq sheriff`/`review`, and `qoq execute`'s sweeps and reviews, run that agent
    // on Antigravity (`agy`) first, falling back to Claude whenever its return
    // doesn't validate — as with --agy.
    unstable_skill_agy_sheriff?: boolean;
    unstable_skill_agy_review?: boolean;
    // `qoq execute`: qoq-test-advisor on agy. Config only, with the same fallback.
    unstable_skill_agy_test_advisor?: boolean;
    // `qoq plan`/`replan`: Explore on agy, and agy proposing the design for
    // qoq-architect to verify — as with --agy.
    unstable_skill_agy_explore?: boolean;
    unstable_skill_agy_architect?: boolean;
    // How the skill drives agy for the roles above: `acp` (default, `agy acp`,
    // JSON-RPC over stdio) or `ipc` (the bridge daemon over `agy -p`), for an A/B.
    unstable_skill_agy_transport?: 'ipc' | 'acp';
  };
  periodic?: {
    // days; 0 = every full run
    every?: number;
    tools?: TPeriodicToolName[];
  };
  scan?: IScanConfig;
  format?: { engine?: 'prettier' | 'oxfmt'; sources?: string[] };
  lint?: Partial<IModuleLint>;
  jscpd?: {
    format?: TJscpdFormat[];
    threshold?: number;
    ignore?: string[];
  };
  stylelint?: TModuleStylelintConfig;
  structurelint?: TModuleStructurelintConfig;
  skillslint?: IModuleSkillslintConfig;
  justifyDisable?: IModuleJustifyDisableConfig;
  knip?: {
    entry?: string[];
    project?: string[];
    ignore?: string[];
    ignoreDependencies?: string[];
    ignoreBinaries?: string[];
    ignoreFiles?: string[];
    ignoreMembers?: string[];
    ignoreUnresolved?: string[];
    // Extra Knip workspaces, passed to Knip's config verbatim — e.g. a nested app
    // with its own package.json that isn't an npm workspace.
    workspaces?: Record<string, Record<string, unknown>>;
  };
  configPaths?: {
    format?: string;
    lint?: string;
    stylelint?: string;
  };
}
