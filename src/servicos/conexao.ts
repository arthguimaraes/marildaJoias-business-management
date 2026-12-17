import { useSyncExternalStore } from 'react';

function assinar(aviso: () => void) {
  window.addEventListener('online', aviso);
  window.addEventListener('offline', aviso);
  return () => { window.removeEventListener('online', aviso); window.removeEventListener('offline', aviso); };
}

/** true quando o aparelho diz que está sem internet (12.7). */
export function useSemInternet(): boolean {
  return useSyncExternalStore(assinar, () => !navigator.onLine, () => false);
}
