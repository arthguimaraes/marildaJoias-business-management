import { lerDinheiro } from '../../../dominio/dinheiro';
import { normalizarTelefone } from '../../../dominio/telefone';
import { lerDataCurta } from '../../../dominio/datas';
import { CAMPOS, normalizarNome, type Mapa, type TipoImportacao } from './colunas';
import { ErroLeitura, type Tabela } from './xlsx';

export const LIMITE_LINHAS = 2000;

export type Problema = { campo: string; mensagem: string };
export type LinhaLida = {
  numero: number;
  original: Record<string, string>;
  dados: Record<string, string | number | boolean | null>;
  problemas: Problema[];
};

export type Opcoes = {
  dddPadrao?: string;
  /** Categorias que já existem, para achar "aneis" quando o cadastro diz "Anel". */
  categorias?: string[];
};

// eslint-disable-next-line no-control-regex -- caracteres de controle são exatamente o que precisa sair
const INVISIVEIS = /[\u0000-\u001f\u007f\u00a0\u200b-\u200f\u2028-\u202f\u2060\ufeff]/g;

/** Tira espaços nas pontas e caracteres invisíveis (16.4). */
export function limparTexto(t: string): string {
  return t.replace(INVISIVEIS, (c) => (c === '\u00a0' || c === '\t' ? ' ' : '')).replace(/ {2,}/g, ' ').trim();
}

/** Forma única para comparar categorias: sem acento, minúsculo, singular. */
export function chaveCategoria(nome: string): string {
  return normalizarNome(nome)
    .split(' ')
    .map((p) => {
      if (p.length <= 3) return p;
      if (p.endsWith('oes') || p.endsWith('aes')) return p.slice(0, -3) + 'ao';
      if (p.endsWith('eis')) return p.slice(0, -3) + 'el';
      if (p.endsWith('ais')) return p.slice(0, -3) + 'al';
      if (p.endsWith('res') || p.endsWith('zes')) return p.slice(0, -2);
      if (p.endsWith('ns')) return p.slice(0, -2) + 'm';
      if (p.endsWith('s')) return p.slice(0, -1);
      return p;
    })
    .join(' ');
}

const ehExemplo = (l: string[]) => l.some((c) => /exemplo\s*\(apague esta linha\)/i.test(c));
const vazia = (l: string[]) => l.every((c) => limparTexto(c) === '');

/** Números de telefone sem DDD na tabela: a tela pergunta o DDD uma vez (16.4). */
export function precisaDdd(tipo: TipoImportacao, tabela: Tabela, mapa: Mapa): boolean {
  if (tipo !== 'clientes') return false;
  const cols = ['telefone', 'whatsapp'].map((c) => mapa[c]).filter((c): c is number => c !== undefined);
  return tabela.slice(1).some((l) =>
    cols.some((c) => {
      const v = limparTexto(l[c] ?? '');
      return v !== '' && !normalizarTelefone(v).ok && normalizarTelefone(v, '48').ok;
    }),
  );
}

const MOTIVO_DINHEIRO = {
  VAZIO: 'está em branco',
  NEGATIVO: 'não pode ser negativo',
  FORMATO: 'não parece um valor. Use 150 ou 150,90',
  MUITO_GRANDE: 'é grande demais. Confira',
} as const;

const MOTIVO_TELEFONE = {
  VAZIO: '',
  SEM_DDD: 'está sem DDD',
  NOTACAO_CIENTIFICA: 'virou número com "E+" na planilha. Digite o telefone de novo',
  INVALIDO: 'não parece um telefone',
} as const;

/**
 * Lê as linhas depois do cabeçalho (linha 1) e monta `dados` e `problemas` de cada uma.
 * O servidor confere tudo de novo; aqui é para mostrar na revisão antes de mandar.
 */
export function validarTabela(tipo: TipoImportacao, tabela: Tabela, mapa: Mapa, opcoes: Opcoes = {}): LinhaLida[] {
  const campos = CAMPOS[tipo];
  const existentes = new Map((opcoes.categorias ?? []).map((c) => [chaveCategoria(c), c]));
  const linhas: LinhaLida[] = [];
  for (let i = 1; i < tabela.length; i++) {
    const bruta = tabela[i] ?? [];
    if (vazia(bruta) || ehExemplo(bruta)) continue;
    if (linhas.length >= LIMITE_LINHAS) throw new ErroLeitura('MUITO_GRANDE');
    const original: Record<string, string> = {};
    for (const c of campos) {
      const col = mapa[c.chave];
      if (col !== undefined) original[c.chave] = limparTexto(bruta[col] ?? '');
    }
    linhas.push(validarLinha(tipo, i + 1, original, existentes, opcoes.dddPadrao));
  }
  return linhas;
}

