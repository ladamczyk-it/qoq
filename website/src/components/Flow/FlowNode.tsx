import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import { Handle, type NodeProps, type Node } from '@xyflow/react';

import styles from './styles.module.css';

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
    <div className={`${styles.canvasNode} ${styles[data.role]}`} data-role={data.role}>
      {data.role === 'frame' ? (
        // out of the tab order: the canvas is aria-hidden, and the list already holds this link
        <Link className={styles.label} tabIndex={-1} to={data.linkTo}>
          {data.label}
        </Link>
      ) : (
        data.label
      )}
    </div>
    {sourcePosition !== undefined && (
      <Handle isConnectable={false} position={sourcePosition} type="source" />
    )}
  </>
);
