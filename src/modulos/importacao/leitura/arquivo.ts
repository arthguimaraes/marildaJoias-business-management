import { lerCsv } from './csv';
import { ErroLeitura, ehOle, lerXlsx, type Tabela } from './xlsx';

/** Lê o arquivo escolhido. O tipo vem da extensão; o conteúdo confirma (16.4). */
export function lerArquivo(nome: string, bytes: Uint8Array): Tabela {
  const ext = nome.toLowerCase().split('.').pop() ?? '';
  if (ext === 'csv' || ext === 'txt') return lerCsv(bytes);
  if (ext === 'xls') {
    // .xls antigo e .xlsx com senha são os dois do tipo OLE; a extensão separa.
    if (ehOle(bytes)) throw new ErroLeitura('XLS_ANTIGO');
    return lerXlsx(bytes);
  }
  if (ext === 'xlsx' || ext === 'xlsm') return lerXlsx(bytes);
  throw new ErroLeitura('FORMATO_DESCONHECIDO');
}

export const MENSAGEM_ARQUIVO: Record<ErroLeitura['codigo'], string> = {
  COM_SENHA: 'Esta planilha tem senha. Abra no Excel, tire a senha e salve de novo.',
  XLS_ANTIGO: 'Este arquivo é do Excel antigo (.xls). Abra no Excel e use "Salvar como" .xlsx.',
  VAZIO: 'A planilha está vazia. Confira se escolheu o arquivo certo.',
  ILEGIVEL: 'Não consegui ler este arquivo. Abra no Excel e salve de novo como .xlsx.',
  MUITO_GRANDE: 'A planilha passa de 2.000 linhas. Divida em partes menores.',
  FORMATO_DESCONHECIDO: 'Use uma planilha .xlsx ou .csv.',
};
