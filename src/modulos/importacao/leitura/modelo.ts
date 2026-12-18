import { strToU8, zipSync } from 'fflate';
import { CAMPOS, type TipoImportacao } from './colunas';

const EXEMPLO: Record<TipoImportacao, Record<string, string>> = {
  produtos: { nome: 'Anel solitário prata', categoria: 'Anel', preco_venda: '150,90', quantidade: '3', preco_custo: '60', tamanho: 'aro 16', material: 'prata 925' },
  clientes: { nome: 'Maria da Silva', telefone: '(48) 99999-1234', aniversario: '15/03', valor_devido: '120,00', vencimento: '10/01/2027' },
};

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letra = (i: number) => String.fromCharCode(65 + i);
const celula = (ref: string, texto: string, estilo = 0) =>
  `<c r="${ref}" t="inlineStr"${estilo ? ` s="${estilo}"` : ''}><is><t xml:space="preserve">${esc(texto)}</t></is></c>`;

function planilha(linhas: string[][], larguras: number[]): string {
  const cols = larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const corpo = linhas
    .map((l, r) => `<row r="${r + 1}">${l.map((t, c) => celula(`${letra(c)}${r + 1}`, t, r === 0 ? 1 : 0)).join('')}</row>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${corpo}</sheetData></worksheet>`;
}

/** Gera o modelo .xlsx (16.2): cabeçalho com * nos obrigatórios, linha de exemplo e aba "Como preencher". */
export function gerarModelo(tipo: TipoImportacao): Uint8Array {
  const campos = CAMPOS[tipo];
  const cabecalho = campos.map((c) => (c.obrigatorio ? `${c.titulo}*` : c.titulo));
  const exemplo = campos.map((c, i) => (i === 0 ? `EXEMPLO (apague esta linha) ${EXEMPLO[tipo][c.chave] ?? ''}`.trim() : EXEMPLO[tipo][c.chave] ?? ''));
  const ajuda = [
    ['Coluna', 'Como preencher'],
    ...campos.map((c) => [c.titulo, `${c.obrigatorio ? 'Obrigatório. ' : ''}${c.ajuda}`]),
    ['', ''],
    ['Dicas', 'Uma peça (ou cliente) por linha. Datas sempre dia/mês. Valores como 150 ou 150,90. Apague a linha de exemplo.'],
  ];
  const ns = 'http://schemas.openxmlformats.org';
  return zipSync({
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="${tipo === 'produtos' ? 'Produtos' : 'Clientes'}" sheetId="1" r:id="rId1"/><sheet name="Como preencher" sheetId="2" r:id="rId2"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`),
    'xl/worksheets/sheet1.xml': strToU8(planilha([cabecalho, exemplo], campos.map((c) => Math.max(14, c.titulo.length + 4)))),
    'xl/worksheets/sheet2.xml': strToU8(planilha(ajuda, [24, 90])),
  });
}
