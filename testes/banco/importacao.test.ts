import { beforeAll, describe, expect, it } from 'vitest';
import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

// Fase 4 · importação e carga inicial (16.3 a 16.7, CA-22 a CA-25).

let db: Banco;
let dona: string;
let aneis: string;
let dinheiro: string;
const chave = () => crypto.randomUUID();

async function rpc<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return comoNavegador(db, dona, async () => (await db.query<T>(sql, params)).rows);
}
async function um<T>(sql: string, params: unknown[] = []): Promise<T> {
  const [r] = await rpc<{ r: T }>(sql, params);
  return r!.r;
}
async function erro(sql: string, params: unknown[] = []): Promise<string> {
  try {
    await rpc(sql, params);
  } catch (e) {
    return (e as Error).message;
  }
  return 'sem erro';
}
interface Linha { numero: number; dados: Record<string, unknown>; problemas?: string[]; decisao?: string }
async function nova(tipo: 'produtos' | 'clientes', linhas: Linha[]): Promise<string> {
  const { id } = await um<{ id: string }>('select public.iniciar_importacao($1, $2, $3) as r', [chave(), tipo, `${tipo}.xlsx`]);
  for (let i = 0; i < linhas.length; i += 200) {
    await um('select public.salvar_linhas_importacao($1, $2, $3) as r', [chave(), id, JSON.stringify(linhas.slice(i, i + 200))]);
  }
  return id;
}
const analisar = (id: string) => um<Record<string, number>>('select public.analisar_repetidos($1, $2) as r', [chave(), id]);
const concluir = (id: string) => um<Record<string, number>>('select public.concluir_importacao($1, $2) as r', [chave(), id]);
const desfazer = (id: string) =>
  um<{ desfeitos: number; mantidos: { linha: number; motivo: string }[] }>('select public.desfazer_importacao($1, $2) as r', [chave(), id]);
const decidir = (id: string, numeros: number[], decisao: string) =>
  um('select public.decidir_linhas_importacao($1, $2, $3, $4) as r', [chave(), id, numeros, decisao]);
async function linhas(id: string): Promise<{ numero: number; repetido: string | null; decisao: string; registro_existente_id: string | null; repetido_linha: number | null }[]> {
  return (await db.query('select numero, repetido, decisao, registro_existente_id, repetido_linha from public.importacao_linhas where importacao_id = $1 order by numero', [id])).rows as never;
}
async function produtoPorNome(nome: string): Promise<{ id: string; quantidade: number; preco_venda: number } | undefined> {
  return (await db.query('select id, quantidade, preco_venda::int from public.produtos where nome = $1', [nome])).rows[0] as never;
}
async function integridade(): Promise<unknown[]> {
  return (await db.query('select * from public.verificar_integridade()')).rows;
}

beforeAll(async () => {
  db = await bancoNovo();
  dona = (await criarPerfil(db, 'dona')).authUserId;
  aneis = (await db.query<{ id: string }>("select id from public.categorias where nome = 'Anéis'")).rows[0]!.id;
  dinheiro = (await db.query<{ id: string }>("select id from public.formas_pagamento where tipo = 'dinheiro'")).rows[0]!.id;
});

