# 0003 · Fotos de produto e escolhas das telas da Fase 1

Data: 17/12/2026 · Situação: aceita

## Contexto
A Fase 1 entrega catálogo, estoque e clientes (RF-06 a RF-16, RF-18). A especificação (12.3) prevê
`@supabase/storage-js` só na tela que envia foto, e pede que a foto seja reduzida no aparelho (18.4).

## Decisões
1. **Envio de foto com `fetch` direto para o Storage**, sem `@supabase/storage-js`. O envio é um único
   POST por arquivo; a biblioteca acrescentaria peso sem ganho. Nenhuma dependência nova.
2. **Bucket `produtos` público para leitura, sem política de listagem** (13.4): o endereço tem dois UUID e
   o arquivo nunca é reescrito, o que permite cache de 1 ano. Envio só com perfil ativo, até 400 KB,
   apenas WebP e JPEG, e nome no formato `<produto>/<uuid>(-mini).(webp|jpg)`. Ninguém apaga nem
   sobrescreve pelo navegador; a cópia de segurança (Fase 3) copia sem apagar.
3. **Uma chave por tentativa de foto.** Cada tentativa gera arquivos novos, então `definir_imagem_produto`
   recebe chave nova a cada tentativa. As demais gravações reaproveitam a chave até dar certo.
4. **A busca de produtos casa cada palavra em qualquer ordem** (RF-07) percorrendo a coluna `busca`.
   Medido: menos de 100 ms com 5.000 produtos. Se crescer, trocar por consulta que use o índice de trigramas.
5. **Cadastro em série guarda a lista de peças salvas na memória da página**, fora da tela, para que
   "Corrigir" abra a edição e a série continue ao voltar. Nada se perde ao recarregar: as peças já estão salvas.
6. **"Sair sem salvar?"** é feito pela própria tela (botão Voltar, links internos e fechar a janela).
   O botão Voltar do navegador não é interceptado: o roteador atual não tem bloqueio de navegação.
7. **Menu provisório.** Até haver Vendas e A receber, a barra inferior do celular mostra Início, Clientes,
   Produtos e Ajustes. A barra de 6.3 (com "Mais") entra quando houver mais de cinco destinos (Fase 2).
8. **Ficha da cliente da Fase 1** mostra dados, saldo e arquivar. Compras, parcelas, Ligar e WhatsApp
   são RF-17 e RF-21, da Fase 2, e não aparecem antes de funcionar (24.2, item 12).

## Consequências
- Sem custo de pacote além de ~3 KB por tela.
- Foto apagada do produto não é removida do Storage; a limpeza de arquivos órfãos fica para a Fase 3,
  junto com a cópia das fotos.
