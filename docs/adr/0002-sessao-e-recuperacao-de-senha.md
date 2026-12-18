# 0002 · Renovação da sessão e recuperação de senha na Fase 0

Data: 17/12/2026 · Situação: aceita

## Contexto
- 13.1 pede sessão persistente com renovação rotativa. O `auth-js` renova o token com um relógio
  interno (`autoRefreshToken`), que roda um intervalo enquanto a página está aberta. 18.5 proíbe
  `setInterval` permanente, e 18.2 pede CPU abaixo de 1% com a tela parada.
- RF-02 pede recuperação de senha por código enviado ao e-mail, mas isso exige servidor de envio
  próprio (13.1) e depende da D-06, ainda aberta. O padrão adotado até a resposta é "suporte
  redefine a senha pelo painel" (23.1).

## Decisão
1. `autoRefreshToken: false`. Antes de cada chamada ao banco, `getSession()` renova o token se ele
   estiver vencido. A sessão continua persistente (CA-02) e rotativa, sem relógio de fundo.
2. "Esqueci a senha" mostra os botões para chamar o suporte no WhatsApp e ligar. O envio de código
   por e-mail entra quando a D-06 for decidida e o SMTP estiver configurado, com um novo ADR.

## Consequências
- A primeira chamada depois de um longo período parado pode levar alguns milissegundos a mais,
  pela renovação.
- RF-02 fica parcialmente atendido até a D-06; registrado como pendência da Fase 0.
