import { createRequire } from 'module';

import { createTestingLibraryPreset } from '@ladamczyk/qoq-oxlint-js';
import { layer as vitestLayer } from '@ladamczyk/qoq-oxlint-js-vitest';

export {
  OXLINT_ANALYZED_VERSION,
  OXLINT_RELEASE_URL,
  TESTING_LIBRARY_RULES as rules,
} from '@ladamczyk/qoq-oxlint-js';

export const { layer, configs } = createTestingLibraryPreset(
  vitestLayer,
  createRequire(import.meta.url).resolve('eslint-plugin-testing-library')
);
