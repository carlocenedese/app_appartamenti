import { configDefaults, defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'desktop',
    include: ['test/**/*.test.ts'],
    // test/en is the `en` project (vitest.en.config.ts), with the language set to English.
    exclude: [...configDefaults.exclude, 'test/en/**'],
    environment: 'happy-dom',
    // tokens.test.ts reads tokens.css as text: without this a CSS import is an empty string.
    css: true,
  },
});
