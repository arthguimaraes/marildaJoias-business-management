/** Datas de negócio são texto ISO "AAAA-MM-DD" no fuso de São Paulo (RN-29). */

const FUSO = 'America/Sao_Paulo';
const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Dia em São Paulo para um instante. O servidor é a fonte oficial; isto serve à tela. */
export function hojeEmSaoPaulo(agora: Date = new Date()): string {
  return formatoDia.format(agora);
}

export function ehDataValida(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

export type LeituraDataCurta = { ok: true; dia: number; mes: number; ano: number | null } | { ok: false };

/** Lê "15/03" ou "15/03/1970". Sempre dia/mês, nunca mês/dia (16.4). */
export function lerDataCurta(texto: string): LeituraDataCurta {
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(texto.trim());
  if (!m) return { ok: false };
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const ano = m[3] ? Number(m[3]) : null;
  const anoTeste = ano ?? 2000; // ano bissexto: 29/02 sem ano é aceito
  const iso = `${anoTeste}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  if (!ehDataValida(iso)) return { ok: false };
  return { ok: true, dia, mes, ano };
}

function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** "hoje", "ontem", "amanhã" ou "05/12/2026". */
export function dataPorExtenso(iso: string, hoje: string): string {
  const diff = diasEntre(iso, hoje);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'ontem';
  if (diff === -1) return 'amanhã';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
