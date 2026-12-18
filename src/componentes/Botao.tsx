import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variante = 'principal' | 'secundario' | 'perigo' | 'discreto';

export interface BotaoProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Verbo e objeto: "Salvar produto", nunca "OK" (5.1). */
  children: ReactNode;
  variante?: Variante;
  /** Enquanto ocupado, mostra este texto e não aceita segundo toque (18.4). */
  ocupado?: boolean;
  textoOcupado?: string;
  icone?: ReactNode;
  larguraTotal?: boolean;
  tour?: string;
}

const estilos: Record<Variante, string> = {
  principal: 'bg-marca text-white hover:bg-marca-forte active:bg-marca-forte min-h-14 font-semibold',
  secundario: 'bg-superficie text-marca border-2 border-marca hover:bg-marca-suave min-h-13 font-semibold',
  perigo: 'bg-perigo text-white hover:opacity-90 min-h-13 font-semibold',
  discreto: 'bg-transparent text-marca underline underline-offset-4 hover:bg-marca-suave min-h-12',
};

export function Botao({ children, variante = 'secundario', ocupado = false, textoOcupado = 'Salvando…', icone, larguraTotal, tour, className = '', type = 'button', disabled, ...resto }: BotaoProps) {
  return (
    <button
      type={type}
      data-tour={tour}
      aria-busy={ocupado || undefined}
      aria-disabled={ocupado || disabled || undefined}
      disabled={disabled}
      onClickCapture={(e) => { if (ocupado) { e.preventDefault(); e.stopPropagation(); } }}
      className={`inline-flex min-w-12 items-center justify-center gap-2 rounded-canto px-5 text-corpo transition-[color,background-color,transform] duration-100 disabled:cursor-not-allowed disabled:opacity-60 ${estilos[variante]} ${larguraTotal ? 'w-full' : ''} ${className}`}
      {...resto}
    >
      {icone && <span aria-hidden="true" className="inline-flex shrink-0">{icone}</span>}
      <span>{ocupado ? textoOcupado : children}</span>
    </button>
  );
}
