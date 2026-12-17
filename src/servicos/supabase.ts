import { AuthClient, type Session } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import { ambiente } from './ambiente';
import { ErroApp, codigoDoErro } from './mensagens-erro';

/**
 * Clientes separados do Supabase (12.3): só login e PostgREST, sem tempo real nem funções.
 * Sem renovação automática por intervalo (18.5 proíbe setInterval permanente): a sessão é renovada
 * sob demanda, a cada chamada, por getSession().
 */
export const auth = new AuthClient({
  url: `${ambiente.supabaseUrl}/auth/v1`,
  headers: { apikey: ambiente.supabaseChave },
  storageKey: 'loja-sessao',
  persistSession: true,
  autoRefreshToken: false,
  detectSessionInUrl: false,
});

export async function tokenAtual(): Promise<string | null> {
  const { data, error } = await auth.getSession();
  if (error) throw new ErroApp('SESSAO_EXPIRADA', error.message);
  return data.session?.access_token ?? null;
}

const fetchComSessao: typeof fetch = async (entrada, init) => {
  const token = await tokenAtual();
  const headers = new Headers(init?.headers);
  headers.set('apikey', ambiente.supabaseChave);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(entrada, { ...init, headers });
};

export const banco = new PostgrestClient(`${ambiente.supabaseUrl}/rest/v1`, {
  headers: { apikey: ambiente.supabaseChave },
  fetch: fetchComSessao,
});

/** Chama uma função do banco e devolve o dado, ou lança ErroApp com o código. */
export async function rpc<T>(nome: string, args: Record<string, unknown> = {}, sinal?: AbortSignal): Promise<T> {
  let consulta = banco.rpc(nome, args);
  if (sinal) consulta = consulta.abortSignal(sinal);
  const resposta: { data: unknown; error: { message: string } | null } = await consulta;
  if (resposta.error) throw new ErroApp(codigoDoErro(resposta.error), resposta.error.message);
  return resposta.data as T;
}

export type { Session };
