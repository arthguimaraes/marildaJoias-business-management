# MASTER_SPECIFICATION — Sistema de Gestão Comercial para Joias e Óculos

| | |
|---|---|
| Versão | 1.1. Mudança: aplicativo para Windows com instalador `.exe` (17.4) e PWA desde a Fase 0 |
| Data | 17/12/2026 |
| Destinatário | Claude Code, responsável pela implementação |
| Estado do projeto | Especificação concluída. Nenhum código de aplicação foi escrito. |
| Idioma do produto | Português do Brasil, em toda a interface |

## 0. Como ler este documento

Este arquivo é a referência central do projeto e não depende de nenhuma conversa anterior. Leia-o inteiro antes de começar. A seção 24 traz as instruções de trabalho.

### 0.1 Classificação das afirmações

| Marca | Significado | O que fazer |
|---|---|---|
| **[C]** | Requisito confirmado pelo responsável do projeto | Implementar |
| **[S]** | Sugestão recomendada, derivada da análise | Implementar como descrito, salvo recusa do responsável |
| **[T]** | Decisão técnica tomada neste documento | Seguir. Para mudar, registrar um ADR (seção 24) |
| **[H]** | Hipótese sobre o negócio | Implementar como descrito e validar com a dona antes do marco indicado na seção 23 |

Quando um item não tem marca, herda a marca do título em que está. Sem marca em nenhum dos dois, trate como **[T]**.

### 0.2 Vocabulário

| Termo | Significado neste documento |
|---|---|
| Dona | A usuária principal, proprietária do negócio |
| Suporte | O responsável técnico, filho da dona. Também tem acesso ao sistema |
| Peça avulsa | Item vendido sem estar cadastrado como produto |
| Entrada | Parte do valor paga no ato da venda |
| Saldo | O que ainda falta receber de uma venda |
| Saldo anterior | Dívida que já existia na agenda de papel antes do sistema |
| Crédito da cliente | Valor que a loja deve à cliente, para usar em outra compra |
| Vendido | Valor das vendas do período, pagas ou não |
| Recebido | Dinheiro que entrou no período |
| RPC | Função do PostgreSQL chamada pelo navegador, que executa uma operação inteira em uma transação |

Todo valor em dinheiro é guardado e calculado em **centavos, como número inteiro**. R$ 150,00 é `15000`.

### 0.3 Ordem de prioridade quando houver conflito [C]

1. Integridade dos dados (nenhuma venda perdida, duplicada ou com saldo errado).
2. Simplicidade para a dona.
3. Velocidade no notebook antigo.
4. Riqueza de funcionalidades.
5. Efeito visual.

---

## 1. Visão geral do produto

Sistema de gestão comercial para uma única loja e duas pessoas usuárias. No notebook, é um **aplicativo do Windows instalado por `.exe`**; no celular, um aplicativo instalado pela web (PWA). Os dois abrem o mesmo sistema e os mesmos dados. Substitui a agenda de papel em que hoje são anotados vendas, clientes, produtos e pagamentos.

O produto responde, em poucos segundos, às perguntas que hoje exigem folhear a agenda:

1. Quem me deve, quanto, e desde quando?
2. O que esta cliente já comprou?
3. Quanto vendi hoje e neste mês? Quanto disso já entrou?
4. Tenho esta peça? Por quanto?

Módulos: Início, Vendas, A receber, Clientes, Produtos e estoque, Financeiro, Relatórios, Ajuda com tutoriais guiados, Ajustes. Em segundo plano: backup automático verificado.

### 1.1 Fora do escopo da versão 1 [S]

| Item | Motivo |
|---|---|
| Emissão de nota fiscal e obrigações tributárias | Exige certificado, integração fiscal e orientação de contador (D-12) |
| Loja virtual, catálogo público | Outro produto |
| Cobrança automática (PIX com baixa, boleto, maquininha integrada) | Custo e complexidade; o registro manual leva dois toques |
| Envio automático de mensagens no WhatsApp | Exige API paga. O sistema abre a conversa com o texto pronto e a dona envia |
| Venda sem internet com sincronização posterior | Risco de conflito de estoque e saldo. Ver 12.7 |
| Leitura de fotos por IA dentro do sistema | Ver 16.8 |
| Vários estabelecimentos ou venda do sistema a terceiros | Não há essa necessidade |
| Etiquetas com código de barras | Candidata à versão 2. O campo código já existe |

---

## 2. Contexto do negócio

### 2.1 Confirmado [C]

- A dona vende principalmente joias e, em segundo lugar, óculos de sol.
- Ela administra quase tudo em uma agenda física.
- Possui muitos produtos. Cadastrar um por um levaria dias e não é aceitável.
- Tem mais de 60 anos e pouca familiaridade com tecnologia.
- Precisa operar sozinha, sem perguntar a ninguém onde clicar.
- O computador principal é um notebook Intel Core i5 de 4ª geração, 8 GB de RAM e SSD.
- O sistema também deve funcionar em celulares Android e iPhone, tablets e outros computadores.
- O responsável técnico informou que ela mantém um showroom físico de joias em Tubarão, SC.

### 2.2 Hipóteses a validar [H]

| ID | Hipótese | Consequência no projeto |
|---|---|---|
| H-01 | Parte das vendas é paga depois ou em parcelas combinadas direto com a loja | "A receber" é módulo de primeiro nível |
| H-02 | Muitas joias são peças únicas, com quantidade 1 | O aviso de estoque baixo é opcional por produto (RN-12) |
| H-03 | A dona atende com a tela visível para a cliente | Custos e lucro nunca aparecem na venda; há botão "Esconder valores" |
| H-04 | Há dívidas em aberto anotadas na agenda | Existe o registro de saldo anterior (RF-35) |
| H-05 | Ela trabalha sozinha, sem vendedoras | Só dois papéis de acesso, sem comissão |
| H-06 | O volume fica abaixo de 5.000 produtos, 3.000 clientes e 10.000 vendas por ano | Dimensionamento da seção 18 |
| H-07 | O preço é definido por peça, não por grama de ouro no dia | Preço de venda é um valor fixo do produto |

### 2.3 Necessidades não mencionadas, identificadas na análise [S]

| Situação real | Solução |
|---|---|
| No primeiro dia o catálogo está vazio, mas a cliente está na frente dela | Venda de **peça avulsa**: descrição e preço, sem cadastro (RF-24) |
| A agenda tem dívidas antigas | **Saldo anterior** por cliente (RF-35) |
| O sistema diz "0 no estoque", mas a peça está na mão dela | Pergunta simples que corrige o estoque e segue com a venda (RF-25) |
| A cliente entrega R$ 100 sem dizer de qual compra | Recebimento **por cliente**, distribuído da dívida mais antiga para a mais nova (RF-32) |
| Cliente troca o brinco por um colar mais caro | **Troca** em uma única operação (RF-39) |
| Peça devolvida com defeito | Devolução com destino "não dá para vender", que vira perda (RF-38) |
| Ela errou a venda que acabou de registrar | "Desfazer" logo após salvar e "Corrigir venda" depois (RF-29, RF-30) |
| Não lembra a data da venda que anotou no papel quando faltou luz | Data da venda editável, com aviso quando não for hoje |
| A mesma cliente cadastrada duas vezes | Aviso na hora do cadastro e função de juntar cadastros (RF-19) |
| Cobrar constrange | Mensagem de cobrança gentil pronta para o WhatsApp (RF-34) |
| Cartão em 6 vezes não é dívida da cliente com a loja | O sistema separa "parcelado no cartão" de "parcelado comigo" (RN-08) |
| Taxa da maquininha reduz o ganho | Taxa opcional por forma de pagamento, usada só no lucro estimado |
| Comprar mercadoria não é prejuízo do mês | Regra que evita contar o custo duas vezes (RN-21) |
| Internet cai no meio da venda | A venda em preenchimento não se perde (12.7) |
| Cliente leva peças para provar em casa | Módulo opcional de condicional, dependente de D-02 (7.11) |

---

## 3. Público-alvo e perfil de utilização

### 3.1 Dona (papel `dona`)

- Usa o sistema todos os dias, principalmente no notebook, muitas vezes com uma cliente à frente.
- Conhece o próprio negócio muito bem e o computador muito pouco. Não reconhece termos como "sincronizar", "upload", "registro", "parâmetro", "exportar".
- Pode ter visão cansada, usar óculos de leitura e ter menos precisão no mouse e no toque. São premissas de projeto para a faixa etária, não informações sobre ela.
- Receio típico: "se eu clicar errado, apago tudo". O sistema precisa mostrar que quase tudo pode ser desfeito.

### 3.2 Suporte (papel `suporte`)

- Configura o sistema, acompanha backups e restaurações, corrige problemas e ajuda na carga inicial.
- Acessa a tela Diagnóstico e as ações técnicas, que a dona não vê.

### 3.3 Cenários de uso que orientam o projeto

1. **Venda no balcão:** cliente escolhe um anel, paga metade no PIX e o resto no mês seguinte. Meta: até 60 segundos.
2. **Recebimento rápido:** cliente passa só para pagar R$ 80. Meta: até 20 segundos.
3. **Consulta por telefone:** "quanto eu ainda devo?". Meta: até 10 segundos a partir do Início.
4. **Chegada de mercadoria:** 60 peças novas. Meta: até 20 segundos por peça no cadastro em série, ou planilha.
5. **Fim do dia:** olhar quanto vendeu e quanto entrou, na tela inicial, sem clicar.

---

## 4. Objetivos do sistema

| # | Objetivo | Como saber que foi atingido |
|---|---|---|
| O-1 | Aposentar a agenda | 30 dias seguidos sem nenhuma venda anotada só no papel |
| O-2 | Autonomia | A dona conclui as 6 tarefas do teste de uso (22.6) sem ajuda |
| O-3 | Rapidez no atendimento | Venda simples em até 60 s e 7 toques |
| O-4 | Clareza financeira | Vendido, recebido e a receber corretos e visíveis no Início |
| O-5 | Dados seguros | Backup verificado há no máximo 3 dias, com restauração ensaiada |
| O-6 | Leveza | Metas da seção 18 medidas no notebook real |
| O-7 | Carga inicial viável | 300 produtos cadastrados em até um dia de trabalho |

---

## 5. Princípios de UX/UI

### 5.1 Regras verificáveis [C para os princípios, T para os números]

| Princípio | Regra concreta |
|---|---|
| Uma coisa por vez | Cada tela tem **um** botão principal. Os demais são secundários |
| Poucos toques | Tarefas frequentes partem do Início. Ver orçamento de toques em 6.4 |
| Botões claros | Altura mínima de 52 px (56 px no botão principal). Texto com verbo e objeto: "Salvar produto", nunca "OK" |
| Área de toque | Mínimo de 48 × 48 px, com 8 px de intervalo |
| Texto legível | Corpo de 18 px, nunca abaixo de 16 px. Altura de linha 1,5. Tamanhos em `rem` |
| Contraste | Texto com no mínimo 4,5:1 (a paleta abaixo supera 5:1). Bordas de campo e ícones com no mínimo 3:1 |
| Não depender de cor | Toda situação tem palavra: "Vencida há 12 dias", "Paga", "Cancelada" |
| Ícones | Sempre acompanhados de texto visível. Exceção única: o X de fechar, com rótulo acessível |
| Sem menu escondido | Não usar menu hambúrguer, menu de três pontos, gesto de arrastar, clique com botão direito nem informação só ao passar o mouse |
| Formulários | Uma coluna. Rótulo acima do campo. Campos opcionais ficam em "Mais informações (opcional)" |
| Previsível | O botão principal fica sempre no mesmo lugar: rodapé da tela, à direita no computador, largura total no celular |
| Sempre há volta | Botão "Voltar" com texto em toda tela interna. Sair de um formulário alterado pergunta "Sair sem salvar?" |
| Desfazer antes de confirmar | Ação reversível é executada e oferece "Desfazer". Só a que mexe com dinheiro, estoque ou exclusão pede confirmação |
| Feedback | Todo toque responde em até 100 ms. Toda gravação termina com uma frase: "Venda salva" |
| Sem pressa | Avisos com ação ficam pelo menos 10 s na tela e pausam com foco ou mouse em cima |

### 5.2 Linguagem

Tom de conversa, frases curtas, "você". O erro diz o que houve e o que fazer, sem culpar.

| Não escrever | Escrever |
|---|---|
| Registro inserido com sucesso | Produto salvo |
| Campo obrigatório | Falta o preço de venda |
| Valor inválido | Escreva o preço só com números. Exemplo: 150 ou 150,90 |
| Erro 500 / Falha na requisição | Não consegui salvar agora. Seus dados continuam na tela. Toque em "Tentar de novo" |
| Sessão expirada | Por segurança, entre de novo. O que você estava fazendo foi guardado |
| Excluir registro permanentemente? | Arquivar "Anel Solitário"? Ele some da lista, e as vendas antigas continuam guardadas |
| Upload / Importar CSV | Escolher foto / Trazer produtos de uma planilha |
| Dashboard / Inadimplentes | Início / Quem está com pagamento atrasado |
| Backup | Cópia de segurança |
| Deslogar | Sair |

Os botões de confirmação repetem a ação: "Cancelar esta venda" e "Não, manter a venda". Nunca "Sim/Não" nem "Cancelar" com dois sentidos.

### 5.3 Identidade visual [S]

Direção: a tela é a vitrine, não a joia. Fundo claro e neutro, muito respiro, uma única cor de marca (ametista) e um fio dourado usado com economia. A sofisticação vem do alinhamento, do espaço e da tipografia, que não custam processamento.

Decisão da responsável — melhorias estéticas leves (fase 0):
- Cartões, painéis e linhas de lista: sombra suave de marca (`0 1px 2px rgb(91 44 116 / .06), 0 4px 12px rgb(91 44 116 / .06)`) e raio 12px, centralizados nas classes `.sombra-card` e `rounded-card` (`src/app/estilos.css`).
- Título da `Pagina`: serifa da marca (`.fonte-marca`) com filete dourado (`h-0.5 w-12 bg-ouro`) abaixo.
- Listas: linhas alternadas em lilás muito claro (`bg-linha-alternada`) e destaque em `:hover`, mantendo contraste AA.
- `EstadoVazio`: SVG inline da joia (mesmo desenho de `public/icones/icone.svg`) em tons claros.
- `Esqueleto`: pulso suave de `opacity` enquanto carregam, no lugar de tela vazia/spinner.
- Menu lateral: item ativo com barra roxa à esquerda, fundo lilás e ícone dourado; `aria-current="page"` mantido.
- `Situacao`: pílulas arredondadas em tons suaves (verde/âmbar/vermelho), sempre com texto.
- `Aviso`: entra deslizando do canto (translate + opacity, 200 ms) com ícone de check animado (stroke-dashoffset); `role="status"`/`aria-live` mantidos.
- `CartaoValor`: valor em `.fonte-marca` grande; rótulo pequeno em caixa alta com tracking largo.
- Login: fundo com gradiente roxo leve e brilho dourado discreto (`radial-gradient`, CSS puro), sem imagem.
- Ícones: traço padronizado em 1.75 e tamanhos 16/20/24.
- Foco visível: contorno roxo + halo (`outline` + `outline-offset`) em botões, links e campos; outline nunca removido sem substituto.

**Cores (tema claro único).** Contrastes calculados pela fórmula da WCAG 2.

| Token | Valor | Uso | Contraste |
|---|---|---|---|
| `--fundo` | `#FAF8FB` | Fundo da página | |
| `--superficie` | `#FFFFFF` | Cartões, campos | |
| `--texto` | `#241B2E` | Texto principal | 15,6 sobre fundo |
| `--texto-2` | `#5A5064` | Texto de apoio | 7,2 sobre fundo |
| `--marca` | `#5B2C74` | Botão principal, item ativo | 10,2 com branco |
| `--marca-forte` | `#47205C` | Botão pressionado | 12,9 com branco |
| `--marca-suave` | `#F1E8F5` | Fundo do item ativo | 10,8 com marca-forte |
| `--sucesso` / fundo | `#1C6B45` / `#E6F4EC` | Pago, salvo | 5,7 |
| `--aviso` / fundo | `#7A4B00` / `#FFF3DC` | Vence hoje, atenção | 6,7 |
| `--perigo` / fundo | `#A3262A` / `#FDECEC` | Vencido, cancelar | 6,4 |
| `--info` / fundo | `#1B4F91` / `#E8F0FA` | Dicas | 7,1 |
| `--borda-campo` | `#85798F` | Contorno de campos | 4,1 |
| `--foco` | `#7B3FA0` | Contorno de foco de 3 px; nos campos, borda roxa com anel suave | 6,9 |
| `--ouro` | `#A9843A` | **Só enfeite**: fio de 2 px sob o nome da loja. Nunca em texto | 3,5 |

**Tipografia.** Atkinson Hyperlegible Next, criada para baixa visão, com licença aberta OFL. Diferencia bem `1`, `l`, `I`, `0` e `O`, o que importa em preços e códigos. Um único arquivo variável latino, hospedado junto da aplicação (cerca de 34 KB), com `font-display: swap`. Valores em dinheiro usam `font-variant-numeric: tabular-nums`.

**Marca.** Logotipo (o mesmo desenho do ícone) e nome da loja em caixa alta, com espaçamento largo, em serifa do próprio sistema (Iowan Old Style, Palatino, Book Antiqua, Georgia), sem baixar fonte. Aparece centralizado no topo de Entrar e Esqueci a senha e no alto da barra lateral, com o fio dourado embaixo. Decisão da responsável.

| Papel | Tamanho | Peso |
|---|---|---|
| Título da tela | 28 px (24 no celular) | 650 |
| Valor em destaque | 32 px (28 no celular) | 650 |
| Título de bloco | 21 px | 600 |
| Corpo, campos, botões | 18 px | 400 / 600 nos botões |
| Apoio | 16 px | 400 |

**Forma.** Espaçamento em múltiplos de 8 px. Cantos de 10 px. Separação por espaço e linha de 1 px; sombra só em diálogos. Sem gradiente, desfoque de fundo, vídeo ou ilustração animada.

**Movimento.** No máximo 150 ms, desligado com `prefers-reduced-motion`. Troca de aba: conteúdo entra com `opacity` e `transform`. Botões afundam ao serem pressionados (`transform`). Campos: borda e anel de foco roxos entram e saem com transição de cor e `box-shadow`. Diálogos e avisos: só `opacity` e `transform`. Decisão da responsável.

**Tamanho do texto.** Em Ajustes: Normal (18 px), Grande (20 px) e Muito grande (23 px), alterando a raiz `rem`. Nenhuma tela pode quebrar no maior tamanho.

### 5.4 Componentes obrigatórios

Criar uma vez e reutilizar: `Botao`, `CampoTexto`, `CampoDinheiro`, `CampoQuantidade` (botões − e + grandes), `CampoData` (atalhos Hoje e Ontem), `CampoTelefone`, `Escolha` (opções como botões grandes, no lugar de lista suspensa quando houver até 8), `BuscaComLista`, `ItemDeLista`, `CartaoValor`, `Situacao`, `Confirmacao`, `Aviso` (com ação), `EstadoVazio`, `EstadoErro`, `Esqueleto`, `BarraSimples`, `Pagina`.

`CampoDinheiro`: a pessoa digita naturalmente. `150` vira `R$ 150,00` ao sair do campo; `150,9` vira `R$ 150,90`; `1.250,00` é aceito. Não usar máscara que preenche da direita para a esquerda.

`EstadoVazio` sempre ensina o próximo passo: "Você ainda não tem produtos. [Cadastrar o primeiro] [Trazer de uma planilha]".

---

## 6. Mapa de navegação

### 6.1 Estrutura

```
Entrar (/entrar)
└── Início (/)
    ├── Vendas (/vendas)
    │   ├── Nova venda (/vendas/nova)
    │   └── Detalhe (/vendas/:id) → Receber · Corrigir · Devolver ou trocar · Cancelar
    ├── A receber (/a-receber)
    ├── Clientes (/clientes)
    │   ├── Novo (/clientes/novo)
    │   └── Ficha (/clientes/:id) → Receber pagamento · Nova venda · Editar
    ├── Produtos (/produtos)
    │   ├── Novo (/produtos/novo) · Em série (/produtos/serie)
    │   ├── Detalhe (/produtos/:id) → Ajustar estoque · Duplicar · Editar
    │   └── Trazer de planilha (/importar/produtos e /importar/clientes)
    ├── Financeiro (/financeiro) → Despesas e outras receitas
    ├── Relatórios (/relatorios e /relatorios/:nome)
    ├── Ajuda (/ajuda)
    └── Ajustes (/ajustes) → Loja · Categorias · Formas de pagamento · Fornecedores
                             · Cópia de segurança · Tamanho do texto · Diagnóstico (só suporte)
```

