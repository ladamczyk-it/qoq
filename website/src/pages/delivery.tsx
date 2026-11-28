import type { ReactNode } from 'react';

import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import { PageMetadata } from '@docusaurus/theme-common';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';
import Layout from '@theme/Layout';

import { Flow } from '../components/Flow';
import { delivery } from '../flows/delivery';
import { deliveryRun } from '../flows/delivery-run';

const TITLE = 'qoq delivery loop: plan, execute, gate every ticket';

const DESCRIPTION =
  'An AI quality gate for Claude Code: the qoq Claude Code skill plans a spec into milestones and tickets, delivers each ticket test-first and gates it with the qoq CLI before it is committed.';

const KEYWORDS = [
  'AI quality gate',
  'Claude Code skill',
  'guardrails for AI coding agents',
  'AI code review gate',
];

const STAGES = [
  {
    name: 'Plan',
    text: 'A spec is grilled into a plan of milestones and tickets, each ticket carrying acceptance criteria written as assertions.',
    url: '/docs/skills/qoq/plan',
  },
  {
    name: 'Deliver each ticket test-first',
    text: 'Each ticket goes to a qoq-developer, which turns its acceptance criteria into failing tests and then makes them pass.',
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'Gate 1: qoq fix',
    text: "The ticket's files must pass qoq fix, the CLI's deterministic check of formatting, lint, duplication and more.",
    url: '/docs/skills/qoq/fix',
  },
  {
    name: 'Gate 2: qoq-test-reviewer',
    text: "A cold, read-only qoq-test-reviewer checks that the ticket's specs actually test its criteria. Only then is the ticket committed.",
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'Milestone refactor, build and suite',
    text: "Once every ticket of a milestone is in, a refactor pass runs over the milestone's files, then the full build and test suite.",
    url: '/docs/skills/qoq/refactor',
  },
  {
    name: 'Security sweep: qoq-sheriff',
    text: 'qoq-sheriff sweeps the milestone for logic-level security problems a linter cannot see.',
    url: '/docs/skills/qoq/sheriff',
  },
  {
    name: 'Spec and standards review: qoq-reviewer',
    text: 'qoq-reviewer judges the delivery against the plan on a Spec axis and a Standards axis.',
    url: '/docs/skills/qoq/review',
  },
  {
    name: 'Retro',
    text: 'Tickets that needed more than one attempt feed a retro, whose lessons go back into the plan.',
    url: '/docs/skills/qoq/execute',
  },
];

const howTo = (siteUrl: string): object => ({
  '@context': 'https://schema.org',
  '@type': 'HowTo',
  name: TITLE,
  description: DESCRIPTION,
  step: STAGES.map(({ name, text, url }, index) => ({
    '@type': 'HowToStep',
    position: index + 1,
    name,
    text,
    url: `${siteUrl}${url}`,
  })),
});

const INSTALL_COMMANDS = [
  '/plugin marketplace add DietrichGebert/ponytail',
  '/plugin marketplace add ladamczyk-it/qoq',
  '/plugin install qoq@qoq-agent-skills',
];

const Delivery = (): ReactNode => {
  const { siteConfig } = useDocusaurusContext();

  return (
    <Layout>
      <PageMetadata
        description={DESCRIPTION}
        image="/img/og/delivery.png"
        keywords={KEYWORDS}
        title={TITLE}
      />
      <Head>
        <script type="application/ld+json">{JSON.stringify(howTo(siteConfig.url))}</script>
      </Head>
      <main className="container margin-vert--lg">
        <h1>{TITLE}</h1>
        <p>
          Guardrails for AI coding agents, not another lint helper: the{' '}
          <Link to="/docs/skills/qoq/">qoq Claude Code skill</Link> is a delivery loop that uses the
          qoq CLI as its deterministic AI quality gate. Nothing an agent writes is committed until
          it has passed that gate and an AI code review gate on its tests.
        </p>
        <ol>
          {STAGES.map(({ name, text, url }) => (
            <li key={name}>
              <Link to={url}>{name}</Link>: {text}
            </li>
          ))}
        </ol>
        <Flow definition={delivery} playback={deliveryRun} />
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
          <Link to="/docs/skills/qoq/">Read the docs</Link>
        </p>
      </main>
    </Layout>
  );
};

export default Delivery;
