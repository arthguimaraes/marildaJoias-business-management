import { formatarDinheiro } from './dinheiro';
import { calcularDescontoPercentual } from './desconto';
import { dividirParcelas, vencimentoMensal } from './parcelas';

/** Uma linha da venda na tela. produtoId null = peça não cadastrada (sem estoque). */
export interface LinhaVenda {
  chave: string;
  produtoId: string | null;
  descricao: string;
  quantidade: number;
  precoUnitario: number;
  /** Estoque visto na busca, para avisar antes de salvar. null = peça avulsa. */
  disponivel: number | null;
  aceitarSemEstoque: boolean;
}

export type Desconto = { tipo: 'valor'; valor: number } | { tipo: 'percentual'; pontosBase: number } | null;

export type ModoPagamento = 'tudo' | 'parte' | 'depois';

export interface PartePaga { formaId: string; valor: number; parcelasCartao: number | null }
export interface Parcela { vencimento: string; valor: number }

export function subtotal(linhas: readonly LinhaVenda[]): number {
  return linhas.reduce((s, l) => s + l.quantidade * l.precoUnitario, 0);
}

export function valorDoDesconto(sub: number, d: Desconto): number {
  if (!d) return 0;
  return d.tipo === 'valor' ? d.valor : calcularDescontoPercentual(sub, d.pontosBase);
}

/** "Desconto de R$ 90,00 (30%). Está certo?" quando passa do limite configurado (7.5). */
export function descontoAcimaDoLimite(sub: number, desconto: number, limitePercentual: number): boolean {
  return sub > 0 && desconto * 100 > sub * limitePercentual;
}

/** Porcentagem para mostrar, arredondada a inteiro: 9000 de 30000 → 30. */
export function percentualDe(parte: number, todo: number): number {
  return todo === 0 ? 0 : Math.round((parte * 100) / todo);
}

/** Parcelas iguais, mês a mês a partir da primeira data (centavos que sobram vão para a primeira, 10.3). */
export function montarParcelas(valor: number, quantidade: number, primeira: string): Parcela[] {
  return dividirParcelas(valor, quantidade).map((v, i) => ({ vencimento: vencimentoMensal(primeira, i), valor: v }));
}

export function somar(xs: readonly { valor: number }[]): number {
  return xs.reduce((s, x) => s + x.valor, 0);
}

/** O que a tela manda a registrar_venda (11.5). */
export function payloadVenda(v: {
  linhas: readonly LinhaVenda[]; desconto: Desconto; clienteId: string | null; dataVenda: string; hoje: string;
  pagos: readonly PartePaga[]; parcelas: readonly Parcela[]; total: number; observacoes?: string;
}): Record<string, unknown> {
  return {
    cliente_id: v.clienteId,
    data_venda: v.dataVenda === v.hoje ? null : v.dataVenda,
    itens: v.linhas.map((l) => ({
      produto_id: l.produtoId, descricao: l.produtoId ? null : l.descricao.trim(), quantidade: l.quantidade,
      preco_unitario: l.precoUnitario, aceitar_sem_estoque: l.aceitarSemEstoque,
    })),
    desconto: v.desconto === null ? null
      : v.desconto.tipo === 'valor' ? { tipo: 'valor', valor: v.desconto.valor } : { tipo: 'percentual', pontos_base: v.desconto.pontosBase },
    total_esperado: v.total,
    recebimentos: v.pagos.filter((p) => p.valor > 0).map((p) => ({ forma_pagamento_id: p.formaId, valor: p.valor, parcelas_cartao: p.parcelasCartao })),
    parcelas_futuras: v.parcelas.map((p) => ({ vencimento: p.vencimento, valor: p.valor })),
    observacoes: v.observacoes?.trim() ? v.observacoes.trim() : null,
  };
}

function dataCurta(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d ?? ''}/${m ?? ''}/${a ?? ''}`;
}

/** Comprovante para o WhatsApp (7.5): loja, data, peças, total, pago, parcelas; não é documento fiscal. */
export function textoComprovante(v: {
  loja: string; saudacao: string; numero: number; data: string;
  itens: readonly { descricao: string; quantidade: number; total: number }[];
  desconto: number; total: number; pago: number; parcelas: readonly Parcela[];
}): string {
  const linhas = [
    v.saudacao,
    '',
    `*${v.loja}*`,
    `Venda nº ${String(v.numero)} · ${dataCurta(v.data)}`,
    '',
    ...v.itens.map((i) => `${i.quantidade > 1 ? `${String(i.quantidade)} × ` : ''}${i.descricao}: ${formatarDinheiro(i.total)}`),
  ];
  if (v.desconto > 0) linhas.push(`Desconto: ${formatarDinheiro(v.desconto)}`);
  linhas.push('', `Total: ${formatarDinheiro(v.total)}`, `Pago: ${formatarDinheiro(v.pago)}`);
  if (v.parcelas.length > 0) {
    linhas.push(`Falta pagar: ${formatarDinheiro(v.total - v.pago)}`);
    v.parcelas.forEach((p, i) => linhas.push(`${String(i + 1)}ª parcela: ${formatarDinheiro(p.valor)} em ${dataCurta(p.vencimento)}`));
  }
  linhas.push('', 'Este comprovante não é documento fiscal.');
  return linhas.join('\n');
}

/** Troca {nome} na mensagem configurada; sem cliente, tira o nome da saudação. */
export function saudacaoComprovante(modelo: string, nome: string | null): string {
  const primeiro = nome?.trim().split(/\s+/)[0] ?? '';
  return primeiro ? modelo.replaceAll('{nome}', primeiro) : modelo.replace(/,?\s*\{nome\}/g, '');
}
