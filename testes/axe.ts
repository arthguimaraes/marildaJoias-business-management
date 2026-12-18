import axe from 'axe-core';

/** Falhas de acessibilidade WCAG 2.2 AA encontradas pelo axe (RNF-03). Cor não é medida no jsdom. */
export async function falhasDeAcessibilidade(alvo: Element): Promise<string[]> {
  const r = await axe.run(alvo, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return r.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}
