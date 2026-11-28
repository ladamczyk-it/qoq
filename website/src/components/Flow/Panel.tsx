import { type ReactNode, useEffect } from 'react';

import Link from '@docusaurus/Link';

import styles from './styles.module.css';

import type { IFlowNode } from './types';

interface IPanelProps {
  node: IFlowNode;
  onClose: () => void;
}

export const Panel = ({ node, onClose }: IPanelProps): ReactNode => {
  // on document, not the panel: after a canvas click focus sits outside the panel
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', closeOnEscape);

    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <aside className={styles.panel} data-flow-panel="">
      <Link className={styles.label} to={node.linkTo}>
        {node.label}
      </Link>
      <p className={styles.explanation}>{node.explanation}</p>
      <button
        aria-label="Close"
        className={styles.panelClose}
        data-flow-panel-close=""
        onClick={onClose}
        type="button"
      >
        ×
      </button>
    </aside>
  );
};
