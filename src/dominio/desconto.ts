/**
 * Divide o desconto entre os itens na proporção do valor, arredondando para baixo; os centavos
 * restantes vão para os itens de maior valor, um para cada (10.3). Empate: o que vem primeiro.
 */
export function ratearDesconto(totaisItens: readonly number[], desconto: number): number[] {
  if (!Number.isSafeInteger(desconto) || desconto < 0) throw new Error('DESCONTO_INVALIDO');
  const total = totaisItens.reduce((a, b) => a + b, 0);
  if (desconto > total) throw new Error('DESCONTO_ACIMA_DO_TOTAL');
  if (desconto === 0) return totaisItens.map(() => 0);

  const partes = totaisItens.map((v) => Math.floor((v * desconto) / total));
  let sobra = desconto - partes.reduce((a, b) => a + b, 0);
  const ordem = totaisItens
    .map((v, i) => ({ v, i }))
    .sort((a, b) => b.v - a.v || a.i - b.i);
  for (const { i } of ordem) {
    if (sobra === 0) break;
    partes[i] = (partes[i] ?? 0) + 1;
    sobra -= 1;
  }
  return partes;
}

/** Desconto em porcentagem (pontos-base: 500 = 5%), arredondado para o centavo mais próximo. */
export function calcularDescontoPercentual(subtotal: number, pontosBase: number): number {
  if (!Number.isInteger(pontosBase) || pontosBase < 0 || pontosBase > 10000) throw new Error('DESCONTO_INVALIDO');
  return arredondarDivisao(subtotal * pontosBase, 10000);
}

/** Arredonda a/b para o inteiro mais próximo, meio para cima (igual ao round() do PostgreSQL para positivos). */
export function arredondarDivisao(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b));
}
