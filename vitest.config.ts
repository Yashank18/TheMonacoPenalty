import { defineConfig, configDefaults } from 'vitest/config';

/**
 * Monaco (root) test scope. The `Hulkenberg/` sub-project is a separate,
 * self-contained app with its own package.json and tests — run those from
 * inside that folder. Exclude it here so the root `npm test` stays scoped
 * to the Monaco timing-math suite.
 */
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'Hulkenberg/**'],
  },
});
