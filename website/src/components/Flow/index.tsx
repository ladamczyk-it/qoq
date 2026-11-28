import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';

import styles from './styles.module.css';

import type { IFlowDefinition, IFlowNode } from './types';

interface IFlowProps {
  definition: IFlowDefinition;
}

// a plain function, not a component: it recurses into each frame's children
const renderList = (nodes: readonly IFlowNode[], parentId?: string): ReactNode => (
  <ol className={styles.list} {...(parentId === undefined && { 'data-flow-list': '' })}>
    {nodes
      .filter((node) => node.parentId === parentId)
      .map(({ explanation, id, label, linkTo, role }) => (
        <li
          className={`${styles.node} ${styles[role]}`}
          data-node-id={id}
          data-role={role}
          key={id}
        >
          <Link className={styles.label} to={linkTo}>
            {label}
          </Link>
          <span className={styles.explanation}>{explanation}</span>
          {role === 'frame' && renderList(nodes, id)}
        </li>
      ))}
  </ol>
);

export const Flow = ({ definition }: IFlowProps): ReactNode => (
  <figure aria-label={definition.altText} className={styles.flow}>
    {renderList(definition.nodes)}
  </figure>
);
