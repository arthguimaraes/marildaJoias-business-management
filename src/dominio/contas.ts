import { arredondarDivisao } from './desconto';

/** Taxa da maquininha: arredondar(valor × taxa_pontos_base ÷ 10000) (10.3). */
export function calcularTaxa(valor: number, taxaPontosBase: number): number {
  return arredondarDivisao(valor * taxaPontosBase, 10000);
}

/**
 * Valor devolvido de um item, proporcional ao total com desconto e acumulado para não perder
 * centavos (10.3): piso(total_item × qtd_devolvida_acumulada ÷ qtd_item) − já_devolvido.
 */
export function valorDevolvidoAcumulado(
  totalItem: number,
  quantidadeItem: number,
  quantidadeDevolvidaAcumulada: number,
  jaDevolvido: number,
): number {
  if (quantidadeDevolvidaAcumulada > quantidadeItem) throw new Error('DEVOLUCAO_ACIMA_DA_QUANTIDADE');
  return Math.floor((totalItem * quantidadeDevolvidaAcumulada) / quantidadeItem) - jaDevolvido;
}
