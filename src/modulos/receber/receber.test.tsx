import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {} }));
import { grupoDoVencimento, preverDistribuicao, textoCobranca } from './api';
import { dividirEmParcelas } from './SaldoAnterior';

describe('grupoDoVencimento', () => {
  it('separa atrasados, hoje, semana e depois', () => {
    expect(grupoDoVencimento('2026-12-16', '2026-12-17')).toBe('atrasados');
    expect(grupoDoVencimento('2026-12-17', '2026-12-17')).toBe('hoje');
    expect(grupoDoVencimento('2026-12-24', '2026-12-17')).toBe('semana');
    expect(grupoDoVencimento('2026-12-25', '2026-12-17')).toBe('depois');
  });
});

describe('preverDistribuicao', () => {
  const ps = [
    { venda_id: 'b', numero: 2, vencimento: '2026-12-20', pendente: 5000 },
    { venda_id: 'a', numero: 1, vencimento: '2026-11-10', pendente: 3000 },
    { venda_id: 'a', numero: 1, vencimento: '2026-12-10', pendente: 3000 },
    { venda_id: 'c', numero: 3, vencimento: '2026-10-01', pendente: 0 },
  ];
  it('quita primeiro a venda de vencimento mais antigo', () => {
    expect(preverDistribuicao(ps, 7000)).toEqual([{ venda_id: 'a', numero: 1, valor: 6000 }, { venda_id: 'b', numero: 2, valor: 1000 }]);
  });
  it('não passa do que falta e ignora parcelas quitadas', () => {
    expect(preverDistribuicao(ps, 2000)).toEqual([{ venda_id: 'a', numero: 1, valor: 2000 }]);
    expect(preverDistribuicao(ps, 0)).toEqual([]);
  });
});

describe('textoCobranca', () => {
  it('usa o primeiro nome e troca os campos', () => {
    expect(textoCobranca('Oi {nome}, faltam {valor} desde {data}. {nome}', 'Ana Maria Souza', 'R$ 10,00', '10/12'))
      .toBe('Oi Ana, faltam R$ 10,00 desde 10/12. Ana');
  });
});

describe('dividirEmParcelas', () => {
  it('soma o total e põe a sobra na primeira', () => {
    const r = dividirEmParcelas(10000, 3, '2027-01-31');
    expect(r.map((p) => p.valor)).toEqual([3334, 3333, 3333]);
    expect(r.reduce((t, p) => t + p.valor, 0)).toBe(10000);
  });
  it('ajusta o dia ao fim de meses curtos', () => {
    expect(dividirEmParcelas(300, 3, '2027-01-31').map((p) => p.vencimento)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
});
