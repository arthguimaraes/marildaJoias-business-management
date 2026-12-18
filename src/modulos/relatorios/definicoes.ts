import { formatarDinheiro } from '../../dominio/dinheiro';
import type { NomeRelatorio } from './api';

export type TipoColuna = 'dinheiro' | 'numero' | 'data' | 'texto' | 'pct';
export interface Coluna { chave: string; rotulo: string; tipo: TipoColuna }
export type Linha = Record<string, string | number | boolean | null>;

export interface DefinicaoRelatorio {
  nome: NomeRelatorio;
  pergunta: string;
  explicacao: string;
  funcao: string;
  usaPeriodo: boolean;
  agrupavel?: boolean;
  colunas: Coluna[];
  /** Coluna que dá o rótulo da linha e coluna que dá o tamanho da barra. */
  rotulo: string;
  barra?: string;
  total: (linhas: Linha[]) => { rotulo: string; texto: string };
  vazio: string;
}

const n = (v: unknown) => Number(v ?? 0);
const soma = (ls: Linha[], c: string) => ls.reduce((s, l) => s + n(l[c]), 0);

export const RELATORIOS: DefinicaoRelatorio[] = [
  {
    nome: 'vendas', pergunta: 'Quanto vendi?', explicacao: 'Vendido, recebido e número de vendas.',
    funcao: 'relatorio_vendas_periodo', usaPeriodo: true, agrupavel: true, rotulo: 'periodo', barra: 'vendido',
    colunas: [
      { chave: 'periodo', rotulo: 'Período', tipo: 'texto' }, { chave: 'vendido', rotulo: 'Vendido', tipo: 'dinheiro' },
      { chave: 'recebido', rotulo: 'Recebido', tipo: 'dinheiro' }, { chave: 'quantidade', rotulo: 'Vendas', tipo: 'numero' },
    ],
    total: (ls) => ({ rotulo: 'Vendido no período', texto: formatarDinheiro(soma(ls, 'vendido')) }),
    vazio: 'Nenhuma venda nesse período.',
  },
  {
    nome: 'mais-vendidos', pergunta: 'O que mais vende?', explicacao: 'Produtos por quantidade e por valor.',
    funcao: 'relatorio_produtos_mais_vendidos', usaPeriodo: true, rotulo: 'descricao', barra: 'valor',
    colunas: [
      { chave: 'descricao', rotulo: 'Produto', tipo: 'texto' }, { chave: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' },
      { chave: 'valor', rotulo: 'Valor', tipo: 'dinheiro' },
    ],
    total: (ls) => ({ rotulo: 'Peças vendidas', texto: String(soma(ls, 'quantidade')) }),
    vazio: 'Nenhuma peça vendida nesse período.',
  },
  {
    nome: 'categorias', pergunta: 'Como vai cada categoria?', explicacao: 'Quantidade, valor e participação.',
    funcao: 'relatorio_por_categoria', usaPeriodo: true, rotulo: 'categoria', barra: 'valor',
    colunas: [
      { chave: 'categoria', rotulo: 'Categoria', tipo: 'texto' }, { chave: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' },
      { chave: 'valor', rotulo: 'Valor', tipo: 'dinheiro' }, { chave: 'participacao', rotulo: 'Participação', tipo: 'pct' },
    ],
    total: (ls) => ({ rotulo: 'Vendido no período', texto: formatarDinheiro(soma(ls, 'valor')) }),
    vazio: 'Nenhuma venda nesse período.',
  },
  {
    nome: 'clientes', pergunta: 'Quem mais compra?', explicacao: 'Clientes por valor, compras e última compra.',
    funcao: 'relatorio_clientes', usaPeriodo: true, rotulo: 'nome', barra: 'total_comprado',
    colunas: [
      { chave: 'nome', rotulo: 'Cliente', tipo: 'texto' }, { chave: 'total_comprado', rotulo: 'Comprou', tipo: 'dinheiro' },
      { chave: 'quantidade_compras', rotulo: 'Compras', tipo: 'numero' }, { chave: 'ultima_compra', rotulo: 'Última compra', tipo: 'data' },
    ],
    total: (ls) => ({ rotulo: 'Clientes que compraram', texto: String(ls.length) }),
    vazio: 'Nenhuma cliente comprou nesse período.',
  },
  {
    nome: 'quem-deve', pergunta: 'Quem me deve?', explicacao: 'Total, atrasado e parcela mais antiga.',
    funcao: 'relatorio_quem_me_deve', usaPeriodo: false, rotulo: 'nome', barra: 'total',
    colunas: [
      { chave: 'nome', rotulo: 'Cliente', tipo: 'texto' }, { chave: 'total', rotulo: 'Deve', tipo: 'dinheiro' },
      { chave: 'atrasado', rotulo: 'Atrasado', tipo: 'dinheiro' }, { chave: 'parcela_mais_antiga', rotulo: 'Parcela mais antiga', tipo: 'data' },
    ],
    total: (ls) => ({ rotulo: 'Falta receber', texto: formatarDinheiro(soma(ls, 'total')) }),
    vazio: 'Ninguém está devendo.',
  },
  {
    nome: 'acabando', pergunta: 'O que está acabando?', explicacao: 'Produtos no mínimo, abaixo dele ou que acabaram.',
    funcao: 'relatorio_acabando', usaPeriodo: false, rotulo: 'nome',
    colunas: [
      { chave: 'nome', rotulo: 'Produto', tipo: 'texto' }, { chave: 'categoria', rotulo: 'Categoria', tipo: 'texto' },
      { chave: 'quantidade', rotulo: 'Tem', tipo: 'numero' }, { chave: 'estoque_minimo', rotulo: 'Mínimo', tipo: 'numero' },
    ],
    total: (ls) => ({ rotulo: 'Produtos para repor', texto: String(ls.length) }),
    vazio: 'Nada está acabando.',
  },
  {
    nome: 'caixa', pergunta: 'O que entrou e o que saiu?', explicacao: 'Recebido, outras receitas e despesas por tipo.',
    funcao: 'relatorio_caixa', usaPeriodo: true, rotulo: 'descricao',
    colunas: [
      { chave: 'descricao', rotulo: 'Descrição', tipo: 'texto' }, { chave: 'tipo', rotulo: 'Tipo', tipo: 'texto' },
      { chave: 'categoria', rotulo: 'Categoria', tipo: 'texto' }, { chave: 'valor', rotulo: 'Valor', tipo: 'dinheiro' },
      { chave: 'pago_em', rotulo: 'Pago em', tipo: 'data' },
    ],
    total: (ls) => {
      const saldo = ls.reduce((s, l) => s + (l.tipo === 'despesa' ? -n(l.valor) : n(l.valor)), 0);
      return { rotulo: 'Sobrou no caixa', texto: formatarDinheiro(saldo) };
    },
    vazio: 'Nada entrou nem saiu nesse período.',
  },
  {
    nome: 'parado', pergunta: 'O que está parado?', explicacao: 'Produtos sem venda há mais de 180 dias.',
    funcao: 'relatorio_parado', usaPeriodo: false, rotulo: 'nome', barra: 'dias_sem_venda',
    colunas: [
      { chave: 'nome', rotulo: 'Produto', tipo: 'texto' }, { chave: 'categoria', rotulo: 'Categoria', tipo: 'texto' },
      { chave: 'ultima_venda', rotulo: 'Última venda', tipo: 'data' }, { chave: 'dias_sem_venda', rotulo: 'Dias sem venda', tipo: 'numero' },
    ],
    total: (ls) => ({ rotulo: 'Produtos parados', texto: String(ls.length) }),
    vazio: 'Nenhum produto parado.',
  },
];

export function acharRelatorio(nome: string | undefined) {
  return RELATORIOS.find((r) => r.nome === nome);
}

/** Texto de uma célula na tela. */
export function textoCelula(v: Linha[string] | undefined, tipo: TipoColuna, porExtenso: (iso: string) => string): string {
  if (v === null || v === undefined || v === '') return tipo === 'data' ? 'Nunca' : '—';
  if (tipo === 'dinheiro') return formatarDinheiro(n(v));
  if (tipo === 'pct') return `${n(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  if (tipo === 'data') return porExtenso(String(v).slice(0, 10));
  return String(v);
}
