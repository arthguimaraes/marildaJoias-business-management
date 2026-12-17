export type TomSituacao = 'sucesso' | 'aviso' | 'perigo' | 'info' | 'neutro';

const tons: Record<TomSituacao, string> = {
  sucesso: 'bg-sucesso-fundo text-sucesso',
  aviso: 'bg-aviso-fundo text-aviso',
  perigo: 'bg-perigo-fundo text-perigo',
  info: 'bg-info-fundo text-info',
  neutro: 'bg-marca-suave text-texto',
};

/** Situação sempre em palavras, nunca só cor (5.1): "Paga", "Vencida há 12 dias". */
export function Situacao({ texto, tom = 'neutro' }: { texto: string; tom?: TomSituacao }) {
  return <span className={`inline-block rounded-canto px-3 py-1 text-apoio font-semibold ${tons[tom]}`}>{texto}</span>;
}
