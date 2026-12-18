import { beforeAll, describe, expect, it } from 'vitest';

import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

// Fase 7 · juntar cadastros (RF-19), anonimizar (13.5) e fotos no diagnóstico (18.6).

let db: Banco;
let dona: string;
let suporte: string;
let aneis: string;
const formas: Record<string, string> = {};
const chave = () => crypto.randomUUID();

async function rpcComo<T = Record<string, unknown>>(quem: string, sql: string, params: unknown[] = []): Promise<T[]> {
  return comoNavegador(db, quem, async () => (await db.query<T>(sql, params)).rows);
}
async function um<T>(sql: string, params: unknown[] = [], quem = dona): Promise<T> {
  const [r] = await rpcComo<{ r: T }>(quem, sql, params);
  return r!.r;
}
async function erro(sql: string, params: unknown[] = [], quem = dona): Promise<string> {
  try { await rpcComo(quem, sql, params); } catch (e) { return (e as Error).message; }
  return 'sem erro';
}
async function cliente(dados: Record<string, unknown>): Promise<string> {
  return (await um<{ id: string }>('select public.salvar_cliente($1, $2) as r', [chave(), dados])).id;
}
async function produto(nome: string): Promise<string> {
  return (await um<{ id: string }>('select public.salvar_produto($1, $2, null, $3) as r',
    [chave(), { nome, categoria_id: aneis, preco_venda: 10000, preco_custo: 4000 }, 10])).id;
}
async function vender(c: string, fiado: number): Promise<string> {
  const p = await produto(`Anel ${crypto.randomUUID().slice(0, 6)}`);
  return (await um<{ id: string }>('select public.registrar_venda($1, $2) as r', [chave(), {
    cliente_id: c, observacoes: 'Entregar na casa da Rua das Flores',
    itens: [{ produto_id: p, quantidade: 1, preco_unitario: 10000 }], total_esperado: 10000,
    recebimentos: [{ forma_pagamento_id: formas.dinheiro, valor: 10000 - fiado }],
    ...(fiado > 0 ? { parcelas_futuras: [{ vencimento: '2099-01-10', valor: fiado }] } : {}),
  }])).id;
}
const linha = async (id: string) => (await db.query('select * from public.clientes where id = $1', [id])).rows[0]!;
const integridade = async () => (await db.query('select * from public.verificar_integridade()')).rows;

beforeAll(async () => {
  db = await bancoNovo();
  dona = (await criarPerfil(db, 'dona')).authUserId;
  suporte = (await criarPerfil(db, 'suporte')).authUserId;
  aneis = (await db.query<{ id: string }>("select id from public.categorias where nome = 'Anéis'")).rows[0]!.id;
  for (const f of (await db.query<{ id: string; tipo: string }>('select id, tipo from public.formas_pagamento')).rows) formas[f.tipo] = f.id;
});

describe('juntar_clientes (RF-19)', () => {
  it('move as vendas, completa campos vazios, arquiva o outro e audita', async () => {
    const a = await cliente({ nome: 'Joana Silva' });
    const b = await cliente({ nome: 'Joana S.', telefone: '48999990000', email: 'joana@exemplo.test' });
    const v = await vender(b, 3000);
    const k = chave();
    const r = await um<{ vendas_movidas: number }>('select public.juntar_clientes($1, $2, $3) as r', [k, a, b]);
    expect(r.vendas_movidas).toBe(1);
    expect((await db.query<{ c: string }>('select cliente_id as c from public.vendas where id = $1', [v])).rows[0]!.c).toBe(a);
    expect(await linha(a)).toMatchObject({ telefone: '48999990000', email: 'joana@exemplo.test', ativo: true });
    expect((await linha(b)).ativo).toBe(false);
    expect((await db.query("select 1 from public.auditoria where acao = 'cliente.juntado' and entidade_id = $1", [a])).rows).toHaveLength(1);
    // repetir a mesma chave devolve o mesmo resultado
    expect(await um('select public.juntar_clientes($1, $2, $3) as r', [k, a, b])).toEqual(r);
    expect(await integridade()).toEqual([]);
  });

  it('move créditos do livro imutável sem abrir a trava fora da operação', async () => {
    const a = await cliente({ nome: 'Crédito A' });
    const b = await cliente({ nome: 'Crédito B' });
    await db.query("insert into public.creditos_cliente (cliente_id, valor, motivo) values ($1, 500, 'ajuste') ", [b]).catch(() => undefined);
    const antes = (await db.query('select count(*)::int as n from public.creditos_cliente where cliente_id = $1', [b])).rows[0] as { n: number };
    const r = await um<{ creditos_movidos: number }>('select public.juntar_clientes($1, $2, $3) as r', [chave(), a, b]);
    expect(r.creditos_movidos).toBe(antes.n);
    expect(await erro("update public.creditos_cliente set valor = valor where cliente_id = $1", [a])).toMatch(/REGISTRO_IMUTAVEL|permission/);
  });

  it('recusa o mesmo cadastro e cadastro inexistente', async () => {
    const a = await cliente({ nome: 'Única' });
    expect(await erro('select public.juntar_clientes($1, $2, $3)', [chave(), a, a])).toContain('CLIENTES_IGUAIS');
    expect(await erro('select public.juntar_clientes($1, $2, $3)', [chave(), a, crypto.randomUUID()])).toContain('CLIENTE_NAO_ENCONTRADO');
  });
});

