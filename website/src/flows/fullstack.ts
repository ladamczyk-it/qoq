import type { IFlowDefinition, IFlowNode } from '../components/Flow/types';

const DOCS = '/docs/skills/qoq-fullstack';
const REPO_LOOP = '/docs/skills/qoq/execute';

// three lanes on purpose: a later milestone maps a captured three-repo feature onto them by lane letter
const LANES = ['a', 'b', 'c'] as const;

const FIRST_LANE_COLUMN = 3;

const laneNodes = (letter: (typeof LANES)[number], row: number): IFlowNode[] => {
  const repo = `repo ${letter.toUpperCase()}`;
  const column = (offset: number): number => FIRST_LANE_COLUMN + offset;

  return [
    {
      id: `plan-${letter}`,
      label: `${repo}: qoq plan`,
      role: 'agent',
      explanation: `${repo}'s own session plans its share of the BRD against its own code.`,
      linkTo: `${DOCS}#plan`,
      column: column(0),
      row,
    },
    {
      id: `execute-${letter}`,
      label: `${repo}: qoq execute`,
      role: 'agent',
      explanation: `${repo}'s session delivers its plan ticket by ticket, in parallel with the other repos.`,
      linkTo: `${DOCS}#repo-sessions`,
      column: column(1),
      row,
    },
    {
      id: `gate-${letter}`,
      label: `${repo}: gate`,
      role: 'gate',
      explanation: `Every ticket in ${repo} passes the ordinary qoq gates before it is committed.`,
      linkTo: REPO_LOOP,
      column: column(2),
      row,
    },
    {
      id: `handoff-${letter}`,
      label: `${repo}: hand-off (<repo>:M<N>)`,
      role: 'step',
      explanation: `A repo waiting on a milestone of ${repo} is unblocked only once that milestone is delivered.`,
      linkTo: `${DOCS}#execute`,
      column: column(3),
      row,
    },
  ];
};

const laneEdges = (letter: (typeof LANES)[number]): IFlowDefinition['edges'] => [
  { source: 'brd', target: `plan-${letter}` },
  { source: `plan-${letter}`, target: `execute-${letter}` },
  { source: `execute-${letter}`, target: `gate-${letter}` },
  { source: `gate-${letter}`, target: `handoff-${letter}` },
  { source: `handoff-${letter}`, target: 'integration' },
];

export const fullstack: IFlowDefinition = {
  altText:
    'The qoq-fullstack flow: an epic is grilled on the business side only into a BRD with master milestones; three repos each run their own qoq plan, qoq execute and gate in parallel, hand off across lanes when a milestone another repo depends on is delivered, and converge on one integration check that alone marks the master milestone delivered.',
  nodes: [
    {
      id: 'epic',
      label: 'Epic / requirements',
      role: 'artifact',
      explanation: 'The feature you bring, spanning several repos in one parent folder.',
      linkTo: `${DOCS}#plan`,
      column: 0,
      row: 0,
    },
    {
      id: 'grilling',
      label: 'Business grilling',
      role: 'step',
      explanation:
        'Actors, what they can do and observe, where a milestone ends; technical questions are parked.',
      linkTo: `${DOCS}#plan`,
      column: 1,
      row: 0,
    },
    {
      id: 'brd',
      label: 'BRD with master milestones',
      role: 'artifact',
      explanation:
        'Given/When/Then scenarios tagged with master milestones, each with its integration check.',
      linkTo: `${DOCS}#the-files-are-the-state`,
      column: 2,
      row: 0,
    },
    ...LANES.flatMap((letter, row) => laneNodes(letter, row)),
    // the lanes converge: one integration check per master milestone, across every repo
    {
      id: 'integration',
      label: 'Integration check',
      role: 'gate',
      explanation:
        "The master milestone's integration checks run once every repo's working tree is clean.",
      linkTo: `${DOCS}#execute`,
      column: FIRST_LANE_COLUMN + 4,
      row: 1,
    },
    {
      id: 'delivered',
      label: 'Master milestone delivered',
      role: 'artifact',
      explanation: 'Only a passing integration check marks the master milestone delivered.',
      linkTo: `${DOCS}#execute`,
      column: FIRST_LANE_COLUMN + 5,
      row: 1,
    },
  ],
  edges: [
    { source: 'epic', target: 'grilling' },
    { source: 'grilling', target: 'brd' },
    { source: 'integration', target: 'delivered' },
    ...LANES.flatMap(laneEdges),
    // the cross-lane dependency: a repo's execution waits on another repo's delivered milestone
    { source: 'handoff-a', target: 'execute-b' },
    { source: 'handoff-b', target: 'execute-c' },
  ],
};
