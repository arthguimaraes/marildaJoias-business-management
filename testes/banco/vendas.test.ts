import { beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

// Fase 2 · vendas, recebimentos, cancelar, corrigir, saldo anterior (CA-08 a CA-21, 22.3).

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

beforeAll(async () => {
  db = await bancoNovo();
  dona = (await criarPerfil(db, 'dona')).authUserId;
  aneis = (await db.query<{ id: string }>("select id from public.categorias where nome = 'Anéis'")).rows[0]!.id;
  for (const f of (await db.query<{ id: string; tipo: string }>('select id, tipo from public.formas_pagamento')).rows) formas[f.tipo] = f.id;
});

describe('registrar_venda (11.5)', () => {
  it('CA-08: venda à vista baixa o estoque, guarda o custo do dia e fica paga', async () => {
    const p = await produto('Anel CA-08', 3, 10000, 4000);
    const v = await vender(payload([{ produto_id: p, quantidade: 2, preco_unitario: 10000 }]));
    expect([v.total, v.pago, v.saldo]).toEqual([20000, 20000, 0]);
    expect(await quantidade(p)).toBe(1);
    const i = (await db.query('select descricao, custo_unitario from public.venda_itens where venda_id = $1', [v.id])).rows[0]!;
    expect([i.descricao, Number(i.custo_unitario)]).toEqual(['Anel CA-08', 4000]);
    // RN-06: mudar o custo depois não muda a venda
    await rpc('select public.salvar_produto($1, $2, $3)', [chave(), { nome: 'Anel CA-08', categoria_id: aneis, preco_venda: 10000, preco_custo: 9000 }, p]);
    const depois = (await db.query<{ c: string }>('select custo_unitario as c from public.venda_itens where venda_id = $1', [v.id])).rows[0]!;
    expect(Number(depois.c)).toBe(4000);
    expect(await integridade()).toEqual([]);
  });

  it('CA-09: a mesma chave não grava duas vezes', async () => {
    const p = await produto('Anel CA-09', 2);
    const k = chave();
    const dados = payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]);
    const a = await vender(dados, k);
    const b = await vender(dados, k);
    expect(b.id).toBe(a.id);
    expect(await quantidade(p)).toBe(1);
    expect(await erro('select public.registrar_venda($1, $2)', [k, { ...dados, observacoes: 'outra' }])).toBe('CHAVE_REUTILIZADA');
  });

  it('SEM_ESTOQUE lista os produtos; aceitar registra o ajuste "Confirmado na venda"', async () => {
    const p = await produto('Anel sem estoque', 1);
    const dados = payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }, { produto_id: p, quantidade: 1, preco_unitario: 10000 }]);
    const e = await rpc('select public.registrar_venda($1, $2)', [chave(), dados]).catch((x: unknown) => x as Error & { detail?: string });
    expect((e as Error).message).toBe('SEM_ESTOQUE');
    expect(JSON.parse((e as { detail: string }).detail)).toEqual([{ produto_id: p, nome: 'Anel sem estoque', disponivel: 1, pedido: 2 }]);
    expect(await quantidade(p)).toBe(1);
    const itens = (dados.itens as Item[]).map((i) => ({ ...i, aceitar_sem_estoque: true }));
    await vender({ ...dados, itens });
    expect(await quantidade(p)).toBe(0);
    const m = await db.query<{ tipo: string; quantidade: number; motivo: string }>(
      "select tipo, quantidade, motivo from public.movimentos_estoque where produto_id = $1 and tipo = 'ajuste'", [p]);
    expect(m.rows).toEqual([{ tipo: 'ajuste', quantidade: 1, motivo: 'Confirmado na venda' }]);
    expect(await integridade()).toEqual([]);
  });

  it('TOTAL_MUDOU traz o total novo; desconto percentual e rateio (10.3)', async () => {
    const a = await produto('Anel rateio A', 5);
    const b = await produto('Anel rateio B', 5);
    const itens = [{ produto_id: a, quantidade: 1, preco_unitario: 10000 }, { produto_id: b, quantidade: 2, preco_unitario: 3333 }];
    const base = { itens, desconto: { tipo: 'percentual', pontos_base: 1000 }, recebimentos: [] as unknown[] };
    const e = await rpc('select public.registrar_venda($1, $2)', [chave(), { ...base, total_esperado: 16666 }]).catch((x: unknown) => x as Error & { detail: string });
    expect((e as Error).message).toBe('TOTAL_MUDOU');
    // subtotal 16666, desconto arredondar(16666 × 1000 ÷ 10000) = 1667, total 14999
    expect(JSON.parse((e as { detail: string }).detail)).toEqual({ total: 14999 });
    const v = await vender({ ...base, total_esperado: 14999, recebimentos: [{ forma_pagamento_id: formas.pix, valor: 14999 }] });
    const partes = (await db.query<{ d: string }>('select desconto as d from public.venda_itens where venda_id = $1 order by preco_unitario desc', [v.id])).rows;
    // 10000/16666 × 1667 = 1000,24 → 1000; 6666/16666 × 1667 = 666,75 → 666; sobra 1 vai para o maior (A)
    expect(partes.map((r) => Number(r.d))).toEqual([1001, 666]);
  });

  it('valida: pagamento que não fecha, saldo sem cliente, data futura, item avulso sem nome', async () => {
    const p = await produto('Anel valida', 5);
    const it1 = [{ produto_id: p, quantidade: 1, preco_unitario: 10000 }];
    const s = 'select public.registrar_venda($1, $2)';
    expect(await erro(s, [chave(), payload(it1, { recebimentos: [{ forma_pagamento_id: formas.dinheiro, valor: 9000 }] })])).toBe('PAGAMENTO_NAO_FECHA');
    expect(await erro(s, [chave(), payload(it1, { recebimentos: [], parcelas_futuras: [{ vencimento: dias(30), valor: 10000 }] })])).toBe('CLIENTE_OBRIGATORIO');
    expect(await erro(s, [chave(), payload(it1, { data_venda: dias(1) })])).toBe('DATA_FUTURA');
    expect(await erro(s, [chave(), payload([{ quantidade: 1, preco_unitario: 500, descricao: ' ' }])])).toBe('DESCRICAO_OBRIGATORIA');
    expect(await erro(s, [chave(), payload([])])).toBe('ITENS_INVALIDOS');
    expect(await erro(s, [chave(), payload(it1, { desconto: { tipo: 'valor', valor: 10001 } })])).toBe('DESCONTO_INVALIDO');
    expect(await quantidade(p)).toBe(5);
  });

  it('CA-11: crediário com entrada e parcelas; peça avulsa não mexe no estoque', async () => {
    const c = await cliente('Maria Crediário');
    const v = await vender({
      cliente_id: c, total_esperado: 30000,
      itens: [{ descricao: 'Conserto de corrente', quantidade: 1, preco_unitario: 30000 }],
      recebimentos: [{ forma_pagamento_id: formas.pix, valor: 10000 }],
      parcelas_futuras: [{ vencimento: dias(30), valor: 10000 }, { vencimento: dias(60), valor: 10000 }],
    });
    expect([v.pago, v.saldo]).toEqual([10000, 20000]);
    const ps = (await db.query<{ numero: number; valor: string }>('select numero, valor from public.parcelas where venda_id = $1 order by numero', [v.id])).rows;
    expect(ps.map((r) => [r.numero, Number(r.valor)])).toEqual([[0, 10000], [1, 10000], [2, 10000]]);
    const ficha = await um<{ saldo: number; parcelas: unknown[] }>('select public.ficha_cliente($1) as r', [c]);
    expect(ficha.saldo).toBe(20000);
    expect(ficha.parcelas).toHaveLength(2);
  });

  it('venda com data passada e taxa da maquininha guardada', async () => {
    await db.query("update public.formas_pagamento set taxa_pontos_base = 350 where tipo = 'credito'");
    const p = await produto('Anel taxa', 2);
    const v = await vender(payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }],
      { data_venda: dias(-3), recebimentos: [{ forma_pagamento_id: formas.credito, valor: 10000, parcelas_cartao: 3 }] }));
    const r = (await db.query('select data::text as data, taxa, parcelas_cartao from public.recebimentos where venda_id = $1', [v.id])).rows[0]!;
    expect([r.data, Number(r.taxa), r.parcelas_cartao]).toEqual([dias(-3), 350, 3]);
  });
});

