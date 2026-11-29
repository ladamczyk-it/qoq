import type { ReactNode } from 'react';

import { PageMetadata } from '@docusaurus/theme-common';
import Layout from '@theme/Layout';

import { Flow } from '../components/Flow';
import { InstallBlock } from '../components/InstallBlock';
import { fullstack } from '../flows/fullstack';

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
    <main className="container margin-vert--lg">
      <h1>{TITLE}</h1>
      <p>
        qoq-fullstack is the chief of staff for one feature across several repos in one parent
        folder. <code>plan</code> grills the business side only into a Given/When/Then BRD with
        master milestones, then each repo writes its own <code>qoq plan</code> in its own background
        session. <code>execute</code> runs every repo's plan in parallel, one session per repo,
        unblocking a repo only when the milestone it depends on is delivered, and each master
        milestone only when its integration check passes. It never writes code or decides anything
        technical.
      </p>
      <Flow definition={fullstack} />
      <InstallBlock plugin="qoq-fullstack" />
    </main>
  </Layout>
);

export default Fullstack;
