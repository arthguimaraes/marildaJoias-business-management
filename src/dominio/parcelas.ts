import { ehDataValida } from './datas';

/** Divide em partes iguais; os centavos restantes vão para a primeira (10.3). */
export function dividirParcelas(total: number, quantidade: number): number[] {
  if (!Number.isInteger(quantidade) || quantidade < 1 || total < quantidade) throw new Error('PARCELAS_INVALIDAS');
  const base = Math.floor(total / quantidade);
  const partes = Array.from({ length: quantidade }, () => base);
  partes[0] = base + (total - base * quantidade);
  return partes;
}

/**
 * Mesmo dia do mês, `meses` depois da data original; se o dia não existir, o último dia do mês.
 * Sempre calculado a partir da data original, sem acumular o corte (10.3).
 */
export function vencimentoMensal(original: string, meses: number): string {
  if (!ehDataValida(original)) throw new Error('DATA_INVALIDA');
  const [a, m, d] = original.split('-').map(Number) as [number, number, number];
  const indice = a * 12 + (m - 1) + meses;
  const ano = Math.floor(indice / 12);
  const mes = (indice % 12) + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}
