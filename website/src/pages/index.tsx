import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import { PageMetadata } from '@docusaurus/theme-common';
import { HomePage } from '@internal/docusaurus-theme/HomePage';
import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';

import { Flow } from '../components/Flow';
import { QoqAnimation } from '../components/QoqAnimation';
import { homePipeline } from '../flows/home';

const TITLE = 'qoq: an AI quality gate for Claude Code and JavaScript/TypeScript projects';

const DESCRIPTION =
  'qoq is an AI quality gate for Claude Code: one CLI runs Prettier, ESLint, Knip, JSCPD, Stylelint and npm checks to a single PASS/FAIL verdict, and the qoq skill turns it into a guarded delivery loop.';

const KEYWORDS = [
  'AI quality gate',
  'Claude Code skill',
  'guardrails for AI coding agents',
  'ESLint Prettier Knip in one CLI',
];

const TOOLS = [
  {
    name: 'Outdated',
    url: 'https://outdated.adamczyk.ovh/',
    role: 'the dependency check of qoq --check, and the report behind the /qoq bump skill.',
  },
  {
    name: 'Structurelint',
    url: 'https://structurelint.adamczyk.ovh/',
    role: 'optional: validates file and folder structure against your rules.',
  },
  {
    name: 'Skillslint',
    url: 'https://skillslint.adamczyk.ovh/',
    role: 'optional: lints and scores Agent Skills (SKILL.md).',
  },
  {
    name: 'Justify-disable',
    url: 'https://justify-disable.adamczyk.ovh/',
    role: 'optional: requires a written reason for every eslint-disable and stylelint-disable.',
  },
];

const FEATURES = [
  {
    title: 'The gate',
    description: (
      <>
        <code>qoq --check</code> runs Prettier, ESLint, Knip, JSCPD, Stylelint and npm-outdated
        behind one config and ends on one PASS/FAIL verdict, the same in CI and pre-push.{' '}
        <Link to="/docs/">Read the docs</Link>
      </>
    ),
  },
  {
    title: 'The delivery loop',
    description: (
      <>
        The <code>qoq</code> skill plans work into milestones and tickets, delivers each ticket
        under TDD and holds it to the gate before it is committed.{' '}
        <Link to="/delivery">See the delivery loop</Link>
      </>
    ),
  },
  {
    title: 'Multi-repo delivery',
    description: (
      <>
        <code>qoq-fullstack</code> runs every repo&apos;s own qoq plan in parallel and unblocks a
        repo once the milestone it depends on is delivered.{' '}
        <Link to="/fullstack">See multi-repo delivery</Link>
      </>
    ),
  },
];

const OPENER = (
  <>
    The qoq CLI is the deterministic gate: one command runs Prettier, ESLint, Knip, JSCPD, Stylelint
    and more, ending on a single PASS/FAIL verdict. The <code>qoq</code> skill turns it into a{' '}
    <Link to="/delivery">guarded delivery loop</Link> of milestones and tickets, and{' '}
    <code>qoq-fullstack</code> runs that loop <Link to="/fullstack">in parallel across repos</Link>.
  </>
);

const INSTALL_COMMANDS = [
  '/plugin marketplace add DietrichGebert/ponytail',
  '/plugin marketplace add ladamczyk-it/qoq',
  '/plugin install qoq@qoq-agent-skills',
];

const Home = (): ReactNode => (
  <HomePage
    features={FEATURES}
    heading="AI quality gate for Claude Code"
    install="npx -y @ladamczyk/qoq-cli --init"
    opener={OPENER}
  >
    <PageMetadata
      description={DESCRIPTION}
      image="/img/og/home.png"
      keywords={KEYWORDS}
      title={TITLE}
    />
    <QoqAnimation />
    <section className="container margin-vert--lg">
      <h2>How a ticket ships</h2>
      <Flow definition={homePipeline} />
      <p>
        <Link to="/delivery">See the delivery loop</Link>
      </p>
    </section>
    <section className="container margin-vert--lg">
      <h2>Included tools</h2>
      <ul>
        {TOOLS.map(({ name, url, role }) => (
          <li key={name}>
            <Link to={url}>{name}</Link>: {role}
          </li>
        ))}
      </ul>
    </section>
    <section className="container margin-vert--lg">
      <h2>Install the Claude Code plugin</h2>
      <TerminalWindow
        label={`Install commands: ${INSTALL_COMMANDS.join(', ')}`}
        title="Claude Code"
      >
        {INSTALL_COMMANDS.map((command) => (
          <div key={command}>{command}</div>
        ))}
      </TerminalWindow>
      <p>
        <Link to="/why">Why qoq?</Link>
      </p>
    </section>
  </HomePage>
);

export default Home;