describe('recebimentos (RF-32, RN-10, RN-11)', () => {
  it('CA-12: pagamento de várias vendas quita a mais antiga primeiro, num grupo só', async () => {
    const c = await cliente('Joana Duas Vendas');
    const a = await vender({ cliente_id: c, total_esperado: 5000, itens: [{ descricao: 'Brinco', quantidade: 1, preco_unitario: 5000 }],
      recebimentos: [], parcelas_futuras: [{ vencimento: dias(5), valor: 5000 }] });
    const b = await vender({ cliente_id: c, total_esperado: 8000, itens: [{ descricao: 'Pulseira', quantidade: 1, preco_unitario: 8000 }],
      recebimentos: [], parcelas_futuras: [{ vencimento: dias(10), valor: 8000 }] });
    const r = await um<{ distribuicao: { venda_id: string; valor: number }[]; saldo_restante: number }>(
      'select public.registrar_recebimento($1, $2, null, 7000, $3) as r', [chave(), c, formas.dinheiro]);
    expect(r.distribuicao.map((d) => [d.venda_id, d.valor])).toEqual([[a.id, 5000], [b.id, 2000]]);
    expect(r.saldo_restante).toBe(6000);
    const grupos = (await db.query<{ n: string }>('select count(distinct grupo_id) as n from public.recebimentos where venda_id in ($1, $2)', [a.id, b.id])).rows[0]!;
    expect(Number(grupos.n)).toBe(1);
    expect(await erro('select public.registrar_recebimento($1, $2, null, 6001, $3)', [chave(), c, formas.dinheiro])).toBe('VALOR_ACIMA_DO_SALDO');
    expect(await erro('select public.registrar_recebimento($1, $2, null, 100, $3, $4)', [chave(), c, formas.dinheiro, dias(1)])).toBe('DATA_FUTURA');
  });

  it('CA-13: anular um pagamento desfaz o grupo inteiro, com motivo e auditoria', async () => {
    const c = await cliente('Ana Anula');
    const a = await vender({ cliente_id: c, total_esperado: 3000, itens: [{ descricao: 'Anel A', quantidade: 1, preco_unitario: 3000 }],
      recebimentos: [], parcelas_futuras: [{ vencimento: dias(5), valor: 3000 }] });
    const b = await vender({ cliente_id: c, total_esperado: 3000, itens: [{ descricao: 'Anel B', quantidade: 1, preco_unitario: 3000 }],
      recebimentos: [], parcelas_futuras: [{ vencimento: dias(6), valor: 3000 }] });
    await rpc('select public.registrar_recebimento($1, $2, null, 6000, $3)', [chave(), c, formas.pix]);
    expect((await resumo(a.id)).saldo + (await resumo(b.id)).saldo).toBe(0);
    const rec = (await db.query<{ id: string }>('select id from public.recebimentos where venda_id = $1', [a.id])).rows[0]!.id;
    expect(await erro('select public.anular_recebimento($1, $2, $3)', [chave(), rec, ' '])).toBe('MOTIVO_OBRIGATORIO');
    await rpc('select public.anular_recebimento($1, $2, $3)', [chave(), rec, 'Pix não caiu']);
    expect([(await resumo(a.id)).saldo, (await resumo(b.id)).saldo]).toEqual([3000, 3000]);
    const aud = await db.query("select 1 from public.auditoria where acao = 'recebimento.anulado'");
    expect(aud.rows.length).toBe(2);
    expect(await erro('select public.anular_recebimento($1, $2, $3)', [chave(), rec, 'de novo'])).toBe('JA_ANULADO');
    expect(await integridade()).toEqual([]);
  });

  it('pagar com crédito da cliente gasta o crédito; anular devolve', async () => {
    const c = await cliente('Bia Crédito');
    const p = await produto('Anel crédito', 2);
    const v1 = await vender({ ...payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]), cliente_id: c });
    await rpc('select public.cancelar_venda($1, $2, $3, $4)', [chave(), v1.id, 'Desistiu', { tipo: 'credito' }]);
    expect(await credito(c)).toBe(10000);
    const v2 = await vender({ cliente_id: c, total_esperado: 12000, itens: [{ descricao: 'Colar', quantidade: 1, preco_unitario: 12000 }],
      recebimentos: [{ forma_pagamento_id: formas.credito_cliente, valor: 10000 }], parcelas_futuras: [{ vencimento: dias(30), valor: 2000 }] });
    expect(await credito(c)).toBe(0);
    expect(await erro('select public.registrar_recebimento($1, $2, null, 1000, $3)', [chave(), c, formas.credito_cliente])).toBe('CREDITO_INSUFICIENTE');
    const rec = (await db.query<{ id: string }>('select id from public.recebimentos where venda_id = $1', [v2.id])).rows[0]!.id;
    await rpc('select public.anular_recebimento($1, $2, $3)', [chave(), rec, 'Engano']);
    expect(await credito(c)).toBe(10000);
    // Crédito não entra no "recebido" do mês (10.5)
    expect(await integridade()).toEqual([]);
  });
});

