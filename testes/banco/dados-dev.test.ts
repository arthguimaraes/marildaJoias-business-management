import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bancoNovo } from './ajuda';

const SQL = readFileSync(join(import.meta.dirname, '..', '..', 'supabase', 'dados-dev', 'contas-e-produtos.sql'), 'utf8');

describe('dados do banco de desenvolvimento', () => {
  it('cria perfis e produtos de teste sem quebrar a integridade, e rodar de novo não duplica', async () => {
    const db = await bancoNovo();
    await db.exec(SQL);
    await db.exec(SQL);
    const perfis = await db.query<{ papel: string }>('select papel from public.perfis order by papel');
    expect(perfis.rows.map((r) => r.papel)).toEqual(['dona', 'suporte']);
    const produtos = await db.query<{ n: number; total: number }>(
      "select count(*)::int as n, sum(quantidade)::int as total from public.produtos where codigo like 'TESTE-%'",
    );
    expect(produtos.rows[0]).toEqual({ n: 11, total: 42 });
    const problemas = await db.query('select * from public.verificar_integridade()');
    expect(problemas.rows).toEqual([]);
  });
});
