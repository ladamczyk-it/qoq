export type TFlowNodeRole = 'artifact' | 'agent' | 'gate' | 'step' | 'frame'; // 'frame' is used by M4's hero only
export interface IFlowNode {
  id: string; // unique within one definition; referenced by edges and parentId
  eyebrow?: string; // small uppercase line above the label
  label: string; // visible text, server-rendered
  role: TFlowNodeRole;
  explanation: string; // one line, shown in the list and in the side panel
  linkTo: string; // site path starting with '/', e.g. '/docs/skills/qoq/plan'
  column: number; // 0-based grid cell along the flow direction (relative to the parent frame)
  row: number; // 0-based grid cell across it (parallel lanes)
  badge?: 'PASS' | 'APPROVED'; // the verdict word that gate's own docs name
  parentId?: string; // must name a node whose role is 'frame'
}
interface IFlowEdge {
  source: string;
  target: string;
}
export interface IFlowDefinition {
  altText: string; // the diagram's accessible name
  nodes: readonly IFlowNode[];
  edges: readonly IFlowEdge[];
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