describe('cancelar, desfazer e corrigir (RN-04, RN-13 a RN-16)', () => {
  it('CA-14: cancelar devolve o estoque uma vez e devolve o dinheiro pela forma escolhida', async () => {
    const p = await produto('Anel cancela', 3);
    const v = await vender(payload([{ produto_id: p, quantidade: 2, preco_unitario: 10000 }]));
    expect(await quantidade(p)).toBe(1);
    expect(await erro('select public.cancelar_venda($1, $2, $3, $4)', [chave(), v.id, 'x', null])).toBe('DESTINO_OBRIGATORIO');
    const r = await um<{ devolvido: number }>('select public.cancelar_venda($1, $2, $3, $4) as r',
      [chave(), v.id, 'Cliente desistiu', { tipo: 'devolver', forma_pagamento_id: formas.dinheiro }]);
    expect(r.devolvido).toBe(20000);
    expect(await quantidade(p)).toBe(3);
    expect(await resumo(v.id)).toMatchObject({ status: 'cancelada', pago: 0, saldo: 0 });
    expect(await erro('select public.cancelar_venda($1, $2, $3, $4)', [chave(), v.id, 'de novo', { tipo: 'credito' }])).toBe('VENDA_JA_CANCELADA');
    expect((await db.query("select 1 from public.auditoria where acao = 'venda.cancelada' and entidade_id = $1", [v.id])).rows).toHaveLength(1);
    expect(await integridade()).toEqual([]);
  });

  it('crédito exige cliente; venda sem nada pago cancela sem destino', async () => {
    const p = await produto('Anel sem cliente', 2);
    const v = await vender(payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]));
    expect(await erro('select public.cancelar_venda($1, $2, $3, $4)', [chave(), v.id, 'x', { tipo: 'credito' }])).toBe('CREDITO_SEM_CLIENTE');
    const c = await cliente('Carla Fiado');
    const f = await vender({ cliente_id: c, total_esperado: 10000, itens: [{ produto_id: p, quantidade: 1, preco_unitario: 10000 }],
      recebimentos: [], parcelas_futuras: [{ vencimento: dias(30), valor: 10000 }] });
    await rpc('select public.cancelar_venda($1, $2, $3, null)', [chave(), f.id, 'Não levou']);
    expect(await resumo(f.id)).toMatchObject({ status: 'cancelada', saldo: 0 });
  });

  it('desfazer só na primeira hora e como se não tivesse acontecido', async () => {
    const p = await produto('Anel desfaz', 2);
    const v = await vender(payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]));
    await rpc('select public.desfazer_venda($1, $2)', [chave(), v.id]);
    expect(await quantidade(p)).toBe(2);
    const r = (await db.query<{ n: string }>("select count(*) as n from public.recebimentos where venda_id = $1 and natureza = 'reembolso'", [v.id])).rows[0]!;
    expect(Number(r.n)).toBe(0);
    const velha = await vender(payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]));
    await db.query("update public.vendas set criado_em = now() - interval '61 minutes' where id = $1", [velha.id]);
    expect(await erro('select public.desfazer_venda($1, $2)', [chave(), velha.id])).toBe('PRAZO_DESFAZER_PASSOU');
  });

  it('CA-15: corrigir troca a venda, mantém a data e a data dos pagamentos', async () => {
    const c = await cliente('Dora Corrige');
    const a = await produto('Anel errado', 2);
    const b = await produto('Anel certo', 2);
    const v = await vender({ ...payload([{ produto_id: a, quantidade: 1, preco_unitario: 10000 }],
      { data_venda: dias(-5), recebimentos: [{ forma_pagamento_id: formas.pix, valor: 4000 }], parcelas_futuras: [{ vencimento: dias(20), valor: 6000 }] }), cliente_id: c });
    const nova = await um<Venda>('select public.corrigir_venda($1, $2, $3) as r', [chave(), v.id, {
      cliente_id: c, total_esperado: 12000, itens: [{ produto_id: b, quantidade: 1, preco_unitario: 12000 }],
      recebimentos: [{ forma_pagamento_id: formas.pix, valor: 4000, data: dias(-5) }], parcelas_futuras: [{ vencimento: dias(20), valor: 8000 }],
    }]);
    expect([await quantidade(a), await quantidade(b)]).toEqual([2, 1]);
    expect(await resumo(v.id)).toMatchObject({ status: 'cancelada', pago: 0 });
    const n = (await db.query('select data_venda::text as d, substitui_venda_id as s from public.vendas where id = $1', [nova.id])).rows[0]!;
    expect([n.d, n.s]).toEqual([dias(-5), v.id]);
    const rec = (await db.query<{ d: string }>('select data::text as d from public.recebimentos where venda_id = $1', [nova.id])).rows[0]!;
    expect(rec.d).toBe(dias(-5));
    const det = await um<{ corrigida_por: { id: string } }>('select public.detalhe_venda($1) as r', [v.id]);
    expect(det.corrigida_por.id).toBe(nova.id);
    expect(await integridade()).toEqual([]);
  });

  it('corrigir para a mesma peça com estoque zero funciona (o estoque volta antes)', async () => {
    const p = await produto('Anel último', 1);
    const v = await vender(payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]));
    expect(await quantidade(p)).toBe(0);
    await rpc('select public.corrigir_venda($1, $2, $3)', [chave(), v.id, payload([{ produto_id: p, quantidade: 1, preco_unitario: 9000 }])]);
    expect(await quantidade(p)).toBe(0);
  });
});

