import type { IFlowDefinition } from '../components/Flow/types';

export const deliveryPerTicket: IFlowDefinition = {
  altText:
    'What happens to each ticket in the qoq delivery loop: its acceptance criteria are written as assertions, qoq-test-advisor suggests the cases they leave unsaid, qoq-developer turns them red then green, the ticket passes Gate 1 (qoq fix) and Gate 2 (qoq-test-reviewer), and only then is it committed.',
  nodes: [
    {
      id: 'tickets',
      eyebrow: 'ticket',
      label: 'Acceptance criteria',
      role: 'artifact',
      explanation: 'written as assertions',
      linkTo: '/docs/skills/qoq/plan',
    },
    {
      id: 'test-advisor',
      eyebrow: 'agent',
      label: 'qoq-test-advisor',
      role: 'agent',
      explanation: 'suggests cases to test',
      linkTo: '/docs/skills/qoq/execute',
    },
    {
      id: 'developer',
      eyebrow: 'agent',
      label: 'qoq-developer',
      role: 'agent',
      explanation: 'red → green per criterion',
      linkTo: '/docs/skills/qoq/execute',
    },
    {
      id: 'gate-fix',
      eyebrow: 'gate 1',
      label: 'qoq fix',
      role: 'gate',
      explanation: "on the ticket's files",
      linkTo: '/docs/skills/qoq/fix',
    },
    {
      id: 'gate-test-reviewer',
      eyebrow: 'gate 2',
      label: 'qoq-test-reviewer',
      role: 'gate',
      explanation: 'specs test the criteria',
      linkTo: '/docs/skills/qoq/execute',
    },
    {
      id: 'commit',
      eyebrow: 'git',
      label: 'Commit',
      role: 'step',
      explanation: 'hash recorded on the ticket',
      linkTo: '/docs/skills/qoq/execute',
    },
  ],
};

export const deliveryPerMilestone: IFlowDefinition = {
  altText:
    'What happens to each milestone in the qoq delivery loop once its tickets are in: a refactor pass, the project’s own build and tests, a qoq-sheriff security sweep and a qoq-reviewer spec and standards review, before the milestone is delivered.',
  nodes: [
    {
      id: 'refactor',
      eyebrow: 'refactor',
      label: 'qoq refactor',
      role: 'gate',
      explanation: 'four assessments',
      linkTo: '/docs/skills/qoq/refactor',
    },
    {
      id: 'suite',
      eyebrow: 'suite',
      label: 'Build + tests',
      role: 'gate',
      explanation: "the project's own",
      linkTo: '/docs/skills/qoq/execute',
    },
    {
      id: 'sheriff',
      eyebrow: 'security',
      label: 'qoq-sheriff',
      role: 'gate',
      explanation: 'logic-level findings',
      linkTo: '/docs/skills/qoq/sheriff',
    },
    {
      id: 'reviewer',
      eyebrow: 'review',
      label: 'qoq-reviewer',
      role: 'gate',
      explanation: 'spec + standards',
      linkTo: '/docs/skills/qoq/review',
    },
    {
      id: 'delivered',
      eyebrow: 'output',
      label: 'Delivered',
      role: 'artifact',
      explanation: 'outcome written, open findings filed, stacked PR opened',
      linkTo: '/docs/skills/qoq/execute',
    },
  ],
};
