import { configDefaults, defineConfig } from 'vitest/config';

// Vitest empties style sheets unless named; theme.ts reads tokens.css as text.
export default defineConfig({
  test: {
    // These limits only end a test that hangs. A busy machine is no failure.
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // The end-to-end tests are Playwright's.
    exclude: [...configDefaults.exclude, '**/e2e/**'],
    css: { include: [/tokens\.css/] },
    setupFiles: ['./packages/ui/src/test/setup.ts', './apps/console/src/test/words.ts'],
  },
});
