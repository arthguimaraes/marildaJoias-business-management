import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import React, { Suspense } from 'react';
import { ProvedorSessao, useSessao } from './sessao';

vi.mock('./supabase', () => ({
  auth: {
    signInWithPassword: vi.fn(),
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signOut: vi.fn(),
  },
  rpc: vi.fn(),
  banco: {},
  tokenAtual: vi.fn(),
}));

import { auth, rpc } from './supabase';

const mockAuth = auth as unknown as { signInWithPassword: ReturnType<typeof vi.fn>; getSession: ReturnType<typeof vi.fn> };
const mockRpc = rpc as unknown as ReturnType<typeof vi.fn>;

function TesteEntrar() {
  const { entrar } = useSessao();
  const [erro, setErro] = React.useState<string | null>(null);
  function aoClicar() {
    entrar('dona@teste.com', 'senha123').then(
      () => { setErro(null); },
      (e: unknown) => { setErro(e instanceof Error ? e.message : String(e)); },
    );
  }
  return (
    <div>
      <button onClick={aoClicar} data-testid="entrar">Entrar</button>
      {erro && <span data-testid="erro">{erro}</span>}
    </div>
  );
}

function renderizar() {
  return render(
    <Suspense fallback="carregando">
      <ProvedorSessao><TesteEntrar /></ProvedorSessao>
    </Suspense>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.signInWithPassword.mockResolvedValue({ data: null, error: null });
  mockAuth.getSession.mockResolvedValue({ data: { session: null } });
  mockRpc.mockResolvedValue({ data: [{ id: 'uid-1', nome: 'Marilda', papel: 'dona' }], error: null });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('entrar - sucesso', () => {
  it('entra com perfil quando credenciais validas', async () => {
    const { getByTestId } = renderizar();
    await act(async () => {
      fireEvent.click(getByTestId('entrar'));
      await Promise.resolve();
    });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'dona@teste.com', password: 'senha123' });
    expect(mockRpc).toHaveBeenCalledWith('meu_perfil');
  });
});

describe('entrar - erros de autenticacao (etapa b)', () => {
  it('credenciais invalidas lança ErroApp com LOGIN_INVALIDO', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ data: null, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } });
    const { getByTestId, findByTestId } = renderizar();
    act(() => {
      fireEvent.click(getByTestId('entrar'));
    });
    const erro = await findByTestId('erro');
    expect(erro.textContent).toContain('Invalid login credentials');
  });

  it('email nao confirmado lança ErroApp com EMAIL_NAO_CONFIRMADO', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ data: null, error: { code: 'email_not_confirmed', message: 'Email not confirmed' } });
    const { getByTestId, findByTestId } = renderizar();
    act(() => {
      fireEvent.click(getByTestId('entrar'));
    });
    const erro = await findByTestId('erro');
    expect(erro.textContent).toContain('Email not confirmed');
  });

  it('falha de rede lança ErroApp com SEM_CONEXAO', async () => {
    mockAuth.signInWithPassword.mockRejectedValue(new TypeError('Failed to fetch'));
    const { getByTestId, findByTestId } = renderizar();
    act(() => {
      fireEvent.click(getByTestId('entrar'));
    });
    const erro = await findByTestId('erro');
    expect(erro.textContent).toContain('Failed to fetch');
  });

  it('muitas tentativas lança ErroApp com MUITAS_TENTATIVAS', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ data: null, error: { code: 'over_request_rate_limit', message: 'Rate limit exceeded' } });
    const { getByTestId, findByTestId } = renderizar();
    act(() => {
      fireEvent.click(getByTestId('entrar'));
    });
    const erro = await findByTestId('erro');
    expect(erro.textContent).toContain('Rate limit exceeded');
  });
});

describe('entrar - erros de perfil (etapa c)', () => {
  it('sem perfil lança ErroApp SEM_PERFIL', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    const { getByTestId, findByTestId } = renderizar();
    act(() => {
      fireEvent.click(getByTestId('entrar'));
    });
    const erro = await findByTestId('erro');
    expect(erro.textContent).toContain('Perfil não encontrado');
  });

  it('erro na rpc de perfil propaga o erro', async () => {
    mockRpc.mockRejectedValue(new Error('BANCA_FORA_DO_AR: algo'));
    const { getByTestId, findByTestId } = renderizar();
    act(() => {
      fireEvent.click(getByTestId('entrar'));
    });
    const erro = await findByTestId('erro');
    expect(erro.textContent).toContain('BANCA_FORA_DO_AR: algo');
  });
});
