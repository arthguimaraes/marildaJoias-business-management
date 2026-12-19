import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthError } from '@supabase/auth-js';
import { auth, rpc, type Session } from './supabase';
import { ErroApp, codigoDoErro } from './mensagens-erro';

export type Papel = 'dona' | 'suporte';
export interface Perfil { id: string; nome: string; papel: Papel }

type EstadoSessao =
  | { fase: 'carregando' }
  | { fase: 'fora' }
  | { fase: 'sem_perfil' }
  | { fase: 'erro'; codigo: string }
  | { fase: 'dentro'; sessao: Session; perfil: Perfil };

interface ContextoSessao {
  estado: EstadoSessao;
  entrar: (email: string, senha: string) => Promise<void>;
  sair: (todosAparelhos?: boolean) => Promise<void>;
  recarregar: () => void;
}

const Contexto = createContext<ContextoSessao | null>(null);

function codigoDeLogin(e: AuthError | Error): string {
  const codigo = 'code' in e ? e.code : undefined;
  if (codigo === 'invalid_credentials' || codigo === 'user_not_found') return 'LOGIN_INVALIDO';
  if (codigo === 'email_not_confirmed') return 'EMAIL_NAO_CONFIRMADO';
  if (codigo === 'over_request_rate_limit' || codigo === 'over_email_send_rate_limit') return 'MUITAS_TENTATIVAS';
  if (e.name === 'AuthRetryableFetchError' || e instanceof TypeError) return 'SEM_CONEXAO';
  return codigoDoErro(e);
}

async function carregarPerfil(): Promise<Perfil | null> {
  try {
    const linhas = await rpc<Perfil[]>('meu_perfil');
    return linhas[0] ?? null;
  } catch (e) {
    if (codigoDoErro(e) === 'SEM_ACESSO') return null;
    throw e;
  }
}

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSessao>({ fase: 'carregando' });
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let ativo = true;
    async function atualizar(sessao: Session | null) {
      if (!sessao) { if (ativo) setEstado({ fase: 'fora' }); return; }
      try {
        const perfil = await carregarPerfil();
        if (!ativo) return;
        setEstado(perfil ? { fase: 'dentro', sessao, perfil } : { fase: 'sem_perfil' });
      } catch (e) {
        if (ativo) setEstado({ fase: 'erro', codigo: codigoDoErro(e) });
      }
    }
    void auth.getSession().then(({ data }) => atualizar(data.session));
    const { data } = auth.onAuthStateChange((evento, sessao) => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') {
        // Fora do callback, como pede a biblioteca, para não travar a sessão.
        setTimeout(() => { void atualizar(sessao); }, 0);
      }
    });
    return () => { ativo = false; data.subscription.unsubscribe(); };
  }, [versao]);

  const valor = useMemo<ContextoSessao>(() => ({
    estado,
    entrar: async (email, senha) => {
      const { error } = await auth.signInWithPassword({ email, password: senha });
      if (error) throw new ErroApp(codigoDeLogin(error), error.message);
      const perfil = await carregarPerfil();
      if (!perfil) throw new ErroApp('SEM_PERFIL', 'Perfil não encontrado');
    },
    sair: async (todosAparelhos = false) => {
      const { error } = await auth.signOut({ scope: todosAparelhos ? 'global' : 'local' });
      if (error) throw new ErroApp(codigoDeLogin(error), error.message);
      sessionStorage.clear();
      setEstado({ fase: 'fora' });
    },
    recarregar: () => { setVersao((v) => v + 1); },
  }), [estado]);

  return <Contexto value={valor}>{children}</Contexto>;
}

export function useSessao(): ContextoSessao {
  const c = use(Contexto);
  if (!c) throw new Error('useSessao fora do ProvedorSessao');
  return c;
}

/** Perfil de quem está dentro. Só use em telas protegidas. */
export function usePerfil(): Perfil {
  const { estado } = useSessao();
  if (estado.fase !== 'dentro') throw new Error('usePerfil sem sessão');
  return estado.perfil;
}