describe('fluxo de produtos', () => {
  it('CA-22: importa produtos, cria categoria nova, marca o estoque inicial e confere a integridade', async () => {
    const id = await nova('produtos', [
      { numero: 2, dados: { nome: 'Anel Imp Um', categoria: 'Anéis', preco_venda: 5000, quantidade: 3 } },
      { numero: 3, dados: { nome: 'Óculos Imp Dois', categoria: 'Óculos Novos Imp', preco_venda: 12000, quantidade: 0 } },
    ]);
    await analisar(id);
    expect(await um('select public.importacao_em_revisao() as r')).toMatchObject({ id, linhas: 2 });
    const r = await concluir(id);
    expect(r).toMatchObject({ criados: 2 });
    const p = (await produtoPorNome('Anel Imp Um'))!;
    expect(p.quantidade).toBe(3);
    const mov = (await db.query('select tipo, quantidade, importacao_id from public.movimentos_estoque where produto_id = $1', [p.id])).rows;
    expect(mov).toEqual([{ tipo: 'estoque_inicial', quantidade: 3, importacao_id: id }]);
    expect((await db.query("select 1 from public.categorias where nome = 'Óculos Novos Imp'")).rows.length).toBe(1);
    expect(await um('select public.importacao_em_revisao() as r')).toBeNull();
    expect(await integridade()).toEqual([]);
  });

  it('CA-23: acha repetidos por código, por nome e categoria, e dentro da própria planilha', async () => {
    const existente = await um<{ id: string; codigo: string }>('select public.salvar_produto($1, $2, null, 2) as r',
      [chave(), { nome: 'Brinco Gota Prata', categoria_id: aneis, preco_venda: 3000 }]);
    const id = await nova('produtos', [
      { numero: 2, dados: { codigo: existente.codigo, nome: 'Outro nome', categoria: 'Anéis', preco_venda: 1 } },
      { numero: 3, dados: { nome: 'brinco gota prata', categoria: 'Anéis', preco_venda: 1 } },
      { numero: 4, dados: { nome: 'Pulseira Única Imp', categoria: 'Anéis', preco_venda: 1 } },
      { numero: 5, dados: { nome: 'Pulseira Única Imp', categoria: 'Anéis', preco_venda: 1 } },
    ]);
    await analisar(id);
    const ls = await linhas(id);
    expect(ls[0]).toMatchObject({ repetido: 'certo', registro_existente_id: existente.id, decisao: 'pendente' });
    expect(ls[1]).toMatchObject({ registro_existente_id: existente.id, decisao: 'pendente' });
    expect(ls[2]).toMatchObject({ repetido: null, decisao: 'criar' });
    expect(ls[3]).toMatchObject({ repetido_linha: 4 });
    expect(await erro('select public.concluir_importacao($1, $2)', [chave(), id])).toContain('DECISAO_PENDENTE');
    expect(await erro('select public.decidir_linhas_importacao($1, $2, $3, $4)', [chave(), id, [4], 'somar_estoque'])).toContain('DECISAO_INVALIDA');
    await um('select public.descartar_importacao($1, $2) as r', [chave(), id]);
    expect((await db.query('select 1 from public.importacao_linhas where importacao_id = $1', [id])).rows.length).toBe(0);
  });

  it('CA-24: somar estoque e atualizar; desfazer volta tudo que não foi usado e guarda o resto com o motivo', async () => {
    const base = await um<{ id: string; codigo: string }>('select public.salvar_produto($1, $2, null, 1) as r',
      [chave(), { nome: 'Colar Base Imp', categoria_id: aneis, preco_venda: 2000 }]);
    const outro = await um<{ id: string; codigo: string }>('select public.salvar_produto($1, $2, null, 1) as r',
      [chave(), { nome: 'Colar Preço Imp', categoria_id: aneis, preco_venda: 2000 }]);
    const id = await nova('produtos', [
      { numero: 2, dados: { codigo: base.codigo, nome: 'Colar Base Imp', categoria: 'Anéis', preco_venda: 2000, quantidade: 4 } },
      { numero: 3, dados: { codigo: outro.codigo, nome: 'Colar Preço Imp', categoria: 'Anéis', preco_venda: 2500 } },
      { numero: 4, dados: { nome: 'Anel Vendido Imp', categoria: 'Anéis', preco_venda: 1000, quantidade: 2 } },
      { numero: 5, dados: { nome: 'Anel Parado Imp', categoria: 'Anéis', preco_venda: 1000, quantidade: 2 } },
      { numero: 6, dados: { nome: 'Linha Ruim', categoria: '' }, problemas: ['Falta o preço'] },
    ]);
    await analisar(id);
    await decidir(id, [2], 'somar_estoque');
    await decidir(id, [3], 'atualizar');
    expect(await erro('select public.concluir_importacao($1, $2)', [chave(), id])).toContain('LINHAS_COM_PROBLEMA');
    await decidir(id, [6], 'ignorar');
    expect(await concluir(id)).toMatchObject({ criados: 2, somados: 1, atualizados: 1, ignorados: 1 });
    expect((await produtoPorNome('Colar Base Imp'))!.quantidade).toBe(5);
    expect((await produtoPorNome('Colar Preço Imp'))!.preco_venda).toBe(2500);

    const vendido = (await produtoPorNome('Anel Vendido Imp'))!;
    await um('select public.registrar_venda($1, $2) as r', [chave(), {
      itens: [{ produto_id: vendido.id, quantidade: 1, preco_unitario: 1000 }], total_esperado: 1000,
      recebimentos: [{ forma_pagamento_id: dinheiro, valor: 1000 }],
    }]);

    const r = await desfazer(id);
    expect(r.mantidos).toEqual([expect.objectContaining({ linha: 4, motivo: 'ja_vendido' })]);
    expect(await produtoPorNome('Anel Parado Imp')).toBeUndefined();
    expect((await produtoPorNome('Anel Vendido Imp'))!.quantidade).toBe(1);
    expect((await produtoPorNome('Colar Base Imp'))!.quantidade).toBe(1);
    expect((await produtoPorNome('Colar Preço Imp'))!.preco_venda).toBe(2000);
    expect(await erro('select public.desfazer_importacao($1, $2)', [chave(), id])).toContain('IMPORTACAO_NAO_CONCLUIDA');
    expect(await integridade()).toEqual([]);
  });

  it('erro numa linha desfaz a importação inteira e diz qual linha', async () => {
    const id = await nova('produtos', [
      { numero: 2, dados: { nome: 'Anel Ok Imp', categoria: 'Anéis', preco_venda: 1000 } },
      { numero: 3, dados: { nome: 'Anel Sem Preço Imp', categoria: 'Anéis', preco_venda: -5 } },
    ]);
    await analisar(id);
    expect(await erro('select public.concluir_importacao($1, $2)', [chave(), id])).not.toBe('sem erro');
    expect(await produtoPorNome('Anel Ok Imp')).toBeUndefined();
    await um('select public.descartar_importacao($1, $2) as r', [chave(), id]);
  });
});

