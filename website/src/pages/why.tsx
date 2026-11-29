import type { ReactNode } from 'react';

import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import { PageMetadata } from '@docusaurus/theme-common';
import Layout from '@theme/Layout';

import { InstallBlock } from '../components/InstallBlock';
import { Hero, HeroAction, HeroActions, PageFrame, Section } from '../components/Section';

import styles from './why.module.css';

const TITLE = 'Why qoq: what Claude Code and a hand-wired toolchain leave out';

const DESCRIPTION =
  'Why qoq: an AI quality gate and guardrails for AI coding agents, compared with Claude Code out of the box and a hand-wired ESLint, Prettier and Knip toolchain.';

const KEYWORDS = [
  'AI quality gate',
  'guardrails for AI coding agents',
  'Claude Code skill',
  'ESLint Prettier Knip in one CLI',
];

type TMark = 'no' | 'partial' | 'yes';

interface ICell {
  mark: TMark;
  text: string;
}

const ROWS: {
  capability: string;
  claudeCode: ICell;
  toolchain: ICell;
  qoq: ICell & { url: string; linkText: string };
}[] = [
  {
    capability: 'One PASS/FAIL verdict over every tool',
    claudeCode: { mark: 'partial', text: 'hooks run the commands you wire' },
    toolchain: { mark: 'partial', text: 'each tool reports separately' },
    qoq: {
      mark: 'yes',
      text: '/qoq fix ends on one verdict',
      url: '/docs/skills/qoq/fix',
      linkText: 'fix docs →',
    },
  },
  {
    capability: 'Tickets written test-first, specs reviewed before commit',
    claudeCode: { mark: 'partial', text: 'when you ask for it' },
    toolchain: { mark: 'no', text: 'out of scope' },
    qoq: {
      mark: 'yes',
      text: 'qoq-developer + qoq-test-reviewer',
      url: '/docs/skills/qoq/execute',
      linkText: 'execute docs →',
    },
  },
  {
    capability: 'Spec → milestones → tickets with assertable criteria',
    claudeCode: { mark: 'partial', text: 'plan mode drafts a plan' },
    toolchain: { mark: 'no', text: 'out of scope' },
    qoq: {
      mark: 'yes',
      text: 'qoq plan',
      url: '/docs/skills/qoq/plan',
      linkText: 'plan docs →',
    },
  },
  {
    capability: 'Milestone gate: refactor, security, spec + standards review',
    claudeCode: { mark: 'partial', text: 'subagents, when asked' },
    toolchain: { mark: 'no', text: 'out of scope' },
    qoq: {
      mark: 'yes',
      text: 'refactor, qoq-sheriff, qoq-reviewer',
      url: '/docs/skills/qoq/review',
      linkText: 'review docs →',
    },
  },
  {
    capability: 'One config, every tool, regenerated each run',
    claudeCode: { mark: 'no', text: 'out of scope' },
    toolchain: { mark: 'partial', text: 'a config per tool, wired by hand' },
    qoq: {
      mark: 'yes',
      text: 'one qoq.config',
      url: '/docs/configuration',
      linkText: 'configuration →',
    },
  },
  {
    capability: 'Parallel multi-repo delivery',
    claudeCode: { mark: 'partial', text: 'one session per repo, by hand' },
    toolchain: { mark: 'no', text: 'out of scope' },
    qoq: {
      mark: 'yes',
      text: 'qoq-fullstack',
      url: '/docs/skills/qoq-fullstack',
      linkText: 'fullstack docs →',
    },
  },
];

const MARKS: Record<TMark, { glyph: string; label: string }> = {
  yes: { glyph: '✓', label: 'yes' },
  partial: { glyph: 'partial', label: 'partial' },
  no: { glyph: '—', label: 'no' },
};

const renderCell = ({
  column,
  cell,
  className,
  children,
}: {
  column: string;
  cell: ICell;
  className?: string;
  children?: ReactNode;
}): ReactNode => (
  <td className={className} data-column={column} data-mark={cell.mark}>
    <span className={styles[cell.mark]}>
      <span aria-hidden="true">{MARKS[cell.mark].glyph}</span>
      <span className={styles.hidden} data-mark-label="">
        {MARKS[cell.mark].label}
      </span>
    </span>
    {cell.text}
    {children}
  </td>
);

const FAQ = [
  {
    question: 'Does qoq replace ESLint?',
    answer:
      'No. qoq runs ESLint, Prettier, Knip, JSCPD, Stylelint and more behind one CLI with curated presets; the tools themselves stay.',
  },
  {
    question: 'Do I need Claude Code to use the CLI?',
    answer:
      'No. The CLI runs on its own, in CI or a git hook. The Claude Code skill is a separate plugin that uses the CLI as its gate.',
  },
  {
    question: 'What does the gate check?',
    answer:
      'Formatting, lint, dead code, duplication, styles and whatever else your qoq config enables, ending on a single PASS or FAIL.',
  },
  {
    question: 'Can it work across several repos?',
    answer:
      "Yes. The qoq-fullstack skill runs every repo's own qoq plan in parallel and unblocks a repo once the milestone it depends on is delivered.",
  },
  {
    question: 'Is it free?',
    answer: 'Yes. qoq is open source under the MIT license.',
  },
];

const FAQ_PAGE = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(({ question, answer }) => ({
    '@type': 'Question',
    name: question,
    acceptedAnswer: { '@type': 'Answer', text: answer },
  })),
};

const Why = (): ReactNode => (
  <Layout>
    <PageMetadata
      description={DESCRIPTION}
      image="/img/og/why.png"
      keywords={KEYWORDS}
      title={TITLE}
    />
    <Head>
      <script type="application/ld+json">{JSON.stringify(FAQ_PAGE)}</script>
    </Head>
    <main>
      <PageFrame>
        <Hero
          eyebrow="why qoq"
          pitch="Claude Code plans, delegates and runs hooks. qoq adds a deterministic gate, a test-first delivery loop around it, and a written record of every verdict."
          pitchWidth="62ch"
          title={
            <>
              A gate, a loop and <em>a record</em> <br />
              on top of Claude Code
            </>
          }
        >
          <HeroActions>
            <HeroAction to="/docs/">Get started →</HeroAction>
            <HeroAction to="/docs/skills/qoq/">Read the docs</HeroAction>
          </HeroActions>
        </Hero>
        <Section className={styles.tableSection}>
          <div className={styles.wrapper} data-comparison-wrapper="">
            <table className={styles.comparison}>
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col">Claude Code on its own</th>
                  <th scope="col">Hand-wired toolchain</th>
                  <th className={styles.qoq} scope="col">
                    qoq
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map(({ capability, claudeCode, toolchain, qoq }) => (
                  <tr key={capability}>
                    <th scope="row">{capability}</th>
                    {renderCell({ cell: claudeCode, column: 'claude-code' })}
                    {renderCell({ cell: toolchain, column: 'toolchain' })}
                    {renderCell({
                      cell: qoq,
                      className: styles.qoq,
                      column: 'qoq',
                      children: <Link to={qoq.url}>{qoq.linkText}</Link>,
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        <Section>
          <h2>FAQ</h2>
          {FAQ.map(({ question, answer }) => (
            <section key={question}>
              <h3>{question}</h3>
              <p>{answer}</p>
            </section>
          ))}
        </Section>
        <Section>
          <InstallBlock plugin="qoq" />
        </Section>
      </PageFrame>
    </main>
  </Layout>
);

export default Why;
