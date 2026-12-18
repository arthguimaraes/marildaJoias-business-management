import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { rpc } from '../../servicos/supabase';

export interface ClienteLista { id: string; nome: string; telefone: string | null; whatsapp: string | null; saldo: number; ativo: boolean }

export interface Cliente {
  id: string; nome: string; telefone: string | null; whatsapp: string | null; email: string | null;
  aniversario_dia: number | null; aniversario_mes: number | null; aniversario_ano: number | null;
  endereco: string | null; observacoes: string | null; aceita_mensagens: boolean; ativo: boolean; criado_em: string; saldo: number;
  atrasado: number; credito: number;
  parcelas: ParcelaCliente[];
  compras: CompraCliente[];
  resumo: { total_comprado: number; quantidade: number; ultima_compra: string | null };
}

export interface ParcelaCliente { venda_id: string; numero: number; tipo: 'venda' | 'saldo_anterior'; numero_parcela: number; vencimento: string; valor: number; pendente: number }
export interface CompraCliente { id: string; numero: number; tipo: 'venda' | 'saldo_anterior'; data_venda: string; total: number; saldo: number; status: string; corrigida: boolean; pecas: number }

export interface DadosCliente {
  nome: string; telefone: string | null; whatsapp: string | null; email: string | null;
  aniversario_dia: number | null; aniversario_mes: number | null; aniversario_ano: number | null;
  endereco: string | null; observacoes: string | null; aceita_mensagens: boolean;
}

export interface Parecido { id: string; nome: string; telefone: string | null; motivo: 'telefone' | 'nome' }

export const PAGINA = 30;

export function useClientes(texto: string, comSaldo: boolean, arquivados: boolean) {
  return useInfiniteQuery({
    queryKey: ['clientes', texto, comSaldo, arquivados],
    initialPageParam: null as { nome: string; id: string } | null,
    queryFn: async ({ pageParam, signal }) => {
      const linhas = await rpc<ClienteLista[]>('buscar_clientes', {
        p_texto: texto || null, p_com_saldo: comSaldo, p_arquivados: arquivados,
        p_cursor_nome: pageParam?.nome ?? null, p_cursor_id: pageParam?.id ?? null, p_limite: PAGINA,
      }, signal);
      return linhas;
    },
    getNextPageParam: (ultima) => {
      const fim = ultima.at(-1);
      return ultima.length < PAGINA || !fim ? null : { nome: fim.nome, id: fim.id };
    },
  });
}

export function useCliente(id: string | undefined) {
  return useQuery({
    queryKey: ['cliente', id],
    enabled: Boolean(id),
    queryFn: ({ signal }) => {
      return rpc<Cliente>('ficha_cliente', { p_id: id }, signal);
    },
  });
}

export function parecidos(nome: string, telefone: string | null, ignorar: string | null): Promise<Parecido[]> {
  return rpc<Parecido[]>('parecidos_cliente', { p_nome: nome, p_telefone: telefone, p_ignorar: ignorar });
}

export function salvarCliente(chave: string, dados: DadosCliente, id: string | null) {
  return rpc<{ id: string }>('salvar_cliente', { p_chave: chave, p_dados: dados, p_id: id });
}

export function arquivarCliente(chave: string, id: string, arquivar: boolean) {
  return rpc('arquivar_cliente', { p_chave: chave, p_id: id, p_arquivar: arquivar });
}

export function juntarClientes(chave: string, manter: string, remover: string) {
  return rpc<{ id: string; vendas_movidas: number; creditos_movidos: number }>('juntar_clientes', { p_chave: chave, p_manter: manter, p_remover: remover });
}

export function anonimizarCliente(chave: string, id: string) {
  return rpc<{ id: string; numero: number }>('anonimizar_cliente', { p_chave: chave, p_cliente: id });
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "15 de março" ou "15 de março de 1970". */
export function aniversarioPorExtenso(c: Pick<Cliente, 'aniversario_dia' | 'aniversario_mes' | 'aniversario_ano'>): string | null {
  if (!c.aniversario_dia || !c.aniversario_mes) return null;
  const base = `${String(c.aniversario_dia)} de ${MESES[c.aniversario_mes - 1] ?? ''}`;
  return c.aniversario_ano ? `${base} de ${String(c.aniversario_ano)}` : base;
}
