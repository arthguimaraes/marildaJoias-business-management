import { unzipSync, strFromU8 } from 'fflate';

/** Erros de arquivo com mensagem própria (16.4). */
export type ErroArquivo = 'COM_SENHA' | 'XLS_ANTIGO' | 'VAZIO' | 'ILEGIVEL' | 'MUITO_GRANDE' | 'FORMATO_DESCONHECIDO';

export class ErroLeitura extends Error {
  constructor(public codigo: ErroArquivo) {
    super(codigo);
  }
}

/** Tabela lida: cada célula já em texto, como a pessoa veria. */
export type Tabela = string[][];

const ASSINATURA_OLE = [0xd0, 0xcf, 0x11, 0xe0];

export function ehOle(bytes: Uint8Array): boolean {
  return ASSINATURA_OLE.every((b, i) => bytes[i] === b);
}

export function ehZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodificarXml(t: string): string {
  return t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTIDADES[e.toLowerCase()] ?? '';
  });
}

/** Junta os pedaços <t> de um <si> ou <is> (texto com formatação vem em vários <r><t>). */
function textoRico(xml: string): string {
  let s = '';
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) s += m[1] ?? '';
  return decodificarXml(s);
}

function lerCompartilhados(xml: string | undefined): string[] {
  if (!xml) return [];
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoRico(m[1] ?? ''));
}

/** "AB12" → 27 (base 0). */
export function indiceColuna(ref: string): number {
  const letras = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const c of letras) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Número de série do Excel (sistema 1900) → "dd/mm/aaaa". */
export function serialParaData(serial: number): string {
  const ms = Math.round((serial - 25569) * 86_400_000);
  const d = new Date(ms);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

/** Estilos com formato de data: ids embutidos 14–22, 45–47 e formatos próprios com d/m/y. */
function estilosDeData(xml: string | undefined): Set<number> {
  const datas = new Set<number>();
  if (!xml) return datas;
  const proprios = new Set<number>();
  for (const m of xml.matchAll(/<numFmt\s[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) {
    const codigo = decodificarXml(m[2] ?? '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
    if (/[dy]/i.test(codigo) || /m{1,2}\/|\/m/i.test(codigo)) proprios.add(Number(m[1]));
  }
  const cellXfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? '';
  let i = 0;
  for (const m of cellXfs.matchAll(/<xf\s[^>]*?numFmtId="(\d+)"/g)) {
    const id = Number(m[1]);
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || proprios.has(id)) datas.add(i);
    i++;
  }
  return datas;
}

/** Número do Excel em texto pt-BR, sem perder casas: 150.9 → "150,9". Inteiros grandes ficam inteiros. */
function numeroParaTexto(v: string): string {
  if (/e/i.test(v)) {
    const n = Number(v);
    if (Number.isInteger(n) && Math.abs(n) < 1e16) return n.toFixed(0);
    return v.replace('.', ',');
  }
  return v.replace('.', ',');
}

const LIMITE_BYTES = 10 * 1024 * 1024;

/** Lê a primeira aba de um .xlsx. */
export function lerXlsx(bytes: Uint8Array): Tabela {
  if (bytes.length === 0) throw new ErroLeitura('VAZIO');
  if (bytes.length > LIMITE_BYTES) throw new ErroLeitura('MUITO_GRANDE');
  if (ehOle(bytes)) throw new ErroLeitura('COM_SENHA');
  if (!ehZip(bytes)) throw new ErroLeitura('FORMATO_DESCONHECIDO');
  let arquivos: Record<string, Uint8Array>;
  try {
    arquivos = unzipSync(bytes, { filter: (f) => f.name.startsWith('xl/') && f.name.endsWith('.xml') });
  } catch {
    throw new ErroLeitura('ILEGIVEL');
  }
  const ler = (n: string) => (arquivos[n] ? strFromU8(arquivos[n]) : undefined);
  const caminho = primeiraAba(ler('xl/workbook.xml'), ler('xl/_rels/workbook.xml.rels'));
  const folha = ler(caminho) ?? ler('xl/worksheets/sheet1.xml');
  if (!folha) throw new ErroLeitura('ILEGIVEL');
  const compartilhados = lerCompartilhados(ler('xl/sharedStrings.xml'));
  const datas = estilosDeData(ler('xl/styles.xml'));
  return lerFolha(folha, compartilhados, datas);
}

function primeiraAba(workbook: string | undefined, rels: string | undefined): string {
  const rid = workbook && /<sheet\s[^>]*r:id="([^"]+)"/.exec(workbook)?.[1];
  if (!rid || !rels) return 'xl/worksheets/sheet1.xml';
  const re = new RegExp(`<Relationship\\s[^>]*Id="${rid}"[^>]*/?>`);
  const alvo = /Target="([^"]+)"/.exec(re.exec(rels)?.[0] ?? '')?.[1];
  if (!alvo) return 'xl/worksheets/sheet1.xml';
  return alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`;
}

function lerFolha(xml: string, compartilhados: string[], datas: Set<number>): Tabela {
  const tabela: Tabela = [];
  for (const linha of xml.matchAll(/<row\s([^>]*)>([\s\S]*?)<\/row>/g)) {
    const r = Number(/\br="(\d+)"/.exec(linha[1] ?? '')?.[1] ?? tabela.length + 1) - 1;
    const celulas: string[] = [];
    let proxima = 0;
    for (const c of (linha[2] ?? '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1] ?? '';
      const corpo = c[2] ?? '';
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const col = ref ? indiceColuna(ref) : proxima;
      proxima = col + 1;
      const tipo = /\bt="(\w+)"/.exec(attrs)?.[1];
      const estilo = Number(/\bs="(\d+)"/.exec(attrs)?.[1] ?? -1);
      const v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1];
      let texto = '';
      if (tipo === 's') texto = compartilhados[Number(v)] ?? '';
      else if (tipo === 'inlineStr') texto = textoRico(corpo);
      else if (tipo === 'str' || tipo === 'e') texto = decodificarXml(v ?? '');
      else if (tipo === 'b') texto = v === '1' ? 'sim' : 'não';
      else if (v !== undefined) texto = datas.has(estilo) ? serialParaData(Number(v)) : numeroParaTexto(v);
      celulas[col] = texto;
    }
    tabela[r] = Array.from({ length: celulas.length }, (_, i) => celulas[i] ?? '');
  }
  return Array.from({ length: tabela.length }, (_, i) => tabela[i] ?? []);
}
