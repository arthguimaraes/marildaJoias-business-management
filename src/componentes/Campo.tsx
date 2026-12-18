import { useId, type ReactNode } from 'react';

/** Moldura comum: rótulo acima, ajuda e erro abaixo, ligados ao campo (5.1, RNF-03). */
export interface MolduraCampoProps {
  rotulo: string;
  ajuda?: string | undefined;
  erro?: string | undefined;
  opcional?: boolean | undefined;
  children: (ids: { id: string; descricao: string | undefined; invalido: boolean }) => ReactNode;
}

export function MolduraCampo({ rotulo, ajuda, erro, opcional, children }: MolduraCampoProps) {
  const id = useId();
  const idAjuda = ajuda ? `${id}-ajuda` : undefined;
  const idErro = erro ? `${id}-erro` : undefined;
  const descricao = [idErro, idAjuda].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">
        {rotulo}
        {opcional && <span className="font-normal text-texto-2"> (opcional)</span>}
      </label>
      {children({ id, descricao, invalido: Boolean(erro) })}
      {erro && <p id={idErro} className="text-perigo font-semibold">{erro}</p>}
      {ajuda && <p id={idAjuda} className="text-apoio text-texto-2">{ajuda}</p>}
    </div>
  );
}

export const classeEntrada =
  'min-h-13 w-full rounded-canto border-2 border-borda-campo bg-superficie px-4 text-corpo text-texto placeholder:text-texto-2 aria-[invalid=true]:border-perigo';
