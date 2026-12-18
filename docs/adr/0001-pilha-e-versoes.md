# 0001 · Pilha técnica e versões da Fase 0

Data: 17/12/2026 · Situação: aceita

## Contexto
A seção 12.3 define a pilha e pede (24.1, item 4) que as versões sejam conferidas ao iniciar, fixadas no
lockfile, e que a compatibilidade do TypeScript com as ferramentas seja verificada.

## Verificação feita em 17/12/2026 (npm)
| Pacote | Versão fixada | Observação |
|---|---|---|
| react / react-dom | 19.3.1 | igual à 12.3 |
| vite | 8.4.4 | igual |
| tailwindcss / @tailwindcss/vite | 4.3.5 | igual |
| @tanstack/react-query | 5.108.7 | igual |
| react-router | 8.5.5 | igual, modo declarativo |
| @supabase/postgrest-js, auth-js | 2.120.1 | sem `supabase-js` completo |
| vitest | 5.1.2 | igual |
| @electric-sql/pglite | 0.6.3 | |
| **typescript** | **6.0.3** | ver decisão |

## Decisão
1. **TypeScript 6.0.3, não 7.0.** A versão `latest` do npm é 7.0.2, mas o `typescript-eslint` 8.76.0
   aceita apenas `>=4.8.4 <6.1.0`. Como o lint é obrigatório para integrar (RNF-12), fica a 6.0.3 até
   o `typescript-eslint` suportar a 7.
2. **`size-limit` com `@size-limit/file`**, e não `@size-limit/preset-app`. O preset-app mede tempo de
   execução com Puppeteer e trazia dependências com alertas de segurança altos (`basic-ftp`). A
   especificação (18.3) só exige tamanho gzip, que o `@size-limit/file` mede.
3. Todas as versões fixadas com `-E` no `package.json` e no `package-lock.json`.

## Consequências
- Revisar a decisão 1 quando o `typescript-eslint` aceitar TypeScript 7.
- O tempo de execução é medido pelo Lighthouse CI e pelo roteiro de 22.5, não pelo size-limit.
