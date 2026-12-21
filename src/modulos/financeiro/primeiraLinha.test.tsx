import { describe, expect, it, vi } from 'vitest';
import { primeiraLinha } from './api';
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), banco: {} }));

describe('primeiraLinha', () => {
  it('pega a primeira linha de uma lista', () => {
    expect(primeiraLinha([{ a: 1 }])).toEqual({ a: 1 });
  });
  it('aceita objeto direto', () => {
    expect(primeiraLinha({ a: 2 })).toEqual({ a: 2 });
  });
  it('lança erro com lista vazia', () => {
    expect(() => primeiraLinha([])).toThrow('RESUMO_VAZIO');
  });
});
