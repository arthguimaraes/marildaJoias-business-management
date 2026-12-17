import { MolduraCampo, classeEntrada } from './Campo';

export interface CampoDataProps {
  rotulo: string;
  /** Data ISO AAAA-MM-DD. */
  valor: string;
  aoMudar: (iso: string) => void;
  /** "Hoje" no fuso de São Paulo, vindo do servidor quando possível (RN-29). */
  hoje: string;
  /** Data futura não é aceita na venda (7.5). */
  permitirFutura?: boolean;
  ajuda?: string;
  erro?: string | undefined;
  tour?: string;
}

function ontemDe(hoje: string): string {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Data com atalhos Hoje e Ontem (5.4). Avisa quando não for hoje (2.3). */
export function CampoData({ rotulo, valor, aoMudar, hoje, permitirFutura = false, ajuda, erro, tour }: CampoDataProps) {
  const ontem = ontemDe(hoje);
  const atalho = (ativo: boolean) =>
    `min-h-12 rounded-canto border-2 px-4 font-semibold ${ativo ? 'border-marca bg-marca-suave text-marca-forte' : 'border-borda-campo bg-superficie text-texto'}`;
  const aviso = valor && valor !== hoje ? 'Atenção: esta data não é hoje.' : undefined;
  return (
    <MolduraCampo rotulo={rotulo} ajuda={aviso ?? ajuda} erro={erro}>
      {({ id, descricao, invalido }) => (
        <div className="flex flex-wrap items-center gap-2" data-tour={tour}>
          <button type="button" className={atalho(valor === hoje)} aria-pressed={valor === hoje} onClick={() => { aoMudar(hoje); }}>Hoje</button>
          <button type="button" className={atalho(valor === ontem)} aria-pressed={valor === ontem} onClick={() => { aoMudar(ontem); }}>Ontem</button>
          <input
            id={id}
            type="date"
            aria-describedby={descricao}
            aria-invalid={invalido}
            className={`${classeEntrada} w-auto`}
            value={valor}
            max={permitirFutura ? undefined : hoje}
            onChange={(e) => { aoMudar(e.target.value); }}
          />
        </div>
      )}
    </MolduraCampo>
  );
}
