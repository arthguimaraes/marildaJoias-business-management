import { beforeAll, describe, expect, it } from 'vitest';
import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

let db: Banco;
let dona: string;
let joias: string;
let aneis: string;

const chave = () => crypto.randomUUID();

/** Chama uma função como a dona, pelo navegador. */
async function rpc<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return comoNavegador(db, dona, async () => (await db.query<T>(sql, params)).rows);
}
async function erro(sql: string, params: unknown[] = []): Promise<string> {
  try {
    await rpc(sql, params);
  } catch (e) {
    return (e as Error).message;
  }
  return 'sem erro';
}
async function novoProduto(dados: Record<string, unknown>, quantidade = 1): Promise<string> {
  const [r] = await rpc<{ r: { id: string } }>('select public.salvar_produto($1, $2, null, $3) as r',
    [chave(), { categoria_id: aneis, preco_venda: 8990, ...dados }, quantidade]);
  return r!.r.id;
}
async function quantidade(id: string): Promise<number> {
  return (await db.query<{ q: number }>('select quantidade as q from public.produtos where id = $1', [id])).rows[0]!.q;
}
async function integridade(): Promise<unknown[]> {
  return (await db.query('select * from public.verificar_integridade()')).rows;
}

beforeAll(async () => {
  db = await bancoNovo();
  dona = (await criarPerfil(db, 'dona')).authUserId;
  const c = await db.query<{ id: string; nome: string }>("select id, nome from public.categorias where nome in ('Joias', 'Anéis')");
  joias = c.rows.find((r) => r.nome === 'Joias')!.id;
  aneis = c.rows.find((r) => r.nome === 'Anéis')!.id;
});

describe('salvar_produto (CA-03, RN-01, RN-25)', () => {
  it('cria com movimento estoque_inicial e aparece na busca', async () => {
    const id = await novoProduto({ nome: 'Anel Solitário', tamanho: '16', preco_custo: 3000 }, 3);
    expect(await quantidade(id)).toBe(3);
    const m = await db.query('select tipo, quantidade, custo_unitario from public.movimentos_estoque where produto_id = $1', [id]);
    expect(m.rows.map((r) => [r.tipo, r.quantidade, Number(r.custo_unitario)])).toEqual([['estoque_inicial', 3, 3000]]);
    const busca = await rpc<{ id: string }>("select id from public.buscar_produtos('solit 16')");
    expect(busca.map((r) => r.id)).toContain(id);
  });

  it('quantidade zero não gera movimento', async () => {
    const id = await novoProduto({ nome: 'Anel sem estoque' }, 0);
    const m = await db.query('select 1 from public.movimentos_estoque where produto_id = $1', [id]);
    expect(m.rows).toEqual([]);
  });

  it('a mesma chave devolve o mesmo resultado sem gravar de novo; entrada diferente é recusada', async () => {
    const k = chave();
    const dados = { nome: 'Anel repetido', categoria_id: aneis, preco_venda: 1000 };
    const [a] = await rpc<{ r: { id: string } }>('select public.salvar_produto($1, $2, null, 2) as r', [k, dados]);
    const [b] = await rpc<{ r: { id: string } }>('select public.salvar_produto($1, $2, null, 2) as r', [k, dados]);
    expect(b!.r.id).toBe(a!.r.id);
    expect(await quantidade(a!.r.id)).toBe(2);
    expect(await erro('select public.salvar_produto($1, $2, null, 3)', [k, dados])).toBe('CHAVE_REUTILIZADA');
  });

  it('valida no servidor', async () => {
    const base = { nome: 'Anel', categoria_id: aneis, preco_venda: 100 };
    const s = 'select public.salvar_produto($1, $2, null, $3)';
    expect(await erro(s, [chave(), { ...base, nome: ' ' }, 1])).toBe('NOME_INVALIDO');
    expect(await erro(s, [chave(), { ...base, preco_venda: 0 }, 1])).toBe('PRECO_INVALIDO');
    expect(await erro(s, [chave(), { ...base, preco_custo: -1 }, 1])).toBe('CUSTO_INVALIDO');
    expect(await erro(s, [chave(), { ...base, estoque_minimo: 0 }, 1])).toBe('MINIMO_INVALIDO');
    expect(await erro(s, [chave(), { ...base, categoria_id: crypto.randomUUID() }, 1])).toBe('CATEGORIA_INVALIDA');
    expect(await erro(s, [chave(), base, -1])).toBe('QUANTIDADE_INVALIDA');
  });

  it('código é único sem diferenciar maiúsculas e acento', async () => {
    await novoProduto({ nome: 'Brinco A', codigo: 'BR-Ção' });
    expect(await erro('select public.salvar_produto($1, $2, null, 1)',
      [chave(), { nome: 'Brinco B', categoria_id: aneis, preco_venda: 10, codigo: 'br-cao' }])).toBe('CODIGO_REPETIDO');
  });

  it('editar não muda a quantidade e audita mudança de preço (RN-28)', async () => {
    const id = await novoProduto({ nome: 'Anel para editar', preco_custo: 100 }, 4);
    await rpc('select public.salvar_produto($1, $2, $3)', [chave(), { nome: 'Anel editado', categoria_id: aneis, preco_venda: 9990, preco_custo: 100, quantidade: 99 }, id]);
    expect(await quantidade(id)).toBe(4);
    const a = await db.query<{ antes: { preco_venda: unknown }; depois: { preco_venda: unknown } }>(
      "select antes, depois from public.auditoria where acao = 'produto.preco_alterado' and entidade_id = $1", [id]);
    expect(a.rows).toHaveLength(1);
    expect(Number(a.rows[0]!.antes.preco_venda)).toBe(8990);
    expect(Number(a.rows[0]!.depois.preco_venda)).toBe(9990);
  });
});

