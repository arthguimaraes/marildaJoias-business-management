import { describe, expect, it } from 'vitest';
import { dataPorExtenso, ehDataValida, lerDataCurta } from './datas';

describe('ehDataValida', () => {
  it.each([
    ['2027-02-28', true],
    ['2028-02-29', true],
    ['2027-02-29', false],
    ['2027-02-31', false],
    ['2027-13-01', false],
    ['27-01-01', false],
  ])('%s → %s', (d, ok) => {
    expect(ehDataValida(d)).toBe(ok);
  });
});

describe('lerDataCurta (16.4, nunca mês/dia)', () => {
  it('15/03 sem ano', () => {
    expect(lerDataCurta('15/03')).toEqual({ ok: true, dia: 15, mes: 3, ano: null });
  });
  it('15/03/1970 com ano', () => {
    expect(lerDataCurta('15/03/1970')).toEqual({ ok: true, dia: 15, mes: 3, ano: 1970 });
  });
  it.each(['31/02', '29/02/2027', '12/31', '00/01', 'abc', '1/1/70'])('%s é impossível', (t) => {
    expect(lerDataCurta(t).ok).toBe(false);
  });
  it('29/02 sem ano é aceito (aniversário)', () => {
    expect(lerDataCurta('29/02')).toEqual({ ok: true, dia: 29, mes: 2, ano: null });
  });
});

describe('dataPorExtenso', () => {
  it.each([
    ['2026-12-17', '2026-12-17', 'hoje'],
    ['2026-12-16', '2026-12-17', 'ontem'],
    ['2026-12-18', '2026-12-17', 'amanhã'],
    ['2026-12-05', '2026-12-17', '05/12/2026'],
  ])('%s visto em %s → %s', (d, hoje, t) => {
    expect(dataPorExtenso(d, hoje)).toBe(t);
  });
});
