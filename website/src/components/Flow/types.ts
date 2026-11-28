export type TFlowNodeRole = 'artifact' | 'agent' | 'gate' | 'step' | 'frame'; // 'frame' is used by M4's hero only
export interface IFlowNode {
  id: string; // unique within one definition; referenced by edges and parentId
  label: string; // visible text, server-rendered
  role: TFlowNodeRole;
  explanation: string; // one line, shown in the list and in the side panel
  linkTo: string; // site path starting with '/', e.g. '/docs/skills/qoq/plan'
  column: number; // 0-based grid cell along the flow direction (relative to the parent frame)
  row: number; // 0-based grid cell across it (parallel lanes)
  parentId?: string; // must name a node whose role is 'frame'
}
export interface IFlowEdge {
  source: string;
  target: string;
}
export interface IFlowDefinition {
  altText: string; // the diagram's accessible name
  nodes: readonly IFlowNode[];
  edges: readonly IFlowEdge[];
}
