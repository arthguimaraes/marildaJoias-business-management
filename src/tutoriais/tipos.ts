/** Tipos dos tutoriais guiados (15.3). */
export type TipoPasso = 'explicar' | 'clicar' | 'preencher' | 'decidir_salvar';

export interface BotaoPasso { texto: string; acao: 'avancar' | 'sair' | 'concluir' | { iniciar: string } }

export interface Passo {
  /** data-tour do alvo; com lista, vale o primeiro visível (ex.: menu lateral no computador, "Mais" no celular). Vazio = tela inteira. */
  alvo: string | string[];
  rota?: string;
  titulo: string;
  /** No máximo 140 caracteres. */
  texto: string;
  tipo: TipoPasso;
  opcional?: boolean;
  seAusente?: 'pular' | 'encerrar';
  botoes?: BotaoPasso[];
  /** "Era só treino": limpa o que a tela guardou. */
  aoTreinar?: () => void;
}

export interface Tutorial {
  id: string;
  versao: number;
  nome: string;
  minutos: number;
  requisito?: string;
  passos: Passo[];
}

export type StatusTutorial = 'em_andamento' | 'concluido' | 'dispensado';

export interface ProgressoTutorial { tutorial: string; versao: number; passo: number; status: StatusTutorial; atualizado_em: string }
