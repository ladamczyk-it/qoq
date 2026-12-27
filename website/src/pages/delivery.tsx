import type { ReactNode } from 'react';

import Head from '@docusaurus/Head';
import { PageMetadata } from '@docusaurus/theme-common';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';

import { Flow } from '../components/Flow';
import { InstallBlock } from '../components/InstallBlock';
import { Playback } from '../components/Playback';
import { Hero, PageFrame, Section, SectionLabel } from '../components/Section';
import { deliveryPerMilestone, deliveryPerTicket } from '../flows/delivery';
import { deliveryRun } from '../flows/delivery-run';

import styles from './delivery.module.css';

const TITLE = 'qoq delivery loop: plan, execute, gate every ticket';

const DESCRIPTION =
  'An AI quality gate for Claude Code: the qoq skill plans a spec into milestones and tickets, then delivers each test-first and gates it before commit.';

const KEYWORDS = [
  'AI quality gate',
  'Claude Code skill',
  'guardrails for AI coding agents',
  'AI code review gate',
];

const STAGES = [
  {
    name: 'Requirements',
    text: 'The spec you bring: what should be built and why.',
    url: '/docs/skills/qoq/plan',
  },
  {
    name: 'Grilling',
    text: 'Every open question in the spec is asked and answered before planning starts.',
    url: '/docs/skills/qoq/plan',
  },
  {
    name: 'Plan with qoq-architect',
    text: 'qoq-architect turns the answered spec into a plan with fixed Contracts.',
    url: '/docs/skills/qoq/plan',
  },
  {
    name: 'Acceptance criteria',
    text: 'Each ticket carries acceptance criteria written to be transcribed into assertions.',
    url: '/docs/skills/qoq/plan',
  },
  {
    name: 'qoq-test-advisor',
    text: 'Suggests, before any code exists, the realistic cases the criteria leave unsaid.',
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'qoq-developer',
    text: 'Turns each acceptance criterion into a failing test, then makes it pass.',
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'qoq fix',
    text: "The ticket's files must pass the qoq CLI's deterministic checks.",
    url: '/docs/skills/qoq/fix',
  },
  {
    name: 'qoq-test-reviewer',
    text: "A cold, read-only reviewer checks that the ticket's specs really test its criteria.",
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'Commit',
    text: 'Only a ticket that passed both gates reaches git history.',
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'qoq refactor',
    text: "Once every ticket is in, a refactor pass runs over the milestone's files.",
    url: '/docs/skills/qoq/refactor',
  },
  {
    name: 'Build + tests',
    text: 'The full build and test suite must pass on the whole milestone.',
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'qoq-sheriff',
    text: 'Sweeps the milestone for logic-level security problems a linter cannot see.',
    url: '/docs/skills/qoq/sheriff',
  },
  {
    name: 'qoq-reviewer',
    text: 'Judges the delivery against the plan on a Spec axis and a Standards axis.',
    url: '/docs/skills/qoq/review',
  },
  {
    name: 'Retro',
    text: 'Tickets that needed more than one attempt feed lessons back into the plan.',
    url: '/docs/skills/qoq/execute',
  },
  {
    name: 'Delivered',
    text: 'Committed, gated and reviewed work, ready for the next milestone.',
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
      <main>
        <PageFrame>
          <Hero
            eyebrow="qoq skill · delivery loop"
            pitch="A spec becomes milestones and tickets. Each ticket is written test-first and passes two gates before it is committed."
            pitchWidth="60ch"
            title={
              <>
                Plan, execute, <em>gate every ticket</em>
              </>
            }
          />
          <Section className={styles.rows}>
            <SectionLabel>Per ticket</SectionLabel>
            <Flow definition={deliveryPerTicket} />
            <SectionLabel>Per milestone</SectionLabel>
            <Flow definition={deliveryPerMilestone} />
          </Section>
          <Section>
            <Playback capture={deliveryRun} heading="Replay a real run" />
          </Section>
          <Section>
            <InstallBlock plugin="qoq" />
          </Section>
        </PageFrame>
      </main>
    </Layout>
  );
};

export default Delivery;
