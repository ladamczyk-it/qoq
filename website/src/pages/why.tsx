import type { ReactNode } from 'react';

import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import { PageMetadata } from '@docusaurus/theme-common';
import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';
import Layout from '@theme/Layout';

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

const ROWS = [
  {
    capability: "A deterministic PASS/FAIL gate the agent can't talk past",
    claudeCode: 'Hooks can run a command, but nothing turns its output into a verdict',
    toolchain: 'Each tool reports on its own; there is no single verdict',
    qoq: { text: 'qoq fix ends on one PASS/FAIL verdict', url: '/docs/skills/qoq/fix' },
  },
  {
    capability:
      'Every ticket written test-first, its specs approved by a separate test reviewer before commit',
    claudeCode: 'Tests are written when asked for, and nobody else reviews them',
    toolchain: 'Out of scope: a linter has no opinion on whether a test tests anything',
    qoq: {
      text: 'Red → green per criterion, then qoq-test-reviewer',
      url: '/docs/skills/qoq/execute',
    },
  },
  {
    capability: 'Spec → milestones → tickets with acceptance criteria as assertions',
    claudeCode: 'Plan mode drafts a plan, without tickets or assertable criteria',
    toolchain: 'Out of scope',
    qoq: { text: 'qoq plan', url: '/docs/skills/qoq/plan' },
  },
  {
    capability: 'Milestone gate: refactor pass, security sweep, spec and standards review',
    claudeCode: 'Subagents can review, when someone asks for one',
    toolchain: 'Out of scope',
    qoq: {
      text: 'The refactor pass, then qoq-sheriff and qoq-reviewer',
      url: '/docs/skills/qoq/execute',
    },
  },
  {
    capability: "Each ticket's delivery outcome recalibrates model tiers for the next plan",
    claudeCode: 'Out of scope',
    toolchain: 'Out of scope',
    qoq: {
      text: 'Every finished ticket reports its outcome to the estimator',
      url: '/docs/skills/qoq/execute',
    },
  },
  {
    capability: 'One config, every tool, regenerated on every run',
    claudeCode: 'Out of scope',
    toolchain: 'A config file per tool, wired together with husky and lint-staged by hand',
    qoq: { text: 'One qoq.config', url: '/docs/configuration' },
  },
  {
    capability: 'Parallel multi-repo delivery with dependency unblocking',
    claudeCode: 'One session per repo, coordinated by hand',
    toolchain: 'Out of scope',
    qoq: { text: 'qoq-fullstack', url: '/docs/skills/qoq-fullstack' },
  },
];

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

const INSTALL_COMMANDS = [
  '/plugin marketplace add DietrichGebert/ponytail',
  '/plugin marketplace add ladamczyk-it/qoq',
  '/plugin install qoq@qoq-agent-skills',
];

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
    <main className="container margin-vert--lg">
      <h1>{TITLE}</h1>
      <p>
        Claude Code out of the box can plan, delegate to subagents and run hooks, but nothing in it
        stops an agent from committing work that fails a check. A hand-wired toolchain checks the
        code, but leaves the delivery around it to you. qoq is a guarded delivery loop with one CLI
        as its deterministic gate.
      </p>
      <table className={styles.comparison}>
        <thead>
          <tr>
            <th scope="col">Capability</th>
            <th scope="col">Claude Code out of the box</th>
            <th scope="col">A hand-wired toolchain</th>
            <th scope="col">qoq</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(({ capability, claudeCode, toolchain, qoq }) => (
            <tr key={capability}>
              <th scope="row">{capability}</th>
              <td>{claudeCode}</td>
              <td>{toolchain}</td>
              <td>
                <Link to={qoq.url}>{qoq.text}</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>FAQ</h2>
      {FAQ.map(({ question, answer }) => (
        <section key={question}>
          <h3>{question}</h3>
          <p>{answer}</p>
        </section>
      ))}
      <h2>Install</h2>
      <TerminalWindow
        label={`Install commands: ${INSTALL_COMMANDS.join(', ')}`}
        title="Claude Code"
      >
        {INSTALL_COMMANDS.map((command) => (
          <div key={command}>{command}</div>
        ))}
      </TerminalWindow>
      <p>
        <Link to="/docs/">Read the docs</Link>
      </p>
    </main>
  </Layout>
);

export default Why;
