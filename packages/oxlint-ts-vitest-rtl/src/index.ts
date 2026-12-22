import { layer as jsLayer, mergeLayers } from '@ladamczyk/qoq-oxlint-js';
import { layer as vitestLayer } from '@ladamczyk/qoq-oxlint-js-vitest';
import { layer as rtlLayer } from '@ladamczyk/qoq-oxlint-js-vitest-rtl';
import { layer as tsLayer, testLayer } from '@ladamczyk/qoq-oxlint-ts';
import { layer as tsVitestLayer } from '@ladamczyk/qoq-oxlint-ts-vitest';

import type { OxlintConfig } from 'oxlint';

export const configs: { base: OxlintConfig } = {
  base: mergeLayers(jsLayer, vitestLayer, rtlLayer, tsLayer, testLayer, tsVitestLayer),
};
