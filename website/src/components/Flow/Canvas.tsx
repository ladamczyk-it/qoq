import { type ReactNode, useCallback, useState } from 'react';

import { useColorMode } from '@docusaurus/theme-common';
import { type NodeTypes, ReactFlow, type ReactFlowInstance } from '@xyflow/react';

import '@xyflow/react/dist/base.css';

import { FlowNode } from './FlowNode';
import { layoutEdges, layoutFlow, layoutSize } from './layout';
import { Panel } from './Panel';
import styles from './styles.module.css';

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

const ZOOM_DURATION = 400;

const Canvas = ({ definition }: ICanvasProps): ReactNode => {
  const { colorMode } = useColorMode();
  const { width, height } = layoutSize(definition);
  const [selectedId, setSelectedId] = useState<string>();
  const selectedNode = definition.nodes.find(({ id }) => id === selectedId);
  const closePanel = useCallback(() => setSelectedId(undefined), []);
  const [flow, setFlow] = useState<ReactFlowInstance>();
  const [zoomedFrameId, setZoomedFrameId] = useState<string>();
  const zoomDuration = (): number =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ZOOM_DURATION;
  const showNode = (id: string): void => {
    if (definition.nodes.find((node) => node.id === id)?.role !== 'frame') {
      setSelectedId(id);

      return;
    }

    setZoomedFrameId(id);
    void flow?.fitView({ nodes: [{ id }], duration: zoomDuration() });
  };
  const zoomOut = (): void => {
    setZoomedFrameId(undefined);
    void flow?.fitView({ duration: zoomDuration() });
  };

  // the panel and zoom-out button sit outside the aria-hidden wrapper, so they stay reachable
  return (
    <>
      <div
        aria-hidden="true"
        data-flow-canvas=""
        data-zoomed-frame={zoomedFrameId}
        style={{ aspectRatio: `${width} / ${height}` }}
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
          onInit={setFlow}
          onNodeClick={(_event, { id }) => showNode(id)}
          panOnDrag={false}
          panOnScroll={false}
          preventScrolling={false}
          zoomOnDoubleClick={false}
          zoomOnPinch={false}
          zoomOnScroll={false}
        />
      </div>
      {zoomedFrameId !== undefined && (
        <button className={styles.zoomOut} data-flow-zoom-out="" onClick={zoomOut} type="button">
          Show the whole flow
        </button>
      )}
      {selectedNode !== undefined && <Panel node={selectedNode} onClose={closePanel} />}
    </>
  );
};

export default Canvas;
