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
      explanation: `${repo}'s own session plans its share of the BRD against its own code.`,
      linkTo: `${DOCS}#plan`,
    },
    {
      id: `execute-${letter}`,
      eyebrow: 'qoq execute',
      label: `${repo}: qoq execute`,
      role: 'agent',
      explanation: `${repo}'s session delivers its plan ticket by ticket, in parallel with the other repos.`,
      linkTo: `${DOCS}#repo-sessions`,
    },
    {
      id: `gate-${letter}`,
      eyebrow: 'gate',
      label: `${repo}: gate`,
      role: 'gate',
      explanation: `Every ticket in ${repo} passes the ordinary qoq gates before it is committed.`,
      linkTo: REPO_LOOP,
    },
    {
      id: `handoff-${letter}`,
      eyebrow: 'hand-off',
      label: `${repo}: hand-off (<repo>:M<N>)`,
      role: 'step',
      explanation: `A repo waiting on a milestone of ${repo} is unblocked only once that milestone is delivered.`,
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
      explanation: 'The feature you bring, spanning several repos in one parent folder.',
      linkTo: `${DOCS}#plan`,
    },
    {
      id: 'grilling',
      eyebrow: 'grill',
      label: 'Business grilling',
      role: 'step',
      explanation:
        'Actors, what they can do and observe, where a milestone ends; technical questions are parked.',
      linkTo: `${DOCS}#plan`,
    },
    {
      id: 'brd',
      eyebrow: 'output',
      label: 'BRD with master milestones',
      role: 'artifact',
      explanation:
        'Given/When/Then scenarios tagged with master milestones, each with its integration check.',
      linkTo: `${DOCS}#the-files-are-the-state`,
    },
    ...LANES.flatMap(laneNodes),
    // the lanes converge: one integration check per master milestone, across every repo
    {
      id: 'integration',
      eyebrow: 'gate',
      label: 'Integration check',
      role: 'gate',
      explanation:
        "The master milestone's integration checks run once every repo's working tree is clean.",
      linkTo: `${DOCS}#execute`,
    },
    {
      id: 'delivered',
      eyebrow: 'output',
      label: 'Master milestone delivered',
      role: 'artifact',
      explanation: 'Only a passing integration check marks the master milestone delivered.',
      linkTo: `${DOCS}#execute`,
    },
  ],
};
