import type { TipoImportacao } from './leitura/colunas';

export type { TipoImportacao };

export type DadosImportacao = Record<string, string | number | boolean | null>;

export type ProblemaImportacao = { campo: string; mensagem: string };

export type Decisao = 'pendente' | 'criar' | 'atualizar' | 'somar_estoque' | 'ignorar';

/** Decisão que a pessoa pode tomar para uma linha repetida. */
export type DecisaoFinal = Exclude<Decisao, 'pendente'>;

export type NivelRepetido = 'certo' | 'provavel' | 'possivel';

export interface ExistenteProduto {
  id: string;
  nome: string;
  codigo: string;
  categoria: string;
  preco_venda: number;
  quantidade: number;
  tamanho: string | null;
}

export interface ExistenteCliente {
  id: string;
  nome: string;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
}

export interface LinhaImportacao {
  numero: number;
  original: Record<string, string>;
  dados: DadosImportacao;
  problemas: ProblemaImportacao[];
  decisao: Decisao;
  repetido: NivelRepetido | null;
  repetido_linha: number | null;
  existente: ExistenteProduto | ExistenteCliente | null;
}

export interface ImportacaoEmRevisao {
  id: string;
  tipo: TipoImportacao;
  nome_arquivo: string;
  status: string;
  criado_por: string;
  criado_em: string;
  concluida_em?: string | null;
  desfeita_em?: string | null;
  linhas: number;
  com_problema: number;
  pendentes: number;
}

export interface ResultadoImportacao {
  criados: number;
  atualizados: number;
  somados: number;
  ignorados: number;
}

export interface Mantido {
  linha: number;
  nome: string;
  motivo: string;
}

export interface ResultadoDesfazer {
  desfeitos: number;
  mantidos: Mantido[];
}

export interface LinhaParaSalvar {
  numero: number;
  original: Record<string, string>;
  dados: DadosImportacao;
  problemas: ProblemaImportacao[];
  decisao?: Decisao;
}

export interface ExistenteProdutoOuCliente {
  id: string;
}
