import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    // Arquivos com hash: cache de 1 ano (18.4).
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  server: { port: 5173 },
});
