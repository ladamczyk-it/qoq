import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react';

import buttonStyles from '@internal/docusaurus-theme/github-button.module.css';
import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';

import { SectionLabel } from '../Section';

import styles from './styles.module.css';

import type { IPlaybackCapture } from './types';

interface IPlaybackProps {
  capture: IPlaybackCapture;
  heading: string;
  children?: ReactNode;
}

const PLAY_INTERVAL_IN_MILLISECONDS = 1500;

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const subscribeToReducedMotion = (onChange: () => void): (() => void) => {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);

  query.addEventListener('change', onChange);

  return () => query.removeEventListener('change', onChange);
};

const prefersReducedMotion = (): boolean => window.matchMedia(REDUCED_MOTION_QUERY).matches;

// the server can't know, so it assumes reduced motion: play then never advances before hydration settles it
const prefersReducedMotionOnServer = (): boolean => true;

const subscribeToNothing = (): (() => void) => () => undefined;

// the controls need JS, so they render only once the client has hydrated
const isClient = (): boolean => true;

const isClientOnServer = (): boolean => false;

// verdict words and 8-character commit hashes, the only parts of a line the mockup colours
const TOKEN_PATTERN = /\b(?<ok>PASS|APPROVED|clean)\b|\b(?<hash>[0-9a-f]{8})\b/gu;

const tokenise = (text: string): ReactNode[] => {
  const nodes: ReactNode[] = [];
  let end = 0;

  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const kind = match.groups?.ok === undefined ? 'hash' : 'ok';

    nodes.push(
      text.slice(end, match.index),
      <span data-playback-token={kind} key={match.index}>
        {match[0]}
      </span>
    );
    end = match.index + match[0].length;
  }

  nodes.push(text.slice(end));

  return nodes;
};

const buttonClassName = `${buttonStyles.githubButton} ${styles.button}`;

export const Playback = ({ capture, heading, children }: IPlaybackProps): ReactNode => {
  const { lines } = capture;
  const [revealed, setRevealed] = useState(lines.length);
  const [isPlaying, setIsPlaying] = useState(false);
  // the full log is the initial state, so nothing types until the reader steps
  const [hasStepped, setHasStepped] = useState(false);
  const isHydrated = useSyncExternalStore(subscribeToNothing, isClient, isClientOnServer);
  const reducesMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    prefersReducedMotion,
    prefersReducedMotionOnServer
  );

  const reveal = (count: number): void => {
    setRevealed(count);
    setHasStepped(true);
  };

  // reaching the last line ends the play, so it is derived rather than stored
  const playing = isPlaying && revealed < lines.length;

  useEffect(() => {
    if (!playing || reducesMotion) {
      return undefined;
    }

    const timeout = window.setTimeout(() => reveal(revealed + 1), PLAY_INTERVAL_IN_MILLISECONDS);

    return () => window.clearTimeout(timeout);
  }, [playing, reducesMotion, revealed]);

  const togglePlay = (): void => {
    if (!playing) {
      reveal(1);
    }

    setIsPlaying(!playing);
  };

  return (
    <div className={styles.replay} data-playback="">
      <TerminalWindow className={styles.term} label={`Replay of ${capture.source}`}>
        <pre className={styles.pre}>
          {lines.slice(0, revealed).map(({ scope, text, verdict }, index) => (
            <span
              className={hasStepped && index === revealed - 1 ? styles.typing : undefined}
              data-playback-line=""
              data-scope={scope}
              data-verdict={verdict}
              key={`${scope}-${text}`}
            >
              <span data-playback-scope="">[{scope}]</span> {tokenise(text)}
              {'\n'}
            </span>
          ))}
        </pre>
      </TerminalWindow>
      <div>
        <SectionLabel>{heading}</SectionLabel>
        <p aria-live="polite" className={styles.caption} data-playback-caption="">
          {lines[revealed - 1]?.text}
        </p>
        <p className={styles.note} data-playback-note="">
          Captured from {capture.source} on {capture.capturedOn}, qoq v{capture.qoqVersion}.
          {children === undefined ? null : <> {children}</>}
        </p>
        {isHydrated && (
          <div className={styles.controls} data-playback-controls="">
            <button
              className={buttonClassName}
              data-playback-play=""
              onClick={togglePlay}
              type="button"
            >
              {playing ? '❚❚ pause' : '▶ play'}
            </button>
            <button
              className={buttonClassName}
              data-playback-prev=""
              disabled={revealed <= 1}
              onClick={() => reveal(revealed - 1)}
              type="button"
            >
              ‹ prev
            </button>
            <button
              className={buttonClassName}
              data-playback-next=""
              disabled={revealed >= lines.length}
              onClick={() => reveal(revealed + 1)}
              type="button"
            >
              next ›
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
