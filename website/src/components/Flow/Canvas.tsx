import type { ReactNode } from 'react';

import { useColorMode } from '@docusaurus/theme-common';
import { type NodeTypes, ReactFlow } from '@xyflow/react';

import '@xyflow/react/dist/base.css';

import { FlowNode } from './FlowNode';
import { CELL_HEIGHT, CELL_WIDTH, layoutEdges, layoutFlow } from './layout';

import type { IFlowDefinition, TFlowNodeRole } from './types';

interface ICanvasProps {
  definition: IFlowDefinition;
}

// module-level: React Flow re-registers every node type when this object's identity changes
const nodeTypes: Record<TFlowNodeRole, NodeTypes[string]> = {
  agent: FlowNode,
  artifact: FlowNode,
  frame: FlowNode,
  gate: FlowNode,
  step: FlowNode,
};

const Canvas = ({ definition }: ICanvasProps): ReactNode => {
  const { colorMode } = useColorMode();
  const topLevel = definition.nodes.filter(({ parentId }) => parentId === undefined);
  const columns = Math.max(...topLevel.map(({ column }) => column + 1));
  const rows = Math.max(...topLevel.map(({ row }) => row + 1));

  return (
    <div
      aria-hidden="true"
      data-flow-canvas=""
      style={{ aspectRatio: `${columns * CELL_WIDTH} / ${rows * CELL_HEIGHT}` }}
    >
      <ReactFlow
        colorMode={colorMode}
        edges={layoutEdges(definition)}
        elementsSelectable={false}
        fitView
        minZoom={0.1}
        nodes={layoutFlow(definition, 'horizontal')}
        nodesConnectable={false}
        nodesDraggable={false}
        nodeTypes={nodeTypes}
        panOnDrag={false}
        panOnScroll={false}
        preventScrolling={false}
        zoomOnDoubleClick={false}
        zoomOnPinch={false}
        zoomOnScroll={false}
      />
    </div>
  );
};

export default Canvas;
