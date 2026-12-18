import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { banco, rpc } from '../../servicos/supabase';
import { ErroApp, codigoDoErro } from '../../servicos/mensagens-erro';

export interface Categoria { id: string; nome: string; categoria_pai_id: string | null; ordem: number; ativa: boolean }
export interface Fornecedor { id: string; nome: string; telefone: string | null; observacoes: string | null; ativo: boolean }

export type Situacao = 'ativos' | 'acabando' | 'acabou' | 'arquivados';

export interface ProdutoLista {
  id: string; nome: string; codigo: string; categoria: string; tamanho: string | null;
  preco_venda: number; quantidade: number; estoque_minimo: number | null; miniatura_path: string | null; ativo: boolean;
}

export interface Movimento {
  id: string; tipo: 'estoque_inicial' | 'entrada' | 'venda' | 'cancelamento_venda' | 'devolucao' | 'perda' | 'ajuste';
  quantidade: number; motivo: string | null; data: string; criado_em: string; ficaram: number; cliente: string | null;
}

export interface ProdutoDetalhe {
  id: string; nome: string; codigo: string; categoria_id: string; categoria: string; categoria_pai_id: string | null;
  preco_venda: number; preco_custo: number | null; quantidade: number; estoque_minimo: number | null;
  tamanho: string | null; material: string | null; descricao: string | null; observacoes: string | null;
  fornecedor_id: string | null; fornecedor: string | null; imagem_path: string | null; miniatura_path: string | null;
  ativo: boolean; criado_em: string; pode_excluir: boolean; historico: Movimento[];
}

/** O que a tela envia a salvar_produto. Quantidade só no cadastro: depois, muda por movimento (RN-01). */
export interface DadosProduto {
  nome: string; categoria_id: string; preco_venda: number; preco_custo: number | null; codigo: string | null;
  estoque_minimo: number | null; tamanho: string | null; material: string | null; descricao: string | null;
  observacoes: string | null; fornecedor_id: string | null;
}

/** Números grandes do banco chegam como texto em alguns casos: normaliza para número. */
function numero<T extends object>(o: T, campos: (keyof T)[]): T {
  const r = { ...o };
  for (const c of campos) if (r[c] !== null && r[c] !== undefined) (r as Record<keyof T, unknown>)[c] = Number(r[c]);
  return r;
}

export const PAGINA = 30;

export function useCategorias() {
  return useQuery({
    queryKey: ['categorias'],
    queryFn: async ({ signal }) => {
      const r = await banco.from('categorias').select('id, nome, categoria_pai_id, ordem, ativa').order('ordem').order('nome').abortSignal(signal);
      if (r.error) throw new ErroApp(codigoDoErro(r.error), r.error.message);
      return r.data as Categoria[];
    },
    staleTime: 5 * 60_000,
  });
}

export function useFornecedores() {
  return useQuery({
    queryKey: ['fornecedores'],
    queryFn: async ({ signal }) => {
      const r = await banco.from('fornecedores').select('id, nome, telefone, observacoes, ativo').order('nome').abortSignal(signal);
      if (r.error) throw new ErroApp(codigoDoErro(r.error), r.error.message);
      return r.data as Fornecedor[];
    },
    staleTime: 5 * 60_000,
  });
}

export function useProdutos(texto: string, categoria: string | null, situacao: Situacao) {
  return useInfiniteQuery({
    queryKey: ['produtos', texto, categoria, situacao],
    initialPageParam: null as { nome: string; id: string } | null,
    queryFn: async ({ pageParam, signal }) => {
      const linhas = await rpc<ProdutoLista[]>('buscar_produtos', {
        p_texto: texto || null, p_categoria: categoria, p_situacao: situacao,
        p_cursor_nome: pageParam?.nome ?? null, p_cursor_id: pageParam?.id ?? null, p_limite: PAGINA,
      }, signal);
      return linhas.map((l) => numero(l, ['preco_venda']));
    },
    getNextPageParam: (ultima) => {
      const fim = ultima.at(-1);
      return ultima.length < PAGINA || !fim ? null : { nome: fim.nome, id: fim.id };
    },
  });
}

export function useProduto(id: string | undefined) {
  return useQuery({
    queryKey: ['produto', id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => {
      const p = await rpc<ProdutoDetalhe>('detalhe_produto', { p_id: id }, signal);
      return {
        ...numero(p, ['preco_venda', 'preco_custo']),
        historico: p.historico.map((m) => numero(m, ['ficaram'])),
      };
    },
  });
}

export function sugestoes(campo: 'nome' | 'tamanho' | 'material', texto: string, sinal: AbortSignal): Promise<string[]> {
  return rpc<string[]>('sugestoes_produto', { p_campo: campo, p_texto: texto }, sinal);
}

export function salvarProduto(chave: string, dados: DadosProduto, id: string | null, quantidadeInicial: number | null) {
  return rpc<{ id: string; codigo: string }>('salvar_produto', {
    p_chave: chave, p_dados: dados, p_id: id, p_quantidade_inicial: quantidadeInicial,
  });
}

export type TipoAjuste = 'entrada' | 'perda' | 'contagem';

export function ajustarEstoque(chave: string, a: {
  produto: string; tipo: TipoAjuste; quantidade: number; vista: number; custo: number | null; motivo: string | null; confirmado: boolean;
}) {
  return rpc<{ de: number; para: number }>('ajustar_estoque', {
    p_chave: chave, p_produto: a.produto, p_tipo: a.tipo, p_quantidade: a.quantidade, p_quantidade_vista: a.vista,
    p_custo: a.custo, p_motivo: a.motivo, p_confirmado: a.confirmado,
  });
}

export function arquivarProduto(chave: string, id: string, arquivar: boolean) {
  return rpc('arquivar_produto', { p_chave: chave, p_id: id, p_arquivar: arquivar });
}

export function excluirProduto(chave: string, id: string) {
  return rpc('excluir_produto', { p_chave: chave, p_id: id });
}

/** "3 em estoque", "1 em estoque", "Acabou" (7.3). */
export function quantidadeEmPalavras(q: number): string {
  return q <= 0 ? 'Acabou' : `${String(q)} em estoque`;
}

/** RN-12: só avisa quando há mínimo definido. */
export function estaAcabando(p: { quantidade: number; estoque_minimo: number | null }): boolean {
  return p.estoque_minimo !== null && p.quantidade > 0 && p.quantidade <= p.estoque_minimo;
}

/** Categorias em dois níveis, na ordem de exibição. */
export function arvoreCategorias(lista: Categoria[], incluirInativas = false) {
  const visiveis = lista.filter((c) => incluirInativas || c.ativa);
  return visiveis
    .filter((c) => c.categoria_pai_id === null)
    .map((mae) => ({ ...mae, filhas: visiveis.filter((c) => c.categoria_pai_id === mae.id) }));
}