Toda tela tem endereço próprio. O botão Voltar do navegador e do Android funciona sempre e preserva busca, filtro e posição da lista.

### 6.2 Computador e tablet deitado (largura a partir de 1024 px)

Barra lateral fixa de 232 px com ícone e texto: **Início, Vendas, A receber, Clientes, Produtos, Financeiro, Relatórios**. No rodapé da barra, **Ajustes**. No topo de todas as telas, à direita, o botão **"Ajuda"** escrito por extenso e, ao lado do nome da loja, o botão **"Nova venda"**.

```
┌───────────────┬──────────────────────────────────────────────────────┐
│ Nome da loja  │ Bom dia, [nome]!            [+ Nova venda]  [? Ajuda] │
│ ───── (ouro)  ├──────────────────────────────────────────────────────┤
│ ▪ Início      │ ┌ Vendido hoje ┐ ┌ Vendido no mês ┐ ┌ A receber ───┐ │
│   Vendas      │ │ R$ 480,00    │ │ R$ 6.230,00    │ │ R$ 1.940,00  │ │
│   A receber   │ │ 3 vendas     │ │ 41 vendas      │ │ R$ 320 atras.│ │
│   Clientes    │ └──────────────┘ └ Recebido 4.290 ┘ └──────────────┘ │
│   Produtos    │ O que você quer fazer?                               │
│   Financeiro  │ [Cadastrar produto] [Cadastrar cliente] [Ver estoque]│
│   Relatórios  │ [Ver clientes]      [Ver vendas]                     │
│               │ Para receber agora            Últimas vendas         │
│               │ Maria S. 80,00 venceu ontem   14h20 Ana  R$ 150 Paga │
│   Ajustes     │ [Ver todas]                   [Ver todas]            │
└───────────────┴──────────────────────────────────────────────────────┘
```

### 6.3 Celular e tablet em pé (abaixo de 1024 px)

Barra inferior fixa com cinco itens, ícone e texto: **Início · Vendas · Nova venda · A receber · Mais**. "Nova venda" fica no centro, preenchida com a cor da marca. "Mais" abre uma **página** (não uma gaveta) com botões grandes: Clientes, Produtos, Financeiro, Relatórios, Ajuda, Ajustes. "Ajuda" também fica no topo de todas as telas.

Dentro de fluxos (nova venda, cadastro), a barra inferior dá lugar ao botão principal da tela.

### 6.4 Orçamento de toques

Contado a partir do Início, sem contar a digitação. Campo com foco automático não conta como toque.

| Tarefa | Máximo |
|---|---|
| Venda de 1 produto, paga à vista, sem cliente | 5 |
| Venda de 1 produto para cliente existente, com entrada e saldo | 8 |
| Receber de uma cliente que aparece no Início | 3 |
| Saber quanto uma cliente deve | 2 |
| Cadastrar produto com os campos obrigatórios | 4 |
| Consultar quantidade e preço de uma peça | 2 |
| Iniciar um tutorial | 2 |

---

## 7. Descrição detalhada das funcionalidades

Os requisitos numerados estão na seção 8. Aqui está o comportamento das telas.

### 7.1 Entrar

Campos: usuário (lembrado no aparelho) e senha. O usuário é um nome curto ligado ao e-mail da conta (`marildajoias` para a dona, `admin` para o suporte); um e-mail completo também é aceito. Usuário desconhecido recebe a mesma mensagem de senha errada. Senha com botão "Mostrar senha". A sessão fica ativa no aparelho, sem pedir senha todo dia. Não existe cadastro público: as duas contas são criadas pelo suporte. "Esqueci a senha" envia um código por e-mail (D-06) e mostra o telefone do suporte como alternativa.

### 7.2 Início

Tudo vem de **uma única** RPC (`painel_inicial`). De cima para baixo:

1. Saudação e botão **Nova venda**.
2. Três cartões: **Vendido hoje** (valor e quantidade), **Vendido no mês** (valor, quantidade e recebido no mês) e **A receber** (total e quanto está atrasado). Cada cartão leva ao detalhe.
3. Atalhos grandes: Cadastrar produto, Cadastrar cliente, Ver estoque, Ver clientes, Ver vendas. Os totais cadastrados aparecem como legenda do atalho ("Ver clientes · 182"), sem ocupar um cartão.
4. **Para receber agora:** até 5 parcelas vencidas ou que vencem em 7 dias, com botão "Receber" em cada linha.
5. **Últimas vendas:** 5 linhas.
6. **Avisos**, só quando houver: produtos acabando, contas a pagar em 7 dias, aniversariantes da semana, cópia de segurança atrasada. No máximo uma linha por aviso, cada uma com link.
7. **Mais vendidos no mês:** 3 itens em texto.

"Esconder valores" (ícone de olho com texto) troca os números por "•••" em Início e Financeiro. A escolha fica guardada no aparelho.

No primeiro uso, com a base vazia, os itens 4 a 7 dão lugar ao bloco "Vamos começar" com três passos: cadastrar ou trazer produtos, cadastrar clientes, anotar quem já deve.

### 7.3 Produtos

**Lista.** Busca com foco automático no computador. Filtros como botões visíveis: categoria, "Acabando", "Acabou", "Arquivados". Cada linha: miniatura, nome, categoria e tamanho, preço, quantidade em palavras ("3 em estoque", "Acabou"). Trinta por vez, com botão "Mostrar mais".

**Cadastro.**

| Campo | Obrigatório | Comportamento |
|---|---|---|
| Foto | Não | Botões "Tirar foto" e "Escolher foto". Pode ficar para depois |
| Nome | Sim | Sugere nomes já usados |
| Categoria | Sim | Botões grandes. Lembra a última usada |
| Preço de venda | Sim | `CampoDinheiro` |
| Quantidade | Sim | Começa em 1 |
| **Mais informações (opcional)** | | Bloco fechado, com o título explicando o conteúdo |
| Preço de custo | Não | Ajuda: "Só você vê. Serve para calcular seu lucro" |
| Código | Não | Gerado pelo sistema, editável |
| Tamanho, Material | Não | Texto com sugestões já usadas. Ex.: aro 16, ouro 18k, prata |
| Avisar quando restarem | Não | Vazio significa "não avisar" (peça única) |
| Fornecedor | Não | Escolher ou criar na hora |
| Descrição, Observações | Não | Texto livre |

Data de cadastro é automática. Após salvar: "Produto salvo" com as ações **Cadastrar outro parecido**, **Cadastrar outro** e **Ver produto**.

**Cadastro em série** (`/produtos/serie`), para quando não há planilha. Escolhe-se uma vez a categoria, e opcionalmente fornecedor e material. Depois, para cada peça: foto (opcional), nome, preço, quantidade e "Salvar e ir para a próxima". A tela mostra as últimas 5 salvas, com "Corrigir" em cada uma. O foco volta sozinho para o primeiro campo. O envio da foto segue em segundo plano e não trava a peça seguinte; uma foto que falhar fica listada com "Tentar de novo".

**Duplicar** copia tudo, menos quantidade, código e foto, e abre o formulário com o nome selecionado.

**Detalhe.** Foto, preço, quantidade, dados, botões **Ajustar estoque**, **Editar**, **Duplicar**, e o histórico em frases: "12/12 · Vendido 1 para Maria Souza · ficaram 2".

**Ajustar estoque.** Pergunta "O que aconteceu?" com botões: **Chegou mais** (quantidade, custo opcional), **Perdi ou quebrou** (quantidade, motivo), **Contei e está diferente** (digita a quantidade correta; o sistema calcula a diferença). Antes de salvar mostra "De 3 para 5".

**Arquivar, não apagar.** Produto com qualquer movimento além do estoque inicial só pode ser arquivado. Produto sem uso pode ser excluído de fato, com confirmação.

### 7.4 Clientes

**Lista.** Busca por nome ou telefone, filtro "Com valor a receber". Linha: nome, telefone e saldo, quando houver.

**Cadastro.** Obrigatório: nome. Visíveis: telefone, com a opção marcada "Este número também é WhatsApp". Em "Mais informações (opcional)": e-mail, aniversário (dia e mês; ano opcional), endereço, observações (com a dica "Ex.: prefere dourado, usa aro 16") e "Pode receber mensagens de novidades", marcado por padrão. Não pedir CPF.

Se o telefone já existir ou o nome for muito parecido: "Já existe Maria Souza com este telefone. É a mesma pessoa? [Usar o cadastro dela] [São pessoas diferentes]".

**Ficha.** No topo: nome, botões **Ligar** e **WhatsApp**, e a frase "Deve R$ 240,00 · R$ 80,00 atrasado" ou "Não deve nada". Crédito disponível, se houver. Botões: **Receber pagamento**, **Nova venda**, **Editar**. Abaixo, em seções verticais, sem abas: O que falta pagar (parcelas), Compras (data, peças, valor, situação), Resumo (total comprado, quantidade, última compra), Dados e observações.

### 7.5 Nova venda

Uma tela com três blocos em sequência. No computador, o resumo fica fixo à direita; no celular, no rodapé, com o total sempre visível.

```
1  O que ela vai levar?
   [🔍 Nome ou código da peça          ]   [Peça não cadastrada]
   Anel Solitário · aro 16      [−] 1 [+]   R$ 300,00   [Tirar]
   Desconto: [Dar desconto]

2  Para quem?
   [🔍 Nome ou telefone]  [Cliente nova]  [Venda sem cliente]

3  Como ela vai pagar?
   [Pagou tudo agora] [Pagou uma parte] [Vai pagar depois]
   Forma: [PIX] [Dinheiro] [Cartão de crédito] [Cartão de débito]
   ─────────────────────────────────────────────
   Total R$ 300,00 · Paga agora R$ 100,00 · Fica devendo R$ 200,00
                                        [Confirmar venda]
```

Regras da tela:

- **Pagou tudo agora:** escolhe a forma. Cartão de crédito mostra "Em quantas vezes no cartão?" só para anotação. "Usar mais de uma forma" permite dividir.
- **Pagou uma parte:** pergunta "Quanto ela pagou agora?" e a forma; depois "Como vai pagar os R$ 200,00?": **De uma vez** (data, sugerida para daqui a 30 dias) ou **Em parcelas** (2 a 12, primeira data). As parcelas aparecem por extenso e cada data e valor pode ser ajustado, desde que a soma feche.
- **Vai pagar depois:** igual, sem entrada.
- Com saldo a receber, a cliente é obrigatória. A tela leva ao bloco 2 com a frase "Para deixar fiado, escolha a cliente".
- **Desconto:** em reais ou porcentagem, sobre a venda inteira. Acima do limite de alerta configurado (20% inicialmente), a confirmação destaca: "Desconto de R$ 90,00 (30%). Está certo?".
- **Crédito da cliente** aparece como forma de pagamento apenas se ela tiver saldo.
- **Data:** "Hoje", com "Mudar a data". Data futura não é aceita.
- Custo e lucro nunca aparecem aqui.
- **Confirmar venda** abre um resumo curto com peças, total, quanto pagou e quanto falta. "Confirmar" grava. É a única confirmação do fluxo.

**Depois de salvar:** tela "Venda salva" com o resumo e os botões **Enviar comprovante no WhatsApp**, **Nova venda**, **Voltar ao Início** e **Desfazer venda**. O comprovante é um texto com loja, data, peças, total, pago e datas das parcelas, e deixa claro que não é documento fiscal.

### 7.6 Consultar, corrigir, devolver e cancelar

**Lista de vendas.** Agrupada por dia. Filtros visíveis: Hoje, Este mês, Escolher período, "Falta receber", "Canceladas". Busca por cliente, peça ou número.

| Ação no detalhe da venda | Quando usar | O que acontece |
|---|---|---|
| **Receber pagamento** | Falta receber | Ver 7.7 |
| **Mudar data de vencimento** | Combinou outra data | Muda parcelas ainda não quitadas |
| **Editar observação ou cliente** | Escolheu a pessoa errada | Cliente só muda se não houver crédito envolvido |
| **Corrigir venda** | Errou peça, preço ou pagamento | Abre a venda preenchida. Ao confirmar, a antiga é cancelada e a nova entra no lugar com a mesma data, em uma transação |
| **Devolver ou trocar** | A cliente trouxe algo de volta | Assistente: quais peças, estado da peça, o que fazer com o valor |
| **Cancelar venda** | A venda não aconteceu | Explica em frases o que vai mudar e pede confirmação |

Texto da confirmação de cancelamento, montado com os dados reais:

> **Cancelar a venda nº 128 de Maria Souza?**
> · O Anel Solitário volta para o estoque.
> · Os R$ 200,00 que faltavam deixam de ser cobrados.
> · Maria já pagou R$ 100,00. O que você fez com esse dinheiro?
>   ( ) Devolvi para ela, em [PIX ▾]   ( ) Ficou como crédito para outra compra
> [Cancelar esta venda] [Não, manter a venda]

**Devolver ou trocar.** (1) Marcar as peças e quantidades. (2) Para cada uma, "Dá para vender de novo?" sim ou não. (3) "O que ela quer?": **Trocar por outra peça**, **Dinheiro de volta** ou **Guardar como crédito**. Se a venda tinha saldo em aberto, o valor devolvido primeiro abate a dívida; só o excedente vira dinheiro ou crédito. A tela mostra essa conta em frases. A troca abre a Nova venda com o valor disponível já aplicado.

### 7.7 A receber

Total no topo. Lista agrupada: **Atrasados**, **Vencem hoje**, **Próximos 7 dias**, **Depois**. Cada linha: cliente, valor, vencimento em palavras e os botões **Receber** e **Lembrar no WhatsApp**.

**Receber pagamento.** Mostra quanto a cliente deve. Campo "Quanto ela pagou?" já preenchido com a parcela em aberto mais antiga e atalhos "Esta parcela" e "Tudo o que deve". Forma e data (hoje). Com mais de uma venda em aberto, o pagamento quita da dívida mais antiga para a mais nova, e a tela mostra como ficou antes de confirmar. Valor acima da dívida não é aceito: "Ela deve R$ 240,00. Se pagou em dinheiro e teve troco, anote só o que ficou com você".

**Recebimento lançado errado** pode ser anulado no detalhe da venda, com confirmação. Ele continua visível, riscado e com a palavra "Anulado".

**Anotar dívida antiga** (saldo anterior): cliente, valor, data aproximada, vencimento ou parcelas, observação ("da agenda, colar de prata"). Não entra em vendas nem em lucro, só em A receber e, quando paga, em Recebido.

### 7.8 Financeiro

Período em botões: **Este mês**, Mês passado, Escolher. Três blocos, nesta ordem e sempre com a explicação visível:

| Bloco | Frase de apoio |
|---|---|
| **Vendido** R$ 6.230,00 | Tudo o que você vendeu no período, pago ou não |
| **Recebido** R$ 4.290,00 | Dinheiro que entrou no período, inclusive de vendas antigas |
| **Falta receber** R$ 1.940,00 | O que suas clientes ainda devem hoje, de qualquer época |

Abaixo: **Despesas** do período (pagas e a pagar), **Sobrou no caixa** (recebido + outras receitas − despesas pagas) e **Lucro estimado**, com o detalhamento em "Como chegamos nesse valor". As fórmulas estão em 10.5.

O lucro nunca aparece sozinho: leva sempre a palavra "estimado". Se alguma peça vendida não tem custo: "Estimativa incompleta: 4 peças vendidas estão sem preço de custo. [Completar custos]". Se não há despesas no período: "Você ainda não anotou despesas deste mês".

**Despesas e outras receitas.** Campos: descrição, valor, tipo (botões), data de vencimento e "Já paguei" (marcado por padrão, com data de hoje). "Repetir no próximo mês" cria a próxima ao salvar.

### 7.9 Relatórios

Página com cartões em forma de pergunta. Cada relatório tem período, um total em destaque, uma lista e, quando ajuda, barras horizontais simples com o valor escrito.

| Cartão | Conteúdo |
|---|---|
| Quanto vendi? | Por dia, semana ou mês: vendido, recebido, número de vendas |
| O que mais vende? | Produtos por quantidade e por valor |
| Como vai cada categoria? | Quantidade, valor e participação |
| Quem mais compra? | Clientes por valor, número de compras, última compra |
| Quem me deve? | Por cliente: total, atrasado, parcela mais antiga |
| O que está acabando? | Produtos no mínimo ou abaixo, e os que acabaram |
| O que entrou e o que saiu? | Recebido, outras receitas, despesas por tipo |
| O que está parado? **[S]** | Produtos sem venda há mais de 180 dias |

Vendas por cliente fica na ficha da cliente. Todo relatório tem **Baixar em Excel** e **Imprimir** (folha de estilo de impressão, sem gerar PDF no servidor).

### 7.10 Ajustes

Loja (nome, mensagens do WhatsApp, limite de alerta de desconto, telefone do suporte), Categorias, Formas de pagamento (ativar, desativar, criar, taxa opcional), Fornecedores, Tamanho do texto, **Cópia de segurança** (14.9), **Baixar meus dados** (planilha Excel com clientes, produtos, vendas e valores a receber), Sair. Só para o suporte: **Diagnóstico** (18.6), auditoria, anonimização de cliente e importações.

### 7.11 Módulo opcional: peças em condicional [S, depende de D-02]

Só implementar se a dona confirmar que entrega peças para a cliente provar em casa.

- Registrar: cliente, peças e data combinada de retorno. Não é venda e não entra no financeiro.
- As peças ficam **reservadas**: disponível = estoque − em condicional. A venda comum avisa quando a peça está com outra cliente.
- No retorno, para cada peça: **Ficou com ela** (segue para a Nova venda preenchida) ou **Devolveu**.
- O Início avisa condicionais vencidos.
- Dados: `condicionais` e `condicional_itens` (com `situacao`: na_cliente, vendida, devolvida). A baixa de estoque só ocorre na venda.

---

## 8. Requisitos funcionais

Prioridade: **E** essencial para começar a usar, **I** importante, **R** refinamento. Fase conforme a seção 20.

### 8.1 Acesso e Início

| ID | Requisito | Pri. | Fase |
|---|---|---|---|
| RF-01 | Entrar com usuário (ou e-mail) e senha; sessão persistente; sair | E | 0 |
| RF-02 | Recuperar senha por código enviado ao e-mail | I | 0 |
| RF-03 | Dois papéis, `dona` e `suporte`; sem cadastro público; conta desativável | E | 0 |
| RF-04 | Início com os blocos de 7.2 a partir de uma única chamada | E | 2 |
| RF-05 | Esconder valores | I | 2 |

### 8.2 Produtos e estoque

| ID | Requisito | Pri. | Fase |
|---|---|---|---|
| RF-06 | Cadastrar, ver, editar, pesquisar, arquivar e excluir (quando sem uso) produtos | E | 1 |
| RF-07 | Busca por nome, código, tamanho ou material, sem diferenciar acento nem maiúscula, por partes de palavras em qualquer ordem | E | 1 |
| RF-08 | Categorias em dois níveis, editáveis. Iniciais: Joias (Anéis, Brincos, Colares, Pulseiras, Conjuntos, Outras joias), Óculos de sol, Outros | E | 1 |
| RF-09 | Foto reduzida no aparelho antes do envio, com miniatura | I | 1 |
| RF-10 | Duplicar produto e "cadastrar outro parecido" | E | 1 |
| RF-11 | Cadastro em série | E | 1 |
| RF-12 | Estoque muda somente por movimentos registrados | E | 1 |
| RF-13 | Ajuste de estoque: chegou mais, perda, contagem | E | 1 |
| RF-14 | Aviso de estoque baixo por produto, opcional | I | 1 |
| RF-15 | Histórico de movimentos por produto em linguagem simples | I | 1 |

### 8.3 Clientes

| ID | Requisito | Pri. | Fase |
|---|---|---|---|
| RF-16 | Cadastrar, localizar, editar e arquivar clientes | E | 1 |
| RF-17 | Ficha com dados, compras, peças, datas, valores, pendências, crédito e observações | E | 2 |
| RF-18 | Aviso de possível cadastro repetido por telefone e nome | E | 1 |
| RF-19 | Juntar dois cadastros da mesma pessoa | R | 7 |
| RF-20 | Aniversariantes da semana com mensagem pronta | R | 5 |
| RF-21 | Abrir ligação e WhatsApp a partir da ficha | I | 2 |

### 8.4 Vendas

