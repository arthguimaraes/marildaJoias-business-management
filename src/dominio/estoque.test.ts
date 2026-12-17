import { describe, expect, it } from 'vitest';
import { deParaContagem, exigeConfirmacao, fraseMovimento, type MovimentoFrase } from './estoque';

const m = (o: Partial<MovimentoFrase>): MovimentoFrase =>
  ({ tipo: 'venda', quantidade: -1, data: '2026-12-12', ficaram: 2, motivo: null, cliente: null, ...o });

describe('fraseMovimento (RF-15)', () => {
  it('escreve cada tipo em linguagem simples', () => {
    expect(fraseMovimento(m({ cliente: 'Maria Souza' }))).toBe('12/12 · Vendido 1 para Maria Souza · ficaram 2');
    expect(fraseMovimento(m({}))).toBe('12/12 · Vendido 1 · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'estoque_inicial', quantidade: 3, ficaram: 3 }))).toBe('12/12 · Cadastrado com 3 peças · ficaram 3');
    expect(fraseMovimento(m({ tipo: 'estoque_inicial', quantidade: 1, ficaram: 1 }))).toBe('12/12 · Cadastrado com 1 peça · ficou 1');
    expect(fraseMovimento(m({ tipo: 'entrada', quantidade: 1 }))).toBe('12/12 · Chegou 1 peça · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'entrada', quantidade: 4 }))).toBe('12/12 · Chegaram 4 peças · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'perda', quantidade: -1, motivo: 'Quebrou' }))).toBe('12/12 · Perdido ou quebrado: 1 peça (Quebrou) · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'perda', quantidade: -2 }))).toBe('12/12 · Perdido ou quebrado: 2 peças · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'ajuste', quantidade: 3 }))).toBe('12/12 · Contagem: mais 3 peças · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'ajuste', quantidade: -1, ficaram: 0 }))).toBe('12/12 · Contagem: menos 1 peça · ficaram 0');
    expect(fraseMovimento(m({ tipo: 'cancelamento_venda', quantidade: 1 }))).toBe('12/12 · Venda cancelada, voltou 1 peça · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'cancelamento_venda', quantidade: 2 }))).toBe('12/12 · Venda cancelada, voltaram 2 peças · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'devolucao', quantidade: 1, cliente: 'Ana' }))).toBe('12/12 · Devolvido 1 por Ana · ficaram 2');
    expect(fraseMovimento(m({ tipo: 'devolucao', quantidade: 1 }))).toBe('12/12 · Devolvido 1 · ficaram 2');
  });
});

describe('contagem e confirmação (7.3, RN-27)', () => {
  it('mostra de quanto para quanto e exige confirmação a partir de 10', () => {
    expect(deParaContagem(3, 5)).toBe('De 3 para 5');
    expect(exigeConfirmacao(9)).toBe(false);
    expect(exigeConfirmacao(10)).toBe(true);
    expect(exigeConfirmacao(-10)).toBe(true);
  });
});
