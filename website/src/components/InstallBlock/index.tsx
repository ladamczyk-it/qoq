import type { ReactNode } from 'react';

import CodeBlock from '@theme/CodeBlock';
import TabItem from '@theme/TabItem';
import Tabs from '@theme/Tabs';

import styles from './styles.module.css';

const MARKETPLACE_COMMANDS = [
  '/plugin marketplace add DietrichGebert/ponytail',
  '/plugin marketplace add ladamczyk-it/qoq',
];

const NPX_SKILLS_COMMANDS: Record<'qoq' | 'qoq-fullstack', readonly string[]> = {
  qoq: [
    'npx skills add ladamczyk-it/qoq --skill qoq',
    'npx skills add mattpocock/skills',
    'npx skills add DietrichGebert/ponytail',
  ],
  'qoq-fullstack': [
    'npx skills add ladamczyk-it/qoq --skill qoq-fullstack --skill qoq',
    'npx skills add mattpocock/skills',
    'npx skills add DietrichGebert/ponytail',
  ],
};

const CLI_COMMAND = 'npx -y @ladamczyk/qoq-cli --init';

export const InstallBlock = ({ plugin }: { plugin: 'qoq' | 'qoq-fullstack' }): ReactNode => (
  <div className={styles.install} data-install="">
    <Tabs>
      <TabItem default label="Claude Code" value="claude-code">
        <CodeBlock language="bash">
          {[...MARKETPLACE_COMMANDS, `/plugin install ${plugin}@qoq-agent-skills`].join('\n')}
        </CodeBlock>
        <p className={styles.note}>
          Preferred — installs{' '}
          {plugin === 'qoq-fullstack' ? (
            <>
              <code>qoq</code>, <code>mattpocock-skills</code>
            </>
          ) : (
            <code>mattpocock-skills</code>
          )}{' '}
          (from <code>claude-plugins-official</code>) and <code>ponytail</code> as dependencies by
          default. If <code>mattpocock-skills</code> isn&apos;t installed automatically, run{' '}
          <code>/plugin install mattpocock-skills</code>.
        </p>
      </TabItem>
      <TabItem label="npx skills" value="npx-skills">
        <CodeBlock language="bash">{NPX_SKILLS_COMMANDS[plugin].join('\n')}</CodeBlock>
        <p className={styles.note}>
          Manual install — <code>npx skills</code> doesn&apos;t resolve plugin dependencies, so also
          install <code>mattpocock/skills</code> and <code>ponytail</code>.
        </p>
      </TabItem>
      {plugin === 'qoq' && (
        <TabItem label="CLI only" value="cli">
          <CodeBlock language="bash">{CLI_COMMAND}</CodeBlock>
          <p className={styles.note}>
            CLI gate only — installs <code>@ladamczyk/qoq-cli</code> without Claude Code skills.
          </p>
        </TabItem>
      )}
    </Tabs>
  </div>
);