describe('ajustar_estoque (RF-13, CA-06, RN-27)', () => {
  it('chegou mais, perda e contagem geram movimentos e conferem com a soma', async () => {
    const id = await novoProduto({ nome: 'Anel de ajuste' }, 3);
    const aj = 'select public.ajustar_estoque($1, $2, $3, $4, $5, $6, $7) as r';
    const [e] = await rpc<{ r: { de: number; para: number } }>(aj, [chave(), id, 'entrada', 2, 3, 500, null]);
    expect(e!.r).toEqual({ de: 3, para: 5 });
    await rpc(aj, [chave(), id, 'perda', 1, 5, null, 'Quebrou']);
    const [c] = await rpc<{ r: { de: number; para: number } }>(aj, [chave(), id, 'contagem', 7, 4, null, null]);
    expect(c!.r).toEqual({ de: 4, para: 7 });
    expect(await quantidade(id)).toBe(7);
    const tipos = await db.query<{ tipo: string; quantidade: number }>(
      'select tipo, quantidade from public.movimentos_estoque where produto_id = $1 order by criado_em, id', [id]);
    expect(tipos.rows.map((r) => [r.tipo, r.quantidade])).toEqual([['estoque_inicial', 3], ['entrada', 2], ['perda', -1], ['ajuste', 3]]);
    expect(await integridade()).toEqual([]);
  });

  it('estoque mudou desde que a tela abriu: recusa (CA-06)', async () => {
    const id = await novoProduto({ nome: 'Anel concorrido' }, 3);
    await rpc('select public.ajustar_estoque($1, $2, $3, $4, $5, null, $6)', [chave(), id, 'perda', 1, 3, 'Vendida fora']);
    expect(await erro('select public.ajustar_estoque($1, $2, $3, $4, $5)', [chave(), id, 'contagem', 5, 3])).toBe('ESTOQUE_MUDOU');
  });

  it('não deixa negativo, exige motivo na perda e recusa contagem igual', async () => {
    const id = await novoProduto({ nome: 'Anel limite' }, 2);
    const aj = 'select public.ajustar_estoque($1, $2, $3, $4, $5, null, $6)';
    expect(await erro(aj, [chave(), id, 'perda', 3, 2, 'x'])).toBe('ESTOQUE_INSUFICIENTE');
    expect(await erro(aj, [chave(), id, 'perda', 1, 2, ' '])).toBe('MOTIVO_OBRIGATORIO');
    expect(await erro(aj, [chave(), id, 'contagem', 2, 2, null])).toBe('NADA_MUDOU');
    expect(await erro(aj, [chave(), id, 'outro', 1, 2, null])).toBe('TIPO_INVALIDO');
    expect(await erro(aj, [chave(), id, 'entrada', 0, 2, null])).toBe('QUANTIDADE_INVALIDA');
  });

  it('diferença de 10 ou mais exige confirmação e fica na auditoria', async () => {
    const id = await novoProduto({ nome: 'Anel em lote' }, 1);
    expect(await erro('select public.ajustar_estoque($1, $2, $3, $4, $5)', [chave(), id, 'entrada', 10, 1])).toBe('CONFIRMACAO_NECESSARIA');
    await rpc('select public.ajustar_estoque($1, $2, $3, $4, $5, null, null, true)', [chave(), id, 'entrada', 10, 1]);
    expect(await quantidade(id)).toBe(11);
    const a = await db.query("select 1 from public.auditoria where acao = 'estoque.ajustado' and entidade_id = $1", [id]);
    expect(a.rows).toHaveLength(1);
  });
});

