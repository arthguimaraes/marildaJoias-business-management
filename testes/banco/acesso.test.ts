import { beforeAll, describe, expect, it } from 'vitest';
import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

let db: Banco;
let tabelas: string[];
beforeAll(async () => {
  db = await bancoNovo();
  tabelas = (await db.query<{ t: string }>(
    `select tablename as t from pg_tables where schemaname = 'public' order by 1`,
  )).rows.map((r) => r.t);
});

describe('estrutura de acesso (13.2)', () => {
  it('todas as tabelas de public têm RLS ligada', async () => {
    const r = await db.query<{ t: string }>(
      `select relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(r.rows).toEqual([]);
    expect(tabelas.length).toBeGreaterThanOrEqual(20);
  });

  it('nenhuma função de public ou privado é executável por anon', async () => {
    const r = await db.query<{ f: string }>(
      `select n.nspname || '.' || p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'privado') and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(r.rows).toEqual([]);
  });

  it('o navegador não tem INSERT, UPDATE nem DELETE em nenhuma tabela', async () => {
    const r = await db.query<{ t: string; p: string }>(
      `select table_name as t, privilege_type as p from information_schema.role_table_grants
        where grantee in ('authenticated', 'anon') and privilege_type <> 'SELECT'`,
    );
    expect(r.rows).toEqual([]);
  });

  it('anon não tem privilégio nenhum em tabelas e visões', async () => {
    const r = await db.query<{ t: string }>(
      `select table_name as t from information_schema.role_table_grants where grantee = 'anon'`,
    );
    expect(r.rows).toEqual([]);
  });

  it('privado.operacoes não é legível pelo navegador', async () => {
    const { authUserId } = await criarPerfil(db, 'dona');
    await expect(comoNavegador(db, authUserId, () => db.query('select * from privado.operacoes'))).rejects.toThrow(/permission denied/);
  });
});

describe('CA-01: usuário autenticado sem perfil ativo não recebe dado algum', () => {
  it('sem perfil: zero linhas em todas as tabelas e visões', async () => {
    const semPerfil = crypto.randomUUID();
    for (const t of [...tabelas, 'vendas_resumo', 'parcelas_situacao']) {
      const r = await comoNavegador(db, semPerfil, () => db.query(`select * from public.${t}`));
      expect(r.rows, t).toEqual([]);
    }
  });

  it('perfil desativado: zero linhas, mesmo existindo dados', async () => {
    const { authUserId } = await criarPerfil(db, 'dona', false);
    const r = await comoNavegador(db, authUserId, () => db.query('select * from public.categorias'));
    expect(r.rows).toEqual([]);
    const total = await db.query<{ n: number }>('select count(*)::int as n from public.categorias');
    expect(total.rows[0]!.n).toBe(9);
  });

  it('sem perfil: as funções respondem SEM_ACESSO', async () => {
    const semPerfil = crypto.randomUUID();
    for (const f of ['meu_perfil()', 'ping()', 'diagnostico_basico()']) {
      await expect(comoNavegador(db, semPerfil, () => db.query(`select * from public.${f}`)), f).rejects.toThrow('SEM_ACESSO');
    }
  });

  it('anon não executa nada', async () => {
    await expect(comoNavegador(db, null, () => db.query('select public.ping()'), 'anon')).rejects.toThrow(/permission denied/);
  });
});

describe('papéis dona e suporte (RF-03)', () => {
  it('dona lê os dados e o próprio perfil', async () => {
    const { authUserId } = await criarPerfil(db, 'dona');
    const cats = await comoNavegador(db, authUserId, () => db.query('select nome from public.categorias'));
    expect(cats.rows).toHaveLength(9);
    const eu = await comoNavegador(db, authUserId, () => db.query<{ papel: string }>('select * from public.meu_perfil()'));
    expect(eu.rows[0]!.papel).toBe('dona');
  });

  it('dona não grava direto nas tabelas', async () => {
    const { authUserId } = await criarPerfil(db, 'dona');
    await expect(
      comoNavegador(db, authUserId, () => db.query(`insert into public.categorias (nome) values ('X')`)),
    ).rejects.toThrow(/permission denied/);
  });

  it('dona não vê o diagnóstico; suporte vê', async () => {
    const dona = await criarPerfil(db, 'dona');
    await expect(comoNavegador(db, dona.authUserId, () => db.query('select public.diagnostico_basico()'))).rejects.toThrow('SEM_PERMISSAO');
    const suporte = await criarPerfil(db, 'suporte');
    const r = await comoNavegador(db, suporte.authUserId, () =>
      db.query<{ d: { integridade_total: number; contagens: { produtos: number } } }>('select public.diagnostico_basico() as d'),
    );
    expect(r.rows[0]!.d.integridade_total).toBe(0);
    expect(r.rows[0]!.d.contagens.produtos).toBe(0);
  });

  it('o navegador não chama verificar_integridade() diretamente', async () => {
    const suporte = await criarPerfil(db, 'suporte');
    await expect(comoNavegador(db, suporte.authUserId, () => db.query('select * from public.verificar_integridade()'))).rejects.toThrow(/permission denied/);
  });

  it('desativar o perfil corta o acesso na consulta seguinte', async () => {
    const { authUserId, perfilId } = await criarPerfil(db, 'dona');
    expect((await comoNavegador(db, authUserId, () => db.query('select 1 from public.categorias'))).rows).toHaveLength(9);
    await db.query('update public.perfis set ativo = false where id = $1', [perfilId]);
    expect((await comoNavegador(db, authUserId, () => db.query('select 1 from public.categorias'))).rows).toHaveLength(0);
  });
});
