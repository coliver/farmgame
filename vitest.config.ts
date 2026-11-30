import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text', 'html'],
      // Enforced: `npm run coverage` fails if any of these drop.
      thresholds: { branches: 90, statements: 90, functions: 90, lines: 90 },
    },
  },
});
