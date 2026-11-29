import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';

import styles from './styles.module.css';

import type { IFlowDefinition } from './types';

interface IFlowProps {
  definition: IFlowDefinition;
}

export const Flow = ({ definition }: IFlowProps): ReactNode => (
  <figure aria-label={definition.altText} className={styles.flow}>
    <ol className={styles.list} data-flow-list="">
      {definition.nodes.map(({ badge, explanation, eyebrow, id, label, linkTo, role }) => (
        <li
          className={role === 'gate' ? `${styles.node} ${styles.gate}` : styles.node}
          data-node-id={id}
          data-role={role}
          key={id}
        >
          <span data-node-eyebrow="">{eyebrow}</span>
          <Link className={styles.label} to={linkTo}>
            {label}
          </Link>
          {explanation !== undefined && (
            <span className={styles.explanation} data-node-explanation="">
              {explanation}
            </span>
          )}
          {badge !== undefined && <span data-node-badge="">{badge}</span>}
        </li>
      ))}
    </ol>
  </figure>
);
