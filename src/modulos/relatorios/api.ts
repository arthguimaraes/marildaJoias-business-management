import { useQuery } from '@tanstack/react-query';
import { rpc } from '../../servicos/supabase';

export type NomeRelatorio = 'vendas' | 'mais-vendidos' | 'categorias' | 'clientes' | 'quem-deve' | 'acabando' | 'caixa' | 'parado';

/** Lê um relatório (spec 7.9). Os que não usam período ignoram de/ate. */
export function useRelatorio<T>(funcao: string, args: Record<string, unknown>, habilitado: boolean) {
  return useQuery({
    queryKey: ['relatorio', funcao, args],
    queryFn: ({ signal }) => rpc<T[]>(funcao, args, signal),
    enabled: habilitado,
  });
}
