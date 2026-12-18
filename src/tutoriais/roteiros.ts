import type { Tutorial } from './tipos';

const MENU_CLIENTES = ['menu-clientes', 'menu-mais'];
const MENU_PRODUTOS = ['menu-produtos', 'menu-mais'];
const RASCUNHO_VENDA = 'rascunho-nova-venda-v1';

/** Roteiros T-00 a T-09 (15.4). Textos curtos, em tom de conversa (5.2). */
export const TUTORIAIS: Tutorial[] = [
  {
    id: 'T-00', versao: 1, nome: 'Conhecer o sistema', minutos: 1,
    passos: [
      { alvo: [], titulo: 'Boas-vindas', texto: 'Olá! Este é o novo lugar da sua agenda. Vou mostrar onde fica cada coisa.', tipo: 'explicar',
        botoes: [{ texto: 'Vamos lá', acao: 'avancar' }, { texto: 'Agora não', acao: 'sair' }] },
      { alvo: ['inicio-nova-venda', 'menu-nova-venda'], rota: '/', titulo: 'Nova venda', texto: 'Aqui você anota uma venda. É o botão que você mais vai usar.', tipo: 'explicar' },
      { alvo: 'inicio-receber', rota: '/', titulo: 'A receber', texto: 'Aqui aparece quanto suas clientes ainda devem.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: MENU_CLIENTES, titulo: 'Clientes', texto: 'Aqui ficam suas clientes e tudo o que cada uma comprou.', tipo: 'explicar' },
      { alvo: MENU_PRODUTOS, titulo: 'Produtos', texto: 'Aqui ficam suas peças, com preço e quantidade.', tipo: 'explicar' },
      { alvo: 'botao-ajuda', titulo: 'Ajuda', texto: 'Ficou em dúvida? Toque em Ajuda. Eu mostro o caminho na própria tela.', tipo: 'explicar' },
      { alvo: [], titulo: 'Pronto!', texto: 'Pronto! Quer cadastrar sua primeira peça agora?', tipo: 'explicar',
        botoes: [{ texto: 'Quero', acao: { iniciar: 'T-01' } }, { texto: 'Depois', acao: 'concluir' }] },
    ],
  },
  {
    id: 'T-01', versao: 1, nome: 'Cadastrar uma peça', minutos: 2,
    passos: [
      { alvo: 'produtos-novo', rota: '/produtos', titulo: 'Nova peça', texto: 'Toque aqui para cadastrar uma peça.', tipo: 'clicar' },
      { alvo: 'produto-foto', titulo: 'Foto', texto: 'Se quiser, tire uma foto. Pode deixar para depois.', tipo: 'explicar', opcional: true, seAusente: 'pular' },
      { alvo: 'produto-nome', titulo: 'Nome', texto: 'Escreva um nome fácil de lembrar. Exemplo: Anel Solitário.', tipo: 'preencher' },
      { alvo: 'produto-categoria', titulo: 'Tipo da peça', texto: 'Escolha o tipo da peça.', tipo: 'clicar' },
      { alvo: 'produto-preco', titulo: 'Preço', texto: 'Por quanto você vende? Pode escrever só 150.', tipo: 'preencher' },
      { alvo: 'produto-quantidade', titulo: 'Quantidade', texto: 'Quantas você tem? Use os botões de mais e menos.', tipo: 'explicar' },
      { alvo: 'produto-mais', titulo: 'Mais dados', texto: 'Aqui ficam dados opcionais, como o preço de custo. Não precisa preencher agora.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'produto-salvar', titulo: 'Guardar', texto: 'Para guardar, o botão é este. Esta peça é de verdade ou foi só treino?', tipo: 'decidir_salvar' },
    ],
  },
  {
    id: 'T-02', versao: 1, nome: 'Anotar uma venda', minutos: 3,
    passos: [
      { alvo: ['inicio-nova-venda', 'menu-nova-venda'], rota: '/', titulo: 'Nova venda', texto: 'Toque em Nova venda.', tipo: 'clicar' },
      { alvo: 'venda-busca-peca', titulo: 'Procurar a peça', texto: 'Escreva parte do nome da peça e toque nela quando aparecer.', tipo: 'explicar' },
      { alvo: 'venda-avulsa', titulo: 'Peça sem cadastro', texto: 'Se a peça não estiver cadastrada, use este botão.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'venda-pecas', titulo: 'Conferir', texto: 'Confira a peça, a quantidade e o preço.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'venda-cliente', titulo: 'Cliente', texto: 'Escolha a cliente. Se for nova, você cadastra aqui mesmo.', tipo: 'explicar', opcional: true, seAusente: 'pular' },
      { alvo: 'venda-pagamento', titulo: 'Pagamento', texto: 'Ela pagou tudo, uma parte, ou vai pagar depois?', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'venda-forma', titulo: 'Forma', texto: 'Como ela pagou?', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'venda-total', titulo: 'Total', texto: 'Veja aqui o total e quanto fica faltando.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'venda-confirmar', titulo: 'Guardar', texto: 'Este botão guarda a venda. Foi de verdade ou só treino?', tipo: 'decidir_salvar',
        aoTreinar: () => { localStorage.removeItem(RASCUNHO_VENDA); } },
    ],
  },
  {
    id: 'T-03', versao: 1, nome: 'Receber de uma cliente', minutos: 2,
    requisito: 'Este tutorial fica disponível depois da sua primeira venda a prazo',
    passos: [
      { alvo: 'menu-receber', titulo: 'A receber', texto: 'Toque em A receber.', tipo: 'clicar' },
      { alvo: 'receber-grupo-atrasados', titulo: 'Atrasados', texto: 'Quem está com pagamento atrasado aparece primeiro.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'receber-linha-receber', titulo: 'Receber', texto: 'Quando a cliente pagar, toque em Receber.', tipo: 'clicar', seAusente: 'encerrar' },
      { alvo: 'receber-valor', titulo: 'Valor', texto: 'Confira o valor. Se ela pagou só uma parte, mude aqui.', tipo: 'explicar' },
      { alvo: 'receber-forma', titulo: 'Forma', texto: 'Escolha como ela pagou.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'receber-confirmar', titulo: 'Anotar', texto: 'Este botão anota o pagamento. Como é só uma demonstração, não vou salvar.', tipo: 'explicar' },
    ],
  },
  {
    id: 'T-04', versao: 1, nome: 'Cadastrar uma cliente', minutos: 2,
    passos: [
      { alvo: 'clientes-novo', rota: '/clientes', titulo: 'Nova cliente', texto: 'Toque aqui para cadastrar uma cliente.', tipo: 'clicar' },
      { alvo: 'cliente-nome', titulo: 'Nome', texto: 'Escreva o nome como você chama ela. Exemplo: Ana da farmácia.', tipo: 'preencher' },
      { alvo: 'cliente-telefone', titulo: 'Telefone', texto: 'Coloque o telefone com DDD. Pode deixar para depois.', tipo: 'explicar' },
      { alvo: 'cliente-whatsapp', titulo: 'WhatsApp', texto: 'Marque se esse número tem WhatsApp. Assim você cobra com um toque.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'cliente-mais', titulo: 'Mais dados', texto: 'Aqui ficam aniversário, endereço e observações. Não precisa agora.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'cliente-salvar', titulo: 'Guardar', texto: 'Este botão guarda a cliente. Ela é de verdade ou foi só treino?', tipo: 'decidir_salvar' },
    ],
  },
  {
    id: 'T-05', versao: 1, nome: 'Ver e ajustar o estoque', minutos: 2,
    passos: [
      { alvo: 'produtos-busca', rota: '/produtos', titulo: 'Procurar', texto: 'Escreva parte do nome para achar a peça.', tipo: 'explicar' },
      { alvo: 'produto-linha', titulo: 'Abrir a peça', texto: 'Toque na peça para ver os detalhes.', tipo: 'clicar', seAusente: 'encerrar' },
      { alvo: 'produto-quantidade-detalhe', titulo: 'Quantidade', texto: 'Aqui está quantas você tem agora.', tipo: 'explicar' },
      { alvo: 'produto-ajustar', titulo: 'Ajustar', texto: 'Se a contagem não bate, toque aqui.', tipo: 'clicar' },
      { alvo: 'ajuste-tipo', titulo: 'Motivo', texto: 'Diga o que aconteceu: chegou peça, perdeu, ou você contou de novo.', tipo: 'explicar' },
      { alvo: 'ajuste-salvar', titulo: 'Guardar', texto: 'Este botão guarda o ajuste. Como é só uma demonstração, não vou salvar.', tipo: 'explicar' },
    ],
  },
  {
    id: 'T-06', versao: 1, nome: 'Cadastrar várias peças seguidas', minutos: 2,
    passos: [
      { alvo: 'produtos-serie', rota: '/produtos', titulo: 'Várias peças', texto: 'Tem muitas peças para cadastrar? Toque aqui.', tipo: 'clicar' },
      { alvo: 'serie-categoria', titulo: 'Tipo', texto: 'Escolha o tipo. Ele vale para todas as peças desta vez.', tipo: 'explicar' },
      { alvo: 'serie-comecar', titulo: 'Começar', texto: 'Toque para começar.', tipo: 'clicar' },
      { alvo: 'serie-nome', titulo: 'Nome', texto: 'Escreva o nome da peça.', tipo: 'explicar' },
      { alvo: 'serie-preco', titulo: 'Preço', texto: 'Coloque o preço de venda.', tipo: 'explicar' },
      { alvo: 'serie-salvar', titulo: 'Próxima', texto: 'Este botão guarda e já abre a próxima peça.', tipo: 'explicar' },
      { alvo: 'serie-ultimas', titulo: 'Últimas', texto: 'Aqui aparecem as últimas que você guardou.', tipo: 'explicar', seAusente: 'pular' },
    ],
  },
  {
    id: 'T-07', versao: 1, nome: 'Trazer produtos de uma planilha', minutos: 3,
    passos: [
      { alvo: 'importar-modelo', rota: '/importar/produtos', titulo: 'Modelo', texto: 'Se quiser, baixe o modelo de planilha e preencha nele.', tipo: 'explicar' },
      { alvo: 'importar-arquivo', titulo: 'Arquivo', texto: 'Escolha a sua planilha. Eu continuo quando ela abrir.', tipo: 'clicar' },
      { alvo: 'importar-colunas', titulo: 'Colunas', texto: 'Confira o que cada coluna da planilha quer dizer.', tipo: 'explicar', seAusente: 'encerrar' },
      { alvo: 'importar-resumo', titulo: 'Problemas', texto: 'Aqui aparecem as linhas com problema e as peças repetidas.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'importar-concluir', titulo: 'Concluir', texto: 'Este botão traz as peças. Nada muda antes de você tocar nele.', tipo: 'explicar', seAusente: 'pular' },
    ],
  },
  {
    id: 'T-08', versao: 1, nome: 'Corrigir ou cancelar uma venda', minutos: 2,
    passos: [
      { alvo: 'menu-vendas', rota: '/vendas', titulo: 'Vendas', texto: 'Aqui ficam todas as vendas.', tipo: 'explicar' },
      { alvo: 'vendas-item', titulo: 'Abrir a venda', texto: 'Toque na venda que quer mudar.', tipo: 'clicar', seAusente: 'encerrar' },
      { alvo: 'venda-corrigir', titulo: 'Corrigir', texto: 'Errou alguma coisa? Corrija aqui. Fica tudo anotado.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'venda-devolver', titulo: 'Devolver', texto: 'A cliente quer trocar ou devolver? É por aqui.', tipo: 'explicar', seAusente: 'pular' },
      { alvo: 'venda-cancelar', titulo: 'Cancelar', texto: 'Para cancelar a venda inteira, use este. Como é demonstração, não vou tocar.', tipo: 'explicar', seAusente: 'pular' },
    ],
  },
  {
    id: 'T-09', versao: 1, nome: 'Entender o dinheiro', minutos: 2,
    passos: [
      { alvo: 'financeiro-vendido', rota: '/financeiro', titulo: 'Vendido', texto: 'Quanto você vendeu no período, pago ou não.', tipo: 'explicar' },
      { alvo: 'financeiro-recebido', titulo: 'Recebido', texto: 'Quanto entrou de verdade no caixa.', tipo: 'explicar' },
      { alvo: 'financeiro-falta', titulo: 'Falta receber', texto: 'Quanto suas clientes ainda devem.', tipo: 'explicar' },
      { alvo: 'financeiro-lucro', titulo: 'Lucro', texto: 'O que sobrou depois do custo das peças e das despesas.', tipo: 'explicar' },
      { alvo: 'relatorios-cartoes', rota: '/relatorios', titulo: 'Relatórios', texto: 'Aqui você vê tudo em detalhe e pode imprimir ou baixar.', tipo: 'explicar' },
    ],
  },
];

export function tutorialPorId(id: string): Tutorial | undefined { return TUTORIAIS.find((t) => t.id === id); }
