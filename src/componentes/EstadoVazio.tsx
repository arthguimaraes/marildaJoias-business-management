import type { ReactNode } from 'react';

/** Sempre ensina o próximo passo (5.4). */
export function EstadoVazio({ mensagem, acoes }: { mensagem: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-canto border border-dashed border-borda-campo bg-superficie p-6">
      <p className="m-0">{mensagem}</p>
      {acoes && <div className="flex flex-wrap gap-3">{acoes}</div>}
    </div>
  );
}
