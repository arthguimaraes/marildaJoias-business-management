import { describe, expect, it, vi } from 'vitest';
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {} }));
import { problemaDevolucao, valorDasPecas } from './DevolverVenda';

describe('devolução (7.7)', () => {
  const itens = [{ id: 'a', quantidade: 3, total: 10000 }, { id: 'b', quantidade: 1, total: 2500 }];
  it('calcula o valor proporcional das peças', () => {
    expect(valorDasPecas(itens, {})).toBe(0);
    expect(valorDasPecas(itens, { a: { quantidade: 1, estoque: true } })).toBe(3333);
    expect(valorDasPecas(itens, { a: { quantidade: 3, estoque: false }, b: { quantidade: 1, estoque: true } })).toBe(12500);
  });
  it('pede peça, destino, forma e motivo nessa ordem', () => {
    expect(problemaDevolucao(0, 'credito', '', 'x')).toBe('ITENS_INVALIDOS_DEVOLUCAO');
    expect(problemaDevolucao(1, null, '', 'x')).toBe('DESTINO_OBRIGATORIO');
    expect(problemaDevolucao(1, 'dinheiro', '', 'x')).toBe('FORMA_INVALIDA');
    expect(problemaDevolucao(1, 'troca', '', '  ')).toBe('MOTIVO_INVALIDO');
    expect(problemaDevolucao(1, 'credito', '', 'Não serviu')).toBeNull();
  });
});
