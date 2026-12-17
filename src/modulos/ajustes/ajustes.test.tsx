import { describe, expect, it, vi } from 'vitest';
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {}, banco: {} }));
import { pontosParaTaxa, taxaParaPontos } from './FormasPagamento';
import { validarLoja } from './Loja';

describe('taxa da forma de pagamento', () => {
  it('converte porcentagem em pontos-base', () => {
    expect(taxaParaPontos('3,5')).toBe(350);
    expect(taxaParaPontos('3.49%')).toBe(349);
    expect(taxaParaPontos('')).toBe(0);
    expect(taxaParaPontos('50')).toBe(5000);
  });
  it('recusa taxa inválida ou acima de 50%', () => {
    expect(taxaParaPontos('51')).toBeNull();
    expect(taxaParaPontos('abc')).toBeNull();
    expect(taxaParaPontos('-1')).toBeNull();
    expect(taxaParaPontos('1,234')).toBeNull();
  });
  it('mostra pontos como porcentagem', () => {
    expect(pontosParaTaxa(350)).toBe('3,5');
    expect(pontosParaTaxa(0)).toBe('0');
  });
});

describe('validarLoja', () => {
  const ok = { nome: 'Marilda Joias', telefone: '', alerta: '20', cobranca: 'Oi {nome}', comprovante: 'Obrigada {nome}' };
  it('aceita dados completos', () => { expect(validarLoja(ok)).toEqual({}); });
  it('aponta cada campo errado', () => {
    const e = validarLoja({ nome: ' ', telefone: '', alerta: '0', cobranca: '', comprovante: ' ' });
    expect(Object.keys(e).sort()).toEqual(['alerta', 'cobranca', 'comprovante', 'nome']);
    expect(validarLoja({ ...ok, alerta: '101' }).alerta).toBeDefined();
  });
});
