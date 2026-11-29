import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import { PageMetadata } from '@docusaurus/theme-common';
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

const TITLE = 'qoq: an AI quality gate for Claude Code and JavaScript/TypeScript projects';

const DESCRIPTION =
  'qoq is an AI quality gate for Claude Code: one CLI runs Prettier, ESLint, Knip, JSCPD, Stylelint and npm checks and exits non-zero on findings, and the qoq skill turns it into a guarded delivery loop whose fix gate ends on pass or fail.';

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
        <Section>
          <h2>Included tools</h2>
          <ul>
            {TOOLS.map(({ name, url, role }) => (
              <li key={name}>
                <Link to={url}>{name}</Link>: {role}
              </li>
            ))}
          </ul>
        </Section>
      </PageFrame>
    </main>
  </Layout>
);

export default Home;
