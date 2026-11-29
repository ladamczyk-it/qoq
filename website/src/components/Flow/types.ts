export type TFlowNodeRole = 'artifact' | 'agent' | 'gate' | 'step';
export interface IFlowNode {
  id: string; // unique across the whole page, not just one definition
  eyebrow: string; // small uppercase line above the label: 'gate 1', 'agent', 'input', 'output'
  label: string; // visible text, server-rendered
  role: TFlowNodeRole; // 'gate' renders teal-bordered
  explanation: string; // one line, shown in the list and in the side panel
  linkTo: string; // site path starting with '/', e.g. '/docs/skills/qoq/plan'
  badge?: 'PASS' | 'APPROVED'; // the verdict word that gate's own docs name
}
export interface IFlowDefinition {
  altText: string; // the figure's accessible name
  nodes: readonly IFlowNode[];
}
export interface IPlaybackStep {
  nodeId: string; // an IFlowNode.id in the same page's flow definition
  caption: string; // what happened at this step, trimmed from the source Log line, verbatim otherwise
  verdict?: 'pass' | 'fail'; // only on steps whose node has role 'gate'
}
export interface IPlaybackCapture {
  capturedOn: string; // YYYY-MM-DD the run happened
  qoqVersion: string; // qoq version at capture time — a historical literal, never asserted equal to root package.json (the release rewrites that)
  source: string; // which plan / Logs it was transcribed from, in words
  steps: readonly IPlaybackStep[];
}
