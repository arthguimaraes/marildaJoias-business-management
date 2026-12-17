import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {} }));
vi.mock('../../servicos/sessao', () => ({ usePerfil: () => ({ nome: 'Marilda', papel: 'dona' }) }));

import { rpc } from '../../servicos/supabase';
import { Inicio } from './Inicio';
import { baseVazia, type Painel } from './api';

const cheio: Painel = {
  hoje: '2026-12-17',
  vendido_hoje: { valor: 15000, quantidade: 1 },
  vendido_mes: { valor: 90000, quantidade: 4, recebido: 50000 },
  a_receber: { total: 40000, atrasado: 10000 },
  totais: { clientes: 3, produtos: 8 },
  receber_agora: [{ venda_id: 'v1', cliente_id: 'c1', cliente: 'Ana Souza', vencimento: '2026-12-10', valor: 10000, numero: 7 }],
  ultimas_vendas: [{ id: 'v1', numero: 7, data_venda: '2026-12-17', cliente: 'Ana Souza', total: 15000, saldo: 10000, status: 'aberta' }],
  avisos: { acabando: 2, acabou: 1 },
  mais_vendidos: [{ produto_id: 'p1', descricao: 'Anel Solitário', quantidade: 3 }],
  tem_vendas: true,
};

const vazio: Painel = { ...cheio, vendido_hoje: { valor: 0, quantidade: 0 }, vendido_mes: { valor: 0, quantidade: 0, recebido: 0 },
  a_receber: { total: 0, atrasado: 0 }, totais: { clientes: 0, produtos: 0 }, receber_agora: [], ultimas_vendas: [],
  avisos: { acabando: 0, acabou: 0 }, mais_vendidos: [], tem_vendas: false };

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter><Inicio /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => { localStorage.clear(); vi.mocked(rpc).mockReset(); });

describe('Início', () => {
  it('mostra os cartões e os blocos', async () => {
    vi.mocked(rpc).mockImplementation((nome) => Promise.resolve(nome === 'aniversariantes_semana' ? [] : cheio));
    montar();
    expect(await screen.findByText('Vendido hoje')).toBeTruthy();
    expect(screen.getAllByText(/Ana Souza/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Vamos começar')).toBeNull();
  });

  it('esconde os valores e lembra a escolha', async () => {
    vi.mocked(rpc).mockImplementation((nome) => Promise.resolve(nome === 'aniversariantes_semana' ? [] : cheio));
    montar();
    await screen.findByText('Vendido hoje');
    await userEvent.click(screen.getByRole('button', { name: /Esconder valores/ }));
    expect(screen.getAllByText('•••').length).toBeGreaterThanOrEqual(3);
    expect(localStorage.getItem('marilda.esconder-valores')).toBe('1');
    expect(screen.getByRole('button', { name: /Mostrar valores/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('mostra Vamos começar com a base vazia', async () => {
    vi.mocked(rpc).mockImplementation((nome) => Promise.resolve(nome === 'aniversariantes_semana' ? [] : vazio));
    montar();
    expect(await screen.findByText('Vamos começar')).toBeTruthy();
    expect(baseVazia(vazio)).toBe(true);
    expect(baseVazia(cheio)).toBe(false);
  });

  it('mostra o erro com tentar de novo', async () => {
    vi.mocked(rpc).mockRejectedValue(new Error('falhou'));
    montar();
    expect(await screen.findByRole('button', { name: /tentar/i })).toBeTruthy();
  });
});

describe('Início com aniversariantes', () => {
  it('mostra o aniversariante com link de parabéns', async () => {
    vi.mocked(rpc).mockImplementation((nome) => Promise.resolve(nome === 'aniversariantes_semana'
      ? [{ cliente_id: 'c1', nome: 'Ana Souza', whatsapp: '48999990000', dia: 1, mes: 1, faltam: 0 }] : cheio));
    montar();
    expect(await screen.findByText(/Ana Souza · hoje/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Mandar parabéns' }).getAttribute('href')).toContain('wa.me/5548999990000');
  });
});
