import { defineConfig } from 'vitest/config';

// The Windows CI runner is slow on file writes: script tests went past 5 s (tests) and 10 s (hooks).
const windows = process.platform === 'win32';

// One run for the whole workspace: every package with its own vitest config, plus the
// tests of the repository scripts. The coverage threshold applies to the pure core only.
export default defineConfig({
  test: {
    projects: [
      'packages/*',
      'apps/*',
      // The screens in English (plan 106): a second project on the same app.
      'apps/desktop/vitest.en.config.ts',
      {
        test: {
          name: 'scripts',
          include: ['scripts/**/*.test.mjs'],
          ...(windows && { testTimeout: 20_000, hookTimeout: 40_000 }),
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/**/*.ts'],
      reporter: ['text-summary', 'lcov'],
      thresholds: { lines: 90 },
    },
  },
});
