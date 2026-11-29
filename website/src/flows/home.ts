import type { IFlowDefinition } from '../components/Flow/types';

export const homePipeline: IFlowDefinition = {
  altText:
    'How a ticket ships: a spec becomes a plan, qoq-developer builds it test-first, two gates check it, a milestone gate reviews it, and it is delivered.',
  nodes: [
    {
      id: 'spec',
      eyebrow: 'input',
      label: 'Spec',
      role: 'artifact',
      explanation: 'what to build',
      linkTo: '/docs/skills/qoq/plan',
    },
    {
      id: 'plan',
      eyebrow: 'qoq plan',
      label: 'Plan',
      role: 'step',
      explanation: 'milestones & tickets',
      linkTo: '/docs/skills/qoq/plan',
    },
    {
      id: 'developer',
      eyebrow: 'agent',
      label: 'qoq-developer',
      role: 'agent',
      explanation: 'test-first',
      linkTo: '/docs/skills/qoq/execute',
    },
    {
      id: 'gate-fix',
      eyebrow: 'gate 1',
      label: 'qoq fix',
      role: 'gate',
      explanation: 'lint, format, dupes',
      linkTo: '/docs/skills/qoq/fix',
      badge: 'PASS',
    },
    {
      id: 'gate-test-reviewer',
      eyebrow: 'gate 2',
      label: 'test-reviewer',
      role: 'gate',
      explanation: 'specs test the criteria',
      linkTo: '/docs/skills/qoq/execute',
      badge: 'APPROVED',
    },
    {
      id: 'milestone-gate',
      eyebrow: 'milestone',
      label: 'sheriff · review',
      role: 'gate',
      explanation: 'security, spec, standards',
      linkTo: '/docs/skills/qoq/review',
    },
    {
      id: 'delivered',
      eyebrow: 'output',
      label: 'Delivered',
      role: 'artifact',
      explanation: 'committed, recorded',
      linkTo: '/docs/skills/qoq/execute',
    },
  ],
};