describe('arquivar e excluir (RN-24, RN-05, CA-05)', () => {
  it('produto sem uso pode ser excluído, com o estoque inicial, e fica auditado', async () => {
    const id = await novoProduto({ nome: 'Anel descartável' }, 2);
    await rpc('select public.excluir_produto($1, $2)', [chave(), id]);
    expect((await db.query('select 1 from public.produtos where id = $1', [id])).rows).toEqual([]);
    expect((await db.query("select 1 from public.auditoria where acao = 'produto.excluido' and entidade_id = $1", [id])).rows).toHaveLength(1);
    expect(await integridade()).toEqual([]);
  });

  it('produto com ajuste só pode ser arquivado; arquivado sai da lista e volta', async () => {
    const id = await novoProduto({ nome: 'Anel com história' }, 2);
    await rpc('select public.ajustar_estoque($1, $2, $3, $4, $5)', [chave(), id, 'entrada', 1, 2]);
    expect(await erro('select public.excluir_produto($1, $2)', [chave(), id])).toBe('PRODUTO_COM_HISTORICO');
    const [d] = await rpc<{ r: { pode_excluir: boolean } }>('select public.detalhe_produto($1) as r', [id]);
    expect(d!.r.pode_excluir).toBe(false);
    await rpc('select public.arquivar_produto($1, $2)', [chave(), id]);
    const ativos = await rpc<{ id: string }>("select id from public.buscar_produtos('história')");
    expect(ativos.map((r) => r.id)).not.toContain(id);
    const arq = await rpc<{ id: string }>("select id from public.buscar_produtos('historia', null, 'arquivados')");
    expect(arq.map((r) => r.id)).toContain(id);
    await rpc('select public.arquivar_produto($1, $2, false)', [chave(), id]);
    expect((await rpc<{ id: string }>("select id from public.buscar_produtos('historia')")).map((r) => r.id)).toContain(id);
  });
});

