import { describe, expect, it, vi } from 'vitest';
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {} }));
import { mensagemParabens, quandoFaz } from './api';

describe('aniversariantes', () => {
  it('usa o primeiro nome', () => { expect(mensagemParabens('  Ana Maria Souza')).toContain('Oi, Ana!'); });
  it('diz quando faz', () => {
    expect(quandoFaz(0)).toBe('hoje');
    expect(quandoFaz(1)).toBe('amanhã');
    expect(quandoFaz(4)).toBe('em 4 dias');
  });
});
