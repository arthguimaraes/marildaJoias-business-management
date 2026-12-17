export type Periodo = 'mes' | 'passado' | 'escolher';

export const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: 'passado', rotulo: 'Mês passado' },
  { valor: 'escolher', rotulo: 'Escolher' },
];

/** Datas (AAAA-MM-DD) de "Este mês" (do dia 1 até hoje) ou "Mês passado" (mês inteiro). */
export function intervaloDoPeriodo(periodo: Exclude<Periodo, 'escolher'>, hoje: string): { de: string; ate: string } {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(1);
  if (periodo === 'mes') return { de: d.toISOString().slice(0, 10), ate: hoje };
  d.setUTCMonth(d.getUTCMonth() - 1);
  const de = d.toISOString().slice(0, 10);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return { de, ate: d.toISOString().slice(0, 10) };
}

/** Mesma data, um mês depois; no fim do mês fica no último dia (31/01 → 28/02). */
export function mesSeguinte(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number];
  const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

/** 05/12/2026 */
export function dataCurta(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d ?? ''}/${m ?? ''}/${a ?? ''}`;
}
