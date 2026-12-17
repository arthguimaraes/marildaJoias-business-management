import { useMemo, useState } from 'react';
import { intervaloDoPeriodo, PERIODOS, dataCurta, type Periodo } from '../dominio/periodo';
import { CampoData } from './CampoData';
import { Escolha } from './Escolha';

/** Este mês · Mês passado · Escolher (7.8, 7.9). */
export function usePeriodo(hoje: string) {
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [de, setDe] = useState(intervaloDoPeriodo('mes', hoje).de);
  const [ate, setAte] = useState(hoje);
  const intervalo = useMemo(
    () => (periodo === 'escolher' ? { de, ate } : intervaloDoPeriodo(periodo, hoje)),
    [periodo, de, ate, hoje],
  );
  const invalido = intervalo.de > intervalo.ate;
  return { periodo, setPeriodo, de, setDe, ate, setAte, intervalo, invalido };
}

export function SeletorPeriodo({ estado, hoje, tour }: { estado: ReturnType<typeof usePeriodo>; hoje: string; tour: string }) {
  const { periodo, setPeriodo, de, setDe, ate, setAte, intervalo, invalido } = estado;
  return (
    <div className="flex flex-col gap-3">
      <Escolha rotulo="Período" opcoes={PERIODOS.map((p) => ({ ...p, tour: `${tour}-${p.valor}` }))} valor={periodo} aoMudar={setPeriodo} tour={tour} />
      {periodo === 'escolher' && (
        <div className="flex flex-wrap gap-3">
          <CampoData rotulo="De" valor={de} aoMudar={setDe} hoje={hoje} tour={`${tour}-de`} />
          <CampoData rotulo="Até" valor={ate} aoMudar={setAte} hoje={hoje} tour={`${tour}-ate`}
            erro={invalido ? 'A data final vem antes da inicial. Troque uma das duas.' : undefined} />
        </div>
      )}
      {!invalido && <p className="m-0 text-texto-2">De {dataCurta(intervalo.de)} a {dataCurta(intervalo.ate)}.</p>}
    </div>
  );
}
