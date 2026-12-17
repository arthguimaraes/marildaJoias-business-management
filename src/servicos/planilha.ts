import { strToU8, zipSync } from 'fflate';

/** Uma célula: texto, número ou vazia. Dinheiro vai como número em reais (2 casas). */
export type Celula = string | number | null;

export interface Aba {
  nome: string;
  linhas: Celula[][];
}

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // Caracteres de controle quebram o XML do Excel.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function coluna(i: number): string {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Nome de aba válido no Excel: até 31 letras, sem : \ / ? * [ ]. */
export function nomeDeAba(nome: string): string {
  return nome.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Planilha';
}

function folha(linhas: Celula[][]): string {
  const corpo = linhas.map((linha, l) => {
    const cels = linha.map((c, ci) => {
      const ref = `${coluna(ci)}${String(l + 1)}`;
      if (c === null || c === '') return '';
      if (typeof c === 'number' && Number.isFinite(c)) return `<c r="${ref}"><v>${String(c)}</v></c>`;
      // Texto que começa com = + - @ vira só texto (sem fórmula).
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapar(String(c))}</t></is></c>`;
    }).join('');
    return `<row r="${String(l + 1)}">${cels}</row>`;
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
    + corpo + '</sheetData></worksheet>';
}

/** Monta um .xlsx (zip de XML) sem dependência nova: usa o fflate que já está no projeto. */
export function montarXlsx(abas: Aba[]): Uint8Array {
  if (abas.length === 0) throw new Error('PLANILHA_VAZIA');
  const nomes = abas.map((a, i) => {
    const base = nomeDeAba(a.nome);
    return abas.slice(0, i).some((b) => nomeDeAba(b.nome) === base) ? `${base.slice(0, 28)} ${String(i + 1)}` : base;
  });
  const arquivos: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${String(i + 1)}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '</Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + nomes.map((n, i) => `<sheet name="${escapar(n)}" sheetId="${String(i + 1)}" r:id="rId${String(i + 1)}"/>`).join('')
      + '</sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + abas.map((_, i) => `<Relationship Id="rId${String(i + 1)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${String(i + 1)}.xml"/>`).join('')
      + '</Relationships>'),
  };
  abas.forEach((a, i) => { arquivos[`xl/worksheets/sheet${String(i + 1)}.xml`] = strToU8(folha(a.linhas)); });
  return zipSync(arquivos);
}

/** Centavos para reais, como número, para a planilha somar. */
export function reais(centavos: number): number {
  return Math.round(centavos) / 100;
}

/** Faz o navegador baixar a planilha. */
export function baixarXlsx(nomeArquivo: string, abas: Aba[]): void {
  const dados = montarXlsx(abas);
  const blob = new Blob([dados as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo.endsWith('.xlsx') ? nomeArquivo : `${nomeArquivo}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { URL.revokeObjectURL(url); }, 1000);
}
