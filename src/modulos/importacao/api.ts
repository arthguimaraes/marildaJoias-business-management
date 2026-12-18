import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { ErroApp, codigoDoErro } from '../../servicos/mensagens-erro';
import { banco, rpc } from '../../servicos/supabase';
import type {
  DecisaoFinal, ImportacaoEmRevisao, LinhaImportacao, LinhaParaSalvar, ResultadoDesfazer, ResultadoImportacao, TipoImportacao,
} from './tipos';

export interface CategoriaImportacao {
  id: string;
  nome: string;
  categoria_pai_id: string | null;
  ordem: number;
  ativa: boolean;
}

/** Importação em revisão, se houver (16.3: "Você tem uma planilha em revisão"). */
export function useImportacaoEmRevisao() {
  return useQuery({
    queryKey: ['importacao-em-revisao'],
    queryFn: ({ signal }) => rpc<ImportacaoEmRevisao | null>('importacao_em_revisao', {}, signal),
  });
}

/** Categorias existentes; usa a mesma chave de cache da tela de Categorias. */
export function useCategoriasImportacao() {
  return useQuery({
    queryKey: ['categorias'],
    queryFn: async ({ signal }) => {
      const r = await banco.from('categorias').select('id, nome, categoria_pai_id, ordem, ativa').order('ordem').order('nome').abortSignal(signal);
      if (r.error) throw new ErroApp(codigoDoErro(r.error), r.error.message);
      return r.data as CategoriaImportacao[];
    },
    staleTime: 5 * 60_000,
  });
}

export function importacaoEmRevisao(sinal?: AbortSignal): Promise<ImportacaoEmRevisao | null> {
  return rpc<ImportacaoEmRevisao | null>('importacao_em_revisao', {}, sinal);
}

export function linhasImportacao(importacao: string): Promise<LinhaImportacao[]> {
  return rpc<LinhaImportacao[]>('linhas_importacao', { p_importacao: importacao });
}

export function iniciarImportacao(chave: string, tipo: TipoImportacao, nomeArquivo: string): Promise<{ id: string }> {
  return rpc<{ id: string }>('iniciar_importacao', { p_chave: chave, p_tipo: tipo, p_nome_arquivo: nomeArquivo });
}

export function salvarLinhas(chave: string, importacao: string, linhas: LinhaParaSalvar[]): Promise<{ total: number }> {
  return rpc<{ total: number }>('salvar_linhas_importacao', { p_chave: chave, p_importacao: importacao, p_linhas: linhas });
}

export function analisarRepetidos(chave: string, importacao: string): Promise<{ certos: number; provaveis: number; possiveis: number }> {
  return rpc<{ certos: number; provaveis: number; possiveis: number }>('analisar_repetidos', { p_chave: chave, p_importacao: importacao });
}

export function decidirLinhas(chave: string, importacao: string, numeros: number[], decisao: DecisaoFinal): Promise<{ alteradas: number }> {
  return rpc<{ alteradas: number }>('decidir_linhas_importacao', { p_chave: chave, p_importacao: importacao, p_numeros: numeros, p_decisao: decisao });
}

export function concluirImportacao(chave: string, importacao: string): Promise<ResultadoImportacao> {
  return rpc<ResultadoImportacao>('concluir_importacao', { p_chave: chave, p_importacao: importacao });
}

export function desfazerImportacao(chave: string, importacao: string): Promise<ResultadoDesfazer> {
  return rpc<ResultadoDesfazer>('desfazer_importacao', { p_chave: chave, p_importacao: importacao });
}

export function descartarImportacao(chave: string, importacao: string): Promise<{ id: string }> {
  return rpc<{ id: string }>('descartar_importacao', { p_chave: chave, p_importacao: importacao });
}

export function criarCategoria(chave: string, nome: string): Promise<{ id: string }> {
  return rpc<{ id: string }>('salvar_categoria', { p_chave: chave, p_dados: { nome, categoria_pai_id: null, ativa: true } });
}

/** Depois de concluir ou desfazer: tudo que pode ter mudado (produtos, clientes, painel, saldos). */
export function invalidarDadosImportacao(consultas: QueryClient): void {
  for (const k of ['importacao-em-revisao', 'produtos', 'produto', 'clientes', 'cliente', 'painel-inicial', 'categorias', 'a-receber', 'vendas', 'venda']) {
    void consultas.invalidateQueries({ queryKey: [k] });
  }
}

/**
 * Chave de operação por assinatura: repetir a mesma tentativa reaproveita a chave (não grava
 * duas vezes); mudar o conteúdo ou concluir com sucesso gera outra na próxima vez.
 */
export function useChavePorAssinatura(): { chave: (assinatura: string) => string; concluir: (assinatura: string) => void } {
  const chaves = useRef(new Map<string, string>());
  return {
    chave: (assinatura: string) => {
      let k = chaves.current.get(assinatura);
      if (!k) {
        k = crypto.randomUUID();
        chaves.current.set(assinatura, k);
      }
      return k;
    },
    concluir: (assinatura: string) => { chaves.current.delete(assinatura); },
  };
}
