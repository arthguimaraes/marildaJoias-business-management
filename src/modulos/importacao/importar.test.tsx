import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({ lerNoWorker: vi.fn() }));

vi.mock('../../servicos/supabase', () => ({
  rpc: vi.fn(),
  banco: {
    from: vi.fn(() => ({
      select: () => ({
        order: () => ({
          order: () => ({
            abortSignal: () => Promise.resolve({
              data: [{ id: 'c-aneis', nome: 'Anéis', categoria_pai_id: 'c-joias', ordem: 1, ativa: true }],
              error: null,
            }),
          }),
        }),
      }),
    })),
  },
}));
vi.mock('./leitura/lerNoWorker', () => ({ lerNoWorker: mocks.lerNoWorker }));

import { rpc } from '../../servicos/supabase';
import { Importar } from './Importar';
import { validarCorrecao } from './resumo';
import type { ImportacaoEmRevisao, LinhaImportacao } from './tipos';

function linhaDe(numero: number): LinhaImportacao {
  const v = validarCorrecao('produtos', numero, {
    nome: 'Anel ouro', categoria: 'Anéis', preco_venda: '150,00', quantidade: '2',
  }, ['Anéis']);
  return {
    numero, original: v.original, dados: v.dados, problemas: v.problemas,
    decisao: 'criar', repetido: null, repetido_linha: null, existente: null,
  };
}

const revisao: ImportacaoEmRevisao = {
  id: 'imp1', tipo: 'produtos', nome_arquivo: 'retomada.csv', status: 'em_revisao', criado_por: 'u1',
  criado_em: '2026-12-17T10:00:00Z', linhas: 1, com_problema: 0, pendentes: 0,
};

function montar(tipo: 'produtos' | 'clientes' = 'produtos') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Importar tipo={tipo} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function escolherArquivo(container: HTMLElement, arquivo: File) {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error('campo de arquivo não encontrado');
  fireEvent.change(input, { target: { files: [arquivo] } });
}

beforeEach(() => {
  vi.mocked(rpc).mockReset();
  mocks.lerNoWorker.mockReset();
});

