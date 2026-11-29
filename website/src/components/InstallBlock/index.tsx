import type { ReactNode } from 'react';

import CodeBlock from '@theme/CodeBlock';
import TabItem from '@theme/TabItem';
import Tabs from '@theme/Tabs';

import styles from './styles.module.css';

const MARKETPLACE_COMMANDS = [
  '/plugin marketplace add DietrichGebert/ponytail',
  '/plugin marketplace add ladamczyk-it/qoq',
];

const CLI_COMMAND = 'npx -y @ladamczyk/qoq-cli --init';

export const InstallBlock = ({ plugin }: { plugin: 'qoq' | 'qoq-fullstack' }): ReactNode => (
  <div className={styles.install} data-install="">
    <Tabs>
      <TabItem default label="Claude Code" value="claude-code">
        <CodeBlock language="bash">
          {[...MARKETPLACE_COMMANDS, `/plugin install ${plugin}@qoq-agent-skills`].join('\n')}
        </CodeBlock>
      </TabItem>
      {plugin === 'qoq' && (
        <TabItem label="CLI only" value="cli">
          <CodeBlock language="bash">{CLI_COMMAND}</CodeBlock>
        </TabItem>
      )}
    </Tabs>
  </div>
);