describe('busca e situações (RF-07, RN-12, CA-04, CA-07)', () => {
  it('acha por partes, sem acento, em qualquer ordem, e por categoria-mãe', async () => {
    const id = await novoProduto({ nome: 'Anel Solitário Coração', material: 'Ouro 18k', tamanho: 'aro 16' });
    for (const t of ['SOLITARIO', 'coraç solit', '18K ouro', 'aro 16 anel']) {
      expect((await rpc<{ id: string }>('select id from public.buscar_produtos($1)', [t])).map((r) => r.id), t).toContain(id);
    }
    expect((await rpc<{ id: string }>('select id from public.buscar_produtos($1, $2)', ['coracao', joias])).map((r) => r.id)).toContain(id);
    expect(await rpc('select id from public.buscar_produtos($1)', ['coracao prata'])).toEqual([]);
    expect(await rpc('select id from public.buscar_produtos($1)', ['%'])).toEqual([]);
  });

  it('sem mínimo nunca está acabando; com zero está em Acabou', async () => {
    const unica = await novoProduto({ nome: 'Peça única ZZ' }, 1);
    const minimo = await novoProduto({ nome: 'Com mínimo ZZ', estoque_minimo: 2 }, 2);
    const zerada = await novoProduto({ nome: 'Zerada ZZ' }, 0);
    const ids = async (s: string) => (await rpc<{ id: string }>("select id from public.buscar_produtos('zz', null, $1)", [s])).map((r) => r.id);
    expect(await ids('acabando')).toEqual([minimo]);
    expect(await ids('acabou')).toEqual([zerada]);
    expect(await ids('ativos')).toContain(unica);
  });

  it('pagina por cursor sem repetir nem pular', async () => {
    for (let i = 0; i < 7; i++) await novoProduto({ nome: `Paginado ${String(i)}` });
    const vistos: string[] = [];
    let cursor: { nome: string; id: string } | null = null;
    for (;;) {
      const p: { id: string; nome: string }[] = await rpc('select id, nome from public.buscar_produtos($1, null, null, $2, $3, 3)',
        ['paginado', cursor?.nome ?? null, cursor?.id ?? null]);
      if (p.length === 0) break;
      vistos.push(...p.map((r) => r.nome));
      cursor = p.at(-1)!;
    }
    expect(vistos).toEqual([0, 1, 2, 3, 4, 5, 6].map((i) => `Paginado ${String(i)}`));
  });

  it('histórico em ordem, com quanto ficou depois de cada movimento (RF-15)', async () => {
    const id = await novoProduto({ nome: 'Anel histórico' }, 3);
    await rpc('select public.ajustar_estoque($1, $2, $3, $4, $5, null, $6)', [chave(), id, 'perda', 1, 3, 'Riscou']);
    const [d] = await rpc<{ r: { historico: { tipo: string; ficaram: unknown }[] } }>('select public.detalhe_produto($1) as r', [id]);
    expect(d!.r.historico.map((h) => [h.tipo, Number(h.ficaram)])).toEqual([['perda', 2], ['estoque_inicial', 3]]);
  });

  it('sugere valores já usados', async () => {
    await novoProduto({ nome: 'Colar sugerido', material: 'Prata 925' });
    expect(await rpc('select v from public.sugestoes_produto($1, $2) v', ['material', 'prat'])).toEqual([{ v: 'Prata 925' }]);
    expect(await erro("select public.sugestoes_produto('preco_custo')")).toBe('CAMPO_INVALIDO');
  });
});

describe('categorias e fornecedores (RF-08)', () => {
  it('dois níveis no máximo, sem repetir nome', async () => {
    const [n] = await rpc<{ r: { id: string } }>('select public.salvar_categoria($1, $2) as r', [chave(), { nome: 'Piercings', categoria_pai_id: joias }]);
    expect(await erro('select public.salvar_categoria($1, $2)', [chave(), { nome: 'Neta', categoria_pai_id: n!.r.id }])).toBe('CATEGORIA_MAE_INVALIDA');
    expect(await erro('select public.salvar_categoria($1, $2, $3)', [chave(), { nome: 'Joias', categoria_pai_id: aneis }, joias])).toBe('CATEGORIA_MAE_INVALIDA');
    expect(await erro('select public.salvar_categoria($1, $2)', [chave(), { nome: 'piercings', categoria_pai_id: joias }])).toBe('CATEGORIA_REPETIDA');
  });

  it('fornecedor sem repetir', async () => {
    await rpc('select public.salvar_fornecedor($1, $2)', [chave(), { nome: 'Atacado Sul' }]);
    expect(await erro('select public.salvar_fornecedor($1, $2)', [chave(), { nome: 'atacado sul' }])).toBe('FORNECEDOR_REPETIDO');
  });
});

