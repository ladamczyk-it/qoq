import { lazy, type ReactNode, Suspense, useSyncExternalStore } from 'react';

import Link from '@docusaurus/Link';

import styles from './styles.module.css';

import type { IFlowDefinition, IFlowNode } from './types';

interface IFlowProps {
  definition: IFlowDefinition;
}

// lazy, so React Flow never loads on the phone path
const Canvas = lazy(() => import('./Canvas'));

const DESKTOP_QUERY = '(min-width: 768px)';

const subscribeToDesktopQuery = (onChange: () => void): (() => void) => {
  const query = window.matchMedia(DESKTOP_QUERY);

  query.addEventListener('change', onChange);

  return () => query.removeEventListener('change', onChange);
};

const isDesktop = (): boolean => window.matchMedia(DESKTOP_QUERY).matches;

// false on the server and during hydration, so the first client render equals the server's list-only HTML
const isDesktopOnServer = (): boolean => false;

// a plain function, not a component: it recurses into each frame's children
const renderList = (
  nodes: readonly IFlowNode[],
  parentId?: string,
  className = styles.list
): ReactNode => (
  <ol className={className} {...(parentId === undefined && { 'data-flow-list': '' })}>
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

export const Flow = ({ definition }: IFlowProps): ReactNode => {
  const showsCanvas = useSyncExternalStore(subscribeToDesktopQuery, isDesktop, isDesktopOnServer);

  return (
    <figure aria-label={definition.altText} className={styles.flow}>
      {showsCanvas && (
        <Suspense fallback={null}>
          <Canvas definition={definition} />
        </Suspense>
      )}
      {renderList(
        definition.nodes,
        undefined,
        showsCanvas ? `${styles.list} ${styles.visuallyHidden}` : styles.list
      )}
    </figure>
  );
};