| ID | Requisito | Pri. | Fase |
|---|---|---|---|
| RF-22 | Registrar venda com um ou mais produtos, com ou sem cliente | E | 2 |
| RF-23 | Cadastrar cliente dentro da venda sem perder o que já foi preenchido | E | 2 |
| RF-24 | Vender peça avulsa | E | 2 |
| RF-25 | Vender peça com estoque zerado após confirmação, gerando ajuste | E | 2 |
| RF-26 | Desconto em reais ou porcentagem, com alerta configurável | E | 2 |
| RF-27 | Pagamento integral, parcial ou posterior; uma ou várias formas; formas configuráveis | E | 2 |
| RF-28 | Parcelas com datas e valores ajustáveis | E | 2 |
| RF-29 | Desfazer a venda recém-registrada | E | 2 |
| RF-30 | Corrigir venda por substituição atômica | I | 2 |
| RF-31 | Consultar vendas com busca e filtros | E | 2 |
| RF-32 | Receber de uma cliente, distribuindo entre vendas em aberto | E | 2 |
| RF-33 | Anular recebimento lançado errado | E | 2 |
| RF-34 | Lista A receber com cobrança pelo WhatsApp | E | 2 |
| RF-35 | Registrar saldo anterior | E | 2 |
| RF-36 | Mudar vencimento de parcelas em aberto | I | 2 |
| RF-37 | Cancelar venda, com destino do valor já pago | E | 2 |
| RF-38 | Devolução total ou parcial, com destino da peça e do valor | I | 5 |
| RF-39 | Troca em uma operação | I | 5 |
| RF-40 | Comprovante de venda por WhatsApp | I | 2 |

### 8.5 Importação

| ID | Requisito | Pri. | Fase |
|---|---|---|---|
| RF-41 | Baixar planilha modelo de produtos e de clientes | E | 4 |
| RF-42 | Importar `.xlsx` e `.csv`, até 2.000 linhas e 5 MB por vez | E | 4 |
| RF-43 | Associar colunas automaticamente e permitir ajuste | E | 4 |
| RF-44 | Pré-visualizar, apontar problemas e corrigir na tela | E | 4 |
| RF-45 | Detectar repetidos na planilha e no sistema, com decisão por linha ou em lote | E | 4 |
| RF-46 | Gravar tudo ou nada; retomar revisão interrompida; desfazer importação | E | 4 |

### 8.6 Financeiro e relatórios

| ID | Requisito | Pri. | Fase |
|---|---|---|---|
| RF-47 | Vendido, recebido e a receber, com definições separadas | E | 5 |
| RF-48 | Despesas e outras receitas, pagas ou a vencer | I | 5 |
| RF-49 | Lucro estimado com aviso de dados faltantes | I | 5 |
| RF-50 | Completar custo ausente de itens vendidos | I | 5 |
| RF-51 | Os oito relatórios de 7.9, com período | I | 5 |
| RF-52 | Baixar em Excel e imprimir | I | 5 |

### 8.7 Ajuda, backup e administração

| ID | Requisito | Pri. | Fase |
|---|---|---|---|
| RF-53 | Botão Ajuda visível em todas as telas e central por assunto, com busca | E | 6 |
| RF-54 | Tutoriais interativos sobre a interface real (seção 15) | E | 6 |
| RF-55 | Boas-vindas no primeiro acesso, dispensável e repetível | I | 6 |
| RF-56 | Backup automático verificado a cada 3 dias (seção 14) | E | 3 |
| RF-57 | Ver último backup e histórico; pedir um backup agora | E | 3 |
| RF-58 | Restauração documentada e ensaiada | E | 3 |
| RF-59 | Baixar meus dados em Excel | I | 5 |
| RF-60 | Auditoria de operações críticas | E | 1 em diante |
| RF-61 | Anonimizar cliente a pedido | I | 7 |
| RF-62 | Instalar como aplicativo no celular e em outros computadores (PWA) | E | 0, avisos de atualização na 6 |
| RF-63 | Tela Diagnóstico para o suporte | I | 0, ampliada na 7 |
| RF-64 | Aplicativo para Windows com instalador `.exe`, ícone na área de trabalho e no menu Iniciar (17.4) | E | 0 |

---

## 9. Requisitos não funcionais

| ID | Requisito | Verificação |
|---|---|---|
| RNF-01 | Metas de desempenho da seção 18 | Medição no notebook real e no CI |
| RNF-02 | Nenhum serviço, container ou banco instalado no notebook da dona. O aplicativo de 17.4 é só uma janela, sem serviço em segundo plano | Gerenciador de tarefas com o aplicativo fechado |
| RNF-03 | WCAG 2.2 nível AA, com os mínimos maiores da seção 5 | axe no CI e revisão manual |
| RNF-04 | Uso completo por teclado no computador, com foco visível | Teste manual por fluxo |
| RNF-05 | Navegadores: duas últimas versões de Chrome, Edge, Firefox e Safari; iOS 17 ou superior; Android com Chrome atualizado | Playwright nos três motores e aparelho real |
| RNF-06 | Larguras de 360 a 1920 px, e zoom de 200%, sem rolagem horizontal da página | Teste visual |
| RNF-07 | Operações de dinheiro e estoque são atômicas e idempotentes | Testes de banco |
| RNF-08 | Perda máxima de dados: 3 dias pelo backup próprio; 1 dia se adotada a recomendação D-10 | Seção 14 |
| RNF-09 | Tempo de recuperação completa: até 4 horas | Ensaio trimestral |
| RNF-10 | Custo recorrente conhecido e aprovado antes do uso real | D-01 |
| RNF-11 | Nenhum segredo no repositório ou no pacote do navegador | Varredura no CI |
| RNF-12 | TypeScript estrito, sem `any` injustificado; lint e testes obrigatórios para integrar | CI |
| RNF-13 | Dados comerciais nunca dependem do armazenamento do navegador | Teste em aparelho novo |
| RNF-14 | Sem rastreadores, anúncios nem analytics de terceiros | Revisão de rede |

---

## 10. Regras de negócio

### 10.1 Estoque

| ID | Regra |
|---|---|
| RN-01 | A quantidade de um produto é sempre a soma de seus movimentos. Nenhuma tela grava a quantidade diretamente |
| RN-02 | Cada item vendido gera **um** movimento de saída. Um índice único impede o segundo |
| RN-03 | O estoque nunca fica negativo. Se faltar, a dona confirma que está com a peça e o sistema grava um ajuste positivo da diferença na mesma transação da venda |
| RN-04 | Cancelar devolve ao estoque exatamente o que saiu, uma única vez |
| RN-05 | Movimentos não são editados nem apagados. Um erro se corrige com outro movimento. Exceção: excluir produto sem uso e desfazer importação apagam o `estoque_inicial` de produtos que nunca foram vendidos nem ajustados |
| RN-12 | Estoque baixo: `estoque_minimo` preenchido e quantidade menor ou igual a ele. Peça sem mínimo nunca gera aviso, para não encher a tela com peças únicas |

### 10.2 Vendas e recebimentos

| ID | Regra |
|---|---|
| RN-06 | A venda guarda fotografia de descrição, preço, custo, categoria e taxa. Mudar o produto não altera o passado |
| RN-07 | Saldo = total − devolvido − (recebimentos − reembolsos). É sempre **calculado**, nunca digitado |
| RN-08 | Cartão de crédito conta como recebido no ato, mesmo em várias vezes. "Parcelado" em A receber é somente o que a cliente combinou com a loja |
| RN-09 | Venda com saldo exige cliente |
| RN-10 | O pagamento quita primeiro a parcela que vence antes. A devolução abate da última para a primeira. Parcela não tem marca de "paga"; a situação é calculada |
| RN-11 | Não se recebe mais do que o saldo. Não se reembolsa mais do que foi pago |
| RN-13 | Venda nunca é apagada. Cancelada continua consultável e fora dos totais |
| RN-14 | Venda com devolução registrada não pode ser cancelada nem corrigida. Nesse caso, devolvem-se as peças restantes |
| RN-15 | Ao cancelar ou devolver, o valor já pago que exceder o novo total sai como reembolso (dinheiro, PIX) ou vira crédito da cliente, na mesma transação |
| RN-16 | Correção: a venda antiga é cancelada, seus recebimentos são anulados por "correção", e a nova é criada com `substitui_venda_id`, a mesma data de venda e as datas originais dos recebimentos mantidos |
| RN-17 | Saldo anterior não é venda: não conta em Vendido, lucro, peças nem ranking. Conta em A receber e, quando pago, em Recebido |
| RN-18 | Toda operação de escrita leva uma chave única criada pela tela. Repetir a mesma chave devolve o mesmo resultado, sem gravar de novo |

### 10.3 Contas exatas

**Desconto rateado.** O desconto da venda é dividido entre os itens na proporção do valor, arredondando para baixo; os centavos restantes vão para os itens de maior valor, um para cada. Exemplo: itens de R$ 100,00, R$ 50,00 e R$ 33,33 (total R$ 183,33), desconto de R$ 10,00 → R$ 5,46, R$ 2,73 e R$ 1,81. Soma: R$ 10,00.

**Parcelas.** Divide em partes iguais e soma os centavos restantes na primeira. R$ 100,00 em 3 → R$ 33,34, R$ 33,33 e R$ 33,33.

**Vencimento mensal.** Mesmo dia do mês seguinte; se não existir, o último dia do mês. 31/01 → 28/02 → 31/03 (sempre a partir da data original, sem acumular o corte).

**Valor devolvido de um item.** Proporcional ao total com desconto, acumulado para não perder centavos: `piso(total_item × quantidade_devolvida_acumulada ÷ quantidade_item) − já_devolvido`.

**Taxa.** `arredondar(valor × taxa_pontos_base ÷ 10000)`, gravada no recebimento.

### 10.4 Exemplo completo

Maria compra 3 anéis de R$ 100,00. Paga R$ 100,00 de entrada e o resto em 2 parcelas.

| Passo | Parcela 0 (hoje) | Parcela 1 (17/01) | Parcela 2 (17/02) | Pago | Saldo | Estoque (era 3) |
|---|---|---|---|---|---|---|
| Venda com entrada de 100 | 0 | 100 | 100 | 100 | 200 | 0 |
| Paga mais 50 | 0 | 50 | 100 | 150 | 150 | 0 |
| Devolve 1 anel (100) | 0 | 50 | 0 | 150 | 50 | 1 |
| Paga 50 | 0 | 0 | 0 | 200 | 0 | 1 |

Os três primeiros passos foram executados contra o modelo da seção 11 e produziram exatamente estes valores.

**Troca com diferença.** Cliente comprou um brinco de R$ 100,00, já pago, e quer um colar de R$ 150,00. Devolução de 100 → reembolso de 100 na forma "crédito da cliente" → nova venda de 150 recebe 100 em crédito e 50 em PIX. Vendido no dia: 150 − 100 = 50. Recebido no dia: 50. Estoque: brinco +1, colar −1.

### 10.5 Definições financeiras

Período sempre em datas de São Paulo.

| Indicador | Fórmula |
|---|---|
| **Vendido** | Σ total das vendas `concluida` do tipo `venda`, pela data da venda − Σ devoluções, pela data da devolução |
| **Recebido** | Σ recebimentos − Σ reembolsos, não anulados, pela data, **exceto** forma `credito_cliente` |
| **Falta receber** | Σ saldo de todas as vendas hoje, incluindo saldo anterior. Não depende do período |
| **Atrasado** | Σ pendente de parcelas com vencimento anterior a hoje |
| **Despesas pagas** | Σ lançamentos `despesa` com `pago_em` no período |
| **Sobrou no caixa** | Recebido − taxas + outras receitas recebidas − despesas pagas |
| **Custo das peças** | Σ custo fotografado das peças vendidas − das devolvidas |
| **Perdas** | Σ custo das peças perdidas no período |
| **Lucro estimado** | Vendido − custo das peças − perdas − taxas + outras receitas − despesas pagas **exceto `mercadoria`** |

| ID | Regra |
|---|---|
| RN-19 | Vendido, Recebido e Lucro nunca aparecem sem seu nome e sua explicação |
| RN-20 | Custo ausente é "não sei", nunca zero. Existindo peça sem custo no período, o lucro é calculado só com as peças que têm custo (removendo também a receita das outras) e recebe o selo "Estimativa incompleta" |
| RN-21 | Despesa do tipo `mercadoria` não entra no lucro estimado, porque o custo das peças já foi descontado na venda. Ela entra no caixa |
| RN-22 | Custo ausente em item vendido pode ser preenchido depois. Custo já preenchido não muda |
| RN-23 | Venda cancelada sai do período original. Devolução entra no período em que aconteceu |

### 10.6 Cadastros, exclusão e rastreabilidade

| ID | Regra |
|---|---|
| RN-24 | Produto ou cliente com histórico só pode ser arquivado |
| RN-25 | Código de produto é único, sem diferenciar maiúsculas |
| RN-26 | Telefone repetido avisa, mas não bloqueia: pessoas da mesma família podem dividir o número |
| RN-27 | Exigem confirmação: confirmar venda, cancelar, corrigir, devolver, anular recebimento, concluir e desfazer importação, excluir produto, ajustar estoque com diferença de 10 ou mais peças |
| RN-28 | Ficam na auditoria, com quem, quando, antes e depois: tudo da RN-27, mudança de preço, juntar clientes, anonimização, formas de pagamento e acesso |
| RN-29 | "Hoje" é o dia em `America/Sao_Paulo`, calculado no servidor |
| RN-30 | O crédito da cliente nunca fica negativo. Uso e saldo são conferidos com a cliente travada na transação |

---

## 11. Modelagem do banco de dados

Banco: PostgreSQL, na versão oferecida pelo Supabase para projetos novos.

> **Estado de validação.** O SQL de 11.3 foi executado antes da entrega deste documento. Passou em todas as verificações: totais divergentes, baixa dupla, estoque negativo, pagamento acima do saldo, venda a prazo sem cliente, parcelas após pagamento parcial e devolução, cancelamento com crédito, saldo anterior, exclusão de produto sem uso, busca sem acento, permissões e volume. Também passou por um ciclo completo de cópia, criptografia, restauração em banco vazio e conferência, com 2.000 produtos. Não foi executado em um projeto Supabase real: confirme na Fase 0.

### 11.1 Relacionamentos

```mermaid
erDiagram
  perfis ||--o{ vendas : registra
  categorias ||--o{ categorias : "tem subcategorias"
  categorias ||--o{ produtos : classifica
  fornecedores ||--o{ produtos : fornece
  produtos ||--o{ movimentos_estoque : "tem histórico"
  clientes ||--o{ vendas : compra
  clientes ||--o{ creditos_cliente : possui
  vendas ||--o{ venda_itens : contem
  produtos |o--o{ venda_itens : "é vendido em"
  vendas ||--o{ parcelas : "é dividida em"
  vendas ||--o{ recebimentos : recebe
  formas_pagamento ||--o{ recebimentos : usa
  vendas ||--o{ devolucoes : sofre
  devolucoes ||--o{ devolucao_itens : contem
  venda_itens ||--o{ devolucao_itens : "volta em"
  venda_itens |o--o{ movimentos_estoque : baixa
  recebimentos ||--o| creditos_cliente : "gera ou usa"
  importacoes ||--o{ importacao_linhas : contem
  fornecedores |o--o{ lancamentos : recebe
```

### 11.2 Decisões de modelagem

| Decisão | Motivo |
|---|---|
| Dinheiro em `bigint`, centavos | Elimina erro de arredondamento |
| Estoque e crédito como livro-razão de movimentos | Histórico completo e conferência possível a qualquer momento |
| `produtos.quantidade` guardada, mas alterada só por gatilho | Listagem rápida sem somar histórico |
| Saldo e situação da parcela calculados em visões | Não existe um segundo número que possa divergir |
| Toda venda tem parcelas, mesmo à vista | Uma só regra para todos os casos |
| Conferência diferida ao fim da transação | Um erro de programação faz a gravação falhar, em vez de salvar dado inconsistente |
| Saldo anterior é um `tipo` de venda | Reaproveita parcelas, recebimentos e cobrança |
| `perfis` sem chave estrangeira para `auth.users` | O backup pode ser restaurado em outro projeto; depois basta religar o usuário |
| Sem exclusão em cascata em dados comerciais | Apagar um cadastro nunca leva histórico junto |
| Navegador só lê; toda escrita é por RPC | As regras ficam em um lugar só, protegidas por transação |

### 11.3 Esquema SQL

Use como base da primeira migração. Pode ser dividido em arquivos, mantendo nomes, restrições e gatilhos.

