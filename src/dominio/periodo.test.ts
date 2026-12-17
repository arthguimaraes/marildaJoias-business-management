import { describe, expect, it } from 'vitest';
import { dataCurta, intervaloDoPeriodo, mesSeguinte } from './periodo';

describe('periodo', () => {
  it('este mês vai do dia 1 até hoje', () => {
    expect(intervaloDoPeriodo('mes', '2026-12-17')).toEqual({ de: '2026-12-01', ate: '2026-12-17' });
  });
  it('mês passado é o mês inteiro, inclusive na virada do ano e em dia 31', () => {
    expect(intervaloDoPeriodo('passado', '2026-01-10')).toEqual({ de: '2025-12-01', ate: '2025-12-31' });
    expect(intervaloDoPeriodo('passado', '2026-03-31')).toEqual({ de: '2026-02-01', ate: '2026-02-28' });
  });
  it('mês seguinte respeita o fim do mês', () => {
    expect(mesSeguinte('2026-01-31')).toBe('2026-02-28');
    expect(mesSeguinte('2026-12-05')).toBe('2027-01-05');
  });
  it('data curta', () => { expect(dataCurta('2026-12-05')).toBe('05/12/2026'); });
});