describe('fluxo de clientes', () => {
  it('CA-25: cliente com valor devido vira saldo anterior; repetido por telefone; desfazer anula o saldo', async () => {
    const existente = await um<{ id: string }>('select public.salvar_cliente($1, $2) as r', [chave(), { nome: 'Joana Imp', telefone: '48911112222' }]);
    const id = await nova('clientes', [
      { numero: 2, dados: { nome: 'Joana Imp', telefone: '48911112222' } },
      { numero: 3, dados: { nome: 'Paula Devedora Imp', telefone: '48933334444', valor_devido: 15000, vencimento: '2027-01-10' } },
    ]);
    await analisar(id);
    expect((await linhas(id))[0]).toMatchObject({ repetido: 'certo', registro_existente_id: existente.id });
    expect(await erro('select public.decidir_linhas_importacao($1, $2, $3, $4)', [chave(), id, [2], 'somar_estoque'])).toContain('DECISAO_INVALIDA');
    await decidir(id, [2], 'ignorar');
    expect(await concluir(id)).toMatchObject({ criados: 1, ignorados: 1 });
    const paula = (await db.query("select id from public.clientes where nome = 'Paula Devedora Imp'")).rows[0] as { id: string };
    const saldo = (await db.query("select saldo::int, status from public.vendas_resumo where cliente_id = $1", [paula.id])).rows;
    expect(saldo).toEqual([{ saldo: 15000, status: expect.not.stringMatching('cancelada') }]);

    const r = await desfazer(id);
    expect(r.mantidos).toEqual([]);
    const depois = (await db.query("select status from public.vendas where cliente_id = $1", [paula.id])).rows;
    expect(depois.every((v) => (v as { status: string }).status === 'cancelada')).toBe(true);
    expect((await db.query('select ativo from public.clientes where id = $1', [paula.id])).rows[0]).toEqual({ ativo: false });
    expect(await integridade()).toEqual([]);
  });
});

