/** Histórico do estoque em frases (RF-15): "12/12 · Vendido 1 para Maria Souza · ficaram 2". */
export interface MovimentoFrase {
  tipo: 'estoque_inicial' | 'entrada' | 'venda' | 'cancelamento_venda' | 'devolucao' | 'perda' | 'ajuste';
  quantidade: number;
  data: string; // AAAA-MM-DD
  ficaram: number;
  motivo: string | null;
  cliente: string | null;
}

const pecas = (n: number) => (n === 1 ? '1 peça' : `${String(n)} peças`);

function oQueHouve(m: MovimentoFrase): string {
  const n = Math.abs(m.quantidade);
  switch (m.tipo) {
    case 'estoque_inicial': return `Cadastrado com ${pecas(n)}`;
    case 'entrada': return n === 1 ? 'Chegou 1 peça' : `Chegaram ${pecas(n)}`;
    case 'venda': return m.cliente ? `Vendido ${String(n)} para ${m.cliente}` : `Vendido ${String(n)}`;
    case 'cancelamento_venda': return `Venda cancelada, ${n === 1 ? 'voltou 1 peça' : `voltaram ${pecas(n)}`}`;
    case 'devolucao': return m.cliente ? `Devolvido ${String(n)} por ${m.cliente}` : `Devolvido ${String(n)}`;
    case 'perda': return `Perdido ou quebrado: ${pecas(n)}${m.motivo ? ` (${m.motivo})` : ''}`;
    case 'ajuste': return `Contagem: ${m.quantidade > 0 ? 'mais' : 'menos'} ${pecas(n)}`;
  }
}

export function fraseMovimento(m: MovimentoFrase): string {
  const [, mes, dia] = m.data.split('-');
  return `${dia ?? ''}/${mes ?? ''} · ${oQueHouve(m)} · ${m.ficaram === 1 ? 'ficou 1' : `ficaram ${String(m.ficaram)}`}`;
}

/** Diferença de uma contagem: "De 3 para 5" (7.3). */
export function deParaContagem(atual: number, contado: number): string {
  return `De ${String(atual)} para ${String(contado)}`;
}

/** RN-27: diferença de 10 ou mais peças exige confirmação. */
export function exigeConfirmacao(diferenca: number): boolean {
  return Math.abs(diferenca) >= 10;
}
