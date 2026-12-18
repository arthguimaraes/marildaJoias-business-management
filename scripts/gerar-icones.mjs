// Gera os PNG dos ícones a partir dos SVG (uso único, resultado versionado em public/icones).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const navegador = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const pagina = await navegador.newPage();
for (const [svg, saidas] of [['icone.svg', [180, 192, 512]], ['icone-maskable.svg', [512]]]) {
  const conteudo = readFileSync(`public/icones/${svg}`, 'utf8');
  for (const t of saidas) {
    await pagina.setViewportSize({ width: t, height: t });
    await pagina.setContent(`<html><body style="margin:0;background:transparent">${conteudo.replace('<svg ', `<svg width="${t}" height="${t}" `)}</body></html>`);
    const nome = svg.includes('maskable') ? `icone-maskable-${t}.png` : `icone-${t}.png`;
    await pagina.screenshot({ path: `public/icones/${nome}`, omitBackground: true, clip: { x: 0, y: 0, width: t, height: t } });
  }
}
await navegador.close();
