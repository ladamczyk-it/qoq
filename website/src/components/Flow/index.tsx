import { lazy, type ReactNode, Suspense, useState, useSyncExternalStore } from 'react';

import Link from '@docusaurus/Link';

import { Playback } from './Playback';
import styles from './styles.module.css';

import type { IFlowDefinition, IFlowNode, IPlaybackCapture, IPlaybackStep } from './types';

interface IFlowProps {
  definition: IFlowDefinition;
  playback?: IPlaybackCapture;
}

interface IListPlayback {
  activeNodeId?: string;
  verdictByNodeId: ReadonlyMap<string, IPlaybackStep['verdict']>;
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

const subscribeToNothing = (): (() => void) => () => undefined;

// the playback controls need JS, so they render only once the client has hydrated
const isClient = (): boolean => true;

const isClientOnServer = (): boolean => false;

const NO_PLAYBACK: IListPlayback = { verdictByNodeId: new Map() };

// a plain function, not a component: it recurses into each frame's children
const renderList = (
  nodes: readonly IFlowNode[],
  playback: IListPlayback,
  parentId?: string,
  className = styles.list
): ReactNode => (
  <ol className={className} {...(parentId === undefined && { 'data-flow-list': '' })}>
    {nodes
      .filter((node) => node.parentId === parentId)
      .map(({ explanation, id, label, linkTo, role }) => (
        <li
          aria-current={playback.activeNodeId === id ? 'step' : undefined}
          className={`${styles.node} ${styles[role]}`}
          data-node-id={id}
          data-role={role}
          data-verdict={playback.verdictByNodeId.get(id)}
          key={id}
        >
          <Link className={styles.label} to={linkTo}>
            {label}
          </Link>
          <span className={styles.explanation}>{explanation}</span>
          {role === 'frame' && renderList(nodes, playback, id)}
        </li>
      ))}
  </ol>
);

// a gate keeps the verdict of the latest reached step that gave it one
const listPlaybackAt = (capture: IPlaybackCapture, stepIndex: number): IListPlayback => {
  const reachedSteps = capture.steps.slice(0, stepIndex + 1);

  return {
    activeNodeId: capture.steps[stepIndex]?.nodeId,
    verdictByNodeId: new Map(
      reachedSteps
        .filter(({ verdict }) => verdict !== undefined)
        .map(({ nodeId, verdict }) => [nodeId, verdict])
    ),
  };
};

export const Flow = ({ definition, playback }: IFlowProps): ReactNode => {
  const showsCanvas = useSyncExternalStore(subscribeToDesktopQuery, isDesktop, isDesktopOnServer);
  const showsPlayback = useSyncExternalStore(subscribeToNothing, isClient, isClientOnServer);
  const [playbackStepIndex, setPlaybackStepIndex] = useState(-1);

  const listPlayback =
    playback === undefined ? NO_PLAYBACK : listPlaybackAt(playback, playbackStepIndex);

  return (
    <figure aria-label={definition.altText} className={styles.flow}>
      {showsCanvas && (
        <Suspense fallback={null}>
          <Canvas definition={definition} />
        </Suspense>
      )}
      {renderList(
        definition.nodes,
        listPlayback,
        undefined,
        showsCanvas ? `${styles.list} ${styles.visuallyHidden}` : styles.list
      )}
      {playback !== undefined && showsPlayback && (
        <Playback capture={playback} onStepChange={setPlaybackStepIndex} />
      )}
    </figure>
  );
};
