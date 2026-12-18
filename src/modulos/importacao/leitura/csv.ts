import { ErroLeitura, type Tabela } from './xlsx';

/** UTF-8; se tiver bytes inválidos, Windows-1252 (Excel brasileiro antigo). */
export function decodificarTexto(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Escolhe ;, vírgula ou tabulação pelo que mais aparece fora de aspas na primeira linha. */
export function detectarSeparador(texto: string): string {
  const primeira = (texto.split(/\r?\n/)[0] ?? '').replace(/"[^"]*"/g, '');
  const contar = (s: string) => primeira.split(s).length - 1;
  const opcoes = [';', '\t', ','];
  return opcoes.reduce((melhor, s) => (contar(s) > contar(melhor) ? s : melhor), ';');
}

export function lerCsv(bytes: Uint8Array): Tabela {
  if (bytes.length === 0) throw new ErroLeitura('VAZIO');
  if (bytes.length > 10 * 1024 * 1024) throw new ErroLeitura('MUITO_GRANDE');
  const texto = decodificarTexto(bytes);
  const sep = detectarSeparador(texto);
  const tabela: Tabela = [];
  let linha: string[] = [];
  let campo = '';
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') aspas = false;
      else campo += c ?? '';
    } else if (c === '"' && campo === '') aspas = true;
    else if (c === sep) {
      linha.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo);
      tabela.push(linha);
      linha = [];
      campo = '';
    } else campo += c ?? '';
  }
  if (campo !== '' || linha.length) {
    linha.push(campo);
    tabela.push(linha);
  }
  return tabela;
}