describe('vencimentos e saldo anterior (RF-35, RF-36)', () => {
  it('alterar vencimentos preserva o que foi pago e exige a mesma soma', async () => {
    const c = await cliente('Eva Vencimentos');
    const v = await vender({ cliente_id: c, total_esperado: 9000, itens: [{ descricao: 'Óculos', quantidade: 1, preco_unitario: 9000 }],
      recebimentos: [], parcelas_futuras: [{ vencimento: dias(10), valor: 3000 }, { vencimento: dias(40), valor: 3000 }, { vencimento: dias(70), valor: 3000 }] });
    await rpc('select public.registrar_recebimento($1, null, $2, 4000, $3)', [chave(), v.id, formas.dinheiro]);
    const s = 'select public.alterar_vencimentos($1, $2, $3)';
    expect(await erro(s, [chave(), v.id, JSON.stringify([{ vencimento: dias(50), valor: 4000 }])])).toBe('SOMA_DIFERENTE');
    // Antes da última parcela que já recebeu algo, não (a quitação mudaria de parcela).
    expect(await erro(s, [chave(), v.id, JSON.stringify([{ vencimento: dias(15), valor: 5000 }])])).toBe('VENCIMENTO_INVALIDO');
    await rpc(s, [chave(), v.id, JSON.stringify([{ vencimento: dias(45), valor: 2500 }, { vencimento: dias(75), valor: 2500 }])]);
    const ps = (await db.query<{ valor: string; pendente: string }>('select valor, pendente from public.parcelas_situacao where venda_id = $1 order by vencimento, numero', [v.id])).rows;
    expect(ps.map((r) => [Number(r.valor), Number(r.pendente)])).toEqual([[3000, 0], [1000, 0], [2500, 2500], [2500, 2500]]);
    expect((await resumo(v.id)).saldo).toBe(5000);
    expect(await integridade()).toEqual([]);
  });

  it('saldo anterior entra no A receber e não conta como venda', async () => {
    const c = await cliente('Fátima Agenda');
    const r = await um<{ id: string }>('select public.registrar_saldo_anterior($1, $2, 15000, $3, $4) as r',
      [chave(), c, dias(-100), JSON.stringify([{ vencimento: dias(-10), valor: 15000 }])]);
    const lista = await rpc<{ venda_id: string }>('select venda_id from public.a_receber()');
    expect(lista.map((x) => x.venda_id)).toContain(r.id);
    const vendas = await rpc<{ id: string }>("select id from public.listar_vendas('{}', null, null, 100)");
    expect(vendas.map((x) => x.id)).not.toContain(r.id);
    const ficha = await um<{ atrasado: number }>('select public.ficha_cliente($1) as r', [c]);
    expect(ficha.atrasado).toBe(15000);
  });
});

