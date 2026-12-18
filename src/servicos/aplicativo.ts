/** Instalação e atualização do aplicativo (17.3). */

const CHAVE_RECARGA = 'loja-recarregou-versao';

/**
 * Se um arquivo de uma versão antiga não existe mais (nova versão publicada com a tela aberta),
 * recarrega uma única vez para pegar a versão nova.
 */
export function recarregarSeVersaoSumiu(): void {
  window.addEventListener('vite:preloadError', (evento) => {
    if (sessionStorage.getItem(CHAVE_RECARGA)) return; // já tentou: deixa o erro aparecer
    evento.preventDefault();
    sessionStorage.setItem(CHAVE_RECARGA, '1');
    location.reload();
  });
  window.addEventListener('load', () => { setTimeout(() => { sessionStorage.removeItem(CHAVE_RECARGA); }, 10_000); });
}

const EVENTO_VERSAO = 'versao-nova';
let esperando: ServiceWorker | null = null;

/** Há uma versão nova esperando para assumir? */
export function versaoEsperando(): boolean { return esperando !== null; }

export function aoHaverVersaoNova(f: () => void): () => void {
  window.addEventListener(EVENTO_VERSAO, f);
  return () => { window.removeEventListener(EVENTO_VERSAO, f); };
}

/** Marca a versão que espera (também usado nos testes). */
export function anunciarVersaoNova(sw: ServiceWorker | null): void {
  esperando = sw;
  window.dispatchEvent(new Event(EVENTO_VERSAO));
}

/** "Atualizar agora": a versão nova assume e a página recarrega. */
export function atualizarAgora(): void {
  if (!esperando) { location.reload(); return; }
  navigator.serviceWorker.addEventListener('controllerchange', () => { location.reload(); }, { once: true });
  esperando.postMessage('pular-espera');
}

function vigiar(reg: ServiceWorkerRegistration): void {
  if (reg.waiting && navigator.serviceWorker.controller) anunciarVersaoNova(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const novo = reg.installing;
    novo?.addEventListener('statechange', () => {
      if (novo.state === 'installed' && navigator.serviceWorker.controller) anunciarVersaoNova(novo);
    });
  });
}

/** Registra o service worker em produção e avisa quando há versão nova (15). */
export function registrarServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(vigiar).catch((erro: unknown) => { console.error('Service worker não registrado', erro); });
    // Pede armazenamento persistente para a interface guardada (17.3). Dados comerciais nunca ficam aqui.
    void navigator.storage.persist().catch((erro: unknown) => { console.error(erro); });
  });
}
