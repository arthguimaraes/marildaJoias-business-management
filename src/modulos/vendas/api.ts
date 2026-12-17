import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ErroApp, codigoDoErro } from '../../servicos/mensagens-erro';
import { banco, rpc } from '../../servicos/supabase';
import type { ProdutoLista } from '../produtos/api';
import type { ClienteLista } from '../clientes/api';

export type TipoForma = 'dinheiro' | 'pix' | 'credito' | 'debito' | 'credito_cliente' | 'outra';
export interface FormaPagamento { id: string; nome: string; tipo: TipoForma; taxa_pontos_base: number; ordem: number; ativa: boolean }

export interface Configuracoes {
  nome_negocio: string; telefone_suporte: string | null; desconto_alerta_percentual: number;
  mensagem_cobranca: string; mensagem_comprovante: string;
}

export interface ItemVenda { id: string; produto_id: string | null; descricao: string; quantidade: number; preco_unitario: number; desconto: number; total: number }
export interface ParcelaVenda { numero: number; vencimento: string; valor: number; pendente: number }
export interface RecebimentoVenda {
  id: string; natureza: 'recebimento' | 'reembolso'; valor: number; data: string; forma: string; forma_tipo: TipoForma;
  forma_pagamento_id: string; parcelas_cartao: number | null; grupo_id: string | null; outras_vendas: number[];
  anulado_em: string | null; motivo_anulacao: string | null;
}
export interface VendaDetalhe {
  id: string; numero: number; tipo: 'venda' | 'saldo_anterior'; cliente_id: string | null; cliente: string | null; cliente_telefone: string | null;
  data_venda: string; criado_em: string; status: 'concluida' | 'cancelada'; total: number; pago: number; saldo: number; devolvido: number;
  observacoes: string | null; motivo_cancelamento: string | null; credito_disponivel: number;
  corrigida_por: { id: string; numero: number } | null; substitui: { id: string; numero: number } | null;
  tem_devolucao: boolean; pode_desfazer: boolean;
  itens: ItemVenda[]; parcelas: ParcelaVenda[]; recebimentos: RecebimentoVenda[];
}

export interface FaltaEstoque { produto_id: string; nome: string; disponivel: number; pedido: number }
export interface VendaRegistrada { id: string; numero: number; total: number; pago: number; saldo: number }

export function useFormas() {
  return useQuery({
    queryKey: ['formas'],
    queryFn: async ({ signal }) => {
      const r = await banco.from('formas_pagamento').select('id, nome, tipo, taxa_pontos_base, ordem, ativa').order('ordem').order('nome').abortSignal(signal);
      if (r.error) throw new ErroApp(codigoDoErro(r.error), r.error.message);
      return r.data as FormaPagamento[];
    },
    staleTime: 5 * 60_000,
  });
}

export function useConfiguracoes() {
  return useQuery({
    queryKey: ['configuracoes'],
    queryFn: async ({ signal }) => {
      const r = await banco.from('configuracoes')
        .select('nome_negocio, telefone_suporte, desconto_alerta_percentual, mensagem_cobranca, mensagem_comprovante').abortSignal(signal).single<Configuracoes>();
      if (r.error) throw new ErroApp(codigoDoErro(r.error), r.error.message);
      return r.data;
    },
    staleTime: 5 * 60_000,
  });
}

export async function buscarPecas(texto: string, sinal: AbortSignal): Promise<ProdutoLista[]> {
  const r = await rpc<ProdutoLista[]>('buscar_produtos', { p_texto: texto, p_categoria: null, p_situacao: 'ativos', p_limite: 8 }, sinal);
  return r;
}

export async function buscarClientesVenda(texto: string, sinal: AbortSignal): Promise<ClienteLista[]> {
  const r = await rpc<ClienteLista[]>('buscar_clientes', { p_texto: texto, p_com_saldo: false, p_arquivados: false, p_limite: 8 }, sinal);
  return r;
}