/** Valida uma linha já em forma de campos. Também usada quando a pessoa corrige na revisão. */
export function validarLinha(
  tipo: TipoImportacao,
  numero: number,
  original: Record<string, string>,
  categorias: Map<string, string> = new Map(),
  dddPadrao?: string,
): LinhaLida {
  const dados: LinhaLida['dados'] = {};
  const problemas: Problema[] = [];
  const titulo = (chave: string) => CAMPOS[tipo].find((c) => c.chave === chave)?.titulo ?? chave;
  const falta = (campo: string, mensagem: string) => problemas.push({ campo, mensagem });

  for (const c of CAMPOS[tipo]) {
    const v = limparTexto(original[c.chave] ?? '');
    if (v === '') {
      if (c.obrigatorio) falta(c.chave, `${c.titulo} está em branco.`);
      continue;
    }
    if (c.limite && v.length > c.limite) {
      falta(c.chave, `${c.titulo} passa de ${c.limite} letras.`);
      continue;
    }
    switch (c.chave) {
      case 'nome':
        if (v.length < 2) falta('nome', 'Nome muito curto.');
        else dados.nome = v;
        break;
      case 'categoria': {
        const achada = categorias.get(chaveCategoria(v));
        dados.categoria = achada ?? v;
        break;
      }
      case 'preco_venda':
      case 'preco_custo':
      case 'valor_devido': {
        const d = lerDinheiro(v);
        if (!d.ok) falta(c.chave, `${c.titulo} ${MOTIVO_DINHEIRO[d.motivo]}.`);
        else if (c.chave === 'preco_venda' && d.centavos === 0) falta(c.chave, 'Preço de venda está zerado.');
        else dados[c.chave] = d.centavos;
        break;
      }
      case 'quantidade':
      case 'estoque_minimo': {
        const n = v.replace(/,0+$/, '');
        if (!/^\d+$/.test(n) || Number(n) > 1_000_000) falta(c.chave, `${c.titulo} precisa ser um número inteiro, 0 ou mais.`);
        else dados[c.chave] = Number(n);
        break;
      }
      case 'telefone':
      case 'whatsapp': {
        const t = normalizarTelefone(v, dddPadrao);
        if (!t.ok) falta(c.chave, `${c.titulo} ${MOTIVO_TELEFONE[t.motivo]}.`);
        else dados[c.chave] = t.valor;
        break;
      }
      case 'email':
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) falta('email', 'E-mail não parece válido.');
        else dados.email = v.toLowerCase();
        break;
      case 'aniversario': {
        const d = lerDataCurta(v);
        if (!d.ok) falta('aniversario', 'Aniversário precisa ser dia/mês, como 15/03.');
        else {
          dados.aniversario_dia = d.dia;
          dados.aniversario_mes = d.mes;
          dados.aniversario_ano = d.ano;
        }
        break;
      }
      case 'vencimento': {
        const d = lerDataCurta(v);
        if (!d.ok || d.ano === null) falta('vencimento', 'Vencimento precisa ser dia/mês/ano, como 10/01/2027.');
        else dados.vencimento = `${d.ano}-${String(d.mes).padStart(2, '0')}-${String(d.dia).padStart(2, '0')}`;
        break;
      }
      default:
        dados[c.chave] = v;
    }
  }
  if (tipo === 'clientes' && dados.vencimento && dados.valor_devido === undefined)
    falta('vencimento', `Tem vencimento, mas ${titulo('valor_devido').toLowerCase()} está em branco.`);
  return { numero, original, dados, problemas };
}

/** Categorias da planilha que ainda não existem: a revisão oferece "Criar as categorias que faltam". */
export function categoriasNovas(linhas: LinhaLida[], existentes: string[]): string[] {
  const conhecidas = new Set(existentes.map(chaveCategoria));
  const novas = new Map<string, string>();
  for (const l of linhas) {
    const c = l.dados.categoria;
    if (typeof c === 'string' && !conhecidas.has(chaveCategoria(c)) && !novas.has(chaveCategoria(c)))
      novas.set(chaveCategoria(c), c);
  }
  return [...novas.values()];
}