describe('leituras', () => {
  it('painel inicial e lista com busca e cursor', async () => {
    const painel = await um<Record<string, { valor: number }>>('select public.painel_inicial() as r');
    expect(painel.vendido_hoje!.valor).toBeGreaterThan(0);
    const busca = await rpc<{ cliente: string }>("select cliente from public.listar_vendas('{\"texto\": \"dora\"}')");
    expect(busca.every((x) => x.cliente === 'Dora Corrige')).toBe(true);
    const pag1 = await rpc<{ data_venda: string; numero: number }>("select data_venda::text, numero from public.listar_vendas('{}', null, null, 3)");
    const ult = pag1[2]!;
    const pag2 = await rpc<{ numero: number }>("select numero from public.listar_vendas('{}', $1, $2, 3)", [ult.data_venda, ult.numero]);
    expect(pag2.some((x) => pag1.some((y) => y.numero === x.numero))).toBe(false);
  });

  it('formas de pagamento e configurações auditadas e validadas', async () => {
    const r = await um<{ id: string }>('select public.salvar_forma_pagamento($1, $2) as r', [chave(), { nome: 'Vale', tipo: 'outra', taxa_pontos_base: 0 }]);
    expect(await erro('select public.salvar_forma_pagamento($1, $2)', [chave(), { nome: 'vale', tipo: 'outra' }])).toBe('FORMA_REPETIDA');
    await rpc('select public.salvar_forma_pagamento($1, $2, $3)', [chave(), { nome: 'Vale', taxa_pontos_base: 100, ativa: false }, r.id]);
    expect((await db.query("select 1 from public.auditoria where acao = 'forma_pagamento.salva'")).rows).toHaveLength(2);
    // O crédito da cliente não se desliga
    await rpc('select public.salvar_forma_pagamento($1, $2, $3)', [chave(), { nome: 'Crédito', ativa: false, taxa_pontos_base: 200 }, formas.credito_cliente]);
    const cc = (await db.query<{ ativa: boolean; t: number }>('select ativa, taxa_pontos_base as t from public.formas_pagamento where id = $1', [formas.credito_cliente])).rows[0]!;
    expect([cc.ativa, cc.t]).toEqual([true, 0]);
    expect(await erro('select public.salvar_configuracoes($1, $2)', [chave(), { nome_negocio: 'Loja', desconto_alerta_percentual: 0, mensagem_cobranca: 'a', mensagem_comprovante: 'b' }])).toBe('ALERTA_INVALIDO');
  });

  it('sem perfil, nada', async () => {
    const e = await comoNavegador(db, crypto.randomUUID(), () => db.query('select public.painel_inicial()')).catch((x: unknown) => (x as Error).message);
    expect(e).toBe('SEM_ACESSO');
  });
});

