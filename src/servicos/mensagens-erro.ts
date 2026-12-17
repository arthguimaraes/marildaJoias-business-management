/**
 * Único lugar onde códigos de erro viram frases (11.4, item 7). Tom de 5.2: diz o que houve e o
 * que fazer, sem culpar. Nunca mostrar código, nome de tabela ou termo em inglês para a dona.
 */
const MENSAGENS: Record<string, string> = {
  SEM_CONEXAO: 'Sem internet agora. Seus dados continuam na tela. Quando a conexão voltar, toque em "Tentar de novo".',
  SEM_ACESSO: 'Por segurança, entre de novo.',
  SEM_PERMISSAO: 'Esta parte é só para o suporte.',
  SESSAO_EXPIRADA: 'Por segurança, entre de novo. O que você estava fazendo foi guardado.',
  LOGIN_INVALIDO: 'E-mail ou senha não conferem. Confira e tente de novo.',
  MUITAS_TENTATIVAS: 'Foram muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  EMAIL_INVALIDO: 'Escreva o e-mail completo. Exemplo: maria@gmail.com',
  SENHA_VAZIA: 'Falta a senha.',
  EMAIL_VAZIO: 'Falta o e-mail.',
  CHAVE_REUTILIZADA: 'Não consegui salvar agora. Seus dados continuam na tela. Toque em "Tentar de novo".',
  REGISTRO_IMUTAVEL: 'Este registro não pode ser mudado. Para corrigir, faça um novo lançamento.',
};

const GENERICA = 'Não consegui salvar agora. Seus dados continuam na tela. Toque em "Tentar de novo".';
const GENERICA_LEITURA = 'Não consegui carregar agora. Toque em "Tentar de novo".';

export function mensagemDeErro(codigo: string, tipo: 'gravar' | 'ler' = 'gravar'): string {
  return MENSAGENS[codigo] ?? (tipo === 'ler' ? GENERICA_LEITURA : GENERICA);
}

/** Erro com código, vindo do banco, do login ou da rede. */
export class ErroApp extends Error {
  constructor(readonly codigo: string, detalhe?: string) {
    super(detalhe ?? codigo);
    this.name = 'ErroApp';
  }
}

/** Extrai o código em maiúsculas que as funções do banco devolvem ("raise exception 'SEM_ACESSO'"). */
export function codigoDoErro(e: unknown): string {
  if (e instanceof ErroApp) return e.codigo;
  if (e instanceof TypeError) return 'SEM_CONEXAO'; // fetch falhou: rede
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : '';
  const m = /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)\b/.exec(msg);
  return m?.[1] ?? 'DESCONHECIDO';
}
