import type { CSSProperties, ReactNode } from 'react';

import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';

import styles from './styles.module.css';

/**
 * Captured from `npm run qoq:check -- --skip-outdated` in this repo on 2026-12-20
 * with qoq v8.0.0-rc (Oxfmt, Oxlint, parallel worker pool), ANSI codes stripped;
 * the command exited 0. Shows the settled summary rows and wall-clock footer.
 */
// Its length (17) is hard-coded in styles.module.css: `.prompt`'s width and
// `@keyframes type` (`width` and `steps()`). Change them with it.
const PROMPT = '$ npx qoq --check';

// Delay slots the prompt's typing takes before the first result line may appear.
const TYPING_SLOTS = 2;

const LINES = [
  { text: '✔ Knip — 0 issues (1.7s)', className: styles.ok },
  { text: '✔ Format — 0 unformatted (1.1s)', className: styles.ok },
  { text: '✔ Lint — 0 errors, 0 warnings (6.4s)', className: styles.ok },
  { text: '✔ JSCPD — 0.82% dup (0.1s)', className: styles.ok },
  { text: '✔ Structurelint — 0 violations (<0.1s)', className: styles.ok },
  { text: '✔ Skillslint — 0 problems (2.7s)', className: styles.ok },
  { text: '✔ Justify-disable — 0 unjustified (0.3s)', className: styles.ok },
  { text: '⊘ Check-engine — skipped: not due (<0.1s)', className: styles.muted },
  { text: '-------------------------', className: styles.tool },
  {
    text: 'Total execution time: 10.0s · sum of tools 12.4s · saved 2.5s',
    className: styles.tool,
  },
  { text: 'Run "qoq logs <tool>" to inspect full output', className: styles.muted },
];

const LABEL = 'Animation: qoq --check runs each tool and reports its result.';

export const QoqAnimation = (): ReactNode => (
  <TerminalWindow className={styles.wrapper} label={LABEL}>
    <div className={styles.terminal}>
      <div className={styles.prompt}>{PROMPT}</div>
      {LINES.map(({ text, className }, i) => (
        <div
          key={text}
          className={`${styles.line} ${className}`}
          style={{ '--i': i + TYPING_SLOTS } as CSSProperties}
        >
          {text}
        </div>
      ))}
    </div>
  </TerminalWindow>
);
