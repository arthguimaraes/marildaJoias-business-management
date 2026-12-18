import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const papel = { atual: 'suporte' as 'suporte' | 'dona' };
vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {}, banco: {} }));
vi.mock('../../servicos/sessao', () => ({
  useSessao: () => ({ estado: { fase: 'dentro', perfil: { nome: 'X', papel: papel.atual } } }),
}));

import { rpc } from '../../servicos/supabase';
import { AnonimizarCadastro, JuntarCadastros } from './CuidadosCadastro';
import type { Cliente } from './api';

const c = { id: 'c1', nome: 'Ana Souza', telefone: '48999990000', ativo: true } as unknown as Cliente;

function montar(no: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter>{no}</MemoryRouter></QueryClientProvider>);
}

beforeEach(() => { vi.mocked(rpc).mockReset(); papel.atual = 'suporte'; });

describe('Juntar cadastros (RF-19)', () => {
  it('sem parecidos, avisa', async () => {
    vi.mocked(rpc).mockResolvedValue([]);
    montar(<JuntarCadastros c={c} aoConcluir={vi.fn()} />);
    expect(await screen.findByText('Nenhum cadastro parecido com este.')).toBeTruthy();
  });

  it('confirma sem Sim/Não e chama juntar_clientes mantendo o cadastro aberto', async () => {
    const aoConcluir = vi.fn();
    vi.mocked(rpc).mockImplementation((nome) => Promise.resolve(nome === 'parecidos_cliente'
      ? [{ id: 'c2', nome: 'Ana S.', telefone: null, motivo: 'nome' }]
      : { id: 'c1', vendas_movidas: 2, creditos_movidos: 0 }));
    montar(<JuntarCadastros c={c} aoConcluir={aoConcluir} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Juntar com este' }));
    expect(screen.queryByRole('button', { name: /^(Sim|Não)$/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Juntar os cadastros' }));
    expect(vi.mocked(rpc)).toHaveBeenCalledWith('juntar_clientes', expect.objectContaining({ p_manter: 'c1', p_remover: 'c2' }));
    expect(aoConcluir).toHaveBeenCalledWith(expect.stringContaining('2 venda(s)'));
  });

  it('mostra a mensagem do erro', async () => {
    vi.mocked(rpc).mockImplementation((nome) => nome === 'parecidos_cliente'
      ? Promise.resolve([{ id: 'c2', nome: 'Ana S.', telefone: null, motivo: 'nome' }])
      : Promise.reject(Object.assign(new Error('x'), { code: 'P0001', message: 'CLIENTE_ANONIMIZADO' })));
    montar(<JuntarCadastros c={c} aoConcluir={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Juntar com este' }));
    await userEvent.click(screen.getByRole('button', { name: 'Juntar os cadastros' }));
    expect(await screen.findByText(/já teve os dados pessoais removidos/)).toBeTruthy();
  });
});

describe('Remover dados pessoais (RF-61)', () => {
  it('não aparece para a dona', () => {
    papel.atual = 'dona';
    montar(<AnonimizarCadastro c={c} />);
    expect(screen.queryByText('Remover dados pessoais')).toBeNull();
  });

  it('suporte confirma e chama anonimizar_cliente', async () => {
    vi.mocked(rpc).mockResolvedValue({ id: 'c1', numero: 3 });
    montar(<AnonimizarCadastro c={c} />);
    await userEvent.click(screen.getByRole('button', { name: 'Remover dados pessoais' }));
    expect(screen.getByText(/apagados para sempre/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Remover os dados' }));
    expect(vi.mocked(rpc)).toHaveBeenCalledWith('anonimizar_cliente', expect.objectContaining({ p_cliente: 'c1' }));
  });

  it('saldo em aberto mostra o motivo', async () => {
    vi.mocked(rpc).mockRejectedValue(Object.assign(new Error('x'), { code: 'P0001', message: 'SALDO_EM_ABERTO' }));
    montar(<AnonimizarCadastro c={c} />);
    await userEvent.click(screen.getByRole('button', { name: 'Remover dados pessoais' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover os dados' }));
    expect(await screen.findByText(/Acerte o saldo/)).toBeTruthy();
  });
});
