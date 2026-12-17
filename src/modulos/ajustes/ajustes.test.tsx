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

describe('Baixar meus dados (RF-59)', () => {
  it('monta quatro abas com dinheiro em reais', async () => {
    const { abasDosMeusDados } = await import('./meus-dados');
    const abas = abasDosMeusDados({
      clientes: [{ nome: 'Ana', telefone: null, whatsapp: '48999990000', email: null, aniversario: '05/03', endereco: null, observacoes: null, ativo: true, saldo: 15050 }],
      produtos: [{ codigo: 'A1', nome: 'Anel', categoria: 'Anéis', preco_venda: 10000, preco_custo: null, quantidade: 2, tamanho: null, material: null, fornecedor: null, ativo: true }],
      vendas: [{ numero: 7, data: '2026-12-01', tipo: 'prazo', cliente: 'Ana', total: 20000, status: 'aberta', observacoes: null }],
      a_receber: [{ cliente: 'Ana', telefone: '48999990000', saldo: 15050 }],
    });
    expect(abas.map((a) => a.nome)).toEqual(['Clientes', 'Produtos', 'Vendas', 'A receber']);
    expect(abas[0]!.linhas[1]![8]).toBe(150.5);
    expect(abas[1]!.linhas[1]![4]).toBe('');
    expect(abas[3]!.linhas[1]).toEqual(['Ana', '48999990000', 150.5]);
  });
});
