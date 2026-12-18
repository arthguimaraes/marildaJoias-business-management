# Handoff — Melhorias estéticas leves (Marilda Jóias)

Você é um agente de código trabalhando no repositório `arthguimaraes/marildaJoias-business-management`.
Branch de trabalho: **`claude/fase-0-fundacao`** (crie a partir da `main` se não existir). Commit e push só nela. Não abra PR sem a responsável pedir.

## Prioridade das instruções (obrigatório)
1. `MASTER_SPECIFICATION.md` prevalece sobre qualquer plugin, skill ou preferência sua. Leia as seções de design/tipografia/acessibilidade/desempenho antes de começar.
2. Não faça brainstorming: as decisões estão aqui e na especificação.
3. Simplificar **nunca** remove testes, validações, confirmações, auditoria, acessibilidade ou textos definidos na especificação.
4. Dúvida entre simplificar e seguir a especificação: pergunte.

## Regras do projeto
- Stack: React 19 + Vite + Tailwind 4 + Supabase + Cloudflare Workers + Tauri. UI em pt-BR.
- **Sem dependência nova** (qualquer coisa > 10 KB exige ADR — não faça). **Sem fontes de terceiros / download de fonte.** Use apenas fontes do sistema (a serifa da marca é a classe `.fonte-marca` em `src/estilos.css`).
- Animações só com `transform` e `opacity`, duração ≤ 250 ms. Nada de `backdrop-filter`/blur pesado, nada de animação de `box-shadow`/`width`/`height`.
- Respeitar `prefers-reduced-motion: reduce` (desligar todas as animações novas).
- Todo elemento interativo mantém/ganha atributo `data-tour`.
- Contraste WCAG AA no mínimo. Nada de botão sem função, nada de "em breve", nada de `catch` vazio.
- Não importar nada que puxe `servicos/ambiente` dentro de `src/componentes/index.ts` (quebra os testes unitários).
- Nunca colocar segredos, senhas ou chaves no código.
- Cores da marca: roxo `#5B2C74` (tokens `marca`/`marca-forte`), dourado `#A9843A` (token `ouro`). Use os tokens existentes do Tailwind/CSS; crie tokens novos em `src/estilos.css` se precisar, não cores soltas.

## Componentes existentes (reutilize, não duplique)
`src/componentes/`: Aviso, Botao, CartaoValor, EstadoVazio, Esqueleto, Situacao, Icone, ItemDeLista, Pagina, Marca, Campo*, Confirmacao etc. Moldura/menu lateral: `src/app/Moldura.tsx`. Login: `src/modulos/acesso/Entrar.tsx`.

## Tarefas (fazer todas)
1. **Cartões**: sombra roxa bem suave (ex.: `0 1px 2px rgb(91 44 116 / .06), 0 4px 12px rgb(91 44 116 / .06)`) e raio 12px em painéis/cartões/listas. Centralize num utilitário/classe.
2. **Cabeçalho das telas**: título da `Pagina` em `.fonte-marca`, com filete dourado (`h-0.5 w-12 bg-ouro`) abaixo.
3. **Tabelas/listas**: linhas alternadas (lilás muito claro) e destaque em `:hover`/linha selecionada. Manter contraste AA.
4. **Estados vazios ilustrados**: `EstadoVazio` ganha pequeno SVG inline da joia (mesmo desenho de `public/icones/icone.svg`, em tons claros) + frase gentil. Textos de estado vazio já definidos na especificação **não mudam**.
5. **Esqueleto de carregamento**: usar/ajustar `Esqueleto` com pulso suave (opacity) nas listas e painéis enquanto carregam, no lugar de tela vazia/spinner.
6. **Menu lateral**: item ativo com barra roxa à esquerda, fundo lilás e ícone dourado; manter `aria-current="page"`.
7. **Selos de status**: `Situacao` como pílulas arredondadas em tons suaves (verde/âmbar/vermelho), sempre com texto (não depender só de cor).
8. **Toasts**: `Aviso` entra deslizando do canto (translate + opacity, 200 ms) com ícone de check animado (stroke-dashoffset é aceitável). Manter `role="status"`/`aria-live`.
9. **Números grandes no painel**: `CartaoValor` com valor em `.fonte-marca` grande e rótulo pequeno em caixa alta com `tracking` largo.
10. **Fundo do login**: gradiente roxo bem leve com brilho dourado discreto via `radial-gradient` em CSS puro, atrás do cartão de login. Sem imagem.
11. **Ícones consistentes**: padronizar espessura de traço (ex.: 1.75) e tamanhos (16/20/24) em `Icone.tsx`; revisar usos que destoam.
13. **Foco visível**: `:focus-visible` com contorno roxo + halo (`outline` + `outline-offset`), em todos os botões, links e campos. Não remover outline sem substituto.

(Item 12 da lista original — "modo reduzir movimento" como opção separada — **não** foi escolhido, mas o respeito a `prefers-reduced-motion` acima continua obrigatório.)

## Especificação
Registre as decisões visuais acima em `MASTER_SPECIFICATION.md`, na seção de design (perto do parágrafo **Marca.**), marcando "Decisão da responsável." Não apague nada existente.

## Verificação (obrigatória antes do commit — não reduza testes)
```bash
npm run typecheck
npm run lint
npx vitest run
PW_SO_CHROMIUM=1 npx playwright test --project=chromium-1366 --project=chromium-390 --trace off
```
Tudo deve passar. Atualize testes/snapshots apenas quando a mudança visual for intencional, nunca apagando asserções. Confira o bundle (`npm run build`) e garanta que o CSS não cresceu mais que ~5 KB gzip (ver `docs/desempenho.md`).

## Entrega
- Commits pequenos por item, mensagens em pt-BR.
- `git push -u origin claude/fase-0-fundacao`.
- Responda à responsável em pt-BR curto: o que mudou, o que foi verificado, e que falta PR → merge → Publicar → reinstalar o .exe.
