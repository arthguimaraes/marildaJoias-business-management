import { describe, expect, it } from 'vitest';
import { comparar } from './comparar.mjs';

const base = {
  linhas: { vendas: 10, venda_itens: 20, recebimentos: 5, movimentos_estoque: 30, produtos: 100 },
  soma_movimentos_estoque: 70,
  soma_creditos_cliente: 0,
};

describe('conferência das contagens (14.4 passo 6)', () => {
  it('cópia igual à origem confere', () => {
    expect(comparar(base, base, base)).toEqual([]);
  });
  it('menos vendas restauradas do que na origem falha', () => {
    const r = { ...base, linhas: { ...base.linhas, vendas: 9 } };
    expect(comparar(base, r)).toEqual(['CONTAGEM_MENOR:vendas:9<10']);
  });
  it('tabela ausente na restauração (dump corrompido) falha', () => {
    const r = { ...base, linhas: { produtos: 100 } };
    expect(comparar(base, r).some((p) => p.startsWith('TABELA_AUSENTE'))).toBe(true);
  });
  it('soma do estoque divergente falha', () => {
    expect(comparar(base, { ...base, soma_movimentos_estoque: 69 })).toEqual(['SOMA_DIVERGENTE:soma_movimentos_estoque']);
  });
  it('queda de mais de 5% em relação à última cópia falha; 5% exatos passa', () => {
    const anterior = { ...base, linhas: { ...base.linhas, produtos: 100 } };
    expect(comparar(base, { ...base, linhas: { ...base.linhas, produtos: 95 } }, anterior)).toEqual([]);
    expect(comparar(base, { ...base, linhas: { ...base.linhas, produtos: 94 } }, anterior))
      .toEqual(['QUEDA_ACIMA_DE_5:produtos:100->94']);
  });
});
