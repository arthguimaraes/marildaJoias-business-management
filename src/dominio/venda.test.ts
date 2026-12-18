import { describe, expect, it } from 'vitest';
import {
  descontoAcimaDoLimite, montarParcelas, payloadVenda, percentualDe, saudacaoComprovante, subtotal, textoComprovante,
  valorDoDesconto, type LinhaVenda,
} from './venda';

const linha = (o: Partial<LinhaVenda>): LinhaVenda => ({
  chave: 'a', produtoId: 'p1', descricao: 'Anel', quantidade: 1, precoUnitario: 10000, disponivel: 3, aceitarSemEstoque: false, ...o,
});

describe('contas da nova venda', () => {
  it('subtotal e desconto em reais ou porcentagem (10.3)', () => {
    const s = subtotal([linha({ quantidade: 2 }), linha({ precoUnitario: 3333 })]);
    expect(s).toBe(23333);
    expect(valorDoDesconto(s, { tipo: 'valor', valor: 500 })).toBe(500);
    expect(valorDoDesconto(s, { tipo: 'percentual', pontosBase: 1000 })).toBe(2333);
    expect(valorDoDesconto(s, null)).toBe(0);
  });

  it('alerta de desconto só acima do limite', () => {
    expect(descontoAcimaDoLimite(30000, 6000, 20)).toBe(false);
    expect(descontoAcimaDoLimite(30000, 6001, 20)).toBe(true);
    expect(percentualDe(9000, 30000)).toBe(30);
  });

  it('parcelas mês a mês somam o valor, com o resto na primeira', () => {
    const p = montarParcelas(20000, 3, '2027-01-31');
    expect(p).toEqual([
      { vencimento: '2027-01-31', valor: 6668 }, { vencimento: '2027-02-28', valor: 6666 }, { vencimento: '2027-03-31', valor: 6666 },
    ]);
  });

  it('monta o que vai para registrar_venda', () => {
    const p = payloadVenda({
      linhas: [linha({}), linha({ produtoId: null, descricao: ' Conserto ', disponivel: null })], desconto: { tipo: 'percentual', pontosBase: 500 },
      clienteId: 'c1', dataVenda: '2026-12-17', hoje: '2026-12-17', pagos: [{ formaId: 'pix', valor: 5000, parcelasCartao: null }, { formaId: 'x', valor: 0, parcelasCartao: null }],
      parcelas: [{ vencimento: '2027-01-17', valor: 14000 }], total: 19000,
    });
    expect(p).toEqual({
      cliente_id: 'c1', data_venda: null,
      itens: [
        { produto_id: 'p1', descricao: null, quantidade: 1, preco_unitario: 10000, aceitar_sem_estoque: false },
        { produto_id: null, descricao: 'Conserto', quantidade: 1, preco_unitario: 10000, aceitar_sem_estoque: false },
      ],
      desconto: { tipo: 'percentual', pontos_base: 500 }, total_esperado: 19000,
      recebimentos: [{ forma_pagamento_id: 'pix', valor: 5000, parcelas_cartao: null }],
      parcelas_futuras: [{ vencimento: '2027-01-17', valor: 14000 }], observacoes: null,
    });
  });

  it('comprovante deixa claro que não é documento fiscal', () => {
    const t = textoComprovante({
      loja: 'Marilda Joias', saudacao: saudacaoComprovante('Olá, {nome}! Obrigada pela compra.', 'Maria Souza'), numero: 12, data: '2026-12-17',
      itens: [{ descricao: 'Anel', quantidade: 2, total: 20000 }], desconto: 1000, total: 19000, pago: 9000,
      parcelas: [{ vencimento: '2027-01-17', valor: 10000 }],
    });
    expect(t).toContain('Olá, Maria! Obrigada pela compra.');
    expect(t).toContain('2 × Anel: R$ 200,00');
    expect(t).toContain('Falta pagar: R$ 100,00');
    expect(t).toContain('1ª parcela: R$ 100,00 em 17/01/2027');
    expect(t).toContain('não é documento fiscal');
    expect(saudacaoComprovante('Olá, {nome}! Obrigada.', null)).toBe('Olá! Obrigada.');
  });
});
