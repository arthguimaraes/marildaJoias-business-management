import { describe, expect, it, vi } from 'vitest';
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {}, banco: {}, tokenAtual: vi.fn() }));
import { diasDesde, estaAtrasado, proximaCopia, quandoFoi, type SituacaoBackup } from './CopiaSeguranca';

const agora = new Date(2026, 11, 17, 10, 0);
const local = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).toISOString();
const base: SituacaoBackup = { hoje: '2026-12-17', ultimo_verificado: null, em_andamento: false, historico: [] };

describe('textos da cópia de segurança', () => {
  it('diz hoje, ontem ou a data', () => {
    expect(quandoFoi(local(17, 3, 25), agora)).toBe('hoje, às 3h25');
    expect(quandoFoi(local(16, 3, 25), agora)).toBe('ontem, às 3h25');
    expect(quandoFoi(local(12, 3, 5), agora)).toMatch(/^12\/12, às 3h05$/);
  });
  it('calcula a próxima cópia em 3 dias', () => {
    expect(proximaCopia(local(16, 3, 25))).toBe('19/12');
  });
  it('conta os dias', () => {
    expect(diasDesde(null, agora)).toBeNull();
    expect(diasDesde(local(14, 9, 0), agora)).toBe(3);
  });
});

describe('estaAtrasado', () => {
  const ok = (d: number) => ({ ...base, ultimo_verificado: { id: 1, concluido_em: local(d, 3, 0), motivo: 'automatico' } }) as unknown as SituacaoBackup;
  it('sem cópia nenhuma está atrasado', () => { expect(estaAtrasado(base, agora)).toBe(true); });
  it('até intervalo + 1 dia está em dia', () => { expect(estaAtrasado(ok(14), agora)).toBe(false); });
  it('depois disso está atrasado', () => { expect(estaAtrasado(ok(12), agora)).toBe(true); });
  it('falha recente avisa', () => {
    const s = { ...ok(16), historico: [{ id: 2, status: 'falhou' }] } as unknown as SituacaoBackup;
    expect(estaAtrasado(s, agora)).toBe(true);
    expect(estaAtrasado({ ...s, em_andamento: true }, agora)).toBe(false);
  });
});
