import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

const RAIZ = join(import.meta.dirname, '..', '..');

export function migracoes(): { nome: string; sql: string }[] {
  const pasta = join(RAIZ, 'supabase', 'migrations');
  return readdirSync(pasta)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((nome) => ({ nome, sql: readFileSync(join(pasta, nome), 'utf8') }));
}

/** Interface comum ao PGlite (rápido) e ao PostgreSQL real do CI (fiel), 22.1. */
export interface Banco {
  exec(sql: string): Promise<unknown>;
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
}

let contador = 0;

/**
 * Banco novo, com o stub do Supabase e todas as migrações aplicadas.
 * Com TESTE_PG_URL definido (CI), cria um banco descartável no PostgreSQL real; senão, usa PGlite.
 */
export async function bancoNovo(): Promise<Banco> {
  const url = process.env.TESTE_PG_URL;
  let db: Banco;
  if (url) {
    const nome = `teste_${process.pid}_${Date.now()}_${contador++}`;
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    // Dois arquivos de teste ao mesmo tempo disputam o template1: tenta de novo por alguns segundos.
    for (let tentativa = 1; ; tentativa++) {
      try {
        await admin.query(`create database ${nome}`);
        break;
      } catch (e) {
        if (tentativa >= 20 || !/being accessed by other users/.test((e as Error).message)) throw e;
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    await admin.end();
    const alvo = new URL(url);
    alvo.pathname = `/${nome}`;
    const cliente = new pg.Client({ connectionString: alvo.toString() });
    await cliente.connect();
    db = {
      exec: (sql) => cliente.query(sql),
      query: async (sql, params) => ({ rows: (await cliente.query(sql, params)).rows }),
    };
  } else {
    const lite = await PGlite.create({ extensions: { unaccent, pg_trgm } });
    db = {
      exec: (sql) => lite.exec(sql),
      query: async (sql, params) => ({ rows: (await lite.query(sql, params)).rows as never[] }),
    };
  }
  await db.exec(readFileSync(join(RAIZ, 'testes', 'banco', 'supabase-stub.sql'), 'utf8'));
  for (const m of migracoes()) {
    try {
      await db.exec(m.sql);
    } catch (e) {
      throw new Error(`Migração ${m.nome} falhou: ${(e as Error).message}`, { cause: e });
    }
  }
  return db;
}

/** Executa como o navegador: papel authenticated, com o usuário de login informado (ou nenhum). */
export async function comoNavegador<T>(db: Banco, authUserId: string | null, fn: () => Promise<T>, papel = 'authenticated'): Promise<T> {
  await db.exec(`set role ${papel}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [authUserId ?? '']);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}

export async function criarPerfil(db: Banco, papel: 'dona' | 'suporte', ativo = true): Promise<{ authUserId: string; perfilId: string }> {
  const authUserId = crypto.randomUUID();
  const r = await db.query<{ id: string }>(
    'insert into public.perfis (auth_user_id, nome, papel, ativo) values ($1, $2, $3, $4) returning id',
    [authUserId, papel === 'dona' ? 'Dona' : 'Suporte', papel, ativo],
  );
  return { authUserId, perfilId: r.rows[0]!.id };
}
