import { MolduraCampo, classeEntrada } from './Campo';

export interface CampoQuantidadeProps {
  rotulo: string;
  valor: number;
  aoMudar: (n: number) => void;
  minimo?: number;
  maximo?: number;
  ajuda?: string;
  erro?: string | undefined;
  tour?: string;
}

/** Quantidade com botões − e + grandes (5.4). */
export function CampoQuantidade({ rotulo, valor, aoMudar, minimo = 0, maximo = 9999, ajuda, erro, tour }: CampoQuantidadeProps) {
  const limitar = (n: number) => Math.min(maximo, Math.max(minimo, n));
  const botao = 'min-h-13 min-w-13 rounded-canto border-2 border-marca bg-superficie text-titulo font-semibold text-marca hover:bg-marca-suave disabled:opacity-50';
  return (
    <MolduraCampo rotulo={rotulo} ajuda={ajuda} erro={erro}>
      {({ id, descricao, invalido }) => (
        <div className="flex items-center gap-2" data-tour={tour}>
          <button type="button" className={botao} aria-label={`Diminuir ${rotulo.toLowerCase()}`} disabled={valor <= minimo} onClick={() => { aoMudar(limitar(valor - 1)); }}>−</button>
          <input
            id={id}
            inputMode="numeric"
            aria-describedby={descricao}
            aria-invalid={invalido}
            className={`${classeEntrada} numeros w-24 text-center`}
            value={String(valor)}
            onChange={(e) => {
              const n = Number(e.target.value.replace(/\D/g, '') || '0');
              aoMudar(limitar(n));
            }}
          />
          <button type="button" className={botao} aria-label={`Aumentar ${rotulo.toLowerCase()}`} disabled={valor >= maximo} onClick={() => { aoMudar(limitar(valor + 1)); }}>+</button>
        </div>
      )}
    </MolduraCampo>
  );
}
