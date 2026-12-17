import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { TomSituacao } from './Situacao';

export interface AvisoProps {
  children: ReactNode;
  tom?: Exclude<TomSituacao, 'neutro'>;
  acao?: { rotulo: string; aoClicar: () => void };
  aoFechar?: () => void;
  /** Avisos com ação ficam ao menos 10 s e pausam com foco ou mouse em cima (5.1). */
  duracao?: number;
}

const tons = {
  sucesso: 'border-sucesso bg-sucesso-fundo text-sucesso',
  aviso: 'border-aviso bg-aviso-fundo text-aviso',
  perigo: 'border-perigo bg-perigo-fundo text-perigo',
  info: 'border-info bg-info-fundo text-info',
};

export function Aviso({ children, tom = 'sucesso', acao, aoFechar, duracao }: AvisoProps) {
  const tempo = Math.max(duracao ?? (acao ? 10_000 : 6_000), acao ? 10_000 : 0);
  const [pausado, setPausado] = useState(false);
  const restante = useRef(tempo);
  useEffect(() => {
    if (!aoFechar || pausado) return;
    const inicio = Date.now();
    const relogio = setTimeout(aoFechar, restante.current);
    return () => { clearTimeout(relogio); restante.current -= Date.now() - inicio; };
  }, [aoFechar, pausado]);
  return (
    <div
      role={tom === 'perigo' ? 'alert' : 'status'}
      className={`flex flex-wrap items-center gap-3 rounded-canto border-2 px-4 py-3 font-semibold ${tons[tom]}`}
      onMouseEnter={() => { setPausado(true); }}
      onMouseLeave={() => { setPausado(false); }}
      onFocus={() => { setPausado(true); }}
      onBlur={() => { setPausado(false); }}
    >
      <span className="flex-1">{children}</span>
      {acao && (
        <button type="button" className="min-h-12 rounded-canto border-2 border-current bg-superficie px-4 font-semibold" onClick={acao.aoClicar}>{acao.rotulo}</button>
      )}
      {aoFechar && (
        <button type="button" className="min-h-12 min-w-12 rounded-canto text-bloco" aria-label="Fechar aviso" onClick={aoFechar}>✕</button>
      )}
    </div>
  );
}
