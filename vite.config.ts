import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Gera, por ambiente, o manifesto do PWA (17.3) e os cabeçalhos de segurança (13.4). */
function arquivosDoAmbiente(env: Record<string, string>): Plugin {
  return {
    name: 'arquivos-do-ambiente',
    apply: 'build',
    generateBundle() {
      const nome = env.VITE_NOME_LOJA ?? 'Marilda Jóias';
      const supabase = env.VITE_SUPABASE_URL ?? '';
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: JSON.stringify({
          name: nome,
          short_name: nome,
          lang: 'pt-BR',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#FAF8FB',
          theme_color: '#5B2C74',
          icons: [
            { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icones/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        }, null, 2),
      });
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "font-src 'self'",
        `img-src 'self' data: blob: ${supabase}`,
        `connect-src 'self' ${supabase}`,
        "manifest-src 'self'",
        "worker-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ].join('; ');
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: [
          '/*',
          `  Content-Security-Policy: ${csp}`,
          '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
          '  X-Content-Type-Options: nosniff',
          '  Referrer-Policy: strict-origin-when-cross-origin',
          '  Permissions-Policy: geolocation=(), microphone=(), camera=(self)',
          '/',
          '  Cache-Control: no-cache',
          '/index.html',
          '  Cache-Control: no-cache',
          '/sw.js',
          '  Cache-Control: no-cache',
          '/manifest.webmanifest',
          '  Cache-Control: no-cache',
          '/assets/*',
          '  Cache-Control: public, max-age=31536000, immutable',
          '/fontes/*',
          '  Cache-Control: public, max-age=31536000, immutable',
          '',
        ].join('\n'),
      });
    },
    transformIndexHtml() {
      // preconnect ao Supabase (18.4).
      const url = env.VITE_SUPABASE_URL;
      return url ? [{ tag: 'link', attrs: { rel: 'preconnect', href: url, crossorigin: '' }, injectTo: 'head' }] : [];
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), tailwindcss(), arquivosDoAmbiente(env)],
    build: { target: 'es2022', assetsInlineLimit: 0, sourcemap: false },
    server: { port: 5173 },
  };
});
