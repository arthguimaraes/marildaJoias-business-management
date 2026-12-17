# 💎 Marilda Joias · Gestão Comercial

[![CI](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/ci.yml/badge.svg)](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/ci.yml)
[![Banco de desenvolvimento](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/banco-dev.yml/badge.svg)](https://github.com/arthguimaraes/marildaJoias-business-management/actions/workflows/banco-dev.yml)

Sistema de gestão para uma loja de **joias e óculos de sol**. Ele substitui a agenda de papel
onde hoje se anotam vendas, clientes, produtos e pagamentos.

No notebook, é um **aplicativo do Windows** instalado por `.exe`. No celular, é um **aplicativo
instalado pela web** (PWA). Os dois abrem o mesmo sistema e os mesmos dados.

> A referência completa do projeto é o [`MASTER_SPECIFICATION.md`](./MASTER_SPECIFICATION.md).
> Em caso de dúvida, ele prevalece sobre qualquer outro documento.

---

## O que o sistema responde em poucos segundos

| Pergunta | Onde |
|---|---|
| Quem me deve, quanto e desde quando? | A receber |
| O que esta cliente já comprou? | Ficha da cliente |
| Quanto vendi hoje e neste mês? Quanto disso já entrou? | Início |
| Tenho esta peça? Por quanto? | Produtos |

## Princípios

1. **Dados íntegros.** Nenhuma venda perdida, duplicada ou com saldo errado. As regras de dinheiro
   e estoque ficam no banco, e o banco confere tudo de novo ao fim de cada gravação.
2. **Simples para quem usa.** Botões grandes, texto legível, linguagem do dia a dia, e quase tudo
   pode ser desfeito.
3. **Leve no notebook antigo.** Um i5 de 4ª geração com 8 GB precisa rodar o sistema com folga.

## Andamento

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

## Arquitetura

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

## Estrutura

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

## Como rodar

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

## Ambientes

| Ambiente | Banco | Como recebe migrações |
|---|---|---|
| Desenvolvimento | Projeto Supabase `loja-dev` | Automático, pelo fluxo *Banco de desenvolvimento* |
| CI | PostgreSQL 17 em container | Criado e descartado a cada execução |
| Produção | Projeto Supabase `loja-prod` | Só pelo fluxo de publicação, com backup verificado antes |

## Regras para contribuir

- Toda gravação passa por uma função do banco, com chave única contra gravação duplicada.
- Migração já aplicada nunca é editada: cria-se outra.
- Nenhum segredo no código. Os segredos ficam no GitHub Actions.
- Nova dependência acima de 10 KB exige registro de decisão em `docs/adr/`.
- Nenhum botão sem função, nenhum "em breve" e nenhum erro escondido.

---

Projeto privado, de uso exclusivo da loja.