describe('clientes (RF-16, RF-18, RN-26)', () => {
  it('cria, acha por nome ou telefone, avisa repetidos sem bloquear e arquiva', async () => {
    const s = 'select public.salvar_cliente($1, $2) as r';
    const [a] = await rpc<{ r: { id: string } }>(s, [chave(), { nome: 'Maria Souza', telefone: '5548999990001', whatsapp: '5548999990001' }]);
    const parecidos = await rpc<{ id: string; motivo: string }>('select id, motivo from public.parecidos_cliente($1, $2)', ['Maria Sousa', '5548999990001']);
    expect(parecidos).toEqual([{ id: a!.r.id, motivo: 'telefone' }]);
    expect((await rpc('select id from public.parecidos_cliente($1)', ['maria souza'])).length).toBe(1);
    const [b] = await rpc<{ r: { id: string } }>(s, [chave(), { nome: 'João Souza', telefone: '5548999990001' }]);
    expect(b!.r.id).not.toBe(a!.r.id);
    expect((await rpc<{ id: string }>("select id from public.buscar_clientes('(48) 99999-0001')")).length).toBe(2);
    expect((await rpc<{ id: string }>("select id from public.buscar_clientes('joao')")).map((r) => r.id)).toEqual([b!.r.id]);
    await rpc('select public.arquivar_cliente($1, $2)', [chave(), b!.r.id]);
    expect((await rpc("select id from public.buscar_clientes('joao')"))).toEqual([]);
    expect((await rpc("select id from public.buscar_clientes('joao', false, true)"))).toHaveLength(1);
    const [f] = await rpc<{ r: { nome: string; saldo: unknown } }>('select public.ficha_cliente($1) as r', [a!.r.id]);
    expect(f!.r.nome).toBe('Maria Souza');
    expect(Number(f!.r.saldo)).toBe(0);
  });

  it('valida telefone, e-mail e aniversário', async () => {
    const s = 'select public.salvar_cliente($1, $2)';
    expect(await erro(s, [chave(), { nome: 'A' }])).toBe('NOME_INVALIDO');
    expect(await erro(s, [chave(), { nome: 'Ana', telefone: '123' }])).toBe('TELEFONE_INVALIDO');
    expect(await erro(s, [chave(), { nome: 'Ana', email: 'ana@' }])).toBe('EMAIL_INVALIDO');
    expect(await erro(s, [chave(), { nome: 'Ana', aniversario_dia: 31, aniversario_mes: 4 }])).toBe('ANIVERSARIO_INVALIDO');
    expect(await erro(s, [chave(), { nome: 'Ana', aniversario_dia: 29, aniversario_mes: 2, aniversario_ano: 2001 }])).toBe('ANIVERSARIO_INVALIDO');
    expect(await erro(s, [chave(), { nome: 'Ana', aniversario_mes: 2 }])).toBe('ANIVERSARIO_INVALIDO');
    await rpc(s, [chave(), { nome: 'Ana', aniversario_dia: 29, aniversario_mes: 2 }]);
  });
});

describe('acesso às funções novas', () => {
  it('sem perfil, nenhuma função lê nem grava (CA-01)', async () => {
    const semPerfil = crypto.randomUUID();
    for (const sql of ["select public.buscar_produtos('a')", "select public.buscar_clientes('a')",
      `select public.salvar_produto('${chave()}', '{}'::jsonb, null, 1)`]) {
      const msg = await comoNavegador(db, semPerfil, () => db.query(sql).then(() => 'ok', (e: unknown) => (e as Error).message));
      expect(msg, sql).toBe('SEM_ACESSO');
    }
  });

  it('as funções internas não podem ser chamadas pelo navegador', async () => {
    const msg = await comoNavegador(db, dona, () =>
      db.query(`select privado.iniciar_operacao('${chave()}', 'x', '{}')`).then(() => 'ok', (e: unknown) => (e as Error).message));
    expect(msg).toMatch(/permission denied/);
  });
});
