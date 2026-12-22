import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';
import { layer as reactLayer } from '@ladamczyk/qoq-oxlint-js-react';
import { layer as tsLayer } from '@ladamczyk/qoq-oxlint-ts';

import type { OxlintConfig } from 'oxlint';

export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, reactLayer, tsLayer),
};
