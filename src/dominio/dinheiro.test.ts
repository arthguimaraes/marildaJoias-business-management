import { describe, expect, it } from 'vitest';
import { formatarDinheiro, lerDinheiro } from './dinheiro';

describe('lerDinheiro (5.4 CampoDinheiro e 16.4)', () => {
  it.each([
    ['150', 15000],
    ['150,9', 15090],
    ['150,90', 15090],
    ['1.250,00', 125000],
    ['R$ 1.250,00', 125000],
    ['r$1250', 125000],
    ['1250.00', 125000],
    ['0,05', 5],
    [' 12 ', 1200],
    ['1.000.000,00', 100000000],
    ['0', 0],
  ])('%s → %i centavos', (texto, centavos) => {
    expect(lerDinheiro(texto)).toEqual({ ok: true, centavos, confira: false });
  });

  it('1.250 como texto vira R$ 1.250,00 e pede conferência', () => {
    expect(lerDinheiro('1.250')).toEqual({ ok: true, centavos: 125000, confira: true });
  });

  it.each(['', '   ', 'abc', '-10', '1,2,3', '150,999', '1.25.0', '12a', 'R$', '1,', ',5'])(
    '%j não é aceito',
    (texto) => {
      expect(lerDinheiro(texto).ok).toBe(false);
    },
  );

  it('explica o motivo', () => {
    expect(lerDinheiro('')).toEqual({ ok: false, motivo: 'VAZIO' });
    expect(lerDinheiro('-10')).toEqual({ ok: false, motivo: 'NEGATIVO' });
    expect(lerDinheiro('abc')).toEqual({ ok: false, motivo: 'FORMATO' });
  });

  it('recusa valores acima do limite seguro', () => {
    expect(lerDinheiro('99999999999999')).toEqual({ ok: false, motivo: 'MUITO_GRANDE' });
  });
});

describe('formatarDinheiro', () => {
  it.each([
    [15000, 'R$ 150,00'],
    [15090, 'R$ 150,90'],
    [125000, 'R$ 1.250,00'],
    [5, 'R$ 0,05'],
    [0, 'R$ 0,00'],
    [100000000, 'R$ 1.000.000,00'],
    [-2500, '-R$ 25,00'],
  ])('%i → %s', (c, t) => {
    expect(formatarDinheiro(c)).toBe(t);
  });
  it('recusa número que não é inteiro', () => {
    expect(() => formatarDinheiro(1.5)).toThrow('CENTAVOS_INVALIDOS');
  });
});

describe('casos de borda do dinheiro', () => {
  it('"R$" sozinho é formato, não vazio', () => {
    expect(lerDinheiro('R$ ')).toEqual({ ok: false, motivo: 'FORMATO' });
  });
  it('milhar com centavos não pede conferência', () => {
    expect(lerDinheiro('1.250,5')).toEqual({ ok: true, centavos: 125050, confira: false });
  });
  it('vários milhares sem vírgula não pedem conferência', () => {
    expect(lerDinheiro('1.250.000')).toEqual({ ok: true, centavos: 125000000, confira: false });
  });
});
