import { describe, expect, it } from 'vitest';
import { descontoAcimaDoLimite, payloadVenda, percentualDe, saudacaoComprovante, textoComprovante, type LinhaVenda } from './venda';
import { dataCurta } from './periodo';
import { fraseMovimento } from './estoque';
import { ratearDesconto } from './desconto';

const linha: LinhaVenda = {
  chave: 'a', produtoId: 'p1', descricao: 'Anel', quantidade: 1, precoUnitario: 10000, disponivel: 3, aceitarSemEstoque: true,
};

describe('casos de borda do domínio', () => {
  it('limite e porcentagem com subtotal zero', () => {
    expect(descontoAcimaDoLimite(0, 100, 20)).toBe(false);
    expect(percentualDe(100, 0)).toBe(0);
  });

  it('payload com data passada, desconto em reais, sem desconto e observação', () => {
    const base = { linhas: [linha], clienteId: null, hoje: '2026-12-17', pagos: [], parcelas: [], total: 10000 };
    const p = payloadVenda({ ...base, desconto: { tipo: 'valor', valor: 300 }, dataVenda: '2026-12-10', observacoes: '  presente  ' });
    expect(p.data_venda).toBe('2026-12-10');
    expect(p.desconto).toEqual({ tipo: 'valor', valor: 300 });
    expect(p.observacoes).toBe('presente');
    const q = payloadVenda({ ...base, desconto: null, dataVenda: '2026-12-17', observacoes: '   ' });
    expect(q.desconto).toBeNull();
    expect(q.observacoes).toBeNull();
  });

  it('comprovante à vista, uma peça, sem desconto, sem parcelas', () => {
    const t = textoComprovante({
      loja: 'Loja', saudacao: 'Oi', numero: 1, data: 'x',
      itens: [{ descricao: 'Anel', quantidade: 1, total: 10000 }], desconto: 0, total: 10000, pago: 10000, parcelas: [],
    });
    expect(t).toContain('Anel: R$ 100,00');
    expect(t).not.toContain('Desconto');
    expect(t).not.toContain('Falta pagar');
    expect(t).toContain('Venda nº 1 · //x');
  });

  it('saudação com nome em branco tira o nome', () => {
    expect(saudacaoComprovante('Olá {nome}!', '   ')).toBe('Olá!');
  });

  it('data curta e frase de movimento com data incompleta', () => {
    expect(dataCurta('2026')).toBe('//2026');
    expect(fraseMovimento({ data: '2026', tipo: 'ajuste', quantidade: 1, ficaram: 1 } as Parameters<typeof fraseMovimento>[0])).toMatch(/^\/ · /);
  });

  it('rateio com itens zerados', () => {
    expect(ratearDesconto([0, 100], 1)).toEqual([0, 1]);
  });
});
