import type { ReactNode } from 'react';

import { Handle, type NodeProps, type Node } from '@xyflow/react';

import type { IFlowNodeData } from './layout';

export const FlowNode = ({
  data,
  sourcePosition,
  targetPosition,
}: NodeProps<Node<IFlowNodeData>>): ReactNode => (
  <>
    {targetPosition !== undefined && (
      <Handle isConnectable={false} position={targetPosition} type="target" />
    )}
    <div data-role={data.role}>{data.label}</div>
    {sourcePosition !== undefined && (
      <Handle isConnectable={false} position={sourcePosition} type="source" />
    )}
  </>
);
