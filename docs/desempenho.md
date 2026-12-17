# Desempenho

Metas em MASTER_SPECIFICATION 18.2. **Meta não atingida no perfil Real impede concluir a fase.**
Aqui só entram valores medidos, com data. Linha sem medição fica "não medido".

## Perfis
| Perfil | Definição |
|---|---|
| Real | Notebook da dona (i5 de 4ª geração, 8 GB, SSD, Windows 10 22H2, 1366 × 768), aplicativo `.exe`, rede da loja. **É o que decide.** |
| CI | Chromium com CPU reduzida em 4×, 10 Mbps, 40 ms. Serve para comparar versões. |
| Celular | Android intermediário real. |

## Fase 0

### Arquivos (CI, gzip, 17/12/2026)
| Item | Limite | Medido |
|---|---|---|
| JavaScript para abrir o Início | 180 KB | 120,9 KB |
| CSS total | 25 KB | 4,9 KB |
| Fonte | 40 KB | 34 KB |
| Maior tela (Diagnóstico) | 40 KB | 4,9 KB |

### Perfil Real: notebook da dona
Duas situações, como pede 20.2: **A** = aplicativo `.exe` sozinho; **B** = sistema no navegador.

| Medida | Meta | Limite | A | B |
|---|---|---|---|---|
| Abertura, primeira vez (tela de Entrar visível) | ≤ 2,5 s | 3 s | não medido | não medido |
| Abertura, visitas seguintes (moldura) | ≤ 1 s | 2,5 s | não medido | não medido |
| Tempo até o banco, mediana (Diagnóstico) | | | não medido | não medido |
| Tempo até o banco, pior (Diagnóstico) | | | não medido | não medido |
| Memória do processo da página | ≤ 150 MB | 200 MB | não medido | não medido |
| Memória total (todos os processos) | ≤ 350 MB | 500 MB | não medido | não medido |
| CPU com a tela parada | < 1% | 3% | não medido | não medido |
| Processos depois de fechar | 0 | 0 | não medido | — |

## Fase 1

### Arquivos (CI, gzip, 17/12/2026)
| Item | Limite | Medido |
|---|---|---|
| JavaScript para abrir o Início | 180 KB | 123,4 KB |
| CSS total | 25 KB | 5,1 KB |
| Maior tela da fase (Cadastrar cliente) | 40 KB | 3,0 KB |

### Banco com 5.000 produtos e 5.000 clientes (PostgreSQL 16 local, 15 chamadas cada, 17/12/2026)
Só o tempo do banco, sem rede. Serve para ver se a função é o gargalo; a meta de 18.2 (busca ≤ 500 ms após
a última tecla, já com a espera de 200 ms) inclui a rede e é medida no perfil Real.

| Chamada | Mediana | p75 | Pior |
|---|---|---|---|
| Lista de produtos, primeira página (30) | 2,2 ms | 2,9 ms | 5,9 ms |
| Busca "solit 16" | 32 ms | 50 ms | 67 ms |
| Busca "coracao prata" | 81 ms | 89 ms | 99 ms |
| Busca sem resultado | 79 ms | 88 ms | 102 ms |
| Filtro "Acabou" | 1,8 ms | 2,0 ms | 2,5 ms |
| Lista de clientes | 2,4 ms | 2,7 ms | 4,2 ms |
| Busca de cliente "souza 49" | 31 ms | 32 ms | 35 ms |
| Clientes "Com valor a receber" (sem vendas ainda) | 143 ms | 145 ms | 169 ms |

A busca percorre todos os produtos (as palavras soltas, em qualquer ordem, não usam o índice de trigramas).
Com 5.000 produtos fica abaixo de 100 ms; o filtro "Com valor a receber" calcula o saldo de cada cliente e
será revisto na Fase 2, quando houver vendas.

### Perfil Real: notebook da dona
| Medida | Meta | Limite | A (aplicativo) | B (navegador) |
|---|---|---|---|---|
| Busca de produto após a última tecla | ≤ 500 ms | 800 ms | não medido | não medido |
| Primeira página da lista de produtos | ≤ 500 ms | 800 ms | não medido | não medido |
| 20 peças em série (critério da Fase 1) | ≤ 7 min | — | não medido | não medido |
| Digitar enquanto a foto sobe | ≤ 50 ms por tecla | 100 ms | não medido | não medido |

## Roteiro de medição no notebook (22.5, versão da Fase 0)

Faça 3 vezes e anote a mediana. Feche os outros programas que não costumam ficar abertos.

1. Reinicie o notebook e espere 2 minutos.
2. Abra o **Gerenciador de Tarefas** (Ctrl + Shift + Esc) → **Mais detalhes**.
3. **Situação A:** abra o aplicativo "Loja (teste)" pelo atalho e cronometre até a tela de Entrar
   aparecer inteira. Anote como *primeira vez*.
4. Entre com a conta do suporte. Vá em **Ajustes → Abrir diagnóstico → Medir tempo até o banco**.
   Anote mediana e pior.
5. Navegue 10 vezes entre Início e Ajustes. No Diagnóstico, toque em **Copiar relatório** e cole o
   texto em um arquivo.
6. No Gerenciador de Tarefas, expanda "Loja (teste)" e anote:
   - a memória da linha com o maior valor (processo da página);
   - a soma de todas as linhas do grupo (memória total);
   - a CPU com o sistema parado por 1 minuto na tela Início.
7. Feche a janela. Em **Detalhes**, procure `Loja (teste).exe` e `msedgewebview2.exe` com a linha de
   comando do aplicativo. Deve haver **zero**.
8. Abra de novo e cronometre até a tela aparecer. Anote como *visitas seguintes*.
9. **Situação B:** repita os passos 3 a 8 no Edge ou Chrome, em
   `https://loja-teste.aguimaraessm.workers.dev`, com só essa aba aberta. Nos passos 6 e 7, anote o
   grupo do navegador.
10. Envie os números e o relatório copiado ao responsável técnico, que atualiza a tabela acima.