export function useVenda(id: string | undefined) {
  return useQuery({
    queryKey: ['venda', id],
    enabled: Boolean(id),
    queryFn: ({ signal }) => rpc<VendaDetalhe>('detalhe_venda', { p_id: id }, signal),
  });
}

export function registrarVenda(chave: string, venda: Record<string, unknown>) {
  return rpc<VendaRegistrada>('registrar_venda', { p_chave: chave, p_venda: venda });
}

export function desfazerVenda(chave: string, id: string) {
  return rpc('desfazer_venda', { p_chave: chave, p_venda: id });
}

/** Link do WhatsApp: com o número da cliente quando houver; senão, a pessoa escolhe o contato. */
export function linkWhatsApp(telefone: string | null, texto: string): string {
  const digitos = (telefone ?? '').replace(/\D/g, '');
  const numero = digitos && digitos.length <= 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export interface VendaLista {
  id: string; numero: number; data_venda: string; criado_em: string; cliente_id: string | null; cliente: string | null;
  total: number; pago: number; saldo: number; status: 'concluida' | 'cancelada'; corrigida: boolean; pecas: string | null;
}
export type SituacaoVendas = 'todas' | 'falta_receber' | 'canceladas';
export interface FiltroVendas { texto: string; situacao: SituacaoVendas; de: string | null; ate: string | null }

export const PAGINA_VENDAS = 30;

export function useVendas(filtro: FiltroVendas) {
  return useInfiniteQuery({
    queryKey: ['vendas', filtro],
    initialPageParam: null as { data: string; numero: number } | null,
    queryFn: ({ pageParam, signal }) => rpc<VendaLista[]>('listar_vendas', {
      p_filtro: { texto: filtro.texto || null, situacao: filtro.situacao, de: filtro.de, ate: filtro.ate },
      p_cursor_data: pageParam?.data ?? null, p_cursor_numero: pageParam?.numero ?? null, p_limite: PAGINA_VENDAS,
    }, signal),
    getNextPageParam: (ultima) => {
      const fim = ultima.at(-1);
      return ultima.length < PAGINA_VENDAS || !fim ? null : { data: fim.data_venda, numero: fim.numero };
    },
  });
}

export type DestinoCancelamento = { tipo: 'devolver'; forma_pagamento_id: string } | { tipo: 'credito' };

export function cancelarVenda(chave: string, id: string, motivo: string, destino: DestinoCancelamento | null) {
  return rpc('cancelar_venda', { p_chave: chave, p_venda: id, p_motivo: motivo, p_destino: destino });
}

export function corrigirVenda(chave: string, antiga: string, venda: Record<string, unknown>) {
  return rpc<VendaRegistrada>('corrigir_venda', { p_chave: chave, p_venda_antiga: antiga, p_venda: venda });
}

export function editarVenda(chave: string, id: string, observacoes: string | null, cliente: string | null) {
  return rpc('editar_venda', { p_chave: chave, p_venda: id, p_observacoes: observacoes, p_cliente: cliente });
}

export function alterarVencimentos(chave: string, id: string, parcelas: { vencimento: string; valor: number }[]) {
  return rpc('alterar_vencimentos', { p_chave: chave, p_venda: id, p_parcelas: parcelas });
}

export function anularRecebimento(chave: string, recebimento: string, motivo: string) {
  return rpc('anular_recebimento', { p_chave: chave, p_recebimento: recebimento, p_motivo: motivo });
}

export interface ItemDevolucao { venda_item_id: string; quantidade: number; volta_ao_estoque: boolean }
export type DestinoDevolucao = 'dinheiro' | 'credito' | 'troca';
export interface DevolucaoRegistrada { id: string; valor: number; devolvido: number; credito: number; abatido: number }

export function registrarDevolucao(chave: string, venda: string, itens: ItemDevolucao[], destino: DestinoDevolucao, forma: string | null, motivo: string) {
  return rpc<DevolucaoRegistrada>('registrar_devolucao', {
    p_chave: chave, p_venda: venda, p_itens: itens, p_destino: destino, p_forma: forma, p_motivo: motivo,
  });
}
