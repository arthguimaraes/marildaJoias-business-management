# 0004 · fflate para ler e gerar planilhas na importação

Data: 17/12/2026 · Situação: aceita

## Contexto
A Fase 4 (16.1 a 16.8) lê planilhas .xlsx e .csv no aparelho e oferece um modelo .xlsx para baixar.
Um .xlsx é um arquivo ZIP com XML dentro. O navegador não tem leitor de ZIP nativo síncrono, e as
bibliotecas de planilha completas passam de 300 KB.

## Decisão
Usar `fflate@0.8.4` (MIT, sem dependências) só com `unzipSync` e `zipSync`. O pacote inteiro tem
836 KB desempacotado, mas é modular: o que entra no bundle fica em torno de 8 KB comprimido, e só no
pedaço da tela de importação (rota com carregamento sob demanda). O XML é lido com um leitor próprio
pequeno, porque `DOMParser` não existe dentro de Web Worker.

## Alternativas
- SheetJS: completo, mas pesado e com distribuição fora do npm.
- `DecompressionStream`: só descomprime fluxos, não lê o índice do ZIP; daria mais código próprio.

## Consequências
- Só lê o conteúdo de células (texto, número, data) da primeira aba; fórmulas usam o valor salvo.
- Arquivo com senha e .xls antigo são recusados com mensagem própria.
