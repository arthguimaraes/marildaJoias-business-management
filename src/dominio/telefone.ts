/** Telefones são guardados só com dígitos, com 55 na frente (11.3). */

export type LeituraTelefone =
  | { ok: true; valor: string }
  | { ok: false; motivo: 'VAZIO' | 'SEM_DDD' | 'NOTACAO_CIENTIFICA' | 'INVALIDO' };

const DDDS = new Set(
  [
    '11-19', '21', '22', '24', '27', '28', '31-35', '37', '38', '41-49', '51', '53-55', '61-69',
    '71', '73-75', '77', '79', '81-89', '91-99',
  ].flatMap((f) => {
    const [de, ate] = f.split('-').map(Number) as [number, number | undefined];
    const fim = ate === undefined ? de : ate;
    return Array.from({ length: fim - de + 1 }, (_, i) => String(de + i));
  }),
);

export function normalizarTelefone(texto: string, dddPadrao?: string): LeituraTelefone {
  const t = texto.trim();
  if (t === '') return { ok: false, motivo: 'VAZIO' };
  if (/\d[.,]?\d*e\+?\d+/i.test(t)) return { ok: false, motivo: 'NOTACAO_CIENTIFICA' };
  let d = t.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('0')) d = d.slice(1); // 0 + DDD + celular
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1); // 0 + DDD + fixo

  let local: string;
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) local = d.slice(2);
  else if (d.length === 10 || d.length === 11) local = d;
  else if (d.length === 8 || d.length === 9) {
    if (!dddPadrao) return { ok: false, motivo: 'SEM_DDD' };
    local = dddPadrao + d;
  } else return { ok: false, motivo: 'INVALIDO' };

  const ddd = local.slice(0, 2);
  const numero = local.slice(2);
  if (!DDDS.has(ddd)) return { ok: false, motivo: 'INVALIDO' };
  if (numero.length === 9 && !numero.startsWith('9')) return { ok: false, motivo: 'INVALIDO' };
  return { ok: true, valor: `55${local}` };
}

/** 5548999991234 → (48) 99999-1234. */
export function formatarTelefone(valor: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(valor);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : valor;
}
