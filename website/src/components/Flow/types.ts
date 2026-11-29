type TFlowNodeRole = 'artifact' | 'agent' | 'gate' | 'step';
export interface IFlowNode {
  id: string; // unique across the whole page, not just one definition
  eyebrow: string; // small uppercase line above the label: 'gate 1', 'agent', 'input', 'output'
  label: string; // visible text, server-rendered
  role: TFlowNodeRole; // 'gate' renders teal-bordered
  explanation?: string; // optional; omitted where the label says it all
  linkTo: string; // site path starting with '/', e.g. '/docs/skills/qoq/plan'
  badge?: 'PASS' | 'APPROVED'; // the verdict word that gate's own docs name
}
export interface IFlowDefinition {
  altText: string; // the figure's accessible name
  nodes: readonly IFlowNode[];
}
