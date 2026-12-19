/**
 * Único lugar onde códigos de erro viram frases (11.4, item 7). Tom de 5.2: diz o que houve e o
 * que fazer, sem culpar. Nunca mostrar código, nome de tabela ou termo em inglês para a dona.
 */
const MENSAGENS: Record<string, string> = {
  SEM_CONEXAO: 'Sem internet agora. Seus dados continuam na tela. Quando a conexão voltar, toque em "Tentar de novo".',
  SEM_ACESSO: 'Por segurança, entre de novo.',
  SEM_PERFIL: 'O seu perfil não foi encontrado no sistema. Procure o suporte para liberar o acesso.',
  SEM_PERMISSAO: 'Esta parte é só para o suporte.',
  SESSAO_EXPIRADA: 'Por segurança, entre de novo. O que você estava fazendo foi guardado.',
  LOGIN_INVALIDO: 'Usuário ou senha não conferem. Confira e tente de novo.',
  EMAIL_NAO_CONFIRMADO: 'Confirme o seu e-mail antes de entrar. Verifique a sua caixa de entrada (incluindo spam).',
  MUITAS_TENTATIVAS: 'Foram muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  EMAIL_INVALIDO: 'Escreva o e-mail completo. Exemplo: maria@gmail.com',
  SENHA_VAZIA: 'Falta a senha.',
  EMAIL_VAZIO: 'Falta o e-mail.',
  USUARIO_VAZIO: 'Falta o usuário.',
  CHAVE_REUTILIZADA: 'Não consegui salvar agora. Seus dados continuam na tela. Toque em "Tentar de novo".',
  REGISTRO_IMUTAVEL: 'Este registro não pode ser mudado. Para corrigir, faça um novo lançamento.',
  NAO_ENCONTRADO: 'Não encontrei este cadastro. Ele pode ter sido excluído.',
  NOME_INVALIDO: 'Confira o nome: ele precisa ter pelo menos 2 letras.',
  PRECO_INVALIDO: 'Falta o preço de venda.',
  CUSTO_INVALIDO: 'Confira o preço de custo.',
  MINIMO_INVALIDO: 'Em "Avisar quando restarem", escreva 1 ou mais. Para não avisar, deixe em branco.',
  QUANTIDADE_INVALIDA: 'Confira a quantidade.',
  CATEGORIA_INVALIDA: 'Escolha a categoria.',
  FORNECEDOR_INVALIDO: 'Escolha o fornecedor de novo.',
  CODIGO_REPETIDO: 'Já existe um produto com este código. Escolha outro ou deixe em branco para o sistema criar.',
  PRODUTO_COM_HISTORICO: 'Este produto já tem movimentos e não pode ser excluído. Você pode arquivá-lo.',
  // Vendas e recebimentos (Fase 2)
  SEM_ESTOQUE: 'Acabou o estoque de uma das peças. Confira a quantidade ou confirme que a peça está aqui.',
  TOTAL_MUDOU: 'O total mudou enquanto você registrava. Confira o novo total antes de salvar.',
  PAGAMENTO_NAO_FECHA: 'O que foi pago mais as parcelas precisa dar o total da venda.',
  PAGAMENTO_INVALIDO: 'Confira os valores do pagamento.',
  PARCELAS_INVALIDAS: 'Confira as parcelas: cada uma precisa ter um valor.',
  VENCIMENTO_INVALIDO: 'Escolha uma data de vencimento depois da venda e das parcelas já pagas.',
  SOMA_DIFERENTE: 'As parcelas precisam somar o que falta receber.',
  CLIENTES_IGUAIS: 'Escolha dois cadastros diferentes para juntar.',
  CLIENTE_NAO_ENCONTRADO: 'Não encontramos esse cadastro. Pode ter sido juntado ou removido.',
  CLIENTE_ANONIMIZADO: 'Este cadastro já teve os dados pessoais removidos.',
  SALDO_EM_ABERTO: 'A cliente ainda tem valor a receber ou crédito. Acerte o saldo antes de remover os dados.',
  CLIENTE_OBRIGATORIO: 'Para deixar valor a receber, escolha a cliente.',
  CLIENTE_INVALIDO: 'Não encontramos essa cliente. Escolha de novo.',
  CLIENTE_COM_CREDITO: 'Esta venda usou crédito da cliente, então a cliente não pode ser trocada.',
  CREDITO_SEM_CLIENTE: 'Para guardar como crédito, a venda precisa ter cliente.',
  CREDITO_INSUFICIENTE: 'A cliente não tem crédito suficiente para esse valor.',
  DESCONTO_INVALIDO: 'O desconto não pode passar do valor da venda.',
  DESCRICAO_OBRIGATORIA: 'Escreva o nome da peça.',
  ITENS_INVALIDOS: 'Coloque pelo menos uma peça na venda.',
  DATA_FUTURA: 'A data não pode ser depois de hoje.',
  DATA_INVALIDA: 'Confira a data.',
  DESTINO_OBRIGATORIO: 'Escolha o que fazer com o valor já pago.',
  FORMA_INVALIDA: 'Escolha uma forma de pagamento.',
  FORMA_REPETIDA: 'Já existe uma forma de pagamento com esse nome.',
  TAXA_INVALIDA: 'A taxa precisa ficar entre 0% e 50%.',
  TIPO_INVALIDO: 'Escolha o tipo da forma de pagamento.',
  ALERTA_INVALIDO: 'O aviso de desconto precisa ficar entre 1% e 100%.',
  MENSAGEM_VAZIA: 'Escreva as mensagens de cobrança e de comprovante.',
  VALOR_INVALIDO: 'Escreva um valor maior que zero.',
  VALOR_ACIMA_DO_SALDO: 'O valor é maior do que falta receber.',
  NADA_A_RECEBER: 'Esta venda já está paga.',
  JA_ANULADO: 'Este pagamento já foi anulado.',
  NAO_E_RECEBIMENTO: 'Só dá para anular pagamentos recebidos.',
  NAO_E_VENDA: 'Só dá para corrigir vendas.',
  PRAZO_DESFAZER_PASSOU: 'Já passou uma hora. Para desfazer agora, use "Cancelar venda".',
  PRODUTO_ARQUIVADO: 'Esta peça está arquivada. Desarquive para vender.',
  PRODUTO_INVALIDO: 'Não encontramos uma das peças. Escolha de novo.',
  VENDA_CANCELADA: 'Esta venda está cancelada.',
  VENDA_JA_CANCELADA: 'Esta venda já foi cancelada.',
  VENDA_COM_DEVOLUCAO: 'Esta venda tem devolução, então não pode ser cancelada inteira.',
  ESTOQUE_MUDOU: 'A quantidade desta peça mudou enquanto você conferia. Confira de novo.',
  ESTOQUE_INSUFICIENTE: 'Não há tantas peças em estoque. Confira a quantidade.',
  MOTIVO_OBRIGATORIO: 'Conte o que aconteceu. Exemplo: quebrou, perdi, veio com defeito.',
  NADA_MUDOU: 'A quantidade contada é a mesma que já está no sistema. Nada para ajustar.',
  CONFIRMACAO_NECESSARIA: 'Confirme a mudança antes de salvar.',
  CATEGORIA_REPETIDA: 'Já existe uma categoria com este nome.',
  CATEGORIA_MAE_INVALIDA: 'Uma categoria só pode ficar dentro de uma categoria principal.',
  FORNECEDOR_REPETIDO: 'Já existe um fornecedor com este nome.',
  TELEFONE_INVALIDO: 'Confira o telefone. Exemplo: (48) 99999-1234',
  ANIVERSARIO_INVALIDO: 'Confira o aniversário: esse dia não existe nesse mês.',
  TUTORIAL_INVALIDO: 'Não consegui guardar onde você parou no tutorial. Você pode continuar normalmente.',
  FOTO_FALHOU: 'Não consegui enviar a foto. O produto continua salvo. Toque em "Tentar de novo".',
  FOTO_INVALIDA: 'Não consegui enviar a foto. O produto continua salvo. Toque em "Tentar de novo".',
  BACKUP_PEDIDO_RECENTE: 'Uma cópia foi pedida há pouco. Espere uma hora para pedir outra.',
  BACKUP_NAO_ACIONADO: 'Não consegui começar a cópia agora. Seus dados continuam no sistema. Toque em "Tentar de novo".',
  FOTO_FORMATO: 'Esta foto não pôde ser aberta. Escolha uma foto em JPEG, PNG ou WebP.',
  // Importação (Fase 4, seção 16)
  IMPORTACAO_EM_ANDAMENTO: 'Você já tem uma planilha em revisão. Continue ou descarte antes de escolher outra.',
  IMPORTACAO_FECHADA: 'Esta importação já foi concluída ou descartada. Volte para a lista e comece de novo.',
  IMPORTACAO_NAO_CONCLUIDA: 'Esta importação ainda não foi concluída. Conclua antes de desfazer.',
  LINHAS_INVALIDAS: 'Não consegui guardar estas linhas. Escolha o arquivo de novo.',
  BLOCO_GRANDE: 'Não consegui guardar as linhas de uma vez. Toque em "Tentar de novo".',
  LIMITE_LINHAS: 'A planilha passa de 2.000 linhas. Divida em partes menores.',
  DECISAO_INVALIDA: 'Não consegui usar esta escolha nesta linha. Confira a linha e tente de novo.',
  NADA_PARA_IMPORTAR: 'Nada para importar: todas as linhas estão marcadas como ignorar.',
  LINHAS_COM_PROBLEMA: 'Ainda há linhas com problemas para corrigir antes de concluir.',
  DECISAO_PENDENTE: 'Ainda há linhas repetidas sem decisão. Escolha o que fazer com elas antes de concluir.',
  ARQUIVO_GRANDE: 'Esta planilha tem mais de 5 MB. Divida em partes menores e importe uma de cada vez.',
  PLANILHA_SEM_CABECALHO: 'Não encontrei os nomes das colunas na primeira linha. Baixe o modelo e use a mesma primeira linha.',
  PLANILHA_SEM_LINHAS: 'A planilha não tem nenhuma linha para importar. Preencha abaixo do cabeçalho e tente de novo.',
  // Financeiro, devoluções e relatórios (Fase 5)
  DESCRICAO_INVALIDA: 'Escreva o que é este lançamento, com até 200 letras.',
  LANCAMENTO_EXCLUIDO: 'Este lançamento já foi excluído. Volte para a lista.',
  PAGAMENTO_FUTURO: 'A data de pagamento não pode ser depois de hoje.',
  ITENS_INVALIDOS_DEVOLUCAO: 'Escolha pelo menos uma peça que voltou.',
  MOTIVO_INVALIDO: 'Escolha o motivo da devolução.',
  VENDA_SEM_ITENS: 'Marque pelo menos uma peça para devolver.',
  DEVOLUCAO_ACIMA_DO_VENDIDO: 'A quantidade passa do que ainda pode ser devolvido nesta venda. Confira e tente de novo.',
  TROCA_JA_VINCULADA: 'Esta troca já foi usada em outra venda.',
  TROCA_INVALIDA: 'Não consegui ligar esta troca à venda nova. Confira a cliente da venda.',
  PERIODO_INVALIDO: 'A data inicial precisa ser antes da final.',
};

const GENERICA = 'Não consegui salvar agora. Seus dados continuam na tela. Toque em "Tentar de novo".';
const GENERICA_LEITURA = 'Não consegui carregar agora. Toque em "Tentar de novo".';

export function mensagemDeErro(codigo: string, tipo: 'gravar' | 'ler' = 'gravar'): string {
  return MENSAGENS[codigo] ?? (tipo === 'ler' ? GENERICA_LEITURA : GENERICA);
}

/** Erro com código, vindo do banco, do login ou da rede. */
export class ErroApp extends Error {
  /** detalhes: o JSON que o banco manda junto (ex.: SEM_ESTOQUE lista as peças; TOTAL_MUDOU traz o total novo). */
  constructor(readonly codigo: string, detalhe?: string, readonly detalhes?: unknown) {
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
