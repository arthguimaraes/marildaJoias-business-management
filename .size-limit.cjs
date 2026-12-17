// Orçamento de arquivos, gzip (18.3). Estourar reprova a integração.
const { readdirSync } = require('node:fs');

const telas = readdirSync('dist/assets')
  .filter((f) => f.endsWith('.js') && !f.startsWith('index-'))
  .map((f) => ({ name: `Tela ${f.replace(/-[\w-]{8}\.js$/, '')}`, path: `dist/assets/${f}`, limit: '40 KB', gzip: true }));

module.exports = [
  { name: 'JavaScript para abrir o Início', path: 'dist/assets/index-*.js', limit: '180 KB', gzip: true },
  { name: 'CSS total', path: 'dist/assets/*.css', limit: '25 KB', gzip: true },
  { name: 'Fonte', path: 'dist/fontes/*.woff2', limit: '40 KB', gzip: false, brotli: false },
  ...telas,
];
