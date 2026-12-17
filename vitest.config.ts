import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'dominio',
          include: ['src/dominio/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'banco',
          include: ['testes/banco/**/*.test.ts'],
          environment: 'node',
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      include: ['src/dominio/**/*.ts'],
      exclude: ['src/dominio/**/*.test.ts'],
      thresholds: { lines: 95, functions: 95, branches: 95, statements: 95 },
    },
  },
});
