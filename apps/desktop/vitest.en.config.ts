import { defineProject } from 'vitest/config';

// The screens in English (plan 106): test/en/setup.ts sets the language before a view is loaded.
// The `desktop` project (vitest.config.ts) leaves test/en out and stays Italian.
export default defineProject({
  test: {
    name: 'en',
    include: ['test/en/**/*.test.ts'],
    setupFiles: ['test/en/setup.ts'],
    environment: 'happy-dom',
  },
});
