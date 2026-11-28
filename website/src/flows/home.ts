import type { IFlowDefinition, IFlowNode } from '../components/Flow/types';

// the tools qoq --check runs, per website/docs/configuration.md and website/docs/skills/qoq/fix.md
const GATE_TOOLS = [
  { id: 'tool-prettier', label: 'Prettier', section: 'prettier' },
  { id: 'tool-eslint', label: 'ESLint', section: 'eslint' },
  { id: 'tool-knip', label: 'Knip', section: 'knip' },
  { id: 'tool-jscpd', label: 'JSCPD', section: 'jscpd' },
  { id: 'tool-stylelint', label: 'Stylelint', section: 'stylelint' },
  { id: 'tool-npm', label: 'npm check', section: 'npm' },
];

const gateToolNodes: IFlowNode[] = GATE_TOOLS.map(({ id, label, section }, row) => ({
  id,
  label,
  role: 'step',
  explanation: `${label} runs as part of the qoq CLI gate.`,
  linkTo: `/docs/configuration#${section}`,
  column: 0,
  row,
  parentId: 'gate',
}));

// frames come before their children: React Flow needs a parent node listed ahead of the nodes inside it
export const home: IFlowDefinition = {
  altText:
    'qoq in three layers: an epic spans several repos with qoq-fullstack; inside each repo a milestone is delivered ticket by ticket by qoq-developer and its gates; inside every gate the qoq CLI runs Prettier, ESLint, Knip, JSCPD, Stylelint and an npm check.',
  nodes: [
    {
      id: 'epic',
      label: 'Epic across repos',
      role: 'frame',
      explanation:
        'qoq-fullstack runs one qoq plan per repo and unblocks repos as milestones land.',
      linkTo: '/fullstack',
      column: 0,
      row: 0,
    },
    {
      id: 'repo-api',
      label: 'api',
      role: 'step',
      explanation: "The api repo's own qoq plan, one lane of the epic.",
      linkTo: '/fullstack',
      column: 0,
      row: 0,
      parentId: 'epic',
    },
    {
      id: 'repo-ui',
      label: 'ui',
      role: 'step',
      explanation: "The ui repo's own qoq plan, a second lane that waits on the api milestone.",
      linkTo: '/fullstack',
      column: 0,
      row: 1,
      parentId: 'epic',
    },
    {
      id: 'milestone',
      label: 'Milestone and tickets',
      role: 'frame',
      explanation:
        'Each milestone is delivered ticket by ticket, every ticket test-first and gated.',
      linkTo: '/delivery',
      column: 1,
      row: 0,
      parentId: 'epic',
    },
    {
      id: 'ticket',
      label: 'Ticket',
      role: 'artifact',
      explanation: 'Acceptance criteria written to be transcribed into assertions.',
      linkTo: '/docs/skills/qoq/plan',
      column: 0,
      row: 0,
      parentId: 'milestone',
    },
    {
      id: 'developer',
      label: 'qoq-developer',
      role: 'agent',
      explanation: 'Turns each acceptance criterion into a failing test, then makes it pass.',
      linkTo: '/docs/skills/qoq/execute',
      column: 1,
      row: 0,
      parentId: 'milestone',
    },
    {
      id: 'gate',
      label: 'qoq CLI gate',
      role: 'frame',
      explanation: 'One command runs every tool and ends on a single PASS/FAIL verdict.',
      linkTo: '/docs/',
      column: 2,
      row: 0,
      parentId: 'milestone',
    },
    ...gateToolNodes,
    {
      id: 'test-reviewer',
      label: 'qoq-test-reviewer',
      role: 'gate',
      explanation: "A cold, read-only reviewer checks that the ticket's specs test its criteria.",
      linkTo: '/docs/skills/qoq/execute',
      column: 3,
      row: 0,
      parentId: 'milestone',
    },
  ],
  edges: [
    { source: 'repo-api', target: 'milestone' },
    { source: 'ticket', target: 'developer' },
    { source: 'developer', target: 'gate' },
    { source: 'gate', target: 'test-reviewer' },
  ],
};
