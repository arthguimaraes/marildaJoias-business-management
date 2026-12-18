import { describe, expect, it } from 'vitest';
import casos from '../../testes/casos-contas.json';
import { calcularDescontoPercentual, ratearDesconto } from './desconto';
import { dividirParcelas, vencimentoMensal } from './parcelas';
import { calcularTaxa, valorDevolvidoAcumulado } from './contas';
import { hojeEmSaoPaulo } from './datas';

describe('rateio do desconto (10.3)', () => {
  it.each(casos.rateioDesconto)('$nome', ({ itens, desconto, esperado }) => {
    const r = ratearDesconto(itens, desconto);
    expect(r).toEqual(esperado);
    expect(r.reduce((a, b) => a + b, 0)).toBe(desconto);
  });
  it('recusa desconto maior que o total', () => {
    expect(() => ratearDesconto([100], 101)).toThrow('DESCONTO_ACIMA_DO_TOTAL');
  });
  it('recusa desconto negativo e lista vazia com desconto', () => {
    expect(() => ratearDesconto([100], -1)).toThrow('DESCONTO_INVALIDO');
    expect(() => ratearDesconto([], 1)).toThrow('DESCONTO_ACIMA_DO_TOTAL');
    expect(ratearDesconto([], 0)).toEqual([]);
  });
});

describe('desconto percentual', () => {
  it.each(casos.descontoPercentual)('$subtotal com $pontosBase pb', ({ subtotal, pontosBase, esperado }) => {
    expect(calcularDescontoPercentual(subtotal, pontosBase)).toBe(esperado);
  });
  it('recusa porcentagem fora de 0 a 100%', () => {
    expect(() => calcularDescontoPercentual(100, -1)).toThrow('DESCONTO_INVALIDO');
    expect(() => calcularDescontoPercentual(100, 10001)).toThrow('DESCONTO_INVALIDO');
  });
});

describe('parcelas (10.3)', () => {
  it.each(casos.parcelas)('$total em $quantidade', ({ total, quantidade, esperado }) => {
    expect(dividirParcelas(total, quantidade)).toEqual(esperado);
  });
  it('recusa quantidade inválida ou total menor que a quantidade', () => {
    expect(() => dividirParcelas(100, 0)).toThrow('PARCELAS_INVALIDAS');
    expect(() => dividirParcelas(2, 3)).toThrow('PARCELAS_INVALIDAS');
  });
});

describe('vencimento mensal (10.3)', () => {
  it.each(casos.vencimentoMensal)('$original + $meses', ({ original, meses, esperado }) => {
    expect(vencimentoMensal(original, meses)).toBe(esperado);
  });
});

describe('taxa da maquininha (10.3)', () => {
  it.each(casos.taxa)('$valor com $pontosBase pb', ({ valor, pontosBase, esperado }) => {
    expect(calcularTaxa(valor, pontosBase)).toBe(esperado);
  });
});

describe('valor devolvido de um item (10.3)', () => {
  it.each(casos.valorDevolvido)('$nome', ({ totalItem, quantidadeItem, devolucoes, esperado }) => {
    let acumulada = 0;
    let jaDevolvido = 0;
    const obtido = devolucoes.map((q) => {
      acumulada += q;
      const v = valorDevolvidoAcumulado(totalItem, quantidadeItem, acumulada, jaDevolvido);
      jaDevolvido += v;
      return v;
    });
    expect(obtido).toEqual(esperado);
    if (acumulada === quantidadeItem) expect(jaDevolvido).toBe(totalItem);
  });
  it('recusa devolver mais do que comprou', () => {
    expect(() => valorDevolvidoAcumulado(100, 1, 2, 0)).toThrow('DEVOLUCAO_ACIMA_DA_QUANTIDADE');
  });
});

describe('hoje em São Paulo (RN-29, 22.4)', () => {
  it.each(casos.hojeSaoPaulo)('$nome', ({ instanteUtc, esperado }) => {
    expect(hojeEmSaoPaulo(new Date(instanteUtc))).toBe(esperado);
  });
});

describe('casos de borda', () => {
  it('vencimento com data impossível é recusado', () => {
    expect(() => vencimentoMensal('2027-02-30', 1)).toThrow('DATA_INVALIDA');
  });
  it('parcelas com quantidade não inteira são recusadas', () => {
    expect(() => dividirParcelas(100, 1.5)).toThrow('PARCELAS_INVALIDAS');
  });
  it('desconto não inteiro é recusado', () => {
    expect(() => ratearDesconto([100], 1.5)).toThrow('DESCONTO_INVALIDO');
    expect(() => calcularDescontoPercentual(100, 1.5)).toThrow('DESCONTO_INVALIDO');
  });
});
