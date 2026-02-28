import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'scripts/__tests__/**/*.test.mjs',
      'src/__tests__/**/*.test.ts',
    ],
    testTimeout: 10000,
  },
});
