import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';
import { layer as jestLayer } from '@ladamczyk/qoq-oxlint-js-jest';
import { layer as tsLayer, testLayer } from '@ladamczyk/qoq-oxlint-ts';

import type { OxlintConfig } from 'oxlint';

export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, jestLayer, tsLayer, testLayer),
};