```sql
-- ============ 1. BASE ============
create schema if not exists extensions;
create schema if not exists privado;            -- nunca exposto pela API
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm  with schema extensions;

create function privado.normalizar(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;

-- "Hoje" é sempre o dia em São Paulo, nunca o dia UTC do servidor.
create function privado.hoje() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

-- ============ 2. PESSOAS QUE USAM O SISTEMA E CONFIGURAÇÃO ============
create table public.perfis (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,                     -- sem FK para auth.users: permite restaurar em outro projeto
  nome text not null check (length(trim(nome)) between 1 and 80),
  papel text not null check (papel in ('dona', 'suporte')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create function privado.perfil_atual() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.perfis where auth_user_id = auth.uid() and ativo
$$;

create table public.configuracoes (
  id boolean primary key default true check (id), -- linha única
  nome_negocio text not null default 'Meu negócio',
  telefone_suporte text,
  desconto_alerta_percentual int not null default 20 check (desconto_alerta_percentual between 1 and 100),
  mensagem_cobranca text not null default 'Olá, {nome}! Passando para lembrar do valor de {valor}, com vencimento em {data}. Qualquer dúvida, me chame. Obrigada!',
  mensagem_comprovante text not null default 'Olá, {nome}! Obrigada pela compra.',
  atualizado_em timestamptz not null default now()
);

-- ============ 3. CATÁLOGO ============
create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 40),
  categoria_pai_id uuid references public.categorias(id) on delete restrict,
  ordem int not null default 0,
  ativa boolean not null default true,
  check (categoria_pai_id is distinct from id)
);
create unique index categorias_nome_unico on public.categorias
  (privado.normalizar(nome), coalesce(categoria_pai_id, '00000000-0000-0000-0000-000000000000'));

create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 80),
  telefone text, observacoes text,
  ativo boolean not null default true
);
create unique index fornecedores_nome_unico on public.fornecedores (privado.normalizar(nome));

create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('produtos', 'clientes')),
  nome_arquivo text not null,
  status text not null default 'em_revisao'
    check (status in ('em_revisao', 'concluida', 'desfeita', 'descartada')),
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now(),
  concluida_em timestamptz, desfeita_em timestamptz
);
create table public.importacao_linhas (
  importacao_id uuid not null references public.importacoes(id) on delete cascade,
  numero int not null,                          -- número da linha na planilha original
  original jsonb not null,                      -- exatamente o que veio
  dados jsonb not null,                         -- valores normalizados e corrigidos
  problemas jsonb not null default '[]',
  decisao text not null default 'pendente'
    check (decisao in ('pendente', 'criar', 'atualizar', 'somar_estoque', 'ignorar')),
  registro_existente_id uuid,                   -- possível duplicado
  registro_criado_id uuid,
  primary key (importacao_id, numero)
);

create sequence public.produto_codigo_seq start 1001;
create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  categoria_id uuid not null references public.categorias(id) on delete restrict,
  codigo text not null default nextval('public.produto_codigo_seq')::text check (length(trim(codigo)) between 1 and 30),
  preco_venda bigint not null check (preco_venda > 0),       -- centavos
  preco_custo bigint check (preco_custo >= 0),               -- NULL = não informado; nunca tratar como zero
  quantidade int not null default 0 check (quantidade >= 0), -- só muda por movimentos_estoque
  estoque_minimo int check (estoque_minimo >= 1),            -- NULL = peça única, não avisar
  tamanho text, material text, descricao text, observacoes text,
  fornecedor_id uuid references public.fornecedores(id) on delete restrict,
  imagem_path text, miniatura_path text,
  ativo boolean not null default true,
  importacao_id uuid references public.importacoes(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  busca text generated always as (
    privado.normalizar(nome || ' ' || codigo || ' ' || coalesce(tamanho, '') || ' ' || coalesce(material, ''))
  ) stored
);
create unique index produtos_codigo_unico on public.produtos (privado.normalizar(codigo));
create index produtos_busca on public.produtos using gin (busca extensions.gin_trgm_ops);
create index produtos_lista on public.produtos (ativo, nome, id);
create index produtos_categoria on public.produtos (categoria_id);

-- ============ 4. CLIENTES ============
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  telefone text check (telefone ~ '^[0-9]{10,15}$'),  -- só dígitos, com 55 na frente
  whatsapp text check (whatsapp ~ '^[0-9]{10,15}$'),
  email text check (email like '%_@_%'),
  aniversario_dia int check (aniversario_dia between 1 and 31),
  aniversario_mes int check (aniversario_mes between 1 and 12),
  aniversario_ano int check (aniversario_ano between 1900 and 2100), -- opcional
  endereco text, observacoes text,
  aceita_mensagens boolean not null default true,    -- novidades e aniversário; não vale para cobrança
  ativo boolean not null default true,
  anonimizado_em timestamptz,
  importacao_id uuid references public.importacoes(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  busca text generated always as (
    privado.normalizar(nome || ' ' || coalesce(telefone, '') || ' ' || coalesce(whatsapp, ''))
  ) stored,
  check ((aniversario_dia is null) = (aniversario_mes is null))
);
create index clientes_busca on public.clientes using gin (busca extensions.gin_trgm_ops);
create index clientes_lista on public.clientes (ativo, nome, id);
create index clientes_telefone on public.clientes (telefone);

-- ============ 5. VENDAS ============
create table public.formas_pagamento (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  tipo text not null check (tipo in ('dinheiro', 'pix', 'credito', 'debito', 'credito_cliente', 'outra')),
  taxa_pontos_base int not null default 0 check (taxa_pontos_base between 0 and 5000), -- 350 = 3,50%
  ordem int not null default 0,
  ativa boolean not null default true
);
create unique index formas_credito_cliente_unica on public.formas_pagamento (tipo) where tipo = 'credito_cliente';

create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  tipo text not null default 'venda' check (tipo in ('venda', 'saldo_anterior')),
  cliente_id uuid references public.clientes(id) on delete restrict,
  data_venda date not null,
  status text not null default 'concluida' check (status in ('concluida', 'cancelada')),
  total bigint not null check (total >= 0),     -- centavos, já com desconto
  observacoes text,
  substitui_venda_id uuid unique references public.vendas(id), -- preenchido por "Corrigir venda"
  motivo_cancelamento text, cancelada_em timestamptz, cancelada_por uuid references public.perfis(id),
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now(),
  check (tipo = 'venda' or cliente_id is not null),
  check ((status = 'cancelada') = (cancelada_em is not null))
);
create index vendas_data on public.vendas (data_venda desc, numero desc);
create index vendas_cliente on public.vendas (cliente_id, data_venda desc);

create table public.venda_itens (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  produto_id uuid references public.produtos(id) on delete restrict, -- NULL = peça avulsa, sem estoque
  descricao text not null,                      -- fotografia do nome no momento da venda
  categoria_id uuid references public.categorias(id) on delete restrict,
  quantidade int not null check (quantidade > 0),
  preco_unitario bigint not null check (preco_unitario >= 0),
  custo_unitario bigint check (custo_unitario >= 0), -- fotografia; NULL = custo não informado
  desconto bigint not null default 0 check (desconto >= 0), -- parte do desconto da venda que coube a este item
  total bigint generated always as (quantidade * preco_unitario - desconto) stored check (total >= 0)
);
create index venda_itens_venda on public.venda_itens (venda_id);
create index venda_itens_produto on public.venda_itens (produto_id);

-- Toda venda tem parcelas cuja soma é o total. Venda à vista = uma parcela (numero 0) vencendo no dia.
-- Parcela não guarda "paga": isso é calculado (ver view parcelas_situacao).
create table public.parcelas (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  numero int not null check (numero >= 0),      -- 0 = entrada / à vista
  vencimento date not null,
  valor bigint not null check (valor > 0),
  unique (venda_id, numero)
);
create index parcelas_vencimento on public.parcelas (vencimento);

create table public.recebimentos (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  natureza text not null check (natureza in ('recebimento', 'reembolso')),
  valor bigint not null check (valor > 0),      -- sempre positivo; a natureza dá o sinal
  data date not null,
  forma_pagamento_id uuid not null references public.formas_pagamento(id) on delete restrict,
  parcelas_cartao int check (parcelas_cartao between 1 and 24), -- informativo
  taxa bigint not null default 0 check (taxa >= 0), -- fotografia da taxa da maquininha, em centavos
  grupo_id uuid,                                -- um pagamento distribuído entre várias vendas
  anulado_em timestamptz, anulado_por uuid references public.perfis(id), motivo_anulacao text,
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index recebimentos_venda on public.recebimentos (venda_id);
create index recebimentos_data on public.recebimentos (data);

create table public.devolucoes (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete restrict,
  data date not null,
  motivo text,
  venda_troca_id uuid unique references public.vendas(id), -- preenchido quando foi troca
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index devolucoes_venda on public.devolucoes (venda_id);
create table public.devolucao_itens (
  id uuid primary key default gen_random_uuid(),
  devolucao_id uuid not null references public.devolucoes(id) on delete restrict,
  venda_item_id uuid not null references public.venda_itens(id) on delete restrict,
  quantidade int not null check (quantidade > 0),
  valor bigint not null check (valor >= 0),
  destino text not null check (destino in ('estoque', 'perda')),
  unique (devolucao_id, venda_item_id)
);
create index devolucao_itens_item on public.devolucao_itens (venda_item_id);

create table public.creditos_cliente (          -- livro-razão: saldo = soma
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  valor bigint not null check (valor <> 0),     -- positivo = ganhou crédito; negativo = usou
  recebimento_id uuid not null references public.recebimentos(id) on delete restrict,
  criado_em timestamptz not null default now()
);
create index creditos_cliente_cliente on public.creditos_cliente (cliente_id);

-- ============ 6. ESTOQUE ============
create table public.movimentos_estoque (        -- livro-razão: só inserção
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.produtos(id) on delete restrict,
  tipo text not null check (tipo in ('estoque_inicial', 'entrada', 'venda', 'cancelamento_venda',
                                     'devolucao', 'perda', 'ajuste')),
  quantidade int not null check (quantidade <> 0), -- com sinal
  custo_unitario bigint check (custo_unitario >= 0),
  venda_item_id uuid references public.venda_itens(id) on delete restrict,
  devolucao_item_id uuid references public.devolucao_itens(id) on delete restrict,
  importacao_id uuid references public.importacoes(id),
  motivo text,
  data date not null default privado.hoje(),
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now(),
  check ((tipo in ('venda', 'cancelamento_venda')) = (venda_item_id is not null)),
  check (tipo not in ('venda', 'perda') or quantidade < 0),
  check (tipo not in ('estoque_inicial', 'entrada', 'cancelamento_venda', 'devolucao') or quantidade > 0)
);
-- Garantia física de que a mesma venda não baixa (nem devolve) estoque duas vezes:
create unique index mov_venda_uma_vez on public.movimentos_estoque (venda_item_id, tipo) where venda_item_id is not null;
create unique index mov_devolucao_uma_vez on public.movimentos_estoque (devolucao_item_id, tipo) where devolucao_item_id is not null;
create index mov_produto on public.movimentos_estoque (produto_id, criado_em desc);

create function privado.aplicar_movimento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.produtos set quantidade = quantidade + new.quantidade, atualizado_em = now()
   where id = new.produto_id;                   -- o CHECK (quantidade >= 0) barra saldo negativo
  return new;
end $$;
create trigger aplicar_movimento after insert on public.movimentos_estoque
  for each row execute function privado.aplicar_movimento();

-- Só excluir_produto, desfazer_importacao e juntar_clientes ligam a permissão, e só na própria transação:
--   perform set_config('privado.manutencao', 'sim', true);
create function privado.bloquear_alteracao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('privado.manutencao', true), '') <> 'sim' then
    raise exception 'REGISTRO_IMUTAVEL' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger movimentos_imutaveis before update or delete on public.movimentos_estoque
  for each row execute function privado.bloquear_alteracao();
create trigger creditos_imutaveis before update or delete on public.creditos_cliente
  for each row execute function privado.bloquear_alteracao();

-- ============ 7. OUTRAS RECEITAS E DESPESAS ============
create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('despesa', 'receita')),
  categoria text not null check (categoria in ('mercadoria', 'embalagem', 'transporte', 'aluguel', 'contas',
                                               'divulgacao', 'conserto', 'impostos', 'outros')),
  descricao text not null check (length(trim(descricao)) between 2 and 120),
  valor bigint not null check (valor > 0),
  vencimento date not null,
  pago_em date,                                 -- NULL = ainda não paga / não recebida
  fornecedor_id uuid references public.fornecedores(id) on delete restrict,
  observacoes text,
  excluido_em timestamptz,
  criado_por uuid not null references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index lancamentos_vencimento on public.lancamentos (vencimento) where excluido_em is null;

-- ============ 8. APOIO: IDEMPOTÊNCIA, AUDITORIA, BACKUP, TUTORIAIS ============
create table privado.operacoes (                -- evita gravar duas vezes o mesmo toque
  chave uuid primary key,
  operacao text not null,
  resumo_entrada text not null,                 -- md5 do payload
  resultado jsonb,
  criado_em timestamptz not null default now()
);

create table public.auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  perfil_id uuid references public.perfis(id),
  acao text not null,                           -- ex.: 'venda.cancelada'
  entidade text not null, entidade_id uuid,
  antes jsonb, depois jsonb
);
create index auditoria_entidade on public.auditoria (entidade, entidade_id, quando desc);

create table public.backup_execucoes (
  id uuid primary key default gen_random_uuid(),
  iniciado_em timestamptz not null, concluido_em timestamptz,
  motivo text not null check (motivo in ('automatico', 'manual', 'antes_de_atualizacao')),
  status text not null check (status in ('em_andamento', 'verificado', 'falhou')),
  arquivo text, tamanho_bytes bigint, sha256 text,
  imagens_total int, contagens jsonb, erro text
);

create table public.tutoriais_progresso (
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  tutorial text not null, versao int not null,
  passo int not null default 0,
  status text not null check (status in ('em_andamento', 'concluido', 'dispensado')),
  atualizado_em timestamptz not null default now(),
  primary key (perfil_id, tutorial)
);

-- ============ 9. VISÕES QUE CONTÊM AS REGRAS DE SALDO ============
create view public.vendas_resumo with (security_invoker = true) as
select v.*,
  d.devolvido,
  e.efetivo,
  r.pago,
  e.efetivo - r.pago as saldo
from public.vendas v
cross join lateral (
  select coalesce(sum(di.valor), 0)::bigint as devolvido
  from public.devolucoes dv join public.devolucao_itens di on di.devolucao_id = dv.id
  where dv.venda_id = v.id) d
cross join lateral (
  select case when v.status = 'cancelada' then 0 else v.total - d.devolvido end as efetivo) e
cross join lateral (
  select coalesce(sum(case natureza when 'recebimento' then valor else -valor end), 0)::bigint as pago
  from public.recebimentos where venda_id = v.id and anulado_em is null) r;

-- Pagamentos quitam sempre a parcela mais antiga; devoluções abatem das últimas.
create view public.parcelas_situacao with (security_invoker = true) as
select p.id, p.venda_id, v.cliente_id, p.numero, p.vencimento, p.valor,
  greatest(0, least(p.ate, v.efetivo) - greatest(p.ate - p.valor, v.pago))::bigint as pendente
from (select *, (sum(valor) over (partition by venda_id order by vencimento, numero))::bigint as ate
      from public.parcelas) p
join public.vendas_resumo v on v.id = p.venda_id;

-- ============ 10. CONFERÊNCIA AO FINAL DE CADA TRANSAÇÃO ============
create function privado.conferir_venda() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; alvo uuid; soma_itens bigint; soma_parcelas bigint;
begin
  if tg_table_name = 'vendas' then alvo := new.id; else alvo := new.venda_id; end if;
  select * into r from public.vendas_resumo where id = alvo;
  select coalesce(sum(total), 0) into soma_itens from public.venda_itens where venda_id = alvo;
  select coalesce(sum(valor), 0) into soma_parcelas from public.parcelas where venda_id = alvo;
  if r.tipo = 'venda' and soma_itens <> r.total then raise exception 'VENDA_ITENS_DIVERGENTES'; end if;
  if soma_parcelas <> r.total then raise exception 'VENDA_PARCELAS_DIVERGENTES'; end if;
  if r.pago < 0 or r.pago > r.efetivo then raise exception 'VENDA_PAGO_FORA_DO_LIMITE'; end if;
  if r.saldo > 0 and r.cliente_id is null then raise exception 'VENDA_PENDENTE_SEM_CLIENTE'; end if;
  return null;
end $$;
create constraint trigger conferir_venda after insert or update on public.vendas
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.parcelas
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.venda_itens
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.recebimentos
  deferrable initially deferred for each row execute function privado.conferir_venda();
create constraint trigger conferir_venda after insert or update on public.devolucoes
  deferrable initially deferred for each row execute function privado.conferir_venda();

-- Conferência geral. Resultado esperado: zero linhas. Usada nos testes, no backup e na tela Diagnóstico.
create function public.verificar_integridade()
returns table (regra text, registro uuid, detalhe text)
language sql stable security definer set search_path = '' as $$
  select 'estoque_difere_dos_movimentos', p.id, p.quantidade || ' x ' || coalesce(sum(m.quantidade), 0)
    from public.produtos p left join public.movimentos_estoque m on m.produto_id = p.id
   group by p.id having p.quantidade <> coalesce(sum(m.quantidade), 0)
  union all
  select 'baixa_de_estoque_da_venda', i.id, v.status || ': ' || coalesce(sum(m.quantidade), 0)
    from public.venda_itens i join public.vendas v on v.id = i.venda_id
    left join public.movimentos_estoque m on m.venda_item_id = i.id
   where i.produto_id is not null
   group by i.id, i.quantidade, v.status
  having coalesce(sum(m.quantidade), 0) <> case v.status when 'concluida' then -i.quantidade else 0 end
  union all
  select 'total_difere_dos_itens', v.id, v.total::text
    from public.vendas v left join public.venda_itens i on i.venda_id = v.id
   where v.tipo = 'venda' group by v.id having v.total <> coalesce(sum(i.total), 0)
  union all
  select 'total_difere_das_parcelas', v.id, v.total::text
    from public.vendas v left join public.parcelas p on p.venda_id = v.id
   group by v.id having v.total <> coalesce(sum(p.valor), 0)
  union all
  select 'pago_fora_do_limite', id, pago || ' de ' || efetivo
    from public.vendas_resumo where pago < 0 or pago > efetivo
  union all
  select 'saldo_difere_das_parcelas', v.id, v.saldo::text
    from public.vendas_resumo v join public.parcelas_situacao p on p.venda_id = v.id
   group by v.id, v.saldo having v.saldo <> sum(p.pendente)
  union all
  select 'devolveu_mais_que_comprou', i.id, sum(d.quantidade)::text
    from public.venda_itens i join public.devolucao_itens d on d.venda_item_id = i.id
   group by i.id, i.quantidade, i.total
  having sum(d.quantidade) > i.quantidade or sum(d.valor) > i.total
  union all
  select 'credito_negativo', cliente_id, sum(valor)::text
    from public.creditos_cliente group by cliente_id having sum(valor) < 0
$$;

-- ============ 11. ACESSO ============
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy leitura on public.%I for select to authenticated using ((select privado.perfil_atual()) is not null)', t);
  end loop;
end $$;
revoke all on all functions in schema public from public, anon;
grant usage on schema privado to authenticated;  -- necessário para a política chamar perfil_atual()
revoke all on all functions in schema privado from public, anon;
grant execute on function privado.perfil_atual() to authenticated;
grant select on public.vendas_resumo, public.parcelas_situacao to authenticated;
-- Não há INSERT, UPDATE ou DELETE direto para o navegador: toda escrita passa pelas funções da seção 11.4.
```

Dados iniciais. As categorias são hipótese e podem ser mudadas pela dona:

```sql
insert into public.categorias (nome, ordem) values ('Joias', 1), ('Óculos de sol', 2), ('Outros', 3);
insert into public.categorias (nome, categoria_pai_id, ordem)
select n, (select id from public.categorias where nome = 'Joias'), o
from (values ('Anéis',1),('Brincos',2),('Colares',3),('Pulseiras',4),('Conjuntos',5),('Outras joias',6)) x(n,o);
insert into public.formas_pagamento (nome, tipo, ordem) values
 ('PIX','pix',1),('Dinheiro','dinheiro',2),('Cartão de crédito','credito',3),('Cartão de débito','debito',4),
 ('Crédito da cliente','credito_cliente',9);
insert into public.configuracoes default values;
```

### 11.4 Funções de escrita e leitura (RPC)

**Padrão obrigatório das funções de escrita**

1. `security definer`, `set search_path = ''`, dono sem privilégios além do necessário. `revoke execute ... from public, anon` e `grant execute ... to authenticated`. Aplique também `alter default privileges ... revoke execute on functions from public`, porque o PostgreSQL concede execução a todos por padrão.
2. Primeira linha: obter `privado.perfil_atual()`. Se nulo, `raise exception 'SEM_ACESSO'`. Funções do suporte conferem o papel.
3. Recebem `p_chave uuid`. Inserem em `privado.operacoes` com `on conflict do nothing`. Se a chave já existe com o mesmo resumo de entrada, devolvem o resultado salvo. Com resumo diferente, `CHAVE_REUTILIZADA`. Duas chamadas simultâneas com a mesma chave: a segunda espera a primeira pelo índice único e recebe o mesmo resultado.
4. Validam tudo no servidor. **Nunca confiam em totais, custos ou taxas enviados pela tela**: recalculam e comparam. Se o total esperado pela tela divergir, `TOTAL_MUDOU`, e a tela mostra o novo valor.
5. Travam linhas com `select ... for update`, sempre na ordem **cliente → vendas por id → produtos por id**, para evitar impasse.
6. Gravam auditoria quando a RN-28 exige.
7. Erros são códigos em maiúsculas. A tradução para frases fica em um único arquivo da interface (`mensagens-erro.ts`), com mensagem genérica para código desconhecido.

| Função | Entrada principal | Efeito |
|---|---|---|
| `salvar_produto` | dados, `id` opcional, `quantidade_inicial` | Cria, com movimento `estoque_inicial`, ou edita. Audita mudança de preço |
| `arquivar_produto`, `excluir_produto` | id | RN-24 |
| `definir_imagem_produto` | id, caminhos | Grava após o envio do arquivo |
| `ajustar_estoque` | produto, tipo, quantidade ou contagem, motivo | Movimento `entrada`, `perda` ou `ajuste`. Na contagem, recebe também a quantidade que a tela mostrava; se mudou, `ESTOQUE_MUDOU` |
| `salvar_cliente`, `arquivar_cliente` | dados | |
| `juntar_clientes` | manter, remover | Move vendas e créditos (com a permissão de manutenção de 11.3), arquiva o outro |
| `registrar_venda` | ver 11.5 | |
| `corrigir_venda` | venda antiga, mesma entrada da venda | RN-16 |
| `cancelar_venda` | venda, motivo, destino do valor pago | RN-04, RN-14, RN-15 |
| `editar_venda` | observação, cliente | |
| `alterar_vencimentos` | venda, lista de parcelas não quitadas | Soma não pode mudar |
| `registrar_recebimento` | cliente ou venda, valor, forma, data | Distribui e grava um recebimento por venda, com o mesmo `grupo_id` |
| `anular_recebimento` | recebimento ou grupo, motivo | Se usou crédito, lança o crédito oposto |
| `registrar_saldo_anterior` | cliente, valor, data, parcelas | RN-17 |
| `registrar_devolucao` | venda, itens, destinos, uso do valor | RN-10, RN-15 |
| `registrar_troca` | devolução e nova venda | As duas em uma transação |
| `salvar_lancamento`, `excluir_lancamento` | dados | Exclusão lógica |
| `completar_custo` | item de venda, custo | RN-22 |
| `salvar_categoria`, `salvar_fornecedor`, `salvar_forma_pagamento`, `salvar_configuracoes` | dados | |
| `criar_importacao`, `salvar_linhas`, `decidir_linhas`, `concluir_importacao`, `desfazer_importacao`, `descartar_importacao` | | Seção 16 |
| `anonimizar_cliente` | cliente | Só suporte. 13.5 |
| `salvar_progresso_tutorial` | tutorial, versão, passo, situação | |

| Função de leitura | Devolve |
|---|---|
| `painel_inicial()` | Tudo de 7.2 em um JSON |
| `buscar_produtos(texto, categoria, situacao, cursor, limite)` | Página de produtos, só colunas da lista |
| `buscar_clientes(texto, com_saldo, cursor, limite)` | Página com saldo |
| `ficha_cliente(id)` | Dados, totais, parcelas em aberto, primeiras 10 compras |
| `listar_vendas(filtros, cursor, limite)`, `detalhe_venda(id)` | |
| `a_receber()` | Parcelas pendentes agrupadas |
| `resumo_financeiro(de, ate)` | Indicadores de 10.5 e contagem de itens sem custo |
| `relatorio_*(de, ate, ...)` | Um por relatório de 7.9 |
| `parecidos_cliente(nome, telefone)`, `parecidos_produto(...)` | Até 5 possíveis repetidos |
| `exportar_tudo()` | Para "Baixar meus dados" |

