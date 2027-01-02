import { createRequire } from 'module';

import { createTestingLibraryPreset } from '@ladamczyk/qoq-oxlint-js';
import { layer as jestLayer } from '@ladamczyk/qoq-oxlint-js-jest';

export {
  OXLINT_ANALYZED_VERSION,
  OXLINT_RELEASE_URL,
  TESTING_LIBRARY_RULES as rules,
} from '@ladamczyk/qoq-oxlint-js';

export const { layer, configs } = createTestingLibraryPreset(
  jestLayer,
  createRequire(import.meta.url).resolve('eslint-plugin-testing-library')
);
