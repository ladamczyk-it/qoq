import type { ReactNode } from 'react';

import { PageMetadata } from '@docusaurus/theme-common';
import Layout from '@theme/Layout';

import { Flow } from '../components/Flow';
import { InstallBlock } from '../components/InstallBlock';
import { Playback } from '../components/Playback';
import { Hero, PageFrame, Section, SectionLabel } from '../components/Section';
import { fullstackInputs, fullstackLanes, fullstackOutputs } from '../flows/fullstack';
import { fullstackRun } from '../flows/fullstack-run';

import styles from './fullstack.module.css';

const LANES = ['A', 'B', 'C'];

const TITLE = 'qoq-fullstack: parallel, guarded delivery across repos';

const DESCRIPTION =
  "Multi-repo feature delivery with Claude Code: the qoq-fullstack skill turns one feature into a business-only BRD, then runs every repo's own qoq plan and execute as parallel AI agents, each behind its AI quality gate.";

const KEYWORDS = [
  'multi-repo feature delivery',
  'AI quality gate',
  'Claude Code skill',
  'parallel AI agents',
];

const Fullstack = (): ReactNode => (
  <Layout>
    <PageMetadata
      description={DESCRIPTION}
      image="/img/og/fullstack.png"
      keywords={KEYWORDS}
      title={TITLE}
    />
    <main>
      <PageFrame>
        <Hero
          eyebrow="qoq-fullstack · many repos"
          pitch="One feature becomes a business-only BRD. Each repo plans and delivers its share in its own qoq session; a master milestone is delivered only when its integration check passes."
          title={
            <>
              Parallel, <em>guarded delivery</em> across repos
            </>
          }
        />
        <Section>
          <SectionLabel>One feature</SectionLabel>
          <div className={styles.fs} data-fullstack="">
            <Flow definition={fullstackInputs} />
            <div className={styles.lanes} data-fullstack-lanes="">
              {fullstackLanes.map((definition, index) => (
                <div data-lane="" key={definition.nodes[0].id}>
                  <span data-lane-label="">{`repo ${LANES[index]}`}</span>
                  <Flow definition={definition} />
                </div>
              ))}
            </div>
            <Flow definition={fullstackOutputs} />
          </div>
        </Section>
        <Section>
          <Playback capture={fullstackRun} heading="Replay a real feature">
            It had no integration check, so none is shown.
          </Playback>
        </Section>
        <Section>
          <InstallBlock plugin="qoq-fullstack" />
        </Section>
      </PageFrame>
    </main>
  </Layout>
);

export default Fullstack;
