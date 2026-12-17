import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), supabase: {}, banco: {} }));

import { rpc } from '../../servicos/supabase';
import { TutorialProvider } from '../../tutoriais/contexto';
import { TUTORIAIS } from '../../tutoriais/roteiros';
import { posicaoBalao } from '../../tutoriais/Motor';
import { Ajuda, PERGUNTAS, buscarPerguntas, nomeTela } from './Ajuda';

function montar(de?: string) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[{ pathname: '/ajuda', state: { de } }]}>
        <TutorialProvider>
          <Routes><Route path="*" element={<Ajuda />} /></Routes>
        </TutorialProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Ajuda (spec 15)', () => {
  beforeEach(() => {
    vi.mocked(rpc).mockReset();
    vi.mocked(rpc).mockImplementation((nome: string) => Promise.resolve(nome === 'listar_progresso_tutoriais'
      ? [{ tutorial: 'T-02', versao: 1, passo: 2, status: 'em_andamento' }, { tutorial: 'T-00', versao: 1, passo: 0, status: 'concluido' }]
      : null));
  });

  it('perguntas têm no máximo 4 passos e tutorial existente', () => {
    expect(PERGUNTAS).toHaveLength(15);
    for (const p of PERGUNTAS) {
      expect(p.passos.length).toBeLessThanOrEqual(4);
      expect(p.pergunta.length).toBeGreaterThan(5);
      if (p.tutorial) expect(TUTORIAIS.some((t) => t.id === p.tutorial)).toBe(true);
    }
  });

  it('busca ignora acentos e maiúsculas', () => {
    expect(buscarPerguntas('DIVIDA').map((p) => p.id)).toContain('divida-antiga');
    expect(buscarPerguntas('internet').map((p) => p.id)).toContain('sem-internet');
    expect(buscarPerguntas('zzzz')).toHaveLength(0);
  });

  it('nomeia a tela de origem', () => {
    expect(nomeTela('/financeiro')).toBe('Financeiro');
    expect(nomeTela('/produtos/abc')).toBe('Produtos');
  });

  it('mostra ajuda da tela de onde veio e o link do suporte cita a tela', async () => {
    montar('/vendas/nova');
    expect(await screen.findByText(/Ajuda desta tela/)).toBeTruthy();
    const link = screen.getByRole('link', { name: /suporte/i });
    expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5548999330538\?text=/);
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toMatch(/venda/i);
  });

  it('procura e anuncia resultado; sem resultado orienta o suporte', async () => {
    const u = userEvent.setup();
    montar();
    const campo = screen.getByRole('searchbox', { name: /O que você quer saber/i });
    await u.type(campo, 'trocar');
    expect(screen.getAllByText(/troc/i).length).toBeGreaterThan(0);
    await u.clear(campo); await u.type(campo, 'xyzxyz');
    expect(await screen.findByText(/não achei|nada encontrado|nenhuma/i)).toBeTruthy();
  });

  it('tutoriais mostram progresso e oferecem continuar', async () => {
    montar();
    const continuar = await screen.findByRole('button', { name: /Continuar de onde parou/ });
    expect(continuar.closest('[data-tour]') ?? continuar).toBeTruthy();
    expect(screen.getByText(/Parou no passo 3/)).toBeTruthy();
    expect(screen.getAllByText(/Já feito/).length).toBeGreaterThan(0);
    for (const t of TUTORIAIS) expect(document.querySelector(`[data-tour="ajuda-comecar-${t.id}"]`)).not.toBeNull();
  });

  it('todo botão e link da página tem data-tour', async () => {
    montar('/clientes');
    await screen.findByRole('button', { name: /Continuar de onde parou/ });
    const sem = [...document.querySelectorAll('button, a, input, summary')].filter((el) => !el.closest('[data-tour]') && !el.hasAttribute('data-tour'));
    expect(sem.map((el) => el.textContent)).toEqual([]);
  });

  it('cartão de pergunta abre os passos', async () => {
    const u = userEvent.setup();
    montar();
    const resumo = document.querySelector('[data-tour="ajuda-pergunta-registrar-venda"]') as HTMLElement;
    await u.click(within(resumo).getByText(/venda/i));
    expect(screen.getByText('Toque em "Confirmar venda".')).toBeTruthy();
  });
});

describe('posição do balão do tutorial', () => {
  it('no celular fica do lado oposto ao alvo; com teclado, no alto', () => {
    const baixo = { top: window.innerHeight - 50, left: 0, width: 100, height: 40 };
    expect(posicaoBalao(baixo, false, false)).toMatchObject({ top: 8 });
    expect(posicaoBalao({ ...baixo, top: 10 }, false, false)).toHaveProperty('bottom');
    expect(posicaoBalao({ ...baixo, top: 10 }, false, true)).toMatchObject({ top: 8 });
  });
  it('sem alvo, no computador fica no centro', () => {
    expect(posicaoBalao(null, true, false)).toMatchObject({ left: '50%' });
  });
});
