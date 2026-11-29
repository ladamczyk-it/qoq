import { type ReactNode, useState, useSyncExternalStore } from 'react';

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

const subscribeToNothing = (): (() => void) => () => undefined;

// the playback controls need JS, so they render only once the client has hydrated
const isClient = (): boolean => true;

const isClientOnServer = (): boolean => false;

const NO_PLAYBACK: IListPlayback = { verdictByNodeId: new Map() };

// a plain function, not a component: it has no state of its own
const renderList = (nodes: readonly IFlowNode[], playback: IListPlayback): ReactNode => (
  <ol className={styles.list} data-flow-list="">
    {nodes.map(({ badge, explanation, eyebrow, id, label, linkTo, role }) => (
      <li
        aria-current={playback.activeNodeId === id ? 'step' : undefined}
        className={role === 'gate' ? `${styles.node} ${styles.gate}` : styles.node}
        data-node-id={id}
        data-role={role}
        data-verdict={playback.verdictByNodeId.get(id)}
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
  const showsPlayback = useSyncExternalStore(subscribeToNothing, isClient, isClientOnServer);
  const [playbackStepIndex, setPlaybackStepIndex] = useState(-1);

  const listPlayback =
    playback === undefined ? NO_PLAYBACK : listPlaybackAt(playback, playbackStepIndex);

  return (
    <figure aria-label={definition.altText} className={styles.flow}>
      {renderList(definition.nodes, listPlayback)}
      {playback !== undefined && showsPlayback && (
        <Playback capture={playback} onStepChange={setPlaybackStepIndex} />
      )}
    </figure>
  );
};
