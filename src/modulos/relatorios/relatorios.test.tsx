import { describe, expect, it, vi } from 'vitest';
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {} }));
import { RELATORIOS, acharRelatorio, textoCelula } from './definicoes';
import { abaDoRelatorio } from './RelatorioDetalhe';

const extenso = (iso: string) => `dia ${iso}`;

describe('relatórios (spec 7.9)', () => {
  it('tem os 8 cartões em forma de pergunta', () => {
    expect(RELATORIOS).toHaveLength(8);
    for (const r of RELATORIOS) expect(r.pergunta.endsWith('?')).toBe(true);
    expect(acharRelatorio('quem-deve')?.funcao).toBe('relatorio_quem_me_deve');
    expect(acharRelatorio('nada')).toBeUndefined();
  });

  it('formata células', () => {
    expect(textoCelula(12345, 'dinheiro', extenso)).toMatch(/123,45/);
    expect(textoCelula(37.5, 'pct', extenso)).toBe('37,5%');
    expect(textoCelula(null, 'data', extenso)).toBe('Nunca');
    expect(textoCelula('2026-12-01T10:00:00', 'data', extenso)).toBe('dia 2026-12-01');
  });

  it('caixa: despesa sai do saldo', () => {
    const def = acharRelatorio('caixa');
    expect(def?.total([{ tipo: 'receita', valor: 1000 }, { tipo: 'despesa', valor: 300 }]).texto).toMatch(/7,00/);
  });

  it('planilha leva dinheiro em reais e cabeçalho', () => {
    const def = acharRelatorio('vendas');
    if (!def) throw new Error('sem def');
    const aba = abaDoRelatorio(def, [{ periodo: '01/12/2026', vendido: 15000, recebido: null, quantidade: 2 }]);
    expect(aba.nome).toBe('Quanto vendi');
    expect(aba.linhas[0]).toEqual(['Período', 'Vendido', 'Recebido', 'Vendas']);
    expect(aba.linhas[1]).toEqual(['01/12/2026', 150, '', 2]);
  });
});