Paginação por cursor (valor de ordenação + id), nunca por `offset`.

### 11.5 Contrato de `registrar_venda`

```jsonc
{
  "chave": "uuid criado quando a tela Nova venda abre",
  "data_venda": "2026-12-17",
  "cliente_id": "uuid ou null",
  "itens": [
    { "produto_id": "uuid", "quantidade": 1, "preco_unitario": 30000, "aceitar_sem_estoque": false },
    { "produto_id": null, "descricao": "Conserto de fecho", "quantidade": 1, "preco_unitario": 2500 }
  ],
  "desconto": { "tipo": "valor", "valor": 1500 },        // ou { "tipo": "percentual", "pontos_base": 500 }
  "recebimentos": [ { "forma_pagamento_id": "uuid", "valor": 11000, "parcelas_cartao": null } ],
  "parcelas_futuras": [ { "vencimento": "2027-01-17", "valor": 10000 }, { "vencimento": "2027-02-17", "valor": 10000 } ],
  "total_esperado": 31000,
  "observacoes": null
}
```

Sequência em uma transação:

1. Padrão de 11.4 (acesso e chave).
2. Validar: de 1 a 100 itens, quantidades positivas, data não futura, peça avulsa com descrição.
3. Travar cliente e produtos. Ler custo, categoria, nome e estoque atuais.
4. Calcular itens, rateio do desconto e total. Comparar com `total_esperado`.
5. Para cada produto, **somar as quantidades repetidas** e comparar com o estoque. Faltando: sem `aceitar_sem_estoque`, `SEM_ESTOQUE` com a lista; com ele, movimento `ajuste` positivo da diferença, motivo "Confirmado na venda".
6. Conferir: Σ recebimentos + Σ parcelas futuras = total. Havendo parcela futura, exigir cliente.
7. Gravar venda, itens, parcela 0 (valor pago agora, se houver), parcelas futuras, recebimentos com taxa, uso de crédito e movimentos `venda`.
8. Guardar o resultado na chave e devolver número, total, pago, saldo e parcelas.

Os gatilhos de 11.3 conferem tudo de novo no encerramento da transação.

---

## 12. Arquitetura técnica recomendada

### 12.1 Alternativas avaliadas

| Alternativa | Vantagem | Por que não |
|---|---|---|
| Programa local com SQLite no notebook | Funciona sem internet, sem custo | Não atende celular nem troca de aparelho; defeito ou furto do notebook compromete tudo; backup e atualização ficam no aparelho dela |
| PostgreSQL e servidor no próprio notebook | Sem mensalidade | Consome memória e CPU que o notebook não tem de sobra; contraria a preferência do responsável |
| Next.js com renderização no servidor, na Vercel | Ecossistema amplo | Acrescenta uma camada de servidor sem ganho em sistema fechado por senha. O plano gratuito da Vercel é restrito a uso pessoal e não comercial |
| Firebase (Firestore) | Modo sem internet pronto | Banco não relacional: integridade entre estoque, vendas e financeiro ficaria por conta do código |
| **Aplicação de página única estática + Supabase** | Nada roda no notebook além do navegador; banco relacional, login, arquivos e API no mesmo serviço; sem servidor próprio para manter | **Escolhida.** Depende de internet (mitigado em 12.7) e de um fornecedor (mitigado por ser PostgreSQL padrão, com backup próprio) |

### 12.2 Visão geral

```
Notebook (aplicativo .exe) / celular (PWA) / qualquer navegador
   │  HTTPS
   ├──► Cloudflare Workers ── arquivos estáticos da aplicação
   │        └── função "backup": agenda diária + botão "Fazer cópia agora"
   │                  │ aciona
   │                  ▼
   │            GitHub Actions ── copia, testa a restauração, criptografa
   │                  │                         │
   │                  ▼                         ▼
   └──► Supabase (São Paulo) ◄── lê ──   Cloudflare R2 (cópias, em outro fornecedor)
          ├─ PostgreSQL: dados + regras (RPC)
          ├─ Auth: login
          └─ Storage: fotos
```

### 12.3 Escolhas e justificativas

| Camada | Escolha | Justificativa |
|---|---|---|
| Interface | React 19 + TypeScript + Vite | Maduro, muito conhecido por agentes de IA e mantenedores. Gera arquivos estáticos |
| Rotas | React Router, modo declarativo, com `lazy` por tela | Modo mais leve da biblioteca |
| Dados do servidor | TanStack Query | Cache em memória, cancelamento de busca antiga, repetição controlada |
| Acesso ao Supabase | `@supabase/postgrest-js` + `@supabase/auth-js` diretamente; `@supabase/storage-js` só na tela que envia foto | Evita carregar tempo real e funções, que não são usados. Ver medição abaixo |
| Formulários | React Hook Form + Zod (`zod/mini`) | Não redesenha o formulário inteiro a cada tecla |
| Estilo | Tailwind CSS 4 com os tokens de 5.3 | CSS final pequeno, sem custo em execução |
| Componentes | Próprios, sobre `<dialog>`, `<button>`, `<input>` nativos. Primitivos do Radix só quando o nativo não resolver | Leveza e controle de tamanho |
| Gráficos | Barras em HTML e CSS | Dispensa biblioteca |
| Tutoriais | driver.js com camada própria fina (15.3) | Licença MIT, carregado só ao abrir um tutorial |
| Planilhas | `read-excel-file`, `write-excel-file`, `papaparse`, em Web Worker, sob demanda | `xlsx` no npm está parado na 0.18.5 e `exceljs` não recebe versão desde 2024 |
| Banco, login, fotos | Supabase, região São Paulo (`sa-east-1`) | Menor latência para Santa Catarina |
| Aplicativo Windows | Tauri 2, com instalador NSIS | Usa o WebView2 do próprio Windows, sem embutir um navegador como o Electron. Detalhes em 17.4 |
| Hospedagem | Cloudflare Workers com arquivos estáticos | Requisições a arquivos estáticos são gratuitas e ilimitadas; permite a função de agendamento no mesmo projeto |
| Backup | GitHub Actions + Cloudflare R2 | Fornecedor diferente do banco. Seção 14 |
| Testes | Vitest, PGlite, PostgreSQL em container no CI, Playwright, axe, Lighthouse CI, size-limit | PGlite roda o PostgreSQL dentro do Node, sem Docker, para testes rápidos |

Versões publicadas em 17/12/2026, para referência: React 19.3, Vite 8.4, Tailwind 4.3, TanStack Query 5.108, React Router 8.5, driver.js 1.14, Vitest 5.1, Playwright 1.66. Use a versão estável atual ao iniciar, fixe no lockfile e confira a compatibilidade do TypeScript com as ferramentas antes de escolher a versão principal.

**Medição que sustenta a escolha do cliente Supabase** (esbuild, minificado, gzip): React + Router em modo de dados + Query + `supabase-js` completo = **172 KB**. React + Router declarativo + Query + `auth-js` + `postgrest-js` = **123 KB**. A segunda base é 28% menor.

### 12.4 Custos recorrentes

Valores consultados em 17/12/2026. Confirme antes de contratar.

| Serviço | Gratuito | Pago |
|---|---|---|
| Supabase | US$ 0: 500 MB de banco, 1 GB de arquivos, 5 GB de tráfego, 2 projetos ativos, **sem backup**, **pausa após 1 semana sem uso** | Pro, a partir de US$ 25/mês: não pausa, 8 GB de banco, 100 GB de arquivos, backup diário guardado por 7 dias |
| Cloudflare Workers | 100 mil requisições dinâmicas por dia, estáticos ilimitados | US$ 5/mês, não necessário |
| Cloudflare R2 | 10 GB, sem custo de saída | US$ 0,015 por GB/mês |
| GitHub Actions | Cota mensal gratuita em repositório privado | Não necessário |
| Domínio próprio | Pode começar no endereço gratuito da Cloudflare | Opcional, anual |

**Recomendação [S], decisão D-01:** desenvolver e pilotar no plano gratuito. Ao aposentar a agenda, adotar o **Pro** se US$ 25/mês couberem no negócio: elimina o risco de pausa e acrescenta backup diário do fornecedor. O plano gratuito é tecnicamente viável porque o volume esperado cabe com folga e o backup próprio não depende do fornecedor. O risco restante é a pausa em férias, que a rotina diária do backup tende a evitar ao consultar o banco, sem que isso seja garantia.

Estimativa de espaço: 5.000 produtos com foto de cerca de 120 KB e miniatura de 12 KB somam aproximadamente 660 MB. Cabe no limite de 1 GB, com aviso ao suporte em 80%.

### 12.5 Estrutura do repositório

```
/
├── MASTER_SPECIFICATION.md
├── README.md                  como rodar, testar e publicar
├── docs/adr/                  decisões técnicas
├── docs/operacao/             restauracao.md, chaves.md, atualizacao.md
├── src/
│   ├── app/                   rotas, moldura, provedores
│   ├── componentes/           biblioteca de 5.4
│   ├── modulos/               inicio, vendas, receber, clientes, produtos,
│   │                          financeiro, relatorios, importar, ajuda, ajustes
│   │   └── <modulo>/          telas, componentes, consultas.ts, validacao.ts
│   ├── dominio/               regras puras: dinheiro, parcelas, desconto, datas, telefone
│   ├── servicos/              supabase.ts, imagens.ts, whatsapp.ts
│   └── tutoriais/             motor e roteiros
├── desktop/                   casca Tauri: janela, ícones, instalador
├── worker/                    agenda e acionamento do backup
├── supabase/migrations/       SQL versionado
├── scripts/backup/            copiar.sh, conferir.sql, restaurar.sh
├── testes/                    banco/, e2e/, desempenho/
└── .github/workflows/         ci.yml, backup.yml, publicar.yml, desktop.yml
```

Cada módulo só importa de `componentes`, `dominio`, `servicos` e de si mesmo. Regra verificada no lint. Os tipos do banco são gerados a partir das migrações.

As regras de `dominio` calculam o que a tela **mostra**. O banco calcula o que é **gravado**. Os dois são testados com a mesma tabela de casos (`testes/casos-contas.json`), para garantir o mesmo resultado.

### 12.6 Ambientes e publicação

| Ambiente | Banco | Uso |
|---|---|---|
| Desenvolvimento | Projeto Supabase separado, com dados inventados | Programar e testar. Roda na máquina do desenvolvedor, nunca no notebook da dona |
| CI | PostgreSQL em container, criado e descartado | Testes |
| Produção | Projeto próprio | Dados reais. Só recebe migrações pelo fluxo de publicação |

Publicação: integrar na `main` → testes → backup verificado com motivo `antes_de_atualizacao`, quando houver migração → migração → publicar a interface. Migrações são aditivas: primeiro acrescenta, depois migra, e só remove em versão posterior. Assim a versão antiga aberta no navegador continua funcionando.

### 12.7 Conectividade

O sistema precisa de internet para consultar e gravar. Isso foi escolhido porque gravar sem conexão exigiria resolver conflitos de estoque e saldo, o que é um risco maior do que a espera.

| Situação | Comportamento |
|---|---|
| Sem internet | Faixa fixa: "Sem internet. Você pode continuar preenchendo. Para salvar, espere a conexão voltar". Botões de salvar explicam o motivo |
| Cai durante a gravação | A tela mantém tudo e tenta de novo com a **mesma chave** (RN-18). Se não conseguir: "Não tenho certeza se salvou. Vou conferir quando a internet voltar". Ao voltar, repete a chave e mostra o resultado verdadeiro |
| Fecha o aplicativo ou o navegador no meio da venda | O rascunho da venda fica guardado só naquele aparelho. Ao voltar: "Você tinha uma venda começada. [Continuar] [Descartar]". Expira em 24 h e é apagado ao sair |
| Queda prolongada | Usar o celular com dados móveis, ou anotar e lançar depois com a data correta |

Nada é enviado sozinho sem a dona ver o resultado.

---

## 13. Segurança e privacidade

### 13.1 Autenticação e sessão

- Supabase Auth com e-mail e senha. O login usa um nome de usuário ligado ao e-mail. Por decisão da responsável (uso interno), a senha pode ser curta; o mínimo é configurado no painel do Supabase. Não exigir símbolos nem troca periódica.
- Cadastro público **desligado** no painel. Contas criadas pelo suporte.
- Conta do suporte com verificação em duas etapas por aplicativo autenticador. Para a dona, opcional, para não criar barreira diária.
- Sessão persistente com renovação rotativa. "Sair de todos os aparelhos" em Ajustes. Desativar o perfil corta o acesso na consulta seguinte, porque toda política consulta `perfil_atual()`.
- O mesmo texto de erro para e-mail ou senha errados. Limite de tentativas do próprio serviço.
- E-mail de recuperação exige um servidor de envio próprio (SMTP) configurado no Supabase; o envio padrão do serviço é só para testes.

### 13.2 Controle de acesso

| Ação | dona | suporte |
|---|:-:|:-:|
| Todo o uso comercial | ✓ | ✓ |
| Configurações da loja, categorias, formas de pagamento | ✓ | ✓ |
| Pedir backup e baixar os próprios dados | ✓ | ✓ |
| Diagnóstico, auditoria, anonimização | | ✓ |
| Restaurar backup | | ✓, fora da aplicação |
| Criar contas | | ✓, no painel do Supabase |

RLS ligada em **todas** as tabelas. Sem perfil ativo, nenhuma linha é devolvida. Sem escrita direta. O CI falha se existir tabela em `public` sem RLS ou função executável por `anon`.

### 13.3 Segredos

| Segredo | Onde fica | Nunca |
|---|---|---|
| Chave publicável do Supabase (`sb_publishable_…`) | Pacote do navegador. É pública por projeto; a proteção é a RLS | |
| Chave secreta (`sb_secret_…`) | Somente se necessária em servidor. **O projeto não deve precisar dela** | Navegador, repositório |
| Conexão do banco para backup | Segredo do GitHub Actions | Registros de execução |
| Credenciais do R2 | Segredo do GitHub Actions, com escrita e leitura só no bucket de backup | |
| Token para acionar o backup | Segredo do Worker, token refinado só deste repositório, permissão de Actions | |
| Chave **privada** de criptografia | Duas cópias fora da nuvem (14.6) | GitHub, Supabase, Cloudflare |

Use as chaves novas do Supabase. As antigas `anon` e `service_role` estão em desativação. Varredura de segredos no CI. Repositório privado.

### 13.4 Proteções da aplicação

- HTTPS obrigatório, com HSTS. Cabeçalhos: `Content-Security-Policy` sem script de terceiros e com `connect-src` restrito ao Supabase e à própria origem, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'`.
- Proibido `dangerouslySetInnerHTML`. Nomes vindos de planilha são tratados como texto.
- Ao gerar CSV ou Excel, texto que começa com `=`, `+`, `-` ou `@` é gravado como texto, para não virar fórmula.
- Fotos: aceitar só JPEG, PNG e WebP. A foto é redesenhada no aparelho, o que também remove a localização GPS.
- O bucket de fotos tem leitura pública por endereço com UUID, sem listagem, para permitir cache permanente. **Só fotos de produto** entram nele, nunca foto de cliente ou documento. Envio exige perfil ativo.
- Dependências atualizadas por robô, com testes; alertas de segurança ligados.
- Orientar a dona a usar bloqueio de tela no notebook e no celular.

### 13.5 LGPD

Orientação técnica, não parecer jurídico.

- **Coletar o mínimo.** Obrigatório só o nome. Não coletar CPF, documento, foto ou dado sensível. A ajuda do campo Observações diz: "Não anote saúde, religião ou assuntos íntimos".
- **Finalidade:** registrar compras, cobrar valores combinados, atender garantia e contato comercial. Mensagem de aniversário ou novidade só para quem não pediu para parar: respeitar `clientes.aceita_mensagens`, editável na ficha.
- **Direitos da pessoa:** ver e corrigir (ficha), receber cópia (Baixar dados desta cliente, só para o suporte), eliminar (anonimizar).
- **Anonimizar:** nome vira "Cliente removida nº X"; telefone, WhatsApp, e-mail, aniversário, endereço e observações ficam nulos, e as observações das vendas dela também. **Apagar os mesmos dados em `auditoria`, `importacao_linhas` e `privado.operacoes`.** Vendas e valores permanecem. Não é permitido com saldo em aberto.
- **Retenção técnica:** linhas de importação concluída são apagadas após 60 dias; chaves de operação, após 30 dias.
- **Cópias antigas:** o dado some dos backups ao fim da retenção (14.5). Os identificadores anonimizados vão no manifesto de cada backup e são reaplicados em qualquer restauração.
- **Pequeno porte:** a Resolução CD/ANPD nº 2/2022 dispensa agentes de pequeno porte de indicar encarregado, desde que mantenham um canal de comunicação com os titulares. Usar o telefone da loja como canal. Confirmar o enquadramento.
- **Incidente:** `docs/operacao/incidente.md` com: revogar sessões e chaves, avaliar alcance pela auditoria e pelos registros, comunicar conforme orientação vigente da ANPD.
- Os dados ficam em São Paulo, e as cópias criptografadas em outro fornecedor, possivelmente fora do Brasil. Registrar isso em `docs/operacao/privacidade.md`.

---

## 14. Backup e restauração [C]

### 14.1 Princípio

Um backup só recebe a situação **verificado** depois de ter sido **restaurado em um banco vazio e conferido**. Agendar, gerar ou enviar o arquivo não basta.

### 14.2 O que é copiado

| Conteúdo | Como |
|---|---|
| Todo o banco de negócio: schemas `public` e `privado` (produtos, estoque, clientes, vendas, financeiro, configurações, auditoria) | `pg_dump` em formato custom |
| Fotos dos produtos | Cópia incremental do Storage. **O backup do banco no Supabase não inclui arquivos**, só a lista deles |
| Estrutura e regras | No repositório (migrações) e também dentro do dump |
| Contas de login | Não copiadas. São duas, recriadas em minutos e religadas em `perfis.auth_user_id` |

### 14.3 Agendamento

O agendador do GitHub pode atrasar, pular execuções em horários de pico e ser desligado após 60 dias sem atividade em repositório público, com relatos também em privado. Por isso ele não pode ser o único relógio.

1. **Relógio principal:** função agendada da Cloudflare, todo dia às 03h17 de Brasília. Reativa o workflow se estiver desligado e o aciona.
2. **Reserva:** `schedule` diário no próprio workflow, às 05h41.
3. **Decisão dentro do workflow:** se já existe backup verificado há **menos de 3 dias de calendário**, encerra sem fazer nada. Compare datas, não horas: 71 h 50 min contaria como "menos de 72 h" e empurraria o backup para o quarto dia.
4. **Consequência útil:** se o backup falhar, a tentativa se repete no dia seguinte, sem intervenção.
5. `concurrency` impede duas execuções ao mesmo tempo.

O intervalo fica na variável `INTERVALO_BACKUP_DIAS`, com valor 3. **Recomendação [S], D-10:** mudar para 1 quando a agenda for aposentada. O custo é praticamente o mesmo e a perda máxima cai de 3 dias de vendas para 1.

### 14.4 Etapas do workflow

| # | Etapa | Falha se |
|---|---|---|
| 1 | Registrar `em_andamento` em `backup_execucoes` | |
| 2 | Contar na origem: linhas por tabela, soma de `movimentos_estoque.quantidade`, soma dos saldos | Não conectar |
| 3 | `pg_dump -Fc --no-owner -n public -n privado` | Arquivo vazio ou erro |
| 4 | Copiar fotos novas para `imagens/`, sem apagar nada no destino | Produto com `imagem_path` sem arquivo correspondente |
| 5 | **Restaurar** em PostgreSQL limpo, em container da mesma versão principal | `pg_restore` com erro |
| 6 | **Conferir:** `verificar_integridade()` sem linhas; em tabelas que só crescem (vendas, itens, recebimentos, movimentos), quantidade restaurada maior ou igual à da etapa 2; queda de mais de 5% em qualquer contagem em relação ao último backup gera falha para análise | Qualquer diferença |
| 7 | Criptografar com `age`, usando a chave **pública** | |
| 8 | Enviar ao R2, **baixar de volta** e comparar SHA-256 | Diferença |
| 9 | Enviar o manifesto (`.json`): data, versão, contagens, hash, lista de ids anonimizados. Sem nenhum dado pessoal | |
| 10 | Registrar `verificado` e avisar o monitor externo | |
| Sempre | Em erro, registrar `falhou` com o motivo e apagar arquivos temporários do executor | |

