import { useSyncExternalStore } from 'react';

/** Preferências guardadas só no aparelho. Nunca dados comerciais (RNF-13). */
export type TamanhoTexto = 'normal' | 'grande' | 'muito-grande';

const CHAVE_TAMANHO = 'loja-tamanho-texto';
const ouvintes = new Set<() => void>();

export function lerTamanhoTexto(): TamanhoTexto {
  const v = localStorage.getItem(CHAVE_TAMANHO);
  return v === 'grande' || v === 'muito-grande' ? v : 'normal';
}

export function aplicarTamanhoTexto(t: TamanhoTexto = lerTamanhoTexto()): void {
  if (t === 'normal') document.documentElement.removeAttribute('data-tamanho-texto');
  else document.documentElement.setAttribute('data-tamanho-texto', t);
}

export function definirTamanhoTexto(t: TamanhoTexto): void {
  localStorage.setItem(CHAVE_TAMANHO, t);
  aplicarTamanhoTexto(t);
  ouvintes.forEach((o) => { o(); });
}

export function useTamanhoTexto(): TamanhoTexto {
  return useSyncExternalStore(
    (o) => { ouvintes.add(o); return () => ouvintes.delete(o); },
    lerTamanhoTexto,
    () => 'normal' as const,
  );
}

const CHAVE_EMAIL = 'loja-email';
export const emailLembrado = {
  ler: (): string => localStorage.getItem(CHAVE_EMAIL) ?? '',
  guardar: (email: string): void => { localStorage.setItem(CHAVE_EMAIL, email); },
};