describe('Importar', () => {
  it('mostra a planilha em revisão e continua ou descarta com confirmação', async () => {
    let emRevisao: ImportacaoEmRevisao | null = revisao;
    vi.mocked(rpc).mockImplementation((nome) => {
      if (nome === 'importacao_em_revisao') return Promise.resolve(emRevisao);
      if (nome === 'linhas_importacao') return Promise.resolve([linhaDe(2)]);
      if (nome === 'descartar_importacao') {
        emRevisao = null;
        return Promise.resolve({ id: 'imp1' });
      }
      return Promise.resolve({});
    });
    montar();

    expect(await screen.findByRole('heading', { name: 'Você tem uma planilha em revisão.' })).toBeTruthy();
    expect(screen.getByText('Arquivo: retomada.csv')).toBeTruthy();
    expect(screen.getByText(/Planilha de produtos com 1 linha\./)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { name: 'Revisar planilha de produtos' })).toBeTruthy();
    expect(screen.getByText('Arquivo: retomada.csv')).toBeTruthy();
    expect(document.querySelector('[data-tour="importar-resumo"]')?.textContent)
      .toBe('1 pronto · 0 para corrigir · 0 parecem repetidos');
  });

  it('descarta a planilha em revisão só depois de confirmar e volta à escolha', async () => {
    let emRevisao: ImportacaoEmRevisao | null = revisao;
    vi.mocked(rpc).mockImplementation((nome) => {
      if (nome === 'importacao_em_revisao') return Promise.resolve(emRevisao);
      if (nome === 'descartar_importacao') {
        emRevisao = null;
        return Promise.resolve({ id: 'imp1' });
      }
      return Promise.resolve({});
    });
    montar();

    expect(await screen.findByRole('heading', { name: 'Você tem uma planilha em revisão.' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Descartar esta planilha?' });
    expect(emRevisao).not.toBeNull();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Descartar planilha' }));

    expect(await screen.findByRole('heading', { name: 'Tenho uma planilha' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Você tem uma planilha em revisão.' })).toBeNull();
    expect(rpc).toHaveBeenCalledWith('descartar_importacao', expect.objectContaining({ p_importacao: 'imp1' }));
  });

  it('lê o arquivo, guarda as linhas em bloco e abre a revisão', async () => {
    const linha = linhaDe(2);
    mocks.lerNoWorker.mockResolvedValue({
      ok: true,
      tabela: [
        ['Nome', 'Categoria', 'Preço de venda', 'Quantidade'],
        ['Anel ouro', 'Anéis', '150,00', '2'],
      ],
    });
    vi.mocked(rpc).mockImplementation((nome) => {
      if (nome === 'importacao_em_revisao') return Promise.resolve(null);
      if (nome === 'iniciar_importacao') return Promise.resolve({ id: 'imp1' });
      if (nome === 'salvar_linhas_importacao') return Promise.resolve({ total: 1 });
      if (nome === 'analisar_repetidos') return Promise.resolve({ certos: 0, provaveis: 0, possiveis: 0 });
      if (nome === 'linhas_importacao') return Promise.resolve([linha]);
      return Promise.resolve({});
    });
    const { container } = montar();

    const escolher = await screen.findByRole('button', { name: 'Escolher planilha' });
    expect(escolher).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Baixar modelo' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Tenho uma planilha' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Quero preencher uma planilha' })).toBeTruthy();

    escolherArquivo(container, new File(['nome;categoria;preço de venda;quantidade\nAnel ouro;Anéis;150,00;2'], 'loja.csv', { type: 'text/csv' }));

    expect(await screen.findByRole('heading', { name: 'Revisar planilha de produtos' })).toBeTruthy();
    expect(screen.getByText('Arquivo: loja.csv')).toBeTruthy();
    expect(mocks.lerNoWorker).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('iniciar_importacao', expect.objectContaining({
      p_tipo: 'produtos', p_nome_arquivo: 'loja.csv', p_chave: expect.any(String),
    }));
    expect(rpc).toHaveBeenCalledWith('salvar_linhas_importacao', expect.objectContaining({
      p_importacao: 'imp1',
      p_linhas: [expect.objectContaining({ numero: 2, dados: expect.objectContaining({ nome: 'Anel ouro', preco_venda: 15000 }) })],
    }));
    expect(rpc).toHaveBeenCalledWith('analisar_repetidos', expect.objectContaining({ p_importacao: 'imp1' }));
    expect(rpc).toHaveBeenCalledWith('linhas_importacao', { p_importacao: 'imp1' });
  });

  it('avisa quando a planilha passa de 5 MB sem mandar para leitura', async () => {
    vi.mocked(rpc).mockResolvedValue(null);
    const { container } = montar();
    await screen.findByRole('button', { name: 'Escolher planilha' });

    escolherArquivo(container, new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.csv', { type: 'text/csv' }));

    expect(await screen.findByText('Esta planilha tem mais de 5 MB. Divida em partes menores e importe uma de cada vez.')).toBeTruthy();
    expect(mocks.lerNoWorker).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalledWith('iniciar_importacao', expect.anything());
  });

  it('mostra o erro de leitura e não inicia importação', async () => {
    mocks.lerNoWorker.mockResolvedValue({ ok: false, codigo: 'VAZIO' });
    vi.mocked(rpc).mockResolvedValue(null);
    const { container } = montar();
    await screen.findByRole('button', { name: 'Escolher planilha' });

    escolherArquivo(container, new File(['x'], 'vazia.csv', { type: 'text/csv' }));

    expect(await screen.findByText('A planilha está vazia. Confira se escolheu o arquivo certo.')).toBeTruthy();
    expect(rpc).not.toHaveBeenCalledWith('iniciar_importacao', expect.anything());
  });

  it('pede para conferir as colunas quando falta uma obrigatória', async () => {
    mocks.lerNoWorker.mockResolvedValue({
      ok: true,
      tabela: [
        ['Nome', 'Categoria', 'Quanto custa', 'Quantidade'],
        ['Anel ouro', 'Anéis', '150,00', '2'],
      ],
    });
    vi.mocked(rpc).mockResolvedValue(null);
    const { container } = montar();
    await screen.findByRole('button', { name: 'Escolher planilha' });

    escolherArquivo(container, new File(['x'], 'colunas.csv', { type: 'text/csv' }));

    expect(await screen.findByRole('heading', { name: 'Conferir colunas da planilha' })).toBeTruthy();
    expect(screen.getByText('Qual coluna tem preço de venda?')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Quanto custa/ })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Escolha a coluna que tem preço de venda.')).toBeTruthy();
    expect(rpc).not.toHaveBeenCalledWith('iniciar_importacao', expect.anything());
  });
});
