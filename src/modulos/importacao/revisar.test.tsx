import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach } from 'vitest';

vi.mock('../../servicos/supabase', () => ({ rpc: vi.fn(), banco: {} }));

import { rpc } from '../../servicos/supabase';
import { Revisar } from './Revisar';
import { validarCorrecao } from './resumo';
import type { ExistenteProduto, LinhaImportacao, LinhaParaSalvar } from './tipos';

const existente: ExistenteProduto = {
  id: 'p1', nome: 'Anel Solitário', codigo: 'AN-1', categoria: 'Anéis', preco_venda: 8990, quantidade: 2, tamanho: 'aro 16',
};

function linhaValida(numero = 2): LinhaImportacao {
  const v = validarCorrecao('produtos', numero, {
    nome: 'Anel ouro', categoria: 'Anéis', preco_venda: '150,00', quantidade: '2',
  }, ['Anéis']);
  return {
    numero, original: v.original, dados: v.dados, problemas: v.problemas,
    decisao: 'criar', repetido: null, repetido_linha: null, existente: null,
  };
}

function ComCategorias({ linhasIniciais, aoConfirmar }: { linhasIniciais: LinhaImportacao[]; aoConfirmar: (linhas: LinhaImportacao[]) => void }) {
  const [categorias, setCategorias] = useState(['Anéis']);
  return (
    <Revisar
      tipo="produtos"
      id="imp1"
      nomeArquivo="loja.csv"
      linhasIniciais={linhasIniciais}
      categorias={categorias}
      aoAdicionarCategorias={(nomes) => { setCategorias((atuais) => [...new Set([...atuais, ...nomes])]); }}
      aoConfirmar={aoConfirmar}
    />
  );
}

function montar(linhas: LinhaImportacao[]) {
  const aoConfirmar = vi.fn();
  render(
    <MemoryRouter>
      <ComCategorias linhasIniciais={linhas} aoConfirmar={aoConfirmar} />
    </MemoryRouter>,
  );
  return { aoConfirmar };
}

beforeEach(() => {
  vi.mocked(rpc).mockReset();
});

