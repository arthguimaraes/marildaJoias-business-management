// Compara as contagens da origem, da cópia restaurada e do último backup (14.4, passo 6).
// Uso: node comparar.mjs origem.json restaurado.json [anterior.json]
// Sai com código 1 e explica o motivo quando a cópia não pode ser considerada conferida.
import { readFileSync } from 'node:fs';

export const SO_INSERCAO = ['vendas', 'venda_itens', 'recebimentos', 'movimentos_estoque'];
export const QUEDA_MAXIMA = 0.05;

/** Devolve a lista de problemas; vazia quando a cópia confere. */
export function comparar(origem, restaurado, anterior = null) {
  const problemas = [];
  for (const t of SO_INSERCAO) {
    const o = Number(origem.linhas?.[t] ?? 0);
    const r = Number(restaurado.linhas?.[t]);
    if (!Number.isFinite(r)) problemas.push(`TABELA_AUSENTE:${t}`);
    else if (r < o) problemas.push(`CONTAGEM_MENOR:${t}:${r}<${o}`);
  }
  for (const s of ['soma_movimentos_estoque', 'soma_creditos_cliente']) {
    if (Number(restaurado[s]) !== Number(origem[s])) problemas.push(`SOMA_DIVERGENTE:${s}`);
  }
  if (anterior?.linhas) {
    for (const [t, antes] of Object.entries(anterior.linhas)) {
      const agora = Number(restaurado.linhas?.[t] ?? 0);
      if (Number(antes) > 0 && (Number(antes) - agora) / Number(antes) > QUEDA_MAXIMA) {
        problemas.push(`QUEDA_ACIMA_DE_5:${t}:${antes}->${agora}`);
      }
    }
  }
  return problemas;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ler = (f) => (f ? JSON.parse(readFileSync(f, 'utf8')) : null);
  const [origem, restaurado, anterior] = process.argv.slice(2, 5).map(ler);
  const p = comparar(origem, restaurado, anterior);
  if (p.length) {
    console.error(p.join('\n'));
    process.exit(1);
  }
  console.log('CONTAGENS_CONFEREM');
}
