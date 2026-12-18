import { rpc } from '../servicos/supabase';
import type { ProgressoTutorial, StatusTutorial } from './tipos';

export const CHAVE_PROGRESSO = ['tutoriais', 'progresso'] as const;

export function listarProgresso(sinal?: AbortSignal): Promise<ProgressoTutorial[]> {
  return rpc<ProgressoTutorial[]>('listar_progresso_tutoriais', {}, sinal);
}

/** Cada gravação leva a sua chave de operação (2.4): repetir a mesma chamada não duplica nada. */
export function salvarProgresso(tutorial: string, versao: number, passo: number, status: StatusTutorial): Promise<null> {
  return rpc<null>('salvar_progresso_tutorial', {
    p_chave: crypto.randomUUID(), p_tutorial: tutorial, p_versao: versao, p_passo: passo, p_status: status,
  });
}
