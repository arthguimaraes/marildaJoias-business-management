import { beforeAll, describe, expect, it } from 'vitest';
import { type Banco, bancoNovo, criarPerfil } from './ajuda';

let db: Banco;
let perfil: string;
let categoria: string;
let forma: string;
beforeAll(async () => {
  db = await bancoNovo();
  perfil = (await criarPerfil(db, 'dona')).perfilId;
  categoria = (await db.query<{ id: string }>(`select id from public.categorias where nome = 'Anéis'`)).rows[0]!.id;
  forma = (await db.query<{ id: string }>(`select id from public.formas_pagamento where tipo = 'pix'`)).rows[0]!.id;
});

async function produto(nome: string, quantidade: number, extra: Record<string, string> = {}): Promise<string> {
  const id = (await db.query<{ id: string }>(
    `insert into public.produtos (nome, categoria_id, preco_venda, tamanho) values ($1, $2, 30000, $3) returning id`,
    [nome, categoria, extra.tamanho ?? null],
  )).rows[0]!.id;
  await db.query(
    `insert into public.movimentos_estoque (produto_id, tipo, quantidade, criado_por) values ($1, 'estoque_inicial', $2, $3)`,
    [id, quantidade, perfil],
  );
  return id;
}

describe('dados iniciais', () => {
  it('categorias, formas de pagamento e configuração', async () => {
    expect((await db.query('select 1 from public.categorias')).rows).toHaveLength(9);
    expect((await db.query('select 1 from public.formas_pagamento')).rows).toHaveLength(5);
    expect((await db.query('select 1 from public.configuracoes')).rows).toHaveLength(1);
  });
  it('banco novo passa na conferência geral', async () => {
    expect((await db.query('select * from public.verificar_integridade()')).rows).toEqual([]);
  });
});

describe('estoque como livro-razão (RN-01, RN-03, RN-05)', () => {
  it('quantidade acompanha os movimentos', async () => {
    const id = await produto('Brinco Gota', 3);
    expect((await db.query<{ quantidade: number }>('select quantidade from public.produtos where id = $1', [id])).rows[0]!.quantidade).toBe(3);
  });
  it('estoque nunca fica negativo', async () => {
    const id = await produto('Colar Elo', 1);
    await expect(db.query(
      `insert into public.movimentos_estoque (produto_id, tipo, quantidade, criado_por) values ($1, 'perda', -2, $2)`,
      [id, perfil],
    )).rejects.toThrow(/produtos_quantidade_check/);
  });
  it('movimentos não podem ser alterados nem apagados', async () => {
    const id = await produto('Pulseira Fina', 2);
    await expect(db.query('update public.movimentos_estoque set quantidade = 5 where produto_id = $1', [id])).rejects.toThrow('REGISTRO_IMUTAVEL');
    await expect(db.query('delete from public.movimentos_estoque where produto_id = $1', [id])).rejects.toThrow('REGISTRO_IMUTAVEL');
  });
});

describe('busca sem acento (RF-07, CA-04)', () => {
  it('"solit 16" e "SOLITARIO" encontram "Anel Solitário" aro 16', async () => {
    await produto('Anel Solitário', 1, { tamanho: 'aro 16' });
    const buscar = async (texto: string) => {
      const partes = texto.toLowerCase().split(/\s+/).filter(Boolean);
      const where = partes.map((_, i) => `busca like '%' || privado.normalizar($${i + 1}) || '%'`).join(' and ');
      return (await db.query<{ nome: string }>(`select nome from public.produtos where ${where}`, partes)).rows.map((r) => r.nome);
    };
    expect(await buscar('solit 16')).toEqual(['Anel Solitário']);
    expect(await buscar('SOLITARIO')).toEqual(['Anel Solitário']);
    expect(await buscar('16 solit')).toEqual(['Anel Solitário']);
  });
  it('código é único sem diferenciar maiúsculas (RN-25)', async () => {
    await db.query(`insert into public.produtos (nome, categoria_id, preco_venda, codigo) values ('Aa', $1, 100, 'AB1')`, [categoria]);
    await expect(db.query(`insert into public.produtos (nome, categoria_id, preco_venda, codigo) values ('Bb', $1, 100, 'ab1')`, [categoria]))
      .rejects.toThrow(/produtos_codigo_unico/);
  });
});

describe('conferência ao fim da transação (11.3, seção 10)', () => {
  async function tentarVenda(total: number, parcelas: number[], itens: number[], clienteId: string | null = null, pago = 0) {
    await db.exec('begin');
    try {
      const v = (await db.query<{ id: string }>(
        `insert into public.vendas (cliente_id, data_venda, total, criado_por) values ($1, privado.hoje(), $2, $3) returning id`,
        [clienteId, total, perfil],
      )).rows[0]!.id;
      for (const preco of itens) {
        await db.query(`insert into public.venda_itens (venda_id, descricao, quantidade, preco_unitario) values ($1, 'Peça', 1, $2)`, [v, preco]);
      }
      for (const [i, valor] of parcelas.entries()) {
        await db.query(`insert into public.parcelas (venda_id, numero, vencimento, valor) values ($1, $2, privado.hoje() + $2::int, $3)`, [v, i, valor]);
      }
      if (pago > 0) {
        await db.query(
          `insert into public.recebimentos (venda_id, natureza, valor, data, forma_pagamento_id, criado_por) values ($1, 'recebimento', $2, privado.hoje(), $3, $4)`,
          [v, pago, forma, perfil],
        );
      }
      await db.exec('commit');
      return v;
    } catch (e) {
      await db.exec('rollback');
      throw e;
    }
  }

  it('venda consistente grava', async () => {
    await expect(tentarVenda(30000, [30000], [30000], null, 30000)).resolves.toBeTypeOf('string');
  });
  it('itens divergentes do total não gravam', async () => {
    await expect(tentarVenda(30000, [30000], [20000], null, 30000)).rejects.toThrow('VENDA_ITENS_DIVERGENTES');
  });
  it('parcelas divergentes do total não gravam', async () => {
    await expect(tentarVenda(30000, [20000], [30000], null, 20000)).rejects.toThrow('VENDA_PARCELAS_DIVERGENTES');
  });
  it('pagamento acima do total não grava', async () => {
    await expect(tentarVenda(30000, [30000], [30000], null, 30001)).rejects.toThrow('VENDA_PAGO_FORA_DO_LIMITE');
  });
  it('venda com saldo e sem cliente não grava (RN-09)', async () => {
    await expect(tentarVenda(30000, [10000, 20000], [30000], null, 10000)).rejects.toThrow('VENDA_PENDENTE_SEM_CLIENTE');
  });
  it('venda com saldo e com cliente grava, e a parcela pendente é calculada', async () => {
    const cliente = (await db.query<{ id: string }>(`insert into public.clientes (nome) values ('Maria Souza') returning id`)).rows[0]!.id;
    const v = await tentarVenda(30000, [10000, 10000, 10000], [10000, 10000, 10000], cliente, 15000);
    const r = await db.query<{ numero: number; pendente: string }>('select numero, pendente from public.parcelas_situacao where venda_id = $1 order by numero', [v]);
    expect(r.rows.map((x) => Number(x.pendente))).toEqual([0, 5000, 10000]);
    expect((await db.query('select * from public.verificar_integridade()')).rows).toEqual([]);
  });
});