describe('Revisar importação', () => {
  it('mostra o resumo e resolve problemas em lote', async () => {
    const pronta = linhaValida(2);
    const v = validarCorrecao('produtos', 3, {
      nome: 'Piercing aço', categoria: 'Piercings', preco_venda: '35,00', quantidade: '',
    }, ['Anéis']);
    const problema: LinhaImportacao = {
      numero: 3, original: v.original, dados: v.dados, problemas: v.problemas,
      decisao: 'criar', repetido: null, repetido_linha: null, existente: null,
    };
    vi.mocked(rpc).mockResolvedValue({ id: 'c1' });
    montar([pronta, problema]);

    expect(screen.getByRole('heading', { name: 'Revisar planilha de produtos' })).toBeTruthy();
    expect(document.querySelector('[data-tour="importar-resumo"]')?.textContent)
      .toBe('1 pronto · 1 para corrigir · 0 parecem repetidos');
    expect(screen.getByRole('tab', { name: /Para corrigir/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Piercings')).toBeTruthy();
    expect(screen.getByText('1 linha está sem quantidade.')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Criar as categorias que faltam' }));
    expect(await screen.findByText('Categoria criada: Piercings.')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('salvar_categoria', expect.objectContaining({
      p_dados: { nome: 'Piercings', categoria_pai_id: null, ativa: true },
    }));
    expect(screen.queryByRole('button', { name: 'Criar as categorias que faltam' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Usar quantidade 1 onde está vazio' }));
    expect(await screen.findByText('1 linha preenchida com quantidade 1.')).toBeTruthy();
    expect(document.querySelector('[data-tour="importar-resumo"]')?.textContent)
      .toBe('2 prontos · 0 para corrigir · 0 parecem repetidos');
    await userEvent.click(screen.getByRole('tab', { name: /Prontos/ }));
    expect(screen.getByText('Piercing aço')).toBeTruthy();
    expect(screen.getByText('Anel ouro')).toBeTruthy();
  });

  it('edita o campo com problema, salva as correções e reanalisa antes de confirmar', async () => {
    const v = validarCorrecao('produtos', 2, {
      nome: 'Anel ouro', categoria: 'Anéis', preco_venda: 'abc', quantidade: '2',
    }, ['Anéis']);
    const comProblema: LinhaImportacao = {
      numero: 2, original: v.original, dados: v.dados, problemas: v.problemas,
      decisao: 'criar', repetido: null, repetido_linha: null, existente: null,
    };
    let salvas: LinhaParaSalvar[] = [];
    vi.mocked(rpc).mockImplementation((nome, args) => {
      if (nome === 'salvar_linhas_importacao') {
        salvas = (args?.p_linhas as LinhaParaSalvar[] | undefined) ?? [];
        return Promise.resolve({ total: salvas.length });
      }
      if (nome === 'analisar_repetidos') return Promise.resolve({ certos: 0, provaveis: 0, possiveis: 0 });
      if (nome === 'linhas_importacao') {
        const primeira = salvas[0];
        return Promise.resolve([{
          ...comProblema,
          original: primeira?.original ?? comProblema.original,
          dados: primeira?.dados ?? comProblema.dados,
          problemas: primeira?.problemas ?? [],
        }]);
      }
      return Promise.resolve({});
    });
    const { aoConfirmar } = montar([comProblema]);

    expect(screen.getByRole('heading', { name: 'Revisar planilha de produtos' })).toBeTruthy();
    expect(screen.getByText('Preço de venda não parece um valor. Use 150 ou 150,90.')).toBeTruthy();
    const preco = screen.getByLabelText('Preço de venda');
    await userEvent.clear(preco);
    await userEvent.type(preco, '350,00');
    expect(await screen.findByText('Tudo certo com esta linha.')).toBeTruthy();
    expect(document.querySelector('[data-tour="importar-resumo"]')?.textContent)
      .toBe('1 pronto · 0 para corrigir · 0 parecem repetidos');

    await userEvent.click(screen.getByRole('button', { name: 'Revisar e concluir' }));
    await waitFor(() => { expect(aoConfirmar).toHaveBeenCalledTimes(1); });
    expect(rpc).toHaveBeenCalledWith('salvar_linhas_importacao', expect.objectContaining({
      p_importacao: 'imp1', p_linhas: [expect.objectContaining({ numero: 2, problemas: [] })],
    }));
    expect(rpc).toHaveBeenCalledWith('analisar_repetidos', expect.objectContaining({ p_importacao: 'imp1' }));
    const confirmadas = aoConfirmar.mock.calls[0]?.[0] as LinhaImportacao[] | undefined;
    expect(confirmadas?.[0]?.dados.preco_venda).toBe(35000);
  });

  it('decide repetidos e aplica a mesma escolha às outras linhas parecidas', async () => {
    const v2 = validarCorrecao('produtos', 3, {
      nome: 'Anel Solitário', categoria: 'Anéis', preco_venda: '99,00', quantidade: '3', codigo: 'AN-1',
    }, ['Anéis']);
    const primeira: LinhaImportacao = {
      ...linhaValida(2), decisao: 'pendente', repetido: 'certo', existente,
    };
    const segunda: LinhaImportacao = {
      numero: 3, original: v2.original, dados: v2.dados, problemas: v2.problemas,
      decisao: 'pendente', repetido: 'certo', repetido_linha: null, existente,
    };
    vi.mocked(rpc).mockResolvedValue({ alteradas: 1 });
    montar([primeira, segunda]);

    expect(screen.getByRole('tab', { name: /Parecem repetidos/ }).getAttribute('aria-selected')).toBe('true');
    const artigos = screen.getAllByRole('article');
    const primeiro = artigos[0];
    const segundo = artigos[1];
    if (!primeiro || !segundo) throw new Error('faltou artigo de repetido');
    expect(within(primeiro).getByText('Tem o mesmo código de um produto que já existe.')).toBeTruthy();
    expect(within(primeiro).getByRole('region', { name: 'Já existe' })).toBeTruthy();
    expect(within(primeiro).getByRole('region', { name: 'Na planilha' })).toBeTruthy();

    await userEvent.click(within(primeiro).getByRole('radio', { name: 'Somar ao estoque' }));
    await waitFor(() => {
      expect(within(primeiro).getByRole('button', { name: 'Fazer o mesmo com os outros' })).toBeTruthy();
    });
    expect(rpc).toHaveBeenCalledWith('decidir_linhas_importacao', expect.objectContaining({
      p_importacao: 'imp1', p_numeros: [2], p_decisao: 'somar_estoque',
    }));
    expect(within(primeiro).getByText('Há mais 1 linha parecida sem decisão.')).toBeTruthy();

    await userEvent.click(within(primeiro).getByRole('button', { name: 'Fazer o mesmo com os outros' }));
    expect(await screen.findByText('Decisão aplicada à outra linha.')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('decidir_linhas_importacao', expect.objectContaining({ p_numeros: [3] }));
    await waitFor(() => {
      expect(within(segundo).getByRole('radio', { name: 'Somar ao estoque' }).getAttribute('aria-checked')).toBe('true');
    });
  });
});
