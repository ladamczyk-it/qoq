import type { IFlowDefinition, IFlowNode, TFlowNodeRole } from './types';
import type { Edge, Node, Position } from '@xyflow/react';

export type TFlowLayoutDirection = 'horizontal';

export interface IFlowNodeData extends Record<string, unknown> {
  label: string;
  linkTo: string;
  role: TFlowNodeRole;
}

interface ISize {
  width: number;
  height: number;
}

export const CELL_WIDTH = 200;
export const CELL_HEIGHT = 96;
const FRAME_PADDING = 24;
const FRAME_TITLE_HEIGHT = 32;
// the free space a 200×96 cell leaves around its widest (agent) node, kept around a frame too
const CELL_GAP = 24;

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

interface IGrid {
  columnStarts: number[];
  columnWidths: number[];
  rowStarts: number[];
  rowHeights: number[];
  size: ISize;
}

const childrenOf = (definition: IFlowDefinition, parentId?: string): IFlowNode[] =>
  definition.nodes.filter((node) => node.parentId === parentId);

const sumOf = (extents: number[]): number => extents.reduce((total, extent) => total + extent, 0);

const startsOf = (extents: number[]): number[] =>
  extents.map((_, index) => sumOf(extents.slice(0, index)));

// innermost first: a frame's size is its children's grid, and a column or row is as wide as its widest member
const gridOf = (definition: IFlowDefinition, parentId?: string): IGrid => {
  const cells = childrenOf(definition, parentId).map((node) => ({
    node,
    size: sizeOf(definition, node),
  }));
  const extentsAlong = (
    axis: 'column' | 'row',
    dimension: keyof ISize,
    cellExtent: number
  ): number[] =>
    Array.from({ length: Math.max(0, ...cells.map(({ node }) => node[axis] + 1)) }, (_, index) =>
      Math.max(
        cellExtent,
        ...cells
          .filter(({ node }) => node[axis] === index)
          .map(({ size }) => size[dimension] + CELL_GAP)
      )
    );
  const columnWidths = extentsAlong('column', 'width', CELL_WIDTH);
  const rowHeights = extentsAlong('row', 'height', CELL_HEIGHT);

  return {
    columnStarts: startsOf(columnWidths),
    columnWidths,
    rowStarts: startsOf(rowHeights),
    rowHeights,
    size: { width: sumOf(columnWidths), height: sumOf(rowHeights) },
  };
};

function sizeOf(definition: IFlowDefinition, node: IFlowNode): ISize {
  if (node.role !== 'frame') {
    return sizeByRole[node.role];
  }

  const { size } = gridOf(definition, node.id);

  return {
    width: size.width + 2 * FRAME_PADDING,
    height: size.height + 2 * FRAME_PADDING + FRAME_TITLE_HEIGHT,
  };
}

// the top-level grid's extent, for the canvas wrapper's aspect ratio
export const layoutSize = (definition: IFlowDefinition): ISize => gridOf(definition).size;

export const layoutFlow = (
  definition: IFlowDefinition,
  direction: TFlowLayoutDirection
): Node<IFlowNodeData>[] =>
  definition.nodes.map((node) => {
    const { width, height } = sizeOf(definition, node);
    const { columnStarts, columnWidths, rowStarts, rowHeights } = gridOf(definition, node.parentId);
    const offset =
      node.parentId === undefined
        ? { x: 0, y: 0 }
        : { x: FRAME_PADDING, y: FRAME_PADDING + FRAME_TITLE_HEIGHT };

    return {
      id: node.id,
      type: node.role,
      data: { label: node.label, linkTo: node.linkTo, role: node.role },
      position: {
        x: offset.x + columnStarts[node.column] + (columnWidths[node.column] - width) / 2,
        y: offset.y + rowStarts[node.row] + (rowHeights[node.row] - height) / 2,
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