A verificação acontece antes da criptografia de propósito: assim a chave privada nunca precisa estar na nuvem. O ensaio trimestral (14.8) cobre a abertura do arquivo criptografado.

**Cuidados já identificados:**

- Os executores do GitHub só têm IPv4. Use o endereço **Session pooler** do Supabase; a conexão direta é IPv6.
- O `pg_dump` precisa ser da mesma versão principal do servidor ou mais novo.
- Antes de restaurar, o banco de teste precisa de: papéis `anon` e `authenticated`, schema `auth` com uma função `auth.uid()` de apoio, schema `extensions` com `unaccent` e `pg_trgm`, e o schema `public` removido, porque o dump o recria. Esta sequência foi ensaiada com sucesso.
- O usuário de banco do backup deve ter só leitura, mais escrita em `backup_execucoes`, e precisa enxergar as linhas apesar da RLS (`bypassrls`, ou política própria). Sem isso, o dump falha ou sai vazio. A contagem da etapa 2 protege contra esse caso.

### 14.5 Armazenamento e retenção

Bucket R2 privado, sem acesso público:

| Prefixo | Conteúdo | Guardar |
|---|---|---|
| `banco/ciclo/` | Cada backup | 45 dias |
| `banco/mensal/` | O primeiro verificado de cada mês | 12 meses |
| `banco/atualizacao/` | Antes de migração | 45 dias |
| `manifestos/` | Manifestos | 24 meses |
| `imagens/` | Fotos, uma vez cada | Enquanto o produto existir |

Expiração por regras de ciclo de vida. Trava do bucket (*bucket lock*) de 30 dias em `banco/`, que impede apagar ou sobrescrever cópias recentes, mesmo com a credencial do backup vazada.

### 14.6 Chave de criptografia

Par de chaves `age`. A pública fica no repositório. A privada, em **dois** lugares independentes: gerenciador de senhas do suporte e cópia impressa em local seguro na casa da família. **Sem a chave privada, nenhuma cópia pode ser aberta.** Este aviso fica em destaque em `docs/operacao/chaves.md`.

### 14.7 Detecção de falhas

Três camadas independentes: (1) e-mail do GitHub quando a execução falha; (2) monitor externo do tipo "sinal de vida" (ex.: Healthchecks.io), que avisa o suporte por e-mail se não receber sinal em `intervalo + 1 dia`, e cobre o caso em que **nada** executou; (3) a própria aplicação, que compara a data do último `verificado` e mostra aviso após `intervalo + 1 dia`.

### 14.8 Restauração

Como a dona nunca deve correr o risco de substituir dados atuais por antigos, **não existe botão de restaurar na aplicação**. Enganos do dia a dia são resolvidos por Desfazer, Corrigir, Anular, Arquivar e Desfazer importação.

Procedimento do suporte, a detalhar em `docs/operacao/restauracao.md` com comandos exatos:

1. Identificar a causa e a data do backup desejado. Pedir à dona que pare de lançar.
2. Se o banco atual ainda responde, fazer uma cópia dele, mesmo com defeito.
3. Baixar `.dump.age` e manifesto do R2; conferir o SHA-256; abrir com a chave privada.
4. Criar um **projeto Supabase novo**. Nunca restaurar por cima do atual.
5. Executar `scripts/backup/restaurar.sh`: prepara extensões, restaura e confere integridade e contagens contra o manifesto.
6. Reaplicar anonimizações do manifesto **mais recente**.
7. Copiar `imagens/` para o novo Storage.
8. Recriar as duas contas e religar `perfis.auth_user_id`. Conferir RLS e permissões com a suíte de testes de acesso.
9. Apontar a aplicação para o novo projeto e publicar.
10. Conferir com a dona: total a receber, últimas 5 vendas, 3 clientes. Relançar o que aconteceu depois da cópia.
11. Registrar o ocorrido. Manter o projeto antigo intacto por 30 dias.

**Recuperação parcial** (ex.: só um cliente): restaurar em banco temporário, extrair as linhas e regravá-las pelas funções normais.

**Ensaio:** antes do uso com dados reais e depois a cada 3 meses, executar os passos 3 a 8 em um projeto de teste usando a chave privada guardada, medir o tempo e registrar em `docs/operacao/ensaios.md`. Meta: até 4 horas.

### 14.9 Tela Cópia de segurança

> **Seus dados estão protegidos**
> Última cópia conferida: ontem, às 3h25.
> A próxima será feita sozinha em 19/12. Você não precisa fazer nada.
> [Fazer uma cópia agora]   [Ver cópias anteriores]

"Fazer uma cópia agora" chama o Worker, que confere a sessão no Supabase, limita a um pedido por hora e aciona o workflow com `motivo = manual`. A tela mostra "Fazendo a cópia. Leva alguns minutos" e atualiza a cada 15 s **apenas enquanto está aberta**. Em atraso ou falha: "A última cópia tem 5 dias. O suporte já foi avisado. Seus dados continuam no sistema normalmente".

---

## 15. Ajuda e tutoriais interativos [C]

### 15.1 Central de ajuda

Botão **Ajuda** fixo no topo de todas as telas. Abre uma página com:

1. **"Ajuda desta tela":** tutorial e perguntas ligados à tela de onde ela veio.
2. Busca por palavras ("devolver", "fiado", "apaguei").
3. Assuntos: Vender · Receber e cobrar · Produtos e estoque · Clientes · Planilhas · Dinheiro e relatórios · Segurança.
4. **Falar com o suporte:** abre o WhatsApp do suporte com o nome da tela.

Cada pergunta tem resposta em até 4 passos curtos e, quando existir, o botão **"Me mostre na tela"**. Perguntas mínimas: as oito pedidas (cadastrar produto, cadastrar cliente, registrar venda, consultar estoque, alterar informações, importar produtos, consultar pagamentos, usar relatórios) e mais: "Errei uma venda, e agora?", "A cliente pagou só uma parte", "A cliente quer trocar", "Como anoto o que já me deviam?", "Vendi algo que não está cadastrado", "Acabou a internet", "Meus dados estão seguros?".

### 15.2 Comportamento dos tutoriais

| Item | Regra |
|---|---|
| Destaque | Recorte iluminado sobre o **elemento real**, contorno de 3 px na cor de foco e fundo escurecido em 45%, que deixa o resto visível |
| Interação | Nos passos de ação, o elemento destacado funciona de verdade. Cliques fora não fazem nada nem encerram |
| Balão | Título, até 2 frases (máximo de 140 caracteres), "Passo 3 de 8" com barra, **Voltar**, **Avançar** e **Sair do tutorial** |
| Passo de ação | Avança sozinho quando ela faz o que foi pedido, e também por "Avançar" quando o passo for opcional |
| Sair | Pergunta uma vez: "Sair do tutorial? Você pode voltar pela Ajuda". `Esc` faz o mesmo |
| Recomeçar | Botão "Começar de novo" na Ajuda e na tela final. Se parou no meio: "Continuar de onde parou" ou "Começar de novo" |
| Progresso | Guardado em `tutoriais_progresso`, vale em qualquer aparelho |
| Computador | Balão ao lado do elemento, sem cobri-lo, sempre inteiro na tela |
| Celular | Balão em faixa no lado oposto ao elemento (topo ou base). Com o teclado aberto, vai para o topo e encolhe para uma frase. Usar `visualViewport` |
| Acessibilidade | Foco no balão, leitura anunciada, navegação por teclado, sem movimento se o aparelho pedir |
| Desempenho | Motor e roteiros carregados só ao iniciar |

**Praticar sem criar dado falso.** O tutorial usa a tela verdadeira e pode ser seguido com um caso real. No último passo, antes de gravar, aparecem duas opções: **"Era de verdade, pode salvar"** e **"Era só treino, não salvar"**. No treino nenhuma função de escrita é chamada, e o formulário é limpo. Tutoriais que exigem algo já existente (receber, corrigir) usam um registro real **só para mostrar** e terminam antes da gravação; se não houver nenhum: "Este tutorial fica disponível depois da sua primeira venda a prazo".

### 15.3 Implementação

Roteiros são dados, não código espalhado:

```ts
type Passo = {
  alvo: string;                  // valor de data-tour, nunca classe CSS ou texto
  rota?: string;                 // navega antes, se necessário
  titulo: string; texto: string;
  tipo: 'explicar' | 'clicar' | 'preencher' | 'decidir_salvar';
  opcional?: boolean;
  seAusente?: 'pular' | 'encerrar';
};
type Tutorial = { id: string; versao: number; nome: string; minutos: number; requisito?: string; passos: Passo[] };
```

- Elementos marcados com `data-tour="produto-nome"` desde a criação da tela.
- Esperar o alvo por até 3 s, rolar até ele e só então destacar. Se não aparecer, seguir `seAusente`; nunca travar.
- Blocos fechados ("Mais informações") são abertos pelo motor quando contêm o alvo.
- Aumentar `versao` quando o fluxo mudar.
- **Teste automático percorre todos os tutoriais em 1366 × 768 e 390 × 844** e falha se algum alvo não existir, estiver coberto ou fora da tela. É isso que mantém o tutorial igual à interface real.

### 15.4 Roteiros

**T-00 · Boas-vindas** (primeiro acesso, 1 minuto)

| # | Alvo | Texto | Tipo |
|---|---|---|---|
| 1 | tela inteira | Olá! Este é o novo lugar da sua agenda. Vou mostrar onde fica cada coisa. [Vamos lá] [Agora não] | explicar |
| 2 | `nova-venda` | Aqui você anota uma venda. É o botão que você mais vai usar. | explicar |
| 3 | `cartao-receber` | Aqui aparece quanto suas clientes ainda devem. | explicar |
| 4 | `menu-clientes` | Aqui ficam suas clientes e tudo o que cada uma comprou. | explicar |
| 5 | `menu-produtos` | Aqui ficam suas peças, com preço e quantidade. | explicar |
| 6 | `botao-ajuda` | Ficou em dúvida? Toque em Ajuda. Eu mostro o caminho na própria tela. | explicar |
| 7 | tela inteira | Pronto! Quer cadastrar sua primeira peça agora? [Quero] [Depois] | explicar |

No celular, os passos 4 e 5 apontam para "Mais".

**T-01 · Cadastrar um produto** (2 minutos)

| # | Alvo | Texto | Tipo |
|---|---|---|---|
| 1 | `produtos-cadastrar` | Toque aqui para cadastrar uma peça. | clicar |
| 2 | `produto-foto` | Se quiser, tire uma foto. Pode deixar para depois. | preencher, opcional |
| 3 | `produto-nome` | Escreva um nome fácil de lembrar. Exemplo: Anel Solitário. | preencher |
| 4 | `produto-categoria` | Escolha o tipo da peça. | clicar |
| 5 | `produto-preco` | Por quanto você vende? Pode escrever só 150. | preencher |
| 6 | `produto-quantidade` | Quantas você tem? Use os botões de mais e menos. | preencher |
| 7 | `produto-mais` | Aqui ficam dados opcionais, como o preço de custo. Não precisa preencher agora. | explicar |
| 8 | `produto-salvar` | Para guardar, o botão é este. Esta peça é de verdade ou foi só treino? | decidir_salvar |

**T-02 · Fazer uma venda** (3 minutos)

| # | Alvo | Texto | Tipo |
|---|---|---|---|
| 1 | `nova-venda` | Toque em Nova venda. | clicar |
| 2 | `venda-busca` | Escreva parte do nome da peça e toque nela quando aparecer. | preencher |
| 3 | `venda-avulsa` | Se a peça não estiver cadastrada, use este botão. | explicar |
| 4 | `venda-itens` | Confira a peça, a quantidade e o preço. | explicar |
| 5 | `venda-cliente` | Escolha a cliente. Se for nova, você cadastra aqui mesmo. | preencher, opcional |
| 6 | `venda-pagamento` | Ela pagou tudo, uma parte, ou vai pagar depois? | clicar |
| 7 | `venda-forma` | Como ela pagou? | clicar, pular se ausente |
| 8 | `venda-resumo` | Veja aqui o total e quanto fica faltando. | explicar |
| 9 | `venda-confirmar` | Este botão guarda a venda. Foi de verdade ou só treino? | decidir_salvar |

**T-03 · Receber um pagamento** (requisito: existir saldo a receber)

| # | Alvo | Texto | Tipo |
|---|---|---|---|
| 1 | `menu-receber` | Toque em A receber. | clicar |
| 2 | `receber-atrasados` | Quem está com pagamento atrasado aparece primeiro. | explicar, pular se ausente |
| 3 | `receber-botao` | Quando a cliente pagar, toque em Receber. | clicar |
| 4 | `receber-valor` | Confira o valor. Se ela pagou só uma parte, mude aqui. | explicar |
| 5 | `receber-forma` | Escolha como ela pagou. | explicar |
| 6 | `receber-confirmar` | Este botão anota o pagamento. Como é só uma demonstração, não vou salvar. | explicar |

**T-04 · Cadastrar uma cliente** (passos: `menu-clientes` → `clientes-cadastrar` → `cliente-nome` → `cliente-telefone` → `cliente-whatsapp` → `cliente-mais` → `cliente-salvar`).
**T-05 · Ver e ajustar o estoque** (`menu-produtos` → `produtos-busca` → `produto-linha` → `produto-quantidade-atual` → `produto-ajustar` → `ajuste-motivo` → `ajuste-confirmar`, demonstração).
**T-06 · Cadastrar várias peças seguidas** (`produtos-serie` → `serie-categoria` → `serie-nome` → `serie-preco` → `serie-proxima` → `serie-ultimas`).
**T-07 · Trazer produtos de uma planilha** (`importar-modelo` → `importar-arquivo` → `importar-colunas` → `importar-problemas` → `importar-repetidos` → `importar-concluir`; a partir do arquivo, continua só se ela escolher um).
**T-08 · Corrigir ou cancelar uma venda** (`menu-vendas` → `venda-linha` → `venda-corrigir` → `venda-devolver` → `venda-cancelar`, demonstração).
**T-09 · Entender o dinheiro** (`financeiro-vendido` → `financeiro-recebido` → `financeiro-falta` → `financeiro-lucro` → `relatorios-cartoes`).

Os textos de T-04 a T-09 seguem o mesmo estilo e devem ser escritos junto com a tela.

---

## 16. Importação em massa

### 16.1 Escolha do caminho

Em "Cadastrar vários produtos", três opções em frases:

| Opção | Para quem |
|---|---|
| **Tenho as peças na mão** → cadastro em série | Sem planilha. Com foto. O caminho mais simples para a dona |
| **Tenho uma planilha** → importação | Já existe Excel, ou o suporte digitou |
| **Quero preencher uma planilha** → baixar modelo | Muitos itens, digitando no computador |

### 16.2 Modelos

Arquivos `.xlsx` com cabeçalho fixo, linha de exemplo marcada "EXEMPLO (apague esta linha)", que é ignorada na importação, e uma aba "Como preencher".

**Produtos:** Nome*, Categoria*, Preço de venda*, Quantidade*, Preço de custo, Código, Tamanho, Material, Fornecedor, Avisar quando restarem, Descrição, Observações.
**Clientes:** Nome*, Telefone, WhatsApp, E-mail, Aniversário, Endereço, Observações, **Valor que já deve**, **Vencimento** (geram saldo anterior).

### 16.3 Etapas na tela

1. **Escolher o arquivo.** Botão grande e arrastar como alternativa. A planilha é lida no aparelho, em Web Worker, sem travar a tela.
2. **Conferir as colunas.** Só aparece se alguma coluna não for reconhecida. "Qual coluna tem o preço de venda?", com 3 exemplos de conteúdo. Reconhecer sinônimos: produto, descrição, valor, preço, qtd, estoque, celular, fone, nascimento.
3. **Revisar.** Resumo: "**118 prontos** · **4 para corrigir** · **3 parecem repetidos**". Três abas com esses nomes. Em "Para corrigir", a linha mostra só o campo com problema, a explicação e o campo já editável. Ações em lote: "Criar as categorias que faltam", "Usar quantidade 1 onde está vazio".
4. **Repetidos.** Lado a lado, "Já existe" e "Na planilha": **Somar ao estoque**, **Atualizar os dados**, **É outra peça, criar**, **Ignorar**. Com "Fazer o mesmo com os outros".
5. **Confirmar.** "Vou cadastrar 118 produtos e somar o estoque de 3. Nada do que já existe será apagado."
6. **Resultado.** Totais, "Ver produtos" e **"Desfazer esta importação"**.

Os dados revisados ficam em `importacao_linhas`. Se fechar no meio: "Você tem uma planilha em revisão. [Continuar] [Descartar]".

### 16.4 Leitura e validação

| Campo | Aceitar | Problema |
|---|---|---|
| Dinheiro | `150`, `150,90`, `R$ 1.250,00`, `1250.00`, número do Excel | Vazio no preço de venda, zero, negativo, texto |
| Dinheiro ambíguo | `1.250` como texto é lido como R$ 1.250,00 e marcado "confira" | |
| Quantidade | Inteiro ≥ 0 | Decimal, negativo |
| Categoria | Sem diferenciar acento e maiúscula; singular e plural | Desconhecida: criar ou escolher |
| Telefone | Com ou sem máscara e 55; grava só dígitos com 55 | Sem DDD: perguntar uma vez "Qual o DDD desses telefones?". Notação científica do Excel (`5,5E+12`) é recusada com explicação |
| Data | `15/03`, `15/03/1970`, data do Excel | Impossível, como 31/02. Nunca interpretar como mês/dia |
| Texto | Remove espaços extras e caracteres invisíveis | Acima do limite |
| CSV | UTF-8 ou Windows-1252; separador `;`, `,` ou tabulação, detectado | |

Arquivo com senha, `.xls` antigo, vazio ou acima do limite: mensagem específica com o que fazer. Fórmulas: usar o valor calculado. Linhas em branco são ignoradas.

### 16.5 Detecção de repetidos

| Nível | Produtos | Clientes |
|---|---|---|
| Certo | Mesmo código | Mesmo telefone **e** mesmo nome normalizado |
| Provável | Mesmo nome normalizado, categoria e tamanho | Mesmo telefone com nome diferente |
| Possível | Semelhança de nome ≥ 0,7 (trigramas), mesma categoria e mesmo preço | Semelhança de nome ≥ 0,8 |

A comparação é feita também **dentro** da própria planilha. Certo e provável exigem decisão. Possível só avisa e fica marcado como "criar". Nada é mesclado sem decisão.

### 16.6 Gravação

`concluir_importacao` revalida todas as linhas no servidor e grava tudo em uma transação, ou nada. Linhas enviadas em blocos de 200 na etapa de revisão. Limite de 2.000 linhas; acima disso, pedir para dividir o arquivo. Meta: 500 produtos concluídos em até 5 s.

### 16.7 Desfazer

Possível enquanto nenhum item criado tiver sido usado. Produtos e clientes sem uso são removidos; estoque somado volta por movimento de ajuste; saldos anteriores sem pagamento são cancelados e a cliente correspondente é arquivada, porque a venda cancelada continua ligada a ela. Itens já usados permanecem e são listados: "3 peças já foram vendidas e continuam cadastradas". Campos atualizados em registros existentes voltam ao valor anterior, guardado na auditoria, se não mudaram depois.

### 16.8 Inteligência artificial: avaliação

| Ideia | Decisão |
|---|---|
| Reconhecer a joia pela foto e preencher nome e preço | **Não.** Não há como saber preço, material ou código pela foto; corrigir palpites demora mais que escolher em botões |
| Ler a agenda manuscrita dentro do sistema | **Não na versão 1.** Uso único, com custo, chave de API, dados de clientes enviados a terceiro e erros em valores |
| Usar IA **fora** do sistema na carga inicial | **Recomendado.** O suporte fotografa páginas da agenda ou notas do fornecedor, transcreve com um assistente de IA para a planilha modelo, a dona confere os valores e a importação valida. Enviar só o necessário e verificar a política de dados da ferramenta |

---

## 17. Responsividade e experiência móvel

### 17.1 Faixas

| Faixa | Organização |
|---|---|
| 360 a 639 px | Uma coluna, barra inferior, botão principal fixo embaixo, listas em cartões |
| 640 a 1023 px | Uma coluna larga ou duas em fichas, barra inferior |
| 1024 px ou mais | Barra lateral, tabela nas listas, resumo da venda fixo à direita |

Projetar primeiro em 390 × 844 e em **1366 × 768**, resolução provável do notebook (confirmar em D-05). Nesta, a Nova venda mostra itens e total sem rolar a página com até 4 peças.

### 17.2 Regras do celular

