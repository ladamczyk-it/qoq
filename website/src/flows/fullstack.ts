import type { IFlowDefinition, IFlowNode } from '../components/Flow/types';

const DOCS = '/docs/skills/qoq-fullstack';
const REPO_LOOP = '/docs/skills/qoq/execute';

// three lanes on purpose: a later milestone maps a captured three-repo feature onto them by lane letter
const LANES = ['a', 'b', 'c'] as const;

const laneNodes = (letter: (typeof LANES)[number]): IFlowNode[] => [
  {
    id: `plan-${letter}`,
    eyebrow: 'agent',
    label: 'qoq plan',
    role: 'agent',
    linkTo: `${DOCS}#plan`,
  },
  {
    id: `execute-${letter}`,
    eyebrow: 'agent',
    label: 'qoq execute',
    role: 'agent',
    ...(letter === 'b' && { explanation: 'waits on repo-a:M1' }),
    linkTo: `${DOCS}#repo-sessions`,
  },
  {
    id: `gate-${letter}`,
    eyebrow: 'gate',
    label: 'ticket gates',
    role: 'gate',
    linkTo: REPO_LOOP,
  },
  {
    id: `handoff-${letter}`,
    eyebrow: 'hand-off',
    label: `repo-${letter}:M1`,
    role: 'step',
    linkTo: `${DOCS}#execute`,
  },
];

export const fullstackInputs: IFlowDefinition = {
  altText: 'An epic that spans several repos is grilled on the business side only into a BRD.',
  nodes: [
    {
      id: 'epic',
      eyebrow: 'input',
      label: 'Epic',
      role: 'artifact',
      explanation: 'spans several repos',
      linkTo: `${DOCS}#plan`,
    },
    {
      id: 'brd',
      eyebrow: 'grill',
      label: 'Business BRD',
      role: 'artifact',
      explanation: 'Given/When/Then, master milestones',
      linkTo: `${DOCS}#the-files-are-the-state`,
    },
  ],
};

export const fullstackLanes: readonly IFlowDefinition[] = LANES.map((letter) => ({
  altText: `Repo ${letter.toUpperCase()} runs its own qoq plan, qoq execute and ticket gates, then hands off its first milestone.`,
  nodes: laneNodes(letter),
}));

// the lanes converge: one integration check per master milestone, across every repo
export const fullstackOutputs: IFlowDefinition = {
  altText: 'One integration check across every repo alone marks the master milestone delivered.',
  nodes: [
    {
      id: 'integration',
      eyebrow: 'master gate',
      label: 'Integration check',
      role: 'gate',
      explanation: 'once every repo is clean',
      linkTo: `${DOCS}#execute`,
    },
    {
      id: 'delivered',
      eyebrow: 'output',
      label: 'Master milestone delivered',
      role: 'artifact',
      linkTo: `${DOCS}#execute`,
    },
  ],
};
