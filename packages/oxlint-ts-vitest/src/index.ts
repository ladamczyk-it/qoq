import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';
import { layer as vitestLayer } from '@ladamczyk/qoq-oxlint-js-vitest';
import { layer as tsLayer, testLayer } from '@ladamczyk/qoq-oxlint-ts';

import type { OxlintConfig } from 'oxlint';

export const layer: OxlintConfig = {
  settings: { vitest: { typecheck: true } },
};

export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, vitestLayer, tsLayer, testLayer, layer),
};