describe('propriedade: 1.000 operações ao acaso mantêm tudo conferido (22.3)', () => {
  it('integridade zero depois de cada operação', async () => {
    const semente = Number(process.env.SEMENTE ?? Date.now() % 100000);
    let s = semente;
    const acaso = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    const escolher = <T>(xs: T[]): T => xs[Math.floor(acaso() * xs.length)]!;
    const prods = await Promise.all([1, 2, 3, 4].map((n) => produto(`Prop ${n}`, 30, 1000 + n * 137)));
    const clientes = await Promise.all([1, 2, 3].map((n) => cliente(`Prop Cliente ${n}`)));
    const vendas: string[] = [];
    const recebs: string[] = [];
    const operacoes = 1000;
    for (let n = 0; n < operacoes; n++) {
      const op = acaso();
      try {
        if (op < 0.45 || vendas.length === 0) {
          const itens = Array.from({ length: 1 + Math.floor(acaso() * 3) }, () => ({
            produto_id: escolher(prods), quantidade: 1 + Math.floor(acaso() * 2), preco_unitario: 500 + Math.floor(acaso() * 5000),
            aceitar_sem_estoque: acaso() < 0.5,
          }));
          const sub = itens.reduce((t, i) => t + i.quantidade * i.preco_unitario, 0);
          const desc = acaso() < 0.3 ? Math.floor(acaso() * sub * 0.2) : 0;
          const total = sub - desc;
          const c = acaso() < 0.8 ? escolher(clientes) : null;
          const entrada = c ? Math.floor(acaso() * total) : total;
          const futuras = total - entrada > 0 ? [{ vencimento: dias(Math.floor(acaso() * 60) - 20 < 0 ? 0 : 30), valor: total - entrada }] : [];
          const v = await vender({ cliente_id: c, itens, total_esperado: total, desconto: desc ? { tipo: 'valor', valor: desc } : null,
            recebimentos: entrada > 0 ? [{ forma_pagamento_id: escolher([formas.dinheiro!, formas.pix!, formas.credito!]), valor: entrada }] : [],
            parcelas_futuras: futuras });
          vendas.push(v.id);
        } else if (op < 0.7) {
          const c = escolher(clientes);
          const r = await um<{ grupo_id: string }>('select public.registrar_recebimento($1, $2, null, $3, $4) as r',
            [chave(), c, 1 + Math.floor(acaso() * 4000), formas.dinheiro]);
          recebs.push(r.grupo_id);
        } else if (op < 0.8) {
          const v = escolher(vendas);
          await rpc('select public.cancelar_venda($1, $2, $3, $4)', [chave(), v, 'acaso',
            acaso() < 0.5 ? { tipo: 'credito' } : { tipo: 'devolver', forma_pagamento_id: formas.dinheiro }]);
        } else if (op < 0.9 && recebs.length) {
          const g = escolher(recebs);
          const id = (await db.query<{ id: string }>('select id from public.recebimentos where grupo_id = $1 limit 1', [g])).rows[0]!.id;
          await rpc('select public.anular_recebimento($1, $2, $3)', [chave(), id, 'acaso']);
        } else {
          const v = escolher(vendas);
          const ficha = (await db.query<{ cliente_id: string | null }>('select cliente_id from public.vendas where id = $1', [v])).rows[0]!;
          await rpc('select public.corrigir_venda($1, $2, $3)', [chave(), v, payload([{ produto_id: escolher(prods), quantidade: 1, preco_unitario: 2000, aceitar_sem_estoque: true }],
            { cliente_id: ficha.cliente_id })]);
        }
      } catch (e) {
        const m = (e as Error).message;
        // Recusas esperadas das regras; qualquer outra coisa é defeito.
        if (!/^(SEM_ESTOQUE|VALOR_ACIMA_DO_SALDO|VENDA_JA_CANCELADA|JA_ANULADO|VENDA_CANCELADA|CREDITO_SEM_CLIENTE|VALOR_INVALIDO|CLIENTE_OBRIGATORIO)$/.test(m)) {
          throw new Error(`Semente ${semente}, operação ${n}: ${m}`, { cause: e });
        }
      }
      expect(await integridade(), `semente ${semente}, operação ${n}`).toEqual([]);
    }
  }, 600_000);
});

