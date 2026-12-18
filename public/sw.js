/* Service worker (17.3). Guarda SÓ a interface: HTML, JS, CSS, fonte e ícones.
 * Nunca respostas da API nem dados de clientes: pedidos a outras origens (Supabase) não passam aqui.
 * HTML: rede primeiro, para nunca ficar preso em versão antiga; cópia só para abrir sem rede.
 * Arquivos com hash (/assets/): cache primeiro, guardados quando usados pela primeira vez. */
const VERSAO = 'v2';
const CACHE_HTML = `html-${VERSAO}`;
const CACHE_ARQUIVOS = `arquivos-${VERSAO}`;
const ESSENCIAIS = ['/fontes/atkinson-hyperlegible-next-latin.woff2', '/icones/icone-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_ARQUIVOS).then((c) => c.addAll(ESSENCIAIS)));
});

// "Atualizar agora" (15): a página pede para a versão nova assumir já.
self.addEventListener('message', (e) => { if (e.data === 'pular-espera') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((nomes) => Promise.all(nomes.filter((n) => ![CACHE_HTML, CACHE_ARQUIVOS].includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API e fotos: nunca

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => { if (r.ok) { const copia = r.clone(); caches.open(CACHE_HTML).then((c) => c.put('/', copia)); } return r; })
        .catch(() => caches.match('/', { cacheName: CACHE_HTML }).then((r) => r || Response.error())),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fontes/') || url.pathname.startsWith('/icones/')) {
    e.respondWith(
      caches.match(req, { cacheName: CACHE_ARQUIVOS }).then((guardado) => guardado || fetch(req).then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE_ARQUIVOS).then((c) => c.put(req, copia)); }
        return r;
      })),
    );
  }
});
