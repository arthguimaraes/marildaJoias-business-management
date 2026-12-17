import { useId } from 'react';

export interface OpcaoEscolha<T extends string> { valor: T; rotulo: string; tour?: string }

export interface EscolhaProps<T extends string> {
  rotulo: string;
  opcoes: readonly OpcaoEscolha<T>[];
  valor: T | null;
  aoMudar: (valor: T) => void;
  erro?: string | undefined;
  tour?: string;
}

/** Opções como botões grandes, no lugar de lista suspensa quando houver até 8 (5.4). */
export function Escolha<T extends string>({ rotulo, opcoes, valor, aoMudar, erro, tour }: EscolhaProps<T>) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-2 border-0 p-0" data-tour={tour} aria-describedby={erro ? `${id}-erro` : undefined}>
      <legend className="mb-1 font-semibold">{rotulo}</legend>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {opcoes.map((o) => {
          const ativo = o.valor === valor;
          return (
            <button
              key={o.valor}
              type="button"
              role="radio"
              aria-checked={ativo}
              data-tour={o.tour}
              onClick={() => { aoMudar(o.valor); }}
              className={`min-h-13 rounded-canto border-2 px-5 font-semibold ${ativo ? 'border-marca bg-marca-suave text-marca-forte' : 'border-borda-campo bg-superficie text-texto hover:border-marca'}`}
            >
              {ativo && <span aria-hidden="true">✓ </span>}
              {o.rotulo}
            </button>
          );
        })}
      </div>
      {erro && <p id={`${id}-erro`} className="font-semibold text-perigo">{erro}</p>}
    </fieldset>
  );
}
