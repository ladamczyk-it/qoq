import type { IPlaybackCapture } from '../components/Playback/types';

// Transcribed from the real qoq-fullstack feature `docs-site` across justify-disable, outdated and skillslint:
// each repo's Milestone 1 ticket Logs, the Outcome 'Delivered' sentences, and feature/docs-site/brd.md's master row.
// Ordered by git commit time of each ticket's `done` Log line; gate lines sit just before their ticket's commit.
// The docs-site line is built from the brd.md row's cells (no chief-of-staff Log exists), and the capture ends there.
// qoqVersion: v7.3.0 and v7.3.1 were both tagged 2026-11-22, but every ticket commit is after the v7.3.1 tag,
// so the skill was 7.3.1 (each repo's own qoq-cli was still pinned at 7.3.0).
export const fullstackRun: IPlaybackCapture = {
  capturedOn: '2026-11-22',
  qoqVersion: '7.3.1',
  source: 'the docs-site feature across justify-disable, outdated and skillslint',
  lines: [
    {
      scope: 'outdated',
      text: 'Gate 2 qoq-test-reviewer: APPROVED (no specs; command/file criteria; orchestrator re-verified the diff and git criteria the reviewer could not run).',
      verdict: 'pass',
    },
    { scope: 'outdated', text: 'done, committed 1575313 (--no-verify).' },
    {
      scope: 'justify-disable',
      text: 'Gate 1 qoq fix --skip-knip (scoped) PASS — no findings',
      verdict: 'pass',
    },
    { scope: 'justify-disable', text: 'done — 3f6d180 (1 attempt)' },
    {
      scope: 'skillslint',
      text: 'Gate 2 qoq-test-reviewer → APPROVED (no specs by design; criteria 8–11 byte checks re-run by orchestrator: identical)',
      verdict: 'pass',
    },
    { scope: 'skillslint', text: 'done, 44f4357 (git commit --no-verify)' },
    { scope: 'outdated', text: 'done, committed 96bc263 (--no-verify).' },
    { scope: 'justify-disable', text: 'done — 81d9ba5 (1 attempt)' },
    { scope: 'skillslint', text: 'done, 1031cb5 (git commit --no-verify)' },
    { scope: 'outdated', text: 'done, committed f701c93 (--no-verify).' },
    {
      scope: 'justify-disable',
      text: "**Delivered:** 2026-11-22 — justify-disable is a Docs-enabled Tool: its Docusaurus `website/` installs and builds, serving cv's page as the 1.x docs (stamped v1.0.1) in seven sidebar pages, with the Template's docs pipeline in place.",
    },
    {
      scope: 'docs-site',
      text: 'M1 Docs site with sectioned cv docs — delivered 2026-11-22',
    },
  ],
};
