/** Dinheiro é sempre guardado em centavos, como número inteiro (0.2). */

export type LeituraDinheiro =
  | { ok: true; centavos: number; confira: boolean }
  | { ok: false; motivo: 'VAZIO' | 'NEGATIVO' | 'FORMATO' | 'MUITO_GRANDE' };

/** Maior valor aceito: R$ 10.000.000.000,00. */
export const LIMITE_CENTAVOS = 1_000_000_000_000;

const SO_DIGITOS = /^\d+$/;
const MILHAR_COM_VIRGULA = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/; // 1.250 / 1.250,00
const VIRGULA_DECIMAL = /^\d+(,\d{1,2})?$/; // 150 / 150,9 / 150,90
const PONTO_DECIMAL = /^\d+\.\d{1,2}$/; // 1250.00 / 1250.5

/**
 * Lê o que a pessoa digitou, do jeito natural (5.4): 150 → R$ 150,00; 150,9 → R$ 150,90;
 * 1.250,00 → R$ 1.250,00. "1.250" sem vírgula é lido como mil duzentos e cinquenta, com pedido
 * de conferência (16.4).
 */
export function lerDinheiro(texto: string): LeituraDinheiro {
  let t = texto.trim().replace(/^r\$\s*/i, '').trim();
  if (t === '') return texto.trim() === '' ? { ok: false, motivo: 'VAZIO' } : { ok: false, motivo: 'FORMATO' };
  if (t.startsWith('-')) return { ok: false, motivo: 'NEGATIVO' };
  t = t.replace(/\s/g, '');

  let reais: string;
  let fracao: string;
  let confira = false;

  if (SO_DIGITOS.test(t) || VIRGULA_DECIMAL.test(t)) {
    [reais = '', fracao = ''] = t.split(',');
  } else if (MILHAR_COM_VIRGULA.test(t)) {
    const [parteInteira = '', parteFracao = ''] = t.split(',');
    reais = parteInteira.replace(/\./g, '');
    fracao = parteFracao;
    confira = !t.includes(',') && (parteInteira.match(/\./g) ?? []).length === 1;
  } else if (PONTO_DECIMAL.test(t)) {
    [reais = '', fracao = ''] = t.split('.');
  } else {
    return { ok: false, motivo: 'FORMATO' };
  }

  const centavos = Number(reais) * 100 + Number(fracao.padEnd(2, '0'));
  if (centavos > LIMITE_CENTAVOS) return { ok: false, motivo: 'MUITO_GRANDE' };
  return { ok: true, centavos, confira };
}

const formatoReal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 125000 → "R$ 1.250,00". */
export function formatarDinheiro(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) throw new Error('CENTAVOS_INVALIDOS');
  const sinal = centavos < 0 ? '-' : '';
  const abs = Math.abs(centavos);
  const reais = Math.trunc(abs / 100);
  const resto = abs % 100;
  const texto = formatoReal.format(reais).replace(/,00$/, '') + ',' + String(resto).padStart(2, '0');
  return `${sinal}R$ ${texto}`;
}
