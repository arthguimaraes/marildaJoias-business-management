import { beforeAll, describe, expect, it } from 'vitest';
import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

// Fase 2 · critério de conclusão: verificar_integridade() vazia após 1.000 operações aleatórias.

let db: Banco;
let dona: string;
let aneis: string;
const formas: Record<string, string> = {};
const chave = () => crypto.randomUUID();

// Gerador com semente fixa: a mesma sequência a cada execução, para reproduzir uma falha.
const recusas: Record<string, number> = {};
let semente = 20261217;
function aleatorio(n: number): number {
  semente = (semente * 1103515245 + 12345) % 2147483648;
  return semente % n;
}
function dias(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
async function chamar<T>(sql: string, params: unknown[]): Promise<T | null> {
  try {
    return await comoNavegador(db, dona, async () => (await db.query<{ r: T }>(sql, params)).rows[0]?.r ?? null);
  } catch (e) {
    const codigo = (e as Error).message;
    // Recusas de regra de negócio são esperadas; qualquer outra coisa é erro de verdade.
    if (/^[A-Z_]+$/.test(codigo)) { recusas[codigo] = (recusas[codigo] ?? 0) + 1; return null; }
    throw e;
  }
}

beforeAll(async () => {
  db = await bancoNovo();
  dona = (await criarPerfil(db, 'dona')).authUserId;
  aneis = (await db.query<{ id: string }>("select id from public.categorias where nome = 'Anéis'")).rows[0]!.id;
  for (const f of (await db.query<{ id: string; tipo: string }>('select id, tipo from public.formas_pagamento')).rows) formas[f.tipo] = f.id;
});

describe('operações aleatórias', () => {
  it('1.000 operações deixam a integridade vazia', async () => {
    const produtos: string[] = [];
    const clientes: string[] = [];
    const vendas: string[] = [];
    const recebimentos: string[] = [];
    for (let i = 0; i < 8; i++) {
      const p = await chamar<{ id: string }>('select public.salvar_produto($1, $2, null, $3) as r',
        [chave(), { nome: `Peça ${i}`, categoria_id: aneis, preco_venda: 5000 + i * 1000, preco_custo: 2000 }, 150]);
      produtos.push(p!.id);
      const c = await chamar<{ id: string }>('select public.salvar_cliente($1, $2) as r', [chave(), { nome: `Cliente ${i}` }]);
      clientes.push(c!.id);
    }
    let feitas = 0;
    for (let op = 0; op < 1000; op++) {
      const tipo = aleatorio(10);
      const cliente = clientes[aleatorio(clientes.length)]!;
      let r: unknown = null;
      if (tipo < 4) {
        const qtd = 1 + aleatorio(3);
        const preco = 1000 * (1 + aleatorio(20));
        const total = qtd * preco;
        const entrada = aleatorio(2) ? total : Math.floor(total / 2);
        const venda: Record<string, unknown> = {
          cliente_id: cliente, total_esperado: total,
          itens: [{ produto_id: produtos[aleatorio(produtos.length)], quantidade: qtd, preco_unitario: preco, aceitar_sem_estoque: aleatorio(2) === 1 }],
          recebimentos: entrada ? [{ forma_pagamento_id: formas.dinheiro, valor: entrada }] : [],
        };
        if (entrada < total) venda.parcelas_futuras = [{ vencimento: dias(30), valor: total - entrada }];
        const v = await chamar<{ id: string }>('select public.registrar_venda($1, $2) as r', [chave(), venda]);
        if (v) vendas.push(v.id);
        r = v;
      } else if (tipo < 6) {
        const x = await chamar<{ id?: string; recebimentos?: { id: string }[] }>(
          'select public.registrar_recebimento($1, $2, null, $3, $4) as r', [chave(), cliente, 500 * (1 + aleatorio(10)), formas.pix]);
        if (x?.id) recebimentos.push(x.id);
        r = x;
      } else if (tipo === 6 && vendas.length) {
        r = await chamar('select public.cancelar_venda($1, $2, $3, $4) as r',
          [chave(), vendas[aleatorio(vendas.length)], 'Teste aleatório', { tipo: aleatorio(2) ? 'credito' : 'devolver', forma_pagamento_id: formas.dinheiro }]);
      } else if (tipo === 7 && recebimentos.length) {
        r = await chamar('select public.anular_recebimento($1, $2, $3) as r', [chave(), recebimentos[aleatorio(recebimentos.length)], 'Teste aleatório']);
      } else if (tipo === 8) {
        r = await chamar('select public.ajustar_estoque($1, $2, $3, $4, $5, null, $6) as r',
          [chave(), produtos[aleatorio(produtos.length)], 'entrada', 1 + aleatorio(5), null, 'Reposição']);
      } else if (vendas.length) {
        // Repete a mesma chave: a segunda chamada não pode gravar de novo.
        const k = chave();
        const venda = { total_esperado: 1000, itens: [{ descricao: 'Avulsa', quantidade: 1, preco_unitario: 1000 }],
          recebimentos: [{ forma_pagamento_id: formas.dinheiro, valor: 1000 }] };
        const a = await chamar<{ id: string }>('select public.registrar_venda($1, $2) as r', [k, venda]);
        const b = await chamar<{ id: string }>('select public.registrar_venda($1, $2) as r', [k, venda]);
        expect(b?.id).toBe(a?.id);
        r = a;
      }
      if (r) feitas++;
    }
    expect(feitas).toBeGreaterThan(350);
    expect((await db.query('select * from public.verificar_integridade()')).rows).toEqual([]);
  }, 300_000);
});
