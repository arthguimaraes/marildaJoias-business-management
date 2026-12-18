import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'dominio',
          include: ['src/dominio/**/*.test.ts', 'src/modulos/**/leitura/*.test.ts', 'src/modulos/acesso/*.test.ts', 'scripts/**/*.test.mjs', 'worker/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'interface',
          include: ['src/**/*.test.tsx', 'src/servicos/**/*.test.ts'],
          environment: 'jsdom',
          setupFiles: ['testes/preparar-interface.ts'],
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