describe.runIf(process.env.TESTE_PG_URL)('CA-10: concorrência no PostgreSQL real', () => {
  it('duas vendas da última peça ao mesmo tempo: só uma passa', async () => {
    const p = await produto('Anel disputado', 1);
    const nome = (await db.query<{ d: string }>('select current_database() as d')).rows[0]!.d;
    const url = new URL(process.env.TESTE_PG_URL!);
    url.pathname = `/${nome}`;
    const conexoes = [new pg.Client({ connectionString: url.toString() }), new pg.Client({ connectionString: url.toString() })];
    await Promise.all(conexoes.map((c) => c.connect()));
    const dados = payload([{ produto_id: p, quantidade: 1, preco_unitario: 10000 }]);
    const tentar = async (c: pg.Client) => {
      await c.query('set role authenticated');
      await c.query("select set_config('request.jwt.claim.sub', $1, false)", [dona]);
      return c.query('select public.registrar_venda($1, $2)', [chave(), dados]).then(() => 'ok', (e: unknown) => (e as Error).message);
    };
    const r = await Promise.all(conexoes.map(tentar));
    await Promise.all(conexoes.map((c) => c.end()));
    expect(r.sort()).toEqual(['SEM_ESTOQUE', 'ok']);
    expect(await quantidade(p)).toBe(0);
    expect(await integridade()).toEqual([]);
  });
});