describe('regras e limites (16.6)', () => {
  it('só uma importação em revisão por vez e blocos de até 200 linhas', async () => {
    const id = await nova('clientes', [{ numero: 2, dados: { nome: 'Alguém' } }]);
    expect(await erro('select public.iniciar_importacao($1, $2, $3)', [chave(), 'clientes', 'x.csv'])).toContain('IMPORTACAO_EM_ANDAMENTO');
    const grande = Array.from({ length: 201 }, (_, i) => ({ numero: i + 2, dados: { nome: `C${i}` } }));
    expect(await erro('select public.salvar_linhas_importacao($1, $2, $3)', [chave(), id, JSON.stringify(grande)])).toContain('BLOCO_GRANDE');
    await um('select public.descartar_importacao($1, $2) as r', [chave(), id]);
    expect(await erro('select public.iniciar_importacao($1, $2, $3)', [chave(), 'vendas', 'x.csv'])).toContain('TIPO_INVALIDO');
  });

  it('a chave repetida devolve a mesma resposta (idempotência)', async () => {
    const k = chave();
    const a = await um<{ id: string }>('select public.iniciar_importacao($1, $2, $3) as r', [k, 'produtos', 'a.xlsx']);
    const b = await um<{ id: string }>('select public.iniciar_importacao($1, $2, $3) as r', [k, 'produtos', 'a.xlsx']);
    expect(b.id).toBe(a.id);
    await um('select public.descartar_importacao($1, $2) as r', [chave(), a.id]);
  });

  it('500 linhas de produtos analisadas e importadas em até 5 s', async () => {
    const ls = Array.from({ length: 500 }, (_, i) => ({ numero: i + 2, dados: { nome: `Peça Carga ${i}`, categoria: 'Anéis', preco_venda: 1000 + i, quantidade: 1 } }));
    const inicio = performance.now();
    const id = await nova('produtos', ls);
    await analisar(id);
    expect(await concluir(id)).toMatchObject({ criados: 500 });
    expect(performance.now() - inicio).toBeLessThan(5000);
  });
});

describe('leitura das linhas em revisão', () => {
  it('lista as linhas com o cadastro existente ao lado', async () => {
    await um('select public.salvar_produto($1, $2, null, 1) as r', [chave(), JSON.stringify({ nome: 'Anel Leitura', categoria_id: aneis, preco_venda: 5000 })]);
    const id = await nova('produtos', [
      { numero: 2, dados: { nome: 'Anel Leitura', categoria: 'Anéis', preco_venda: 5000, quantidade: 1 } },
      { numero: 3, dados: { nome: 'Peça única de leitura', categoria: 'Anéis', preco_venda: 900, quantidade: 1 } },
    ]);
    await analisar(id);
    const r = await um<{ numero: number; repetido: string | null; existente: { nome: string; categoria: string } | null }[]>(
      'select public.linhas_importacao($1) as r', [id]);
    expect(r.map((l) => l.numero)).toEqual([2, 3]);
    expect(r[0]!.repetido).not.toBeNull();
    expect(r[0]!.existente).toMatchObject({ nome: 'Anel Leitura', categoria: 'Anéis' });
    expect(r[1]!.existente).toBeNull();
    expect(await erro('select public.linhas_importacao($1)', [crypto.randomUUID()])).toContain('NAO_ENCONTRADO');
  });
});
