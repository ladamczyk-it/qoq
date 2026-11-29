import type { IPlaybackCapture } from '../components/Playback/types';

// Transcribed from the plan that built this site: Ticket 1.1's Log and Milestone 1's Outcome block.
// Those plan files are gitignored, so this file is the only durable record of the run.
// No ticket in that plan failed Gate 1 or Gate 2, so every verdict here is a real 'pass'.
export const deliveryRun: IPlaybackCapture = {
  capturedOn: '2026-11-28',
  qoqVersion: '7.4.0',
  source: 'Ticket 1.1 and the Milestone 1 gate of the plan that built this site',
  lines: [
    { scope: 'M1 · T1.1', text: 'developer returned green (attempt 1)' },
    {
      scope: 'M1 · T1.1',
      text: 'qoq fix --skip-knip (scoped) PASS for ticket files',
      verdict: 'pass',
    },
    { scope: 'M1 · T1.1', text: 'qoq-test-reviewer APPROVED', verdict: 'pass' },
    { scope: 'M1 · T1.1', text: 'done — 9a002767' },
    {
      scope: 'M1 gate',
      text: 'refactor green base PASS after 1 fix (knip unused-type IFlowEdge → unexported, user decision, b2b0f2c6)',
      verdict: 'pass',
    },
    {
      scope: 'M1 gate',
      text: 'suite npm run build exit 0; npm test 645 passed / 0 failed (74 files); npm run test:e2e 32 passed / 0 failed; npm run test:site 42 pass / 0 fail',
      verdict: 'pass',
    },
    { scope: 'M1 gate', text: 'sheriff clean, 0 findings', verdict: 'pass' },
    {
      scope: 'M1 gate',
      text: 'review spec 1 low (R1), standards 1 low (RS1); none blocking',
      verdict: 'pass',
    },
    {
      scope: 'M1 gate',
      text: 'Delivered: 2026-11-28 — the website has a Playwright e2e harness against its production build, a shared Flow component …, and a /delivery page presenting the qoq skill as a gated delivery loop with HowTo data and an install CTA.',
    },
  ],
};