- Campos com 18 px, o que também evita o zoom automático do iPhone. Teclado certo: `inputmode="decimal"`, `numeric`, `tel`, `email`.
- Botão principal acima do teclado aberto. Respeitar áreas seguras (`env(safe-area-inset-*)`) e usar `dvh`.
- Diálogos ocupam a tela inteira, com título e "Voltar". Nada depende de arrastar.
- Foto: `<input type="file" accept="image/*" capture="environment">` em "Tirar foto", e o mesmo sem `capture` em "Escolher foto".
- Tabelas não existem no celular: viram cartões com rótulo e valor.
- Testar em um iPhone e um Android reais.

### 17.3 PWA: decisão

**Sim, desde a Fase 0 [C].** É a forma de uso no celular e a reserva no computador, instalável por Chrome, Edge ou Brave. Serve para instalar e abrir rápido. Ganhos: ícone na tela inicial e na área de trabalho, janela sem barra do navegador e abertura sem baixar a interface de novo.

- Guardar em cache apenas a interface (HTML, JS, CSS, fonte). **Nunca** respostas da API nem dados de clientes.
- Telas usadas raramente entram no cache quando abertas, não na instalação.
- Nova versão: aplicada na próxima abertura, ou por um aviso "Há uma versão nova. [Atualizar agora]", nunca no meio de um formulário alterado. O HTML não pode ficar preso em cache. Se um arquivo de versão antiga não existir mais, recarregar uma vez automaticamente.
- Instruções de instalação por aparelho na Ajuda. No iPhone o processo é manual pelo menu Compartilhar.
- Pedir armazenamento persistente. Lembrar que no iPhone o login do aplicativo instalado é separado do login no Safari.

### 17.4 Aplicativo para Windows com instalador [C]

No notebook, a dona usa um programa instalado, sem abrir navegador. É uma **casca fina** feita com Tauri 2, que abre em janela própria o mesmo sistema hospedado do PWA. Não existe uma segunda versão da interface nem um segundo banco.

**Decisões [T]**

| Tema | Decisão | Motivo |
|---|---|---|
| Conteúdo da janela | Endereço HTTPS de produção | Cada melhoria chega sozinha, sem reinstalar. O service worker de 17.3 mantém a abertura rápida |
| Instalador | NSIS (`-setup.exe`), `installMode: currentUser`, em português | Não pede senha de administrador |
| WebView2 | `webviewInstallMode: embedBootstrapper` | Instala o componente se faltar e acrescenta cerca de 1,8 MB |
| Regras de negócio na casca | **Nenhuma** | A casca quase nunca muda, e o celular não fica diferente |
| Atualização da casca | Manual, pelo suporte, só quando necessário | Evita manter chave e servidor de atualização |
| Onde é gerado | GitHub Actions, executor Windows | Ninguém precisa instalar Rust |

**Comportamento da janela**

1. Nome e ícone da loja, atalho na área de trabalho e no menu Iniciar, desinstalador comum. Abre maximizada e lembra tamanho e posição. Largura mínima de 1024 px, para manter a barra lateral.
2. Abrir de novo traz a janela existente para a frente; nunca há duas.
3. Fechar a janela encerra todos os processos. Não fica na bandeja nem inicia com o Windows. Se houver formulário alterado, vale a pergunta "Sair sem salvar?".
4. **Primeira abertura sem internet:** página local incluída na casca: "Sem internet. Confira a conexão. [Tentar de novo]". Nunca tela branca ou erro do WebView2. Nas seguintes, vale 12.7.
5. **Links externos** (WhatsApp, ligação, e-mail) abrem no programa padrão do Windows, nunca dentro da janela.
6. **Baixar em Excel** salva em Downloads e mostra "Arquivo salvo em Downloads. [Abrir pasta]". **Imprimir** abre a janela de impressão do Windows.
7. Escolher foto e planilha usa a janela de arquivos do Windows. "Tirar foto" só aparece quando houver câmera.
8. `Ctrl` com `+` e `-` muda o tamanho. Ferramentas de desenvolvedor e menu de contexto do navegador ficam desligados na versão final.
9. O login é próprio do aplicativo: quem entrou no navegador precisa entrar uma vez nele.

**Segurança**

- Navegação permitida somente para a origem da aplicação. O resto é bloqueado ou aberto fora (item 5), com lista de esquemas aceitos: `https`, `tel`, `mailto`.
- O conteúdo remoto **não recebe nenhuma permissão nativa** do Tauri (`capabilities` sem acesso remoto). As poucas funções nativas ficam no lado Rust, ligadas aos eventos de navegação, download e janela. "Abrir pasta" só abre Downloads.
- A casca informa sua versão por um valor somente de leitura, `window.__APP_DESKTOP__ = { versao }`, injetado na abertura. A interface usa isso para esconder o convite de instalar o PWA e mostrar a versão no Diagnóstico. **Nunca** para decidir permissão.
- Nenhum segredo dentro do `.exe`.

**Geração e entrega**

`desktop.yml` roda ao criar uma etiqueta `desktop-vX.Y.Z`: compila, instala, abre, confere e publica o instalador com SHA-256 em uma versão do repositório privado. Na Fase 0 são gerados dois, "Marilda Jóias (teste)" e "Marilda Jóias", com identificadores e endereços diferentes, para não misturar dados.

Sem certificado de assinatura pago, o Windows pode mostrar um aviso do SmartScreen. O suporte instala, conferindo antes o SHA-256. **Não orientar a dona a ignorar avisos de segurança** e não desligar o SmartScreen. Comprar certificado só faria sentido se o programa fosse distribuído a mais pessoas.

**Compatibilidade.** Windows 10 22H2 ou 11, 64 bits. Processadores Intel de 4ª geração não estão na lista oficial do Windows 11, então o notebook provavelmente usa Windows 10, cujo suporte comum terminou em 14/10/2025. A Microsoft informa que o WebView2 continua atualizado no Windows 10 22H2 até pelo menos outubro de 2028, mas isso não cobre o restante do sistema. Ver D-13.

**Memória: o que esperar.** O WebView2 usa o mesmo motor do Edge. A economia vem de **não precisar manter um navegador com outras abas e extensões aberto**; a tela do sistema em si consome parecido. Se o navegador continuar aberto ao lado, os consumos se somam. Por isso a Fase 0 mede as duas formas no notebook real.

**Se a casca falhar,** o PWA e o navegador continuam funcionando com os mesmos dados. O endereço fica anotado em `docs/operacao/`.

---

## 18. Requisitos de desempenho e otimização [C, prioridade absoluta]

### 18.1 Perfil de medição

| Perfil | Definição |
|---|---|
| **Real** | O notebook da dona (i5 de 4ª geração, 8 GB, SSD), usando o aplicativo de 17.4, rede dela, outros programas habituais abertos. **É o que decide** |
| **CI** | Chromium com CPU reduzida em 4×, 10 Mbps, 40 ms de latência. Serve para comparar versões |
| **Celular** | Um Android intermediário real |

Base de teste: 5.000 produtos, 3.000 clientes, 10.000 vendas, 20.000 itens, 15.000 recebimentos, gerados no ambiente de desenvolvimento.

### 18.2 Metas

Dois tempos diferentes: **resposta visual** é quando a tela reage ao toque; **conclusão** é quando o servidor terminou.

| Medida | Meta | Limite de reprovação | Como medir |
|---|---|---|---|
| Resposta visual a qualquer toque (INP) | ≤ 100 ms | 200 ms | Event Timing, p75 |
| Digitar em campo | ≤ 50 ms por tecla | 100 ms | Painel de desempenho |
| Abertura, primeira vez (conteúdo principal visível) | ≤ 2,5 s | 3 s | LCP, perfil CI |
| Abertura, visitas seguintes | ≤ 1 s para a moldura, ≤ 1,8 s com dados | 2,5 s | Perfil Real |
| Navegar entre telas: resposta visual | ≤ 100 ms | 200 ms | |
| Navegar entre telas: com dados | ≤ 500 ms | 800 ms | p75 |
| Busca de produto ou cliente, após a última tecla | ≤ 500 ms, já com a espera de 200 ms | 800 ms | p75 |
| Primeira página de qualquer lista | ≤ 500 ms | 800 ms | p75 |
| Confirmar venda: conclusão | ≤ 800 ms | 1,5 s | p95 |
| Início completo | 1 chamada, ≤ 400 ms | 800 ms | p75 |
| Relatório de 12 meses | ≤ 1,5 s | 3 s | p95 |
| Memória do processo da página após abrir | ≤ 150 MB | 200 MB | Gerenciador de tarefas |
| Memória **total** do aplicativo, somando todos os processos do WebView2 | ≤ 350 MB | 500 MB | Gerenciador de tarefas. Meta provisória, a calibrar na Fase 0 |
| Processos após fechar o aplicativo | 0 | 0 | Gerenciador de tarefas |
| Memória do processo da página após 1 h de uso com 50 navegações | ≤ 250 MB, sem crescimento contínuo | 350 MB | Roteiro automatizado e manual |
| CPU com a tela parada | < 1% | 3% | Gerenciador de tarefas |
| Enviar foto enquanto preenche outro produto | Digitação dentro da meta | 100 ms por tecla | Perfil Real |

São metas, não resultados. Cada fase registra o valor medido em `docs/desempenho.md`. Meta não atingida no perfil Real impede concluir a fase.

### 18.3 Orçamento de arquivos (gzip)

| Item | Limite |
|---|---|
| JavaScript para abrir o Início | 180 KB. A base medida ocupa 123 KB |
| JavaScript de cada tela | 40 KB |
| CSS total | 25 KB |
| Fonte | 1 arquivo, até 40 KB |
| Tutorial, planilhas, envio de foto | Só sob demanda, fora da conta inicial |
| Requisições de dados ao abrir uma tela | até 2 |
| Miniatura / foto | até 15 KB / até 150 KB |

Verificado por `size-limit` no CI. Estourar o limite reprova a integração.

### 18.4 Técnicas obrigatórias

**Carregamento.** Divisão por rota; pré-carregar a tela Nova venda quando o navegador estiver ocioso; `modulepreload` da base; arquivos com hash e cache de 1 ano; HTML sem cache; `preconnect` ao Supabase.

**Dados.** Buscar só as colunas da tela. Listas de 30 em 30, por cursor, com "Mostrar mais". Busca com espera de 200 ms, a partir de 2 letras, cancelando a anterior e mantendo o resultado antigo visível. Cache em memória: listas por 30 s, categorias e formas por 1 h. Após gravar, invalidar só o que mudou. Recarregar ao voltar à janela apenas se os dados tiverem mais de 1 min. Sem consulta periódica, sem tempo real.

**Interface.** Estado perto de onde é usado. Campos não controlados. Sem biblioteca de estado global. `content-visibility: auto` em listas longas. Nada de virtualização enquanto houver paginação. Memorização só com medição que a justifique.

**Imagens.** No aparelho: lado maior de 1000 px, WebP com qualidade 0,78, e miniatura quadrada de 240 px. Uma foto por vez, com `createImageBitmap`, liberando a memória ao final. **O Safari pode não gerar WebP pelo canvas: verifique o tipo do arquivo produzido e use JPEG como alternativa.** Na tela: `loading="lazy"`, `decoding="async"`, largura e altura declaradas. Listas usam só miniaturas. Nome de arquivo nunca é reutilizado, o que permite cache de 1 ano.

**Banco.** Índices de 11.3. `EXPLAIN ANALYZE` nas 10 consultas mais usadas, com a base de teste. Toda política chama a função dentro de `(select ...)`, para avaliar uma vez por consulta. Agregações no banco, nunca no navegador.

**Espera.** Até 300 ms, nada além do botão pressionado; depois, esqueleto com o formato do conteúdo. Botão ocupado troca o texto ("Salvando…") e não aceita segundo toque. Acima de 5 s: "Está demorando mais que o normal".

### 18.5 O que é proibido

Biblioteca de componentes completa; biblioteca de gráficos; `moment`, `lodash` inteiro ou similar (usar `Intl`); fontes de terceiros; desfoque, sombra animada e paralaxe; vídeo; carregar lista inteira para filtrar no navegador; guardar foto em base64 no banco; `setInterval` permanente.

Nova dependência acima de 10 KB gzip exige ADR com alternativa, tamanho medido e justificativa.

### 18.6 Diagnóstico

Tela do suporte que mede **no próprio aparelho**: tempo até o banco (10 chamadas, mediana e pior), duração das últimas navegações, memória quando o navegador informar, versão, tamanho da base, espaço de fotos, último backup e resultado de `verificar_integridade()`. Botão "Copiar relatório". Nada é enviado automaticamente.

---

## 19. Compatibilidade com hardware modesto

**Onde cada coisa é executada**

| Trabalho | Onde | Carga no notebook |
|---|---|---|
| Banco, regras, relatórios | Supabase, São Paulo | Nenhuma |
| Backup, teste de restauração, criptografia | GitHub Actions | Nenhuma |
| Entrega dos arquivos | Cloudflare | Nenhuma |
| Janela e desenho da interface | Aplicativo (WebView2) | Pequena |
| Redução de foto, leitura de planilha | Aplicativo, eventual, fora da linha principal | Curta |

**Por que atende a um i5 de 4ª geração com 8 GB:**

1. O processador interpreta cerca de 120 a 180 KB comprimidos de JavaScript, e só na primeira abertura de cada versão; depois vêm do disco (SSD).
2. A tela exibe no máximo algumas dezenas de linhas, então desenhar e rolar custa pouco.
3. A memória é a de uma única página, sem outras abas nem extensões. Os limites de 18.2 preservam folga ao lado do Windows.
4. Não há efeito gráfico que dependa de placa de vídeo.
5. Buscas e somas rodam no servidor. No ensaio do modelo, a busca em 5.000 produtos levou 4 ms e o cálculo do total a receber sobre 10.000 vendas, 3 ms, sem contar a rede. As vendas sintéticas desse ensaio quase não tinham parcelas, então a medição deve ser refeita com a base completa de 18.1.

O fator dominante passa a ser a **internet**, não o processador. Por isso: região São Paulo, poucas chamadas por tela e medição no local (D-05).

**Recomendações para o notebook,** a conferir na instalação: sistema operacional ainda com suporte de segurança, navegador atualizado, aceleração de vídeo ligada, poucas extensões, inicialização automática reduzida. Nada do ambiente de desenvolvimento é instalado nele.

---

## 20. Plano de implementação

### 20.1 Mudanças em relação à ordem sugerida

| Mudança | Motivo |
|---|---|
| Backup vem **antes** dos dados reais | Não faz sentido digitar o negócio em um sistema sem cópia |
| Importação antes do financeiro | Sem catálogo carregado, a dona não começa a usar |
| Recebimentos e "A receber" junto com vendas | É o que a agenda faz hoje; venda sem saldo não substitui a agenda |
| Marcas `data-tour` e acessibilidade desde a primeira tela | Acrescentar depois custa mais e gera falhas |
| Medição no notebook ao fim da Fase 0 | Descobrir cedo se a base está pesada |

### 20.2 Fases

**Fase 0 · Fundação**
- *Entregar:* repositório, CI, projetos Supabase (desenvolvimento e produção), primeira migração, login, papéis, moldura com navegação nos dois formatos, componentes de 5.4, tratamento de erro, Diagnóstico básico, publicação, PWA instalável (RF-62) e **instalador `.exe`** (RF-64).
- *Depende de:* contas nos serviços.
- *Concluída quando:* as duas contas entram em computador e celular; quem não tem perfil não lê nada; orçamento de arquivos no CI; **o `.exe` instalado no notebook real abre, entra e fecha sem deixar processos**; abertura, latência e memória medidas ali em duas situações, aplicativo sozinho e sistema no navegador, com o resultado em `docs/desempenho.md`.
- *Testes:* permissões, domínio (dinheiro, datas, parcelas, desconto), componentes com axe.
- *Riscos:* versão do Windows do notebook (D-13); aviso do SmartScreen; internet lenta no local; diferença entre o Supabase e o PostgreSQL usado no ensaio.

**Fase 1 · Catálogo e clientes**
- *Entregar:* RF-06 a RF-16, RF-18, auditoria.
- *Depende de:* Fase 0.
- *Concluída quando:* 20 peças entram em série em até 7 minutos; busca na meta com 5.000 produtos; foto funciona em iPhone, Android e notebook; estoque igual à soma dos movimentos.
- *Testes:* movimentos, arquivamento, busca sem acento, envio de foto com falha de rede.
- *Riscos:* WebP no Safari; orientação da foto; consumo de memória com fotos grandes.

**Fase 2 · Vendas e A receber**
- *Entregar:* RF-04, RF-05, RF-17, RF-21 a RF-37, RF-40.
- *Depende de:* Fase 1.
- *Concluída quando:* todos os cenários de 22.3 passam; venda típica em até 60 s no notebook; `verificar_integridade()` vazia após 1.000 operações aleatórias.
- *Testes:* concorrência, idempotência, queda de rede no meio, E2E dos fluxos.
- *Riscos:* é a fase mais crítica. Não reduzir testes para ganhar tempo.

**Fase 3 · Backup e restauração**
- *Entregar:* RF-56 a RF-58, Worker, workflow, scripts, documentos de operação.
- *Depende de:* esquema estável da Fase 2.
- *Concluída quando:* três ciclos automáticos seguidos verificados; falhas provocadas (arquivo corrompido, banco fora, agendador parado) geram aviso; restauração completa ensaiada com a chave privada, com tempo registrado.
- *Riscos:* ver 14.4.

**Fase 4 · Importação e carga inicial**
- *Entregar:* RF-41 a RF-46, limpeza das bases de teste, ajuda escrita mínima das telas prontas.
- *Depende de:* Fases 1 a 3.
- *Concluída quando:* a planilha de testes com 30 tipos de erro é tratada; 500 linhas gravadas em até 5 s; desfazer funciona.
- *Riscos:* planilhas reais fora do padrão. Pedir amostras antes (D-08).

> **MARCO: PILOTO COM DADOS REAIS.** Exige Fases 0 a 4 concluídas, decisões marcadas "antes do piloto" na seção 23 e ensaio de restauração. A dona usa o sistema **junto com a agenda** por 2 semanas. No fim de cada semana, compara-se o total a receber dos dois. Só depois a agenda é aposentada.

**Fase 5 · Financeiro, relatórios, trocas**
- *Entregar:* RF-20, RF-38, RF-39, RF-47 a RF-52, RF-59. Condicional, se D-02 for sim.
- *Concluída quando:* cada indicador de 10.5 confere com planilha calculada à parte; troca com diferença a pagar e a devolver.
- *Riscos:* interpretação de lucro. Validar os textos com a dona.

**Fase 6 · Ajuda, tutoriais e atualização dos aplicativos**
- *Entregar:* RF-53 a RF-55, avisos de versão nova e instruções de instalação do PWA na Ajuda.
- *Concluída quando:* todos os tutoriais passam no teste automático nos dois tamanhos; a dona conclui T-01 e T-02 sozinha; atualização de versão não perde formulário.

**Fase 7 · Refinamento com a dona**
- *Entregar:* RF-19, RF-61, RF-63 completo, ajustes do teste de uso, revisão de acessibilidade e desempenho.
- *Concluída quando:* teste de uso 22.6 aprovado; todas as metas de 18.2 atingidas no perfil Real.

### 20.3 Definição de pronto, para qualquer item

Funciona com dados reais persistidos · tem os estados carregando, vazio, erro e sem internet · validado na tela e no banco · textos conforme 5.2 · testado em 390 e 1366 px · teclado e axe sem falhas · testes automáticos passando · orçamento respeitado · marcas `data-tour` · nenhuma parte fingida ou botão sem função · documentação atualizada.

---

## 21. Critérios de aceitação

Formato: **Dado** / **Quando** / **Então**. Cada um deve ter ao menos um teste automático com o mesmo código no nome.

### Acesso
- **CA-01** Dado um usuário autenticado sem perfil ativo, quando consulta qualquer tabela ou função, então não recebe dado algum.
- **CA-02** Dada a dona autenticada, quando reabre o navegador no dia seguinte, então entra direto no Início.

### Produtos e estoque
- **CA-03** Dado o formulário com nome, categoria, preço e quantidade, quando salva, então o produto aparece na busca e há um movimento `estoque_inicial` com a quantidade.
- **CA-04** Dado "Anel Solitário" aro 16, quando busca "solit 16" ou "SOLITARIO", então ele aparece.
- **CA-05** Dado um produto com venda, quando tenta excluir, então só é oferecido arquivar, e a venda antiga continua mostrando o nome.
- **CA-06** Dada uma contagem aberta com quantidade 3, quando outra tela vende 1 antes de salvar, então o sistema avisa que o estoque mudou e pede nova conferência.
- **CA-07** Dado um produto sem mínimo definido e quantidade 1, então ele não aparece em "Acabando". Com quantidade 0, aparece em "Acabou".

