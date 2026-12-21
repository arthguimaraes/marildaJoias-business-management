# 💎 Marilda Joias · Gestão Comercial

[![CI](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/ci.yml/badge.svg)](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/ci.yml)
[![Banco de desenvolvimento](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/banco-dev.yml/badge.svg)](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/banco-dev.yml)

[English](#english) · [Português](#português)

## English

Management system for a **jewelry** store.

On the laptop it is a **Windows app** installed from an `.exe`. On the phone it is a **web-installed app**
(PWA). Both open the same system and the same data.

> The full project reference is [`MASTER_SPECIFICATION.md`](./MASTER_SPECIFICATION.md).
> When in doubt, it overrides any other document.

### What the system answers in seconds

| Question | Where |
|---|---|
| Who owes me, how much and since when? | Receivables |
| What has this customer already bought? | Customer record |
| How much did I sell today and this month? How much of it came in? | Home |
| Do I have this piece? At what price? | Products |

### Principles

1. **Sound data.** No sale lost, duplicated or with a wrong balance. Money and stock rules live in
   the database, which rechecks everything at the end of each write.
2. **Simple to use.** Large buttons, readable text, everyday language, and almost everything can be undone.
3. **Light on an old laptop.** A 4th-gen i5 with 8 GB must run the system comfortably.

### Progress

| Phase | Scope | Status |
|---|---|---|
| 0 · Foundation | Repository, CI, database, login, shell, components, PWA and `.exe` installer | 🔨 In progress |
| 1 · Catalog and customers | Products, stock, photos, batch entry, customers | 🔨 In progress |
| 2 · Sales and receivables | Sales, installments, payments, cancellation, Home | ⏳ |
| 3 · Backup and restore | Verified copy every 3 days, rehearsed restore | 🔧 code ready, setup pending (docs/operacao/backup.md) |
| 4 · Import | Product and customer spreadsheets | ⏳ |
| 5 · Finance and reports | Sold, received, estimated profit, exchanges | ⏳ |
| 6 · Help and tutorials | Help center and tutorials over the real screen | ⏳ |
| 7 · Polish | Usability test with the owner and final adjustments | ⏳ |

**Done in Phase 0:**

- ✅ Money, discount, installment, date and phone rules, with tests
- ✅ Database with tables, consistency checks and row-level security on every table
- ✅ Role-based access (`dona` and `suporte`); without an active profile, no data is returned
- ✅ CI with lint, types, tests on real PostgreSQL, secret scanning and dependency audit
- ✅ Migrations applied and checked automatically on the development Supabase
- ✅ Login, roles, shell in both layouts, 18 accessible components and support Diagnostics
- ✅ Installable PWA, published at [loja-teste.aguimaraessm.workers.dev](https://loja-teste.aguimaraessm.workers.dev)
- ✅ Windows app (`.exe`, 2.9 MB), installed, opened and closed with no leftover processes in CI
- ⏳ Measurement on the real laptop ([guide](docs/desempenho.md))

**Done in Phase 1:**

- ✅ Products: create, edit, duplicate, "add another like this", archive, and delete when unused
- ✅ Accent-insensitive search by word fragments in any order; Running low, Out of stock and Archived filters
- ✅ Stock only through movements: more arrived, lost or broken, count; history as sentences
- ✅ Batch entry, with background photo upload and "Try again"
- ✅ Photo resized on the device (WebP, or JPEG on Safari) with thumbnail
- ✅ Customers: create, search by name or phone, archive, duplicate-record warning
- ✅ Two-level categories and suppliers, under Settings
- ✅ Audit of price changes, deletions and large stock adjustments
- ⏳ Measurement on the real laptop and photo test on iPhone, Android and laptop

### Architecture

```
Laptop (.exe app) / phone (PWA) / browser
   │  HTTPS
   ├──► Cloudflare Workers ── application files
   └──► Supabase (São Paulo)
          ├─ PostgreSQL: data and business rules
          ├─ Auth: login
          └─ Storage: product photos
```

| Layer | Technology |
|---|---|
| UI | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Data | TanStack Query, `@supabase/postgrest-js`, `@supabase/auth-js` |
| Database | PostgreSQL 17 on Supabase; every write goes through database functions |
| Windows app | Tauri 2, NSIS installer |
| Tests | Vitest, PGlite, PostgreSQL in CI, Playwright, axe |

### Structure

```
├── MASTER_SPECIFICATION.md   project reference
├── docs/adr/                 technical decisions
├── src/
│   ├── dominio/              pure rules: money, installments, discount, dates, phone
│   ├── componentes/          component library
│   ├── modulos/              one folder per system area
│   └── servicos/             Supabase access
├── supabase/migrations/      versioned SQL
├── testes/
│   ├── casos-contas.json     same case table for the UI and the database
│   └── banco/                database tests (PGlite and real PostgreSQL)
└── .github/workflows/        CI and development database
```

### Getting started

Requires Node.js 22 or later.

```bash
npm ci
```

```bash
npm test
```

| Command | What it does |
|---|---|
| `npm test` | All tests |
| `npm run test:dominio` | Money, date and installment rules |
| `npm run test:banco` | Database tests on PGlite, no Docker |
| `npm run cobertura` | Rule coverage (95% minimum) |
| `npm run lint` | Lint, including module boundaries |
| `npm run typecheck` | Type checking |
| `npm run dev` | App at `localhost:5173` (copy `.env.exemplo` to `.env.local`) |
| `npx playwright test` | UI tests in three browsers |

To run database tests on a real PostgreSQL, set `TESTE_PG_URL`:

```bash
TESTE_PG_URL=postgresql://postgres:senha@localhost:5432/postgres npm run test:banco
```

### Environments

| Environment | Database | How it gets migrations |
|---|---|---|
| Development | Supabase project `loja-dev` | Automatically, via the *Banco de desenvolvimento* workflow |
| CI | PostgreSQL 17 in a container | Created and discarded on every run |
| Production | Supabase project `loja-prod` | Only via the "Migrar produção" workflow (Actions), which takes a verified backup first |

### Contributing rules

- Every write goes through a database function, with a unique key against duplicate writes.
- An applied migration is never edited: create a new one.
- No secrets in code. Secrets live in GitHub Actions.
- A new dependency over 10 KB requires a decision record in `docs/adr/`.
- No button without a function, no "coming soon" and no hidden errors.

---

## Português

Sistema de gestão para uma loja de **joias**. 

No notebook, é um **aplicativo do Windows** instalado por `.exe`. No celular, é um **aplicativo
instalado pela web** (PWA). Os dois abrem o mesmo sistema e os mesmos dados.

> A referência completa do projeto é o [`MASTER_SPECIFICATION.md`](./MASTER_SPECIFICATION.md).
> Em caso de dúvida, ele prevalece sobre qualquer outro documento.

### O que o sistema responde em poucos segundos

| Pergunta | Onde |
|---|---|
| Quem me deve, quanto e desde quando? | A receber |
| O que esta cliente já comprou? | Ficha da cliente |
| Quanto vendi hoje e neste mês? Quanto disso já entrou? | Início |
| Tenho esta peça? Por quanto? | Produtos |

### Princípios

1. **Dados íntegros.** Nenhuma venda perdida, duplicada ou com saldo errado. As regras de dinheiro
   e estoque ficam no banco, e o banco confere tudo de novo ao fim de cada gravação.
2. **Simples para quem usa.** Botões grandes, texto legível, linguagem do dia a dia, e quase tudo
   pode ser desfeito.
3. **Leve no notebook antigo.** Um i5 de 4ª geração com 8 GB precisa rodar o sistema com folga.

### Andamento

| Fase | Conteúdo | Situação |
|---|---|---|
| 0 · Fundação | Repositório, CI, banco, login, moldura, componentes, PWA e instalador `.exe` | 🔨 Em andamento |
| 1 · Catálogo e clientes | Produtos, estoque, fotos, cadastro em série, clientes | 🔨 Em andamento |
| 2 · Vendas e A receber | Vendas, parcelas, recebimentos, cancelamento, Início | ⏳ |
| 3 · Backup e restauração | Cópia verificada a cada 3 dias, restauração ensaiada | 🔧 código pronto, falta configurar (docs/operacao/backup.md) |
| 4 · Importação | Planilhas de produtos e clientes | ⏳ |
| 5 · Financeiro e relatórios | Vendido, recebido, lucro estimado, trocas | ⏳ |
| 6 · Ajuda e tutoriais | Central de ajuda e tutoriais sobre a tela real | ⏳ |
| 7 · Refinamento | Teste de uso com a dona e ajustes finais | ⏳ |

**Já pronto na Fase 0:**

- ✅ Regras de dinheiro, desconto, parcelas, datas e telefone, com testes
- ✅ Banco com as tabelas, regras de conferência e proteção por linha em todas as tabelas
- ✅ Acesso por papéis (`dona` e `suporte`); sem perfil ativo, nenhum dado é devolvido
- ✅ CI com lint, tipos, testes em PostgreSQL real, varredura de segredos e auditoria de dependências
- ✅ Migrações aplicadas e conferidas automaticamente no Supabase de desenvolvimento
- ✅ Login, papéis, moldura nos dois formatos, 18 componentes acessíveis e Diagnóstico do suporte
- ✅ PWA instalável, publicado em [loja-teste.aguimaraessm.workers.dev](https://loja-teste.aguimaraessm.workers.dev)
- ✅ Aplicativo para Windows (`.exe`, 2,9 MB), instalado, aberto e fechado sem sobrar processos no CI
- ⏳ Medição no notebook real ([roteiro](docs/desempenho.md))

**Já pronto na Fase 1:**

- ✅ Produtos: cadastrar, editar, duplicar, "cadastrar outro parecido", arquivar e excluir quando sem uso
- ✅ Busca sem acento, por partes de palavras em qualquer ordem; filtros Acabando, Acabou e Arquivados
- ✅ Estoque só por movimentos: chegou mais, perdi ou quebrou, contagem; histórico em frases
- ✅ Cadastro em série, com foto em segundo plano e "Tentar de novo"
- ✅ Foto reduzida no aparelho (WebP, ou JPEG no Safari) com miniatura
- ✅ Clientes: cadastrar, buscar por nome ou telefone, arquivar, aviso de cadastro repetido
- ✅ Categorias em dois níveis e fornecedores, em Ajustes
- ✅ Auditoria de mudança de preço, exclusão e ajustes grandes de estoque
- ⏳ Medição no notebook real e teste de foto em iPhone, Android e notebook

### Arquitetura

```
Notebook (aplicativo .exe) / celular (PWA) / navegador
   │  HTTPS
   ├──► Cloudflare Workers ── arquivos da aplicação
   └──► Supabase (São Paulo)
          ├─ PostgreSQL: dados e regras de negócio
          ├─ Auth: login
          └─ Storage: fotos dos produtos
```

| Camada | Tecnologia |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Dados | TanStack Query, `@supabase/postgrest-js`, `@supabase/auth-js` |
| Banco | PostgreSQL 17 no Supabase; toda gravação passa por funções do banco |
| Aplicativo Windows | Tauri 2, instalador NSIS |
| Testes | Vitest, PGlite, PostgreSQL no CI, Playwright, axe |

### Estrutura

```
├── MASTER_SPECIFICATION.md   referência do projeto
├── docs/adr/                 decisões técnicas
├── src/
│   ├── dominio/              regras puras: dinheiro, parcelas, desconto, datas, telefone
│   ├── componentes/          biblioteca de componentes
│   ├── modulos/              uma pasta por área do sistema
│   └── servicos/             acesso ao Supabase
├── supabase/migrations/      SQL versionado
├── testes/
│   ├── casos-contas.json     mesma tabela de casos para a tela e para o banco
│   └── banco/                testes de banco (PGlite e PostgreSQL real)
└── .github/workflows/        CI e banco de desenvolvimento
```

### Como rodar

Requisito: Node.js 22 ou superior.

```bash
npm ci
```

```bash
npm test
```

| Comando | O que faz |
|---|---|
| `npm test` | Todos os testes |
| `npm run test:dominio` | Regras de dinheiro, datas e parcelas |
| `npm run test:banco` | Banco em PGlite, sem Docker |
| `npm run cobertura` | Cobertura das regras (mínimo de 95%) |
| `npm run lint` | Lint, incluindo fronteiras entre módulos |
| `npm run typecheck` | Verificação de tipos |
| `npm run dev` | Sistema em `localhost:5173` (copie `.env.exemplo` para `.env.local`) |
| `npx playwright test` | Testes de tela nos três navegadores |

Para rodar os testes de banco em um PostgreSQL real, defina `TESTE_PG_URL`:

```bash
TESTE_PG_URL=postgresql://postgres:senha@localhost:5432/postgres npm run test:banco
```

### Ambientes

| Ambiente | Banco | Como recebe migrações |
|---|---|---|
| Desenvolvimento | Projeto Supabase `loja-dev` | Automático, pelo fluxo *Banco de desenvolvimento* |
| CI | PostgreSQL 17 em container | Criado e descartado a cada execução |
| Produção | Projeto Supabase `loja-prod` | Só pelo fluxo "Migrar produção" (Actions), que faz backup verificado antes |

### Regras para contribuir

- Toda gravação passa por uma função do banco, com chave única contra gravação duplicada.
- Migração já aplicada nunca é editada: cria-se outra.
- Nenhum segredo no código. Os segredos ficam no GitHub Actions.
- Nova dependência acima de 10 KB exige registro de decisão em `docs/adr/`.
- Nenhum botão sem função, nenhum "em breve" e nenhum erro escondido.

---

Private project, for the store's exclusive use. · Projeto privado, de uso exclusivo da loja.