describe('anonimizar_cliente (13.5)', () => {
  it('só o suporte pode', async () => {
    const c = await cliente({ nome: 'Pedido da dona' });
    expect(await erro('select public.anonimizar_cliente($1, $2)', [chave(), c])).not.toBe('sem erro');
  });

  it('recusa com saldo em aberto', async () => {
    const c = await cliente({ nome: 'Devedora' });
    await vender(c, 4000);
    expect(await erro('select public.anonimizar_cliente($1, $2)', [chave(), c], suporte)).toContain('SALDO_EM_ABERTO');
  });

  it('apaga os dados pessoais em todo lugar e mantém vendas e valores', async () => {
    const c = await cliente({ nome: 'Maria Pessoal', telefone: '48988887777', email: 'maria@exemplo.test',
      endereco: 'Rua Secreta 10', observacoes: 'Gosta de prata', aniversario_dia: 5, aniversario_mes: 6 });
    await um('select public.salvar_cliente($1, $2, $3) as r', [chave(), { nome: 'Maria Pessoal Souza', telefone: '48988887777' }, c]).catch(() => undefined);
    const v = await vender(c, 0);
    const r = await um<{ numero: number }>('select public.anonimizar_cliente($1, $2) as r', [chave(), c], suporte);
    const l = await linha(c);
    expect(l.nome).toBe(`Cliente removida nº ${r.numero}`);
    for (const campo of ['telefone', 'whatsapp', 'email', 'endereco', 'observacoes', 'aniversario_dia', 'aniversario_mes']) expect(l[campo]).toBeNull();
    expect(l.anonimizado_em).not.toBeNull();
    const venda = (await db.query<{ observacoes: string | null; total: string }>('select v.observacoes, r.total from public.vendas v join public.vendas_resumo r using (id) where v.id = $1', [v])).rows[0]!;
    expect(venda.observacoes).toBeNull();
    expect(Number(venda.total)).toBe(10000);
    const sobra = (await db.query<{ t: string }>(
      "select coalesce(string_agg(antes::text || coalesce(depois::text, ''), ''), '') as t from public.auditoria")).rows[0]!.t;
    expect(sobra).not.toContain('Maria Pessoal');
    expect(sobra).not.toContain('48988887777');
    const ops = (await db.query<{ t: string }>("select coalesce(string_agg(resultado::text, ''), '') as t from privado.operacoes")).rows[0]!.t;
    expect(ops).not.toContain('Maria Pessoal');
    expect((await db.query("select 1 from public.auditoria where acao = 'cliente.anonimizado' and entidade_id = $1", [c])).rows).toHaveLength(1);
    expect(await erro('select public.anonimizar_cliente($1, $2)', [chave(), c], suporte)).toContain('CLIENTE_ANONIMIZADO');
    expect(await erro('select public.juntar_clientes($1, $2, $3)', [chave(), await cliente({ nome: 'Outra' }), c])).toContain('CLIENTE_ANONIMIZADO');
    expect(await integridade()).toEqual([]);
  });
});

describe('diagnostico_fotos (18.6)', () => {
  it('só suporte; sem o esquema storage devolve zero', async () => {
    expect(await um('select public.diagnostico_fotos() as r', [], suporte)).toEqual({ arquivos: 0, bytes: 0 });
    expect(await erro('select public.diagnostico_fotos()')).not.toBe('sem erro');
  });
});
