import type { IFlowDefinition, IFlowNode } from '../components/Flow/types';

const DOCS = '/docs/skills/qoq-fullstack';
const REPO_LOOP = '/docs/skills/qoq/execute';

// three lanes on purpose: a later milestone maps a captured three-repo feature onto them by lane letter
const LANES = ['a', 'b', 'c'] as const;

const laneNodes = (letter: (typeof LANES)[number]): IFlowNode[] => {
  const repo = `repo ${letter.toUpperCase()}`;

  return [
    {
      id: `plan-${letter}`,
      eyebrow: 'qoq plan',
      label: `${repo}: qoq plan`,
      role: 'agent',
      linkTo: `${DOCS}#plan`,
    },
    {
      id: `execute-${letter}`,
      eyebrow: 'qoq execute',
      label: `${repo}: qoq execute`,
      role: 'agent',
      linkTo: `${DOCS}#repo-sessions`,
    },
    {
      id: `gate-${letter}`,
      eyebrow: 'gate',
      label: `${repo}: gate`,
      role: 'gate',
      linkTo: REPO_LOOP,
    },
    {
      id: `handoff-${letter}`,
      eyebrow: 'hand-off',
      label: `${repo}: hand-off (<repo>:M<N>)`,
      role: 'step',
      linkTo: `${DOCS}#execute`,
    },
  ];
};

export const fullstack: IFlowDefinition = {
  altText:
    'The qoq-fullstack flow: an epic is grilled on the business side only into a BRD with master milestones; three repos each run their own qoq plan, qoq execute and gate in parallel, hand off across lanes when a milestone another repo depends on is delivered, and converge on one integration check that alone marks the master milestone delivered.',
  nodes: [
    {
      id: 'epic',
      eyebrow: 'input',
      label: 'Epic / requirements',
      role: 'artifact',
      explanation: 'spans several repos',
      linkTo: `${DOCS}#plan`,
    },
    {
      id: 'grilling',
      eyebrow: 'grill',
      label: 'Business grilling',
      role: 'step',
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
    ...LANES.flatMap(laneNodes),
    // the lanes converge: one integration check per master milestone, across every repo
    {
      id: 'integration',
      eyebrow: 'gate',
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
