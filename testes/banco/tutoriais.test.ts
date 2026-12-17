import { beforeAll, describe, expect, it } from 'vitest';

import { type Banco, bancoNovo, comoNavegador, criarPerfil } from './ajuda';

// Fase 6 · progresso dos tutoriais (15.2): cada pessoa só vê o próprio.

let db: Banco;
let dona: string;
let suporte: string;
const chave = () => crypto.randomUUID();

function como<T>(quem: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return comoNavegador(db, quem, async () => (await db.query<T>(sql, params)).rows);
}
async function erro(quem: string | null, sql: string, params: unknown[] = []): Promise<string> {
  try { await como(quem, sql, params); } catch (e) { return (e as Error).message; }
  return 'sem erro';
}
const SALVAR = 'select public.salvar_progresso_tutorial($1, $2, $3, $4, $5) as r';
const LISTAR = 'select tutorial, versao, passo, status from public.listar_progresso_tutoriais()';

beforeAll(async () => {
  db = await bancoNovo();
  dona = (await criarPerfil(db, 'dona')).authUserId;
  suporte = (await criarPerfil(db, 'suporte')).authUserId;
});

describe('tutoriais_progresso', () => {
  it('grava, atualiza e lista só o próprio progresso', async () => {
    await como(dona, SALVAR, [chave(), 'T-01', 1, 3, 'em_andamento']);
    await como(dona, SALVAR, [chave(), 'T-01', 1, 8, 'concluido']);
    await como(suporte, SALVAR, [chave(), 'T-02', 1, 2, 'dispensado']);
    expect(await como(dona, LISTAR)).toEqual([{ tutorial: 'T-01', versao: 1, passo: 8, status: 'concluido' }]);
    expect(await como(suporte, LISTAR)).toEqual([{ tutorial: 'T-02', versao: 1, passo: 2, status: 'dispensado' }]);
    const aud = await db.query("select count(*)::int n from public.auditoria where acao = 'salvar_progresso_tutorial'");
    expect(aud.rows[0]).toEqual({ n: 3 });
  });

  it('mesma chave não grava duas vezes; chave reaproveitada com outro conteúdo é recusada', async () => {
    const k = chave();
    await como(dona, SALVAR, [k, 'T-03', 1, 1, 'em_andamento']);
    await como(dona, SALVAR, [k, 'T-03', 1, 1, 'em_andamento']);
    expect(await erro(dona, SALVAR, [k, 'T-03', 1, 2, 'em_andamento'])).toContain('CHAVE_REUTILIZADA');
  });

  it('recusa dados inválidos e quem não entrou', async () => {
    expect(await erro(dona, SALVAR, [chave(), 'qualquer', 1, 0, 'em_andamento'])).toContain('TUTORIAL_INVALIDO');
    expect(await erro(dona, SALVAR, [chave(), 'T-01', 1, -1, 'em_andamento'])).toContain('TUTORIAL_INVALIDO');
    expect(await erro(dona, SALVAR, [chave(), 'T-01', 1, 0, 'pausado'])).toContain('TUTORIAL_INVALIDO');
    expect(await erro(null, LISTAR)).not.toBe('sem erro');
    expect(await erro(null, SALVAR, [chave(), 'T-01', 1, 0, 'em_andamento'])).not.toBe('sem erro');
  });
});
