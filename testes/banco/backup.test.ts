import { beforeAll, describe, expect, it } from 'vitest';
import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

let db: Banco;
beforeAll(async () => {
  db = await bancoNovo();
});

async function verificadoHaDias(dias: number) {
  await db.exec(`delete from public.backup_execucoes`);
  await db.query(
    `insert into public.backup_execucoes (iniciado_em, concluido_em, motivo, status)
     values (now() - make_interval(days => $1::int), now() - make_interval(days => $1::int), 'automatico', 'verificado')`,
    [dias],
  );
}

async function necessario(motivo = 'automatico'): Promise<boolean> {
  const r = await db.query<{ v: boolean }>(`select privado.backup_necessario(3, $1) as v`, [motivo]);
  return r.rows[0]!.v;
}

describe('decisão de fazer cópia (14.3, CA-32)', () => {
  it('sem nenhuma cópia conferida, faz', async () => {
    await db.exec(`delete from public.backup_execucoes`);
    expect(await necessario()).toBe(true);
  });

  it('conferida há 2 dias (segunda → quarta): não faz', async () => {
    await verificadoHaDias(2);
    expect(await necessario()).toBe(false);
  });

  it('conferida há 3 dias (segunda → quinta): faz, mesmo sem o relógio principal', async () => {
    await verificadoHaDias(3);
    expect(await necessario()).toBe(true);
  });

  it('pedido manual sempre faz', async () => {
    await verificadoHaDias(0);
    expect(await necessario('manual')).toBe(true);
  });

  it('cópia que falhou não conta como conferida', async () => {
    await db.exec(`delete from public.backup_execucoes`);
    await db.exec(`insert into public.backup_execucoes (iniciado_em, concluido_em, motivo, status, erro)
                   values (now(), now(), 'automatico', 'falhou', 'DUMP_VAZIO')`);
    expect(await necessario()).toBe(true);
  });
});

describe('contagens para conferência (14.4)', () => {
  it('traz linhas por tabela e as somas dos livros-razão', async () => {
    const r = await db.query<{ c: Record<string, unknown> }>(`select privado.contagens_backup() as c`);
    const c = r.rows[0]!.c as { linhas: Record<string, number>; soma_movimentos_estoque: number };
    expect(c.linhas).toHaveProperty('vendas');
    expect(c.linhas).toHaveProperty('movimentos_estoque');
    expect(c.linhas).not.toHaveProperty('backup_execucoes');
    expect(c.soma_movimentos_estoque).toBeGreaterThanOrEqual(0);
  });
});

describe('papel só-leitura da cópia (14.4)', () => {
  it('lê tudo, escreve só em backup_execucoes', async () => {
    const r = await db.query<{ ler: boolean; vendas: boolean; ins: boolean; del: boolean }>(
      `select has_table_privilege('backup_leitor', 'public.produtos', 'select') as ler,
              has_table_privilege('backup_leitor', 'public.vendas', 'insert') as vendas,
              has_table_privilege('backup_leitor', 'public.backup_execucoes', 'insert') as ins,
              has_table_privilege('backup_leitor', 'public.backup_execucoes', 'delete') as del`,
    );
    expect(r.rows[0]).toEqual({ ler: true, vendas: false, ins: true, del: false });
  });

  it('funções internas da cópia não ficam abertas ao navegador', async () => {
    const r = await db.query<{ f: boolean }>(
      `select has_function_privilege('authenticated', 'privado.contagens_backup()', 'execute') as f`,
    );
    expect(r.rows[0]!.f).toBe(false);
  });
});

describe('situacao_backup (14.9)', () => {
  it('sem perfil, recusa', async () => {
    await expect(comoNavegador(db, '00000000-0000-0000-0000-0000000000aa', () =>
      db.query(`select public.situacao_backup()`))).rejects.toThrow(/SEM_PERFIL/);
  });

  it('com perfil, mostra a última conferida e o histórico', async () => {
    await verificadoHaDias(1);
    const { authUserId } = await criarPerfil(db, 'dona');
    const r = await comoNavegador(db, authUserId, () =>
      db.query<{ s: { ultimo_verificado: { motivo: string } | null; em_andamento: boolean; historico: unknown[] } }>(
        `select public.situacao_backup() as s`));
    expect(r.rows[0]!.s.ultimo_verificado?.motivo).toBe('automatico');
    expect(r.rows[0]!.s.em_andamento).toBe(false);
    expect(r.rows[0]!.s.historico).toHaveLength(1);
  });
});
