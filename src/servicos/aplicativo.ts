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

/** Registra o service worker em produção. A versão nova vale na próxima abertura. */
export function registrarServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((erro: unknown) => { console.error('Service worker não registrado', erro); });
    // Pede armazenamento persistente para a interface guardada (17.3). Dados comerciais nunca ficam aqui.
    void navigator.storage.persist().catch((erro: unknown) => { console.error(erro); });
  });
}
