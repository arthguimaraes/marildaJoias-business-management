import { useRef } from 'react';

/**
 * Chave única de cada gravação (11.4, item 3). A mesma chave é reaproveitada enquanto a pessoa
 * tenta de novo a mesma operação (queda de rede não grava duas vezes) e trocada depois do sucesso.
 */
export function useChaveOperacao(): { chave: () => string; renovar: () => void } {
  const atual = useRef<string | null>(null);
  return {
    chave: () => (atual.current ??= crypto.randomUUID()),
    renovar: () => { atual.current = null; },
  };
}
