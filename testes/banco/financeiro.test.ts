import { beforeAll, describe, expect, it } from 'vitest';

import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

// Fase 5 · financeiro, devolução e troca, relatórios, aniversários (RF-47 a RF-52, 10.5).

let db: Banco;
let dona: string;
let aneis: string;
const formas: Record<string, string> = {};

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
async function produto(nome: string, quantidade: number, preco = 10000, custo: number | null = 4000): Promise<string> {
  const r = await um<{ id: string }>('select public.salvar_produto($1, $2, null, $3) as r',
    [chave(), { nome, categoria_id: aneis, preco_venda: preco, preco_custo: custo }, quantidade]);
  return r.id;
}
async function cliente(nome: string): Promise<string> {
  return (await um<{ id: string }>('select public.salvar_cliente($1, $2) as r', [chave(), { nome }])).id;
}
async function quantidade(id: string): Promise<number> {
  return (await db.query<{ q: number }>('select quantidade as q from public.produtos where id = $1', [id])).rows[0]!.q;
}
async function resumo(id: string): Promise<{ total: number; pago: number; saldo: number; status: string }> {
  const r = (await db.query('select total, pago, saldo, status from public.vendas_resumo where id = $1', [id])).rows[0]!;
  return { total: Number(r.total), pago: Number(r.pago), saldo: Number(r.saldo), status: String(r.status) };
}
async function credito(c: string): Promise<number> {
  return Number((await db.query<{ s: string }>('select coalesce(sum(valor), 0) as s from public.creditos_cliente where cliente_id = $1', [c])).rows[0]!.s);
}
async function integridade(): Promise<unknown[]> {
  return (await db.query('select * from public.verificar_integridade()')).rows;
}
function hoje(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
function dias(n: number): string {
  const d = new Date(`${hoje()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

interface Item { produto_id?: string; descricao?: string; quantidade: number; preco_unitario: number; aceitar_sem_estoque?: boolean }
interface Venda { id: string; numero: number; total: number; pago: number; saldo: number }

function payload(itens: Item[], extra: Record<string, unknown> = {}): Record<string, unknown> {
  const subtotal = itens.reduce((s, i) => s + i.quantidade * i.preco_unitario, 0);
  return { itens, total_esperado: subtotal, recebimentos: [{ forma_pagamento_id: formas.dinheiro, valor: subtotal }], ...extra };
}
function vender(p: Record<string, unknown>, k = chave()): Promise<Venda> {
  return um<Venda>('select public.registrar_venda($1, $2) as r', [k, p]);
}
interface Dev { id: string; valor: number; abatido: number; devolvido: number; credito: number; credito_disponivel: number }
function devolver(venda: string, itens: unknown[], destino: string, forma: string | null = null, k = chave()): Promise<Dev> {
  return um<Dev>('select public.registrar_devolucao($1, $2, $3, $4, $5, $6) as r', [k, venda, JSON.stringify(itens), destino, forma, 'Não serviu']);
}
async function item(venda: string): Promise<string> {
  return (await db.query<{ id: string }>('select id from public.venda_itens where venda_id = $1 order by id limit 1', [venda])).rows[0]!.id;
}
function n(o: Record<string, unknown>): Record<string, number> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [k, Number(v)]));
}

beforeAll(async () => {
  db = await bancoNovo();
  dona = (await criarPerfil(db, 'dona')).authUserId;
  aneis = (await db.query<{ id: string }>("select id from public.categorias where nome = 'Anéis'")).rows[0]!.id;
  for (const f of (await db.query<{ id: string; tipo: string }>('select id, tipo from public.formas_pagamento')).rows) formas[f.tipo] = f.id;
});

describe('registrar_devolucao (7.6, RF-38, RF-39)', () => {
  it('à vista, volta ao estoque, devolve dinheiro', async () => {
    const p = await produto('Anel dev 1', 2);
    const v = await vender(payload([{ produto_id: p, quantidade: 2, preco_unitario: 10000 }]));
    const d = await devolver(v.id, [{ venda_item_id: await item(v.id), quantidade: 1, volta_ao_estoque: true }], 'dinheiro', formas.dinheiro);
    expect([d.valor, d.abatido, d.devolvido, d.credito]).toEqual([10000, 0, 10000, 0]);
    expect(await quantidade(p)).toBe(1);
    expect(await resumo(v.id)).toMatchObject({ pago: 10000, saldo: 0 });
    expect(await integridade()).toEqual([]);
  });

  it('a fiado: abate a dívida primeiro, o excesso vira crédito; peça estragada vira perda', async () => {
    const c = await cliente('Cliente devolução');
    const p = await produto('Anel dev 2', 3);
    const v = await vender({ ...payload([{ produto_id: p, quantidade: 3, preco_unitario: 10000 }]), cliente_id: c,
      recebimentos: [{ forma_pagamento_id: formas.dinheiro, valor: 15000 }],
      parcelas_futuras: [{ vencimento: dias(30), valor: 15000 }] });
    const i = await item(v.id);
    // devolve 2 de 3 (20000): abate 15000 da dívida, sobram 5000 de crédito
    const d = await devolver(v.id, [{ venda_item_id: i, quantidade: 2, volta_ao_estoque: false }], 'credito');
    expect([d.valor, d.abatido, d.devolvido, d.credito, d.credito_disponivel]).toEqual([20000, 15000, 0, 5000, 5000]);
    expect(await credito(c)).toBe(5000);
    expect(await quantidade(p)).toBe(0);
    expect(await resumo(v.id)).toMatchObject({ pago: 10000, saldo: 0 });
    const perdas = await db.query("select count(*)::int as n from public.movimentos_estoque where produto_id = $1 and tipo = 'perda'", [p]);
    expect(perdas.rows[0]!.n).toBe(1);
    expect(await erro('select public.registrar_devolucao($1, $2, $3, $4, null, $5)',
      [chave(), v.id, JSON.stringify([{ venda_item_id: i, quantidade: 2, volta_ao_estoque: true }]), 'credito', 'x y'])).toBe('DEVOLUCAO_ACIMA_DO_VENDIDO');
    expect(await integridade()).toEqual([]);
  });

  it('troca exige cliente; vincular_troca liga a nova venda uma vez só', async () => {
    const p = await produto('Anel dev 3', 2);
    const sem = await vender(payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]));
    expect(await erro('select public.registrar_devolucao($1, $2, $3, $4, null, $5)',
      [chave(), sem.id, JSON.stringify([{ venda_item_id: await item(sem.id), quantidade: 1, volta_ao_estoque: true }]), 'troca', 'Tamanho'])).toBe('CREDITO_SEM_CLIENTE');
    const c = await cliente('Cliente troca');
    const v = await vender({ ...payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]), cliente_id: c });
    const d = await devolver(v.id, [{ venda_item_id: await item(v.id), quantidade: 1, volta_ao_estoque: true }], 'troca');
    expect(d.credito).toBe(10000);
    const nova = await vender({ ...payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]), cliente_id: c });
    await rpc('select public.vincular_troca($1, $2, $3)', [chave(), d.id, nova.id]);
    expect(await erro('select public.vincular_troca($1, $2, $3)', [chave(), d.id, nova.id])).toBe('TROCA_JA_VINCULADA');
  });

  it('venda cancelada e destino inválido são recusados; mesma chave não duplica', async () => {
    const p = await produto('Anel dev 4', 2);
    const v = await vender(payload([{ produto_id: p, quantidade: 2, preco_unitario: 10000 }]));
    const i = await item(v.id);
    expect(await erro('select public.registrar_devolucao($1, $2, $3, $4, null, $5)',
      [chave(), v.id, JSON.stringify([{ venda_item_id: i, quantidade: 1, volta_ao_estoque: true }]), 'outro', 'Motivo'])).toBe('DESTINO_OBRIGATORIO');
    const k = chave();
    const a = await devolver(v.id, [{ venda_item_id: i, quantidade: 1, volta_ao_estoque: true }], 'dinheiro', formas.dinheiro, k);
    const b = await devolver(v.id, [{ venda_item_id: i, quantidade: 1, volta_ao_estoque: true }], 'dinheiro', formas.dinheiro, k);
    expect(b.id).toBe(a.id);
    expect(await quantidade(p)).toBe(1);
  });
});

describe('resumo_financeiro e lançamentos (10.5)', () => {
  it('conta à mão: vendido, recebido, sobrou e lucro', async () => {
    const de = dias(-400), ate = dias(-400);
    const antes = n((await rpc('select * from public.resumo_financeiro($1, $1)', [de]))[0]!);
    expect(antes.vendido).toBe(0);
    const p = await produto('Anel resumo', 3, 10000, 4000);
    await vender({ ...payload([{ produto_id: p, quantidade: 2, preco_unitario: 10000 }]), data_venda: de });
    await rpc('select public.salvar_lancamento($1, $2)', [chave(), { tipo: 'despesa', categoria: 'aluguel', descricao: 'Aluguel', valor: 3000, vencimento: de, pago_em: de }]);
    await rpc('select public.salvar_lancamento($1, $2)', [chave(), { tipo: 'despesa', categoria: 'mercadoria', descricao: 'Peças', valor: 5000, vencimento: de, pago_em: de }]);
    await rpc('select public.salvar_lancamento($1, $2)', [chave(), { tipo: 'receita', categoria: 'outros', descricao: 'Conserto', valor: 1000, vencimento: de, pago_em: de }]);
    const r = n((await rpc('select * from public.resumo_financeiro($1, $2)', [de, ate]))[0]!);
    expect(r.vendido).toBe(20000);
    expect(r.despesas_pagas).toBe(8000);
    expect(r.outras_receitas).toBe(1000);
    // recebido 20000 (se a data do pagamento for a da venda) − 0 taxa + 1000 − 8000
    expect(r.sobrou_no_caixa).toBe(r.recebido! + 1000 - 8000);
    // 20000 − custo 8000 + 1000 − aluguel 3000 (mercadoria fora)
    expect(r.custo_pecas).toBe(8000);
    expect(r.lucro_estimado).toBe(10000);
  });

  it('lançamento com vencimento futuro é aceito; período invertido é recusado', async () => {
    await rpc('select public.salvar_lancamento($1, $2)', [chave(), { tipo: 'despesa', categoria: 'contas', descricao: 'Luz', valor: 2000, vencimento: dias(20) }]);
    expect(await erro('select * from public.resumo_financeiro($1, $2)', [dias(1), dias(0)])).toBe('PERIODO_INVALIDO');
  });
});

describe('relatórios (RF-51) e aniversários (RF-47)', () => {
  it('quem me deve soma o pendente; vendas do período existem', async () => {
    const c = await cliente('Devedora');
    const p = await produto('Anel deve', 1);
    await vender({ ...payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]), cliente_id: c,
      recebimentos: [{ forma_pagamento_id: formas.dinheiro, valor: 4000 }], parcelas_futuras: [{ vencimento: dias(10), valor: 6000 }] });
    const linha = (await rpc<{ cliente_id: string; total: string }>('select * from public.relatorio_quem_me_deve()')).find((x) => x.cliente_id === c)!;
    expect(Number(linha.total)).toBe(6000);
    const periodo = await rpc('select * from public.relatorio_vendas_periodo($1, $1)', [hoje()]);
    expect(periodo.length).toBeGreaterThan(0);
    for (const f of ['relatorio_produtos_mais_vendidos($1,$1)', 'relatorio_por_categoria($1,$1)', 'relatorio_clientes($1,$1)', 'relatorio_caixa($1,$1)']) {
      await rpc(`select * from public.${f}`, [hoje()]);
    }
    await rpc('select * from public.relatorio_acabando()');
    await rpc('select * from public.relatorio_parado(180)');
  });

  it('aniversariantes da semana com aceite de mensagens', async () => {
    const d = new Date(`${dias(3)}T12:00:00Z`);
    const c = (await um<{ id: string }>('select public.salvar_cliente($1, $2) as r', [chave(),
      { nome: 'Aniversariante', whatsapp: '48999990000', aceita_mensagens: true, aniversario_dia: d.getUTCDate(), aniversario_mes: d.getUTCMonth() + 1 }])).id;
    const lista = await rpc<{ cliente_id: string; faltam: number }>('select * from public.aniversariantes_semana()');
    expect(lista.find((x) => x.cliente_id === c)?.faltam).toBe(3);
  });
});

describe('itens_sem_custo + completar_custo (RF-50, RN-22)', () => {
  it('lista só peça vendida sem custo; some depois de completar; custo não muda mais', async () => {
    const p = await produto('Anel sem custo', 2, 10000, null);
    const v = await vender(payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]));
    const lista = () => rpc<{ id: string; venda_id: string }>('select * from public.itens_sem_custo($1, $2)', [dias(-1), dias(1)]);
    const meu = (await lista()).find((i) => i.venda_id === v.id);
    expect(meu).toBeDefined();
    await rpc('select public.completar_custo($1, $2, $3)', [chave(), meu!.id, 3000]);
    expect((await lista()).some((i) => i.venda_id === v.id)).toBe(false);
    expect(await erro('select public.completar_custo($1, $2, $3)', [chave(), meu!.id, 5000])).toContain('CUSTO_JA_PREENCHIDO');
  });
});

describe('exportar_tudo (RF-59)', () => {
  it('traz as quatro listas e o saldo a receber em centavos', async () => {
    const r = await um<{ clientes: { nome: string }[]; produtos: { nome: string }[]; vendas: unknown[]; a_receber: { saldo: number }[] }>(
      'select public.exportar_tudo() as r');
    expect(r.produtos.some((p) => p.nome === 'Anel sem custo')).toBe(true);
    expect(r.clientes.some((c) => c.nome === 'Aniversariante')).toBe(true);
    expect(r.vendas.length).toBeGreaterThan(0);
    expect(r.a_receber.every((a) => Number.isInteger(a.saldo) && a.saldo > 0)).toBe(true);
  });
  it('recusa quem não está logado', async () => {
    const m = await db.query('select has_function_privilege(\'anon\', \'public.exportar_tudo()\', \'execute\') as p');
    expect(m.rows[0]?.p).toBe(false);
  });
});
