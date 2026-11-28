import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react';

import type { IPlaybackCapture } from './types';

interface IPlaybackProps {
  capture: IPlaybackCapture;
  onStepChange: (stepIndex: number) => void;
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

// -1 is "not started": no node is current until the first step is reached
const NOT_STARTED = -1;

export const Playback = ({ capture, onStepChange }: IPlaybackProps): ReactNode => {
  const [stepIndex, setStepIndex] = useState(NOT_STARTED);
  const [isPlaying, setIsPlaying] = useState(false);
  const reducesMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    prefersReducedMotion,
    prefersReducedMotionOnServer
  );

  const lastStepIndex = capture.steps.length - 1;

  const goToStep = (nextStepIndex: number): void => {
    setStepIndex(nextStepIndex);
    onStepChange(nextStepIndex);
  };

  useEffect(() => {
    if (!isPlaying || reducesMotion || stepIndex >= lastStepIndex) {
      return undefined;
    }

    const timeout = window.setTimeout(() => {
      goToStep(stepIndex + 1);

      if (stepIndex + 1 === lastStepIndex) {
        setIsPlaying(false);
      }
    }, PLAY_INTERVAL_IN_MILLISECONDS);

    return () => window.clearTimeout(timeout);
  });

  const togglePlay = (): void => {
    if (!isPlaying && stepIndex === lastStepIndex) {
      goToStep(NOT_STARTED);
    }

    setIsPlaying(!isPlaying);
  };

  return (
    <div data-flow-playback="">
      <button data-playback-play="" onClick={togglePlay} type="button">
        {isPlaying ? 'Pause' : 'Play'}
      </button>
      <button
        data-playback-prev=""
        disabled={stepIndex <= 0}
        onClick={() => goToStep(stepIndex - 1)}
        type="button"
      >
        Previous step
      </button>
      <button
        data-playback-next=""
        disabled={stepIndex >= lastStepIndex}
        onClick={() => goToStep(stepIndex + 1)}
        type="button"
      >
        Next step
      </button>
      <p aria-live="polite" data-playback-caption="">
        {capture.steps[stepIndex]?.caption}
      </p>
      <p data-playback-note="">
        Captured from {capture.source} on {capture.capturedOn}, qoq v{capture.qoqVersion}
      </p>
    </div>
  );
};
