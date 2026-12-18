import type { ReactNode } from 'react';

/** Sempre ensina o próximo passo (5.4). */
export function EstadoVazio({ mensagem, acoes }: { mensagem: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-canto border border-dashed border-borda-campo bg-superficie p-6">
      <svg viewBox="0 0 512 512" width="48" height="48" aria-hidden="true" focusable="false" className="shrink-0 text-marca-suave">
        <rect width="512" height="512" rx="96" fill="var(--color-marca-suave)" />
        <g fill="none" stroke="var(--color-marca)" stroke-width="14" stroke-linejoin="round" stroke-linecap="round">
          <path d="M150 200 L196 140 H316 L362 200 L256 372 Z" />
          <path d="M150 200 H362 M196 140 L226 200 L256 372 L286 200 L316 140" />
        </g>
        <path d="M176 420 H336" stroke="var(--color-ouro)" stroke-width="8" stroke-linecap="round" />
      </svg>
      <p className="m-0">{mensagem}</p>
      {acoes && <div className="flex flex-wrap gap-3">{acoes}</div>}
    </div>
  );
}
