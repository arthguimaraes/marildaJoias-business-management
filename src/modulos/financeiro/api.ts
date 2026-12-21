import { useQuery } from '@tanstack/react-query';
import { banco, rpc } from '../../servicos/supabase';

export interface ResumoFinanceiro {
  vendido: number; recebido: number; falta_receber: number; atrasado: number;
  despesas_pagas: number; outras_receitas: number; sobrou_no_caixa: number;
  custo_pecas: number; perdas: number; lucro_estimado: number;
  itens_sem_custo: number; estimativa_incompleta: boolean;
}

export interface Lancamento {
  id: string; tipo: 'despesa' | 'receita'; categoria: string; descricao: string;
  valor: number; vencimento: string; pago_em: string | null;
  fornecedor_id: string | null; fornecedor: string | null; observacoes: string | null;
  excluido_em: string | null; criado_por: string; criado_em: string;
}

export interface LancamentoParaSalvar {
  tipo: 'despesa' | 'receita'; categoria: string; descricao: string;
  valor: number; vencimento: string; pago_em: string | null;
  fornecedor_id: string | null; observacoes: string | null;
}

/** A função do banco devolve uma tabela de uma linha: o PostgREST manda uma lista. */
export function primeiraLinha<T>(dado: T | T[]): T {
  const linha = Array.isArray(dado) ? dado[0] : dado;
  if (!linha) throw new Error('RESUMO_VAZIO');
  return linha;
}

/** Indicadores do período (7.8, 10.5). */
export function useResumoFinanceiro(de: string, ate: string) {
  return useQuery({
    queryKey: ['resumo-financeiro', de, ate],
    queryFn: async ({ signal }) => primeiraLinha(await rpc<ResumoFinanceiro | ResumoFinanceiro[]>('resumo_financeiro', { p_de: de, p_ate: ate }, signal)),
    enabled: !!de && !!ate,
  });
}

/** Lançamentos do período, não excluídos. */
export function useLancamentos(de: string, ate: string) {
  return useQuery({
    queryKey: ['lancamentos', de, ate],
    queryFn: async ({ signal }) => {
      const r = await banco.from('lancamentos')
        .select('id, tipo, categoria, descricao, valor, vencimento, pago_em, fornecedor_id, observacoes, excluido_em, criado_por, criado_em')
        .is('excluido_em', null)
        .gte('vencimento', de)
        .lte('vencimento', ate)
        .order('vencimento', { ascending: true })
        .abortSignal(signal);
      if (r.error) throw new Error(r.error.message);
      return r.data as Lancamento[];
    },
    enabled: !!de && !!ate,
  });
}

export function salvarLancamento(chave: string, d: LancamentoParaSalvar, id: string | null = null) {
  return rpc<{ id: string }>('salvar_lancamento', {
    p_chave: chave, p_dados: d, p_id: id ?? null,
  });
}

export function excluirLancamento(chave: string, id: string) {
  return rpc<{ id: string; excluido: boolean }>('excluir_lancamento', { p_chave: chave, p_id: id });
}

export interface ItemSemCusto { id: string; venda_id: string; data_venda: string; descricao: string; quantidade: number; total: number }

/** Peças vendidas sem preço de custo no período (RF-50). */
export function useItensSemCusto(de: string, ate: string) {
  return useQuery({
    queryKey: ['itens-sem-custo', de, ate],
    queryFn: ({ signal }) => rpc<ItemSemCusto[]>('itens_sem_custo', { p_de: de, p_ate: ate }, signal),
    enabled: !!de && !!ate,
  });
}

/** Preenche o custo de uma peça vendida. Depois de preenchido, não muda (RN-22). */
export function completarCusto(chave: string, item: string, custo: number) {
  return rpc<unknown>('completar_custo', { p_chave: chave, p_venda_item: item, p_custo: custo });
}