### Vendas
- **CA-08** Dado estoque 3, quando vende 1, então o estoque é 2, existe um movimento, a venda aparece na ficha da cliente, no Início e no financeiro.
- **CA-09** Dado um toque duplo ou repetição por falha de rede em Confirmar, então existe **uma** venda.
- **CA-10** Dadas duas telas vendendo a última peça ao mesmo tempo, então uma venda conclui e a outra recebe a pergunta de estoque zerado.
- **CA-11** Dado preço de R$ 100 na venda, quando o produto muda para R$ 120, então a venda continua em R$ 100.
- **CA-12** Dada uma venda com saldo e sem cliente, então não é possível confirmar, e a tela leva à escolha da cliente.
- **CA-13** Dado o exemplo de 10.4, então parcelas, pago, saldo e estoque são os da tabela em cada passo.
- **CA-14** Dado o desconto do exemplo de 10.3, então o rateio é 5,46 / 2,73 / 1,81 na tela e no banco.
- **CA-15** Dada uma venda parcialmente paga e cancelada com "ficou como crédito", então o estoque volta, o saldo some de A receber e a cliente tem o crédito do valor pago.
- **CA-16** Dada uma venda corrigida, então a antiga aparece como "Corrigida", a nova tem a mesma data, e os totais do mês contam só a nova.
- **CA-17** Dada a queda da internet ao confirmar, quando volta, então a tela informa corretamente se a venda foi salva, sem duplicar.

### Recebimentos
- **CA-18** Dada uma cliente com vendas em aberto de R$ 50 (vencida) e R$ 80 (a vencer), quando paga R$ 70, então a primeira fica quitada e a segunda com R$ 60.
- **CA-19** Dado saldo de R$ 130, quando informa R$ 150, então o sistema não aceita e explica.
- **CA-20** Dado um recebimento anulado, então o saldo volta ao valor anterior e o lançamento continua visível como "Anulado".
- **CA-21** Dado um saldo anterior de R$ 250, então aparece em A receber e não em Vendido nem no lucro.

### Importação
- **CA-22** Dada uma planilha com preço vazio, categoria nova, código repetido e telefone sem DDD, então cada problema aparece em frase própria e pode ser resolvido na tela.
- **CA-23** Dado um erro no servidor durante a conclusão, então nenhum produto foi criado.
- **CA-24** Dada a mesma planilha importada duas vezes, então a segunda aponta todos os itens como repetidos.
- **CA-25** Dada uma importação recém-concluída, quando desfaz, então o catálogo e o estoque voltam ao estado anterior.

### Financeiro
- **CA-26** Dada uma venda de R$ 300 em que se pagou R$ 100, então Vendido é 300, Recebido é 100 e Falta receber é 200.
- **CA-27** Dada uma peça vendida sem custo, então o lucro mostra "Estimativa incompleta" e o caminho para completar.
- **CA-28** Dada uma despesa `mercadoria` de R$ 1.000, então reduz "Sobrou no caixa" e não altera o lucro estimado.
- **CA-29** Dada a troca de 10.4, então Vendido é 50, Recebido é 50 e o estoque muda conforme o exemplo.
- **CA-30** Dada uma venda às 22h30 de 31/01 em Santa Catarina, então ela conta em janeiro.

### Backup
- **CA-31** Dado um dump corrompido de propósito, então a execução termina como `falhou`, com aviso ao suporte, e nunca como `verificado`.
- **CA-32** Dado um último backup verificado na segunda, então o próximo acontece na quinta, mesmo que o relógio principal não funcione.
- **CA-33** Dada uma cópia do R2 e a chave privada, quando o procedimento 14.8 é seguido em projeto vazio, então `verificar_integridade()` não devolve linhas e as contagens batem com o manifesto.
- **CA-34** Dada a credencial do backup, quando tenta apagar uma cópia de 5 dias, então o armazenamento recusa.

### Ajuda
- **CA-35** Dado qualquer tutorial em 390 e 1366 px, então todos os alvos existem, ficam visíveis e os botões Voltar, Avançar e Sair funcionam.
- **CA-36** Dado "Era só treino", então nenhuma linha é criada no banco.
- **CA-37** Dado um tutorial interrompido no passo 4 no celular, quando abre no notebook, então oferece continuar do passo 4.

### Desempenho e interface
- **CA-38** As metas de 18.2 são atingidas no perfil Real, com registro de data e valores.
- **CA-39** Com texto Muito grande em 360 px, nenhuma tela corta conteúdo nem rola para o lado.
- **CA-40** Nenhuma tela exige arrastar, passar o mouse ou reconhecer cor.

### Aplicativo para Windows
- **CA-41** Dado um Windows sem o aplicativo, quando o suporte executa o instalador com a conta comum, então ele instala sem senha de administrador, cria os atalhos e abre na tela de entrada.
- **CA-42** Dada uma venda feita no celular, quando a dona abre Vendas no aplicativo, então ela aparece. O contrário também.
- **CA-43** Dada uma versão nova da interface publicada, quando o aplicativo é aberto de novo, então ele usa a versão nova sem reinstalar.
- **CA-44** Dado um toque em "Lembrar no WhatsApp" no aplicativo, então a conversa abre fora dele, e a tela do sistema continua onde estava.
- **CA-45** Dado o aplicativo sem internet na primeira abertura, então aparece a página local com "Tentar de novo", e ela funciona quando a conexão volta.
- **CA-46** Dada a tentativa de navegar para outro site dentro da janela, então ela é bloqueada. A página remota não consegue chamar função nativa do Tauri.

---

## 22. Plano de testes

### 22.1 Camadas

| Camada | Ferramenta | Cobre |
|---|---|---|
| Unidade | Vitest | `dominio/`: dinheiro, desconto, parcelas, datas, telefone, leitura de planilha. Cobertura de 95% nessa pasta |
| Banco, rápido | Vitest + PGlite | Migrações, gatilhos, RPC, permissões. Roda sem Docker |
| Banco, fiel | PostgreSQL em container no CI, na versão de produção | A mesma suíte, mais concorrência com várias conexões, que o PGlite não simula |
| Componentes | Testing Library + axe | Estados, teclado, rótulos |
| Fluxos | Playwright: Chromium, WebKit, Firefox; 1366 × 768 e 390 × 844 | Critérios da seção 21 |
| Aplicativo Windows | Executor Windows: instalar, abrir, conferir janela e processos, desinstalar. Manual no notebook: 17.4, itens 1 a 9 | CA-41 a CA-46 |
| Tutoriais | Playwright | 15.3 |
| Desempenho | Lighthouse CI, size-limit, roteiro com CPU 4× | 18.2 e 18.3 |
| Backup | O próprio workflow e falhas provocadas | Seção 14 |
| Segurança | Testes de RLS, varredura de segredos, auditoria de dependências | Seção 13 |

Os testes E2E usam um projeto de teste com dados próprios. **Nunca** produção.

### 22.2 Teste de propriedades

Gerar sequências aleatórias de operações (vender, receber, anular, devolver, trocar, cancelar, corrigir, ajustar), com semente registrada, e exigir após **cada** uma: `verificar_integridade()` vazia. Mínimo de 1.000 operações no CI e 20.000 antes do piloto.

### 22.3 Cenários obrigatórios de venda

À vista em dinheiro · PIX mais cartão · cartão em 6 vezes · entrada mais 3 parcelas · tudo para depois · sem cliente · cliente nova durante a venda · peça avulsa · mesma peça em duas linhas · estoque zerado confirmado e recusado · desconto em reais, em porcentagem e de 100% · crédito parcial da cliente · data de ontem · toque duplo · rede caindo antes e depois de gravar · sessão vencida no meio · duas abas abertas · desfazer · corrigir com recebimento · cancelar com dinheiro e com crédito · cancelar duas vezes · devolver parte com saldo em aberto · devolver peça com defeito · troca para mais e para menos · tentar cancelar venda com devolução.

### 22.4 Datas difíceis

31 de janeiro com parcelas mensais · 29 de fevereiro · virada de mês às 21h e às 23h59 de Brasília, quando já é outro dia em UTC · virada de ano · aparelho com relógio errado.

### 22.5 Desempenho no notebook real

Roteiro fixo, ao fim de cada fase: reiniciar o notebook; abrir o aplicativo; medir abertura; buscar 5 produtos; registrar 5 vendas; abrir 3 fichas; abrir relatório anual; 50 navegações; anotar memória e CPU. Repetir 3 vezes e usar a mediana.

### 22.6 Teste de uso com a dona

Uma tarefa por vez, lida como situação, sem dizer onde clicar. Observar em silêncio.

1. "A Maria comprou este anel e pagou no PIX."
2. "A Ana levou dois brincos, pagou R$ 50 e o resto paga mês que vem."
3. "A Ana veio pagar o que falta."
4. "Chegou esta pulseira nova. Coloque no sistema."
5. "A Joana ligou perguntando quanto deve."
6. "Você percebeu que anotou a venda da Maria com o preço errado."

Aprovado com 6 de 6 concluídas, no máximo uma dúvida por tarefa resolvida pela própria tela, e nenhuma dúvida de 60 s ou mais. Todo ponto em que ela hesita vira item de correção **na tela**, e não só no tutorial.

---

## 23. Riscos e decisões pendentes

### 23.1 Decisões que dependem do responsável ou da dona

| ID | Pergunta | Padrão adotado até a resposta | Prazo |
|---|---|---|---|
| D-01 | O negócio comporta cerca de US$ 25/mês pelo plano Pro do Supabase? | Plano gratuito com backup próprio | Antes de aposentar a agenda |
| D-02 | Ela entrega peças para a cliente levar e devolver depois (condicional)? | Módulo não incluído | Antes da Fase 5. Se for comum, antes do piloto |
| D-03 | Parte das joias é consignada pelo fornecedor, paga só depois de vendida? | Tratadas como compradas | Antes da Fase 5 |
| D-04 | Como ela parcela hoje? Até quantas vezes? Cobra juros? | Até 12 parcelas, sem juros | Antes da Fase 2 |
| D-05 | Como é a internet no showroom? Há sinal de celular para emergência? Qual a resolução do notebook? | Internet estável, 1366 × 768 | Fase 0 |
| D-06 | Haverá domínio próprio e e-mail da dona para recuperar a senha? | Suporte redefine a senha pelo painel | Antes do piloto |
| D-07 | Nome da loja, logotipo e cores já usados? | Identidade de 5.3, nome configurável | Antes da Fase 6 |
| D-08 | Quantos produtos e clientes existem? Há planilha, nota de fornecedor ou só a agenda? | Cenário de H-06 | Antes da Fase 4 |
| D-09 | Quais as taxas da maquininha? | Taxa zero, sem efeito | Antes da Fase 5 |
| D-10 | Backup diário em vez de a cada 3 dias quando a agenda for aposentada? | 3 dias, como pedido | Fim do piloto |
| D-11 | Vende ouro por peso, semijoia com garantia, ou faz consertos? | Preço por peça; garantia anotada em observações | Antes da Fase 1 |
| D-12 | O contador confirma que nota fiscal fica fora? | Fora do escopo | Antes do piloto |

| D-13 | Qual a versão do Windows no notebook? Se for a 10, ela está na 22H2 e recebe atualizações de segurança (ESU)? | Windows 10 22H2, 64 bits | Fase 0, antes de instalar |

Nenhuma impede começar a Fase 0.

### 23.2 Riscos

| Risco | Prob. | Impacto | Resposta |
|---|---|---|---|
| A dona não adota o sistema | Média | Alto | Piloto em paralelo, peça avulsa, teste de uso, correção na tela |
| Carga inicial desanima | Alta | Alto | Cadastro em série, planilha, carregar primeiro o que mais vende, suporte ajuda |
| Erro em saldo destrói a confiança | Baixa | Muito alto | Conferência no banco, teste de propriedades, comparação com a agenda |
| Windows sem atualizações de segurança | Média | Alto | D-13. Verificar o programa ESU ou a troca do sistema; a decisão é do responsável |
| Internet instável | Média | Alto | 12.7, celular como reserva, D-05 |
| Pausa do plano gratuito | Baixa | Alto | D-01, rotina diária, aviso |
| Agendador do backup falha em silêncio | Média | Alto | Dois relógios e três formas de aviso |
| Perda da chave privada | Baixa | Muito alto | Duas cópias, ensaio trimestral com a chave |
| Suporte indisponível | Média | Médio | Documentos de operação, "Baixar meus dados" |
| Celular perdido com sessão aberta | Média | Médio | Bloqueio de tela, sair de todos os aparelhos |
| Mudança de preço ou regra de fornecedor | Média | Médio | PostgreSQL padrão, arquivos estáticos, restauração ensaiada fora do projeto original |
| Crescimento silencioso do tamanho da aplicação | Alta | Médio | Orçamento no CI |

### 23.3 Revisão crítica realizada

| Papel | Problema encontrado | Correção nesta versão |
|---|---|---|
| Dona | "No primeiro dia não tenho nada cadastrado e a cliente está esperando" | Peça avulsa e cliente opcional |
| Dona | "E quem já me deve?" | Saldo anterior, inclusive por planilha |
| Dona | Aviso de estoque baixo em toda peça única | Mínimo opcional |
| Dona | Cliente olhando a tela enquanto ela vende | Custo fora da venda, esconder valores |
| Pouca familiaridade | Treinar criaria vendas falsas | "Era só treino" |
| Pouca familiaridade | "Cancelar" com dois sentidos | Botões com a ação por extenso |
| Pouca familiaridade | Menu com itens demais no celular | Cinco itens e página "Mais" |
| Engenharia | Marcar parcela como paga poderia divergir do recebimento | Situação calculada |
| Engenharia | Arredondamento diferente na tela e no banco | Mesma tabela de casos |
| Engenharia | Cancelar venda que já teve devolução devolveria estoque em dobro | RN-14 |
| Engenharia | Compra de mercadoria contada duas vezes no lucro | RN-21 |
| Segurança e dados | Fotos fora do backup do banco | Cópia própria das fotos |
| Segurança e dados | Comparar 72 horas empurraria o backup para o 4º dia | Comparação por data |
| Segurança e dados | Verificar depois de criptografar exigiria a chave privada na nuvem | Verificação antes, ensaio com a chave |
| Segurança e dados | Dado anonimizado sobreviveria na auditoria e voltaria na restauração | 13.5 |
| Desempenho | Cliente completo do Supabase carregaria partes sem uso | Pacotes separados, 28% menos |
| Desempenho | Biblioteca de planilha pesaria na abertura | Só sob demanda, em Web Worker |
| Desempenho | Meta medida só em máquina de desenvolvimento | Perfil Real decide |

### 23.4 Rastreabilidade do pedido original

| Pedido | Onde está |
|---|---|
| Dashboard | 7.2, RF-04 |
| Produtos, estoque, histórico | 7.3, 10.1, RF-06 a RF-15 |
| Cadastro em massa, IA | 16, RF-11, RF-41 a RF-46 |
| Clientes e histórico | 7.4, RF-16 a RF-21 |
| Vendas, parcelas, parciais | 7.5 a 7.7, 10.2, RF-22 a RF-40 |
| Devoluções, trocas, perdas, inventário | 7.3, 7.6, RF-13, RF-38, RF-39 |
| Financeiro | 7.8, 10.5, RF-47 a RF-50 |
| Relatórios | 7.9, RF-51, RF-52 |
| Ajuda, tutoriais, boas-vindas | 15, RF-53 a RF-55 |
| Banco e persistência | 11, 12 |
| Backup a cada 3 dias, verificado e restaurável | 14, RF-56 a RF-58 |
| Segurança e LGPD | 13, RF-60, RF-61 |
| Responsividade e PWA | 17, RF-62 |
| Aplicativo desktop com instalador | 17.4, RF-64, CA-41 a CA-46 |
| Desempenho e hardware | 18, 19 |
| Acessibilidade | 5, RNF-03, RNF-04 |
| Qualidade e testes | 20.3, 21, 22 |

### 23.5 Fontes consultadas

Consulta em 17/12/2026. Preços e limites mudam; confirme antes de contratar.

- Supabase, preços: https://supabase.com/pricing
- Supabase, backups e arquivos: https://supabase.com/docs/guides/platform/backups
- Supabase, backup com GitHub Actions: https://supabase.com/docs/guides/deployment/ci/backups
- Supabase, chaves de API: https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
- Vercel, plano Hobby: https://vercel.com/docs/plans/hobby
- Cloudflare Workers, preços: https://developers.cloudflare.com/workers/platform/pricing/
- Cloudflare R2, preços: https://developers.cloudflare.com/r2/pricing/
- Cloudflare R2, trava de bucket: https://developers.cloudflare.com/r2/buckets/bucket-locks/
- GitHub Actions, limites: https://docs.github.com/en/actions/reference/usage-limits-billing-and-administration
- Tauri, instalador para Windows: https://v2.tauri.app/distribute/windows-installer/
- Tauri, assinatura no Windows: https://v2.tauri.app/distribute/sign/windows/
- Microsoft, ciclo de vida do Edge e do WebView2: https://learn.microsoft.com/deployedge/microsoft-edge-support-lifecycle
- ANPD, Resolução CD/ANPD nº 2/2022: https://www.gov.br/palmares/pt-br/midias/arquivos-menu-acesso-a-informacao/legislacao/resolucao-cd-anpd-n2-2022.pdf

---

## 24. INSTRUÇÕES PARA O CLAUDE CODE

### 24.1 Antes de escrever código

1. Leia este documento inteiro, inclusive a seção 23.
2. Analise o repositório e a infraestrutura existentes. Se já houver código, descreva o que encontrou e compare com a seção 12 antes de propor mudança. Se estiver vazio, comece pela Fase 0.
3. Não presuma que algo está implementado porque há um arquivo, uma tela ou um comentário. Execute e verifique.
4. Confira as versões e a documentação atual das bibliotecas e do Supabase. Se algo contradisser este documento, registre e proponha ajuste.
5. Pergunte as decisões pendentes cujo prazo seja a fase atual, todas de uma vez. Para as demais, siga o padrão da tabela 23.1.
6. Apresente o plano da fase (entregas, arquivos, migrações, testes) e espere a aprovação antes de mudanças significativas.

### 24.2 Durante a implementação

7. Trabalhe uma fase por vez, em partes pequenas que deixem o sistema funcionando.
8. Comece pelo teste nas regras de dinheiro, estoque, saldo e permissão.
9. Toda escrita passa por RPC com chave única. Não crie atalho gravando direto da tela.
10. Nunca edite uma migração já aplicada; crie outra.
11. Não use dados fictícios como substitutos de funcionalidades reais. Dados inventados só existem em desenvolvimento e testes, e nunca chegam à produção.
12. Não deixe botão, tela ou opção sem função. Se algo é de fase futura, não mostre.
13. Não escreva "em breve", não finja sucesso e não esconda erro com `catch` vazio.
14. Use os textos e o tom de 5.2. Não mostre código de erro, nome de tabela ou termo em inglês para a dona.
15. Marque os elementos com `data-tour` ao criar a tela.
16. Não introduza dependência pesada sem ADR (18.5).
17. A casca de `desktop/` não recebe regra de negócio nem tela própria. Tudo fica na interface compartilhada.
18. Não troque velocidade ou estabilidade por efeito visual.
19. Nunca coloque segredo no código, em registro de execução ou em mensagem. Peça ao responsável que cadastre os segredos nos serviços.
20. Não execute operação destrutiva em produção. Migração em produção só com backup verificado antes.

### 24.3 Ao concluir cada etapa

21. Execute todos os testes e mostre o resultado real. Se algo falhou ou não foi testado, diga claramente.
22. Verifique em 390 × 844 e 1366 × 768, nos três motores de navegador, e indique o que precisa ser visto em aparelho real.
23. Meça o desempenho com CPU reduzida e peça a medição no notebook da dona. Registre em `docs/desempenho.md`.
24. Percorra a definição de pronto (20.3) e os critérios da seção 21 ligados à fase.
25. Registre decisões em `docs/adr/NNNN-titulo.md`: contexto, opções, decisão, consequências.
26. Atualize este documento quando um requisito mudar, com versão e data. Código e especificação não podem se contradizer.
27. Entregue ao responsável um resumo curto: o que funciona, como testar, o que falta, o que precisa decidir.

### 24.4 Em caso de dúvida

Pergunte-se, nesta ordem: O dado fica correto? A dona entenderia sem ajuda? É rápido no notebook dela? É o mais simples que atende ao requisito?

Se uma funcionalidade sofisticada atrapalhar a simplicidade, escolha a simplicidade, preservando os requisitos essenciais. O sistema está pronto quando a dona fecha a agenda de papel e não sente falta dela.
