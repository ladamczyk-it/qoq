import type { IFlowDefinition, IFlowNode, TFlowNodeRole } from './types';
import type { Edge, Node, Position } from '@xyflow/react';

export type TFlowLayoutDirection = 'horizontal';

export interface IFlowNodeData extends Record<string, unknown> {
  label: string;
  role: TFlowNodeRole;
}

interface ISize {
  width: number;
  height: number;
}

export const CELL_WIDTH = 200;
export const CELL_HEIGHT = 96;
const FRAME_PADDING = 24;

const sizeByRole: Record<Exclude<TFlowNodeRole, 'frame'>, ISize> = {
  agent: { width: 176, height: 72 },
  artifact: { width: 160, height: 56 },
  gate: { width: 160, height: 64 },
  step: { width: 160, height: 56 },
};

// `Position` is a runtime enum; its string values are spelled out here to keep this module free of runtime imports
const handlesByDirection: Record<
  TFlowLayoutDirection,
  { sourcePosition: Position; targetPosition: Position }
> = {
  horizontal: {
    sourcePosition: 'right' as Position.Right,
    targetPosition: 'left' as Position.Left,
  },
};

const childrenOf = (definition: IFlowDefinition, parentId: string): IFlowNode[] =>
  definition.nodes.filter((node) => node.parentId === parentId);

const sizeOf = (definition: IFlowDefinition, node: IFlowNode): ISize => {
  if (node.role !== 'frame') {
    return sizeByRole[node.role];
  }

  const children = childrenOf(definition, node.id);

  return {
    width:
      Math.max(0, ...children.map(({ column }) => column + 1)) * CELL_WIDTH + 2 * FRAME_PADDING,
    height: Math.max(0, ...children.map(({ row }) => row + 1)) * CELL_HEIGHT + 2 * FRAME_PADDING,
  };
};

export const layoutFlow = (
  definition: IFlowDefinition,
  direction: TFlowLayoutDirection
): Node<IFlowNodeData>[] =>
  definition.nodes.map((node) => {
    const { width, height } = sizeOf(definition, node);
    const offset = node.parentId === undefined ? 0 : FRAME_PADDING;
    // ponytail: a frame takes one grid cell's origin, so siblings to its right overlap a frame wider than one cell
    const centring =
      node.role === 'frame'
        ? { x: 0, y: 0 }
        : { x: (CELL_WIDTH - width) / 2, y: (CELL_HEIGHT - height) / 2 };

    return {
      id: node.id,
      type: node.role,
      data: { label: node.label, role: node.role },
      position: {
        x: offset + node.column * CELL_WIDTH + centring.x,
        y: offset + node.row * CELL_HEIGHT + centring.y,
      },
      width,
      height,
      ...handlesByDirection[direction],
      ...(node.parentId !== undefined && { parentId: node.parentId, extent: 'parent' as const }),
    };
  });

export const layoutEdges = (definition: IFlowDefinition): Edge[] =>
  definition.edges.map(({ source, target }) => ({
    id: `${source}-${target}`,
    source,
    target,
    animated: true,
  }));
