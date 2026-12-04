import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'desktop',
    include: ['test/**/*.test.ts'],
    environment: 'happy-dom',
    // tokens.test.ts reads tokens.css as text: without this a CSS import is an empty string.
    css: true,
  },
});
