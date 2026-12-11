import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    reporters: ['default', '@ladamczyk/vitest-stderr-digest'],
  },
});
