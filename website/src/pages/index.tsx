import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import { PageMetadata } from '@docusaurus/theme-common';
import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';
import Layout from '@theme/Layout';

import { Flow } from '../components/Flow';
import { InstallBlock } from '../components/InstallBlock';
import { QoqAnimation } from '../components/QoqAnimation';
import {
  Hero,
  HeroAction,
  HeroActions,
  PageFrame,
  Section,
  SectionLabel,
} from '../components/Section';
import { homePipeline } from '../flows/home';

import styles from './index.module.css';

const TITLE = 'qoq: an AI quality gate for Claude Code and JS/TS';

const DESCRIPTION =
  'qoq is an AI quality gate for Claude Code: one CLI runs Oxfmt/Prettier, ESLint/Oxlint, Knip, JSCPD and Stylelint, and a skill turns it into a guarded delivery loop.';

const KEYWORDS = [
  'AI quality gate',
  'Claude Code skill',
  'guardrails for AI coding agents',
  'ESLint Prettier Knip in one CLI',
];

const FEATURES = [
  {
    eyebrow: 'CLI',
    title: 'One gate, every tool',
    to: '/docs/',
    text: 'Oxfmt/Prettier, ESLint/Oxlint, Knip, JSCPD and Stylelint behind one config, the same in CI and pre-push.',
    label: 'Terminal output of qoq --check on this repository',
    lines: [
      ['ok', '✔ Format — 0 unformatted (1.0s)'],
      ['ok', '✔ Lint — 0 errors, 0 warnings (9.1s)'],
      ['ok', '✔ Structurelint — 0 violations (0.1s)'],
      ['ok', '✔ Justify-disable — 0 unjustified (0.3s)'],
    ],
  },
  {
    eyebrow: 'Per ticket',
    title: 'Test-first, two gates per ticket',
    to: '/delivery',
    text: 'qoq-developer turns each criterion into a failing test, then qoq fix and a cold test reviewer gate the commit.',
    label: 'Gate results of one ticket',
    // Ticket 1.1's Log in .qoq/plans/2026-11-28-ai-quality-gate-site/m1-flow-and-delivery.md
    // (same lines as src/flows/delivery-run.ts).
    lines: [
      ['', 'qoq fix --skip-knip (scoped) PASS'],
      ['', 'qoq-test-reviewer APPROVED'],
      ['t', 'done — 9a002767'],
    ],
  },
  {
    eyebrow: 'Per milestone',
    title: 'Every milestone reviewed',
    to: '/delivery',
    text: 'A refactor pass, the full suite, a security sweep and a spec + standards review before anything is called delivered.',
    label: 'Gate results of one milestone',
    // Milestone 1's Outcome block in .qoq/plans/2026-11-28-ai-quality-gate-site/m1-flow-and-delivery.md.
    lines: [
      ['', 'refactor green base PASS after 1 fix'],
      ['', 'suite npm test 645 passed / 0 failed'],
      ['ok', 'sheriff clean'],
      ['w', 'review spec 1 low (R1), standards 1 low (RS1)'],
    ],
  },
  {
    eyebrow: 'qoq-fullstack',
    title: 'Many repos, one feature',
    to: '/fullstack',
    text: "qoq-fullstack plans the business side once and runs each repo's own qoq loop in parallel.",
    label: 'Status of the repos in one feature',
    // The docs-site feature (cli-projects/feature/docs-site): repos from feature.json, status from
    // the master milestones table of brd.md, read 2026-11-29. The feature has no cross-repo dependency.
    lines: [
      ['', 'justify-disable  M1 delivered 2026-11-22, M2 todo'],
      ['', 'outdated         M1 delivered 2026-11-22, M2 todo'],
      ['', 'skillslint       M1 delivered 2026-11-22, M2 todo'],
    ],
  },
];

const TOOLS = [
  ['Oxfmt / Prettier', 'format'],
  ['ESLint / Oxlint', 'lint'],
  ['Knip', 'knip'],
  ['JSCPD', 'jscpd'],
  ['Stylelint', 'stylelint'],
  ['Structurelint', 'structurelint'],
  ['Skillslint', 'skillslint'],
  ['Justify-disable', 'justify-disable'],
  ['outdated (periodic)', 'periodic-tools'],
  ['check-engine (periodic)', 'periodic-tools'],
  ['check-target (periodic)', 'periodic-tools'],
];

const Home = (): ReactNode => (
  <Layout>
    <PageMetadata
      description={DESCRIPTION}
      image="/img/og/home.png"
      keywords={KEYWORDS}
      title={TITLE}
    />
    <main>
      <PageFrame>
        <Hero
          aside={
            <div className={styles.aside}>
              <QoqAnimation />
            </div>
          }
          eyebrow="qoq · quality over quantity"
          pitch="One CLI checks your repo. The qoq skill plans, delivers and gates every ticket with it."
          title={
            <>
              The <em>AI quality gate</em> for Claude Code
            </>
          }
        >
          <HeroActions>
            <HeroAction to="/docs/">Get started →</HeroAction>
            <HeroAction to="/delivery">How delivery works</HeroAction>
          </HeroActions>
          <InstallBlock plugin="qoq" />
        </Hero>
        <Section>
          <SectionLabel>How a ticket ships</SectionLabel>
          <div className={styles.strip}>
            <Flow definition={homePipeline} />
          </div>
        </Section>
        <Section className={styles.flush}>
          <div className={styles.intro} data-intro="">
            <h2>Agents write the code. qoq decides if it ships.</h2>
            <p>Deterministic checks first, judgement second, a record of both.</p>
          </div>
        </Section>
        <Section className={styles.flush}>
          <div className={styles.cells} data-features="">
            {FEATURES.map(({ eyebrow, title, to, text, label, lines }) => (
              <div className={styles.cell} data-feature="" key={eyebrow}>
                <div className={styles.eyebrow}>{eyebrow}</div>
                <h3>
                  <Link className={styles.cellLink} to={to}>
                    {title}
                  </Link>
                </h3>
                <p>{text}</p>
                <div className={styles.band}>
                  <TerminalWindow className={styles.term} label={label}>
                    <pre className={styles.pre}>
                      {lines.map(([tone, line]) => (
                        <span className={styles[tone]} key={line}>
                          {line}
                          {'\n'}
                        </span>
                      ))}
                    </pre>
                  </TerminalWindow>
                </div>
              </div>
            ))}
          </div>
        </Section>
        <Section>
          <SectionLabel>Included tools</SectionLabel>
          <div className={styles.tools}>
            {TOOLS.map(([name, id]) => (
              <Link key={name} to={`/docs/configuration#${id}`}>
                {name}
              </Link>
            ))}
          </div>
        </Section>
      </PageFrame>
    </main>
  </Layout>
);

export default Home;
