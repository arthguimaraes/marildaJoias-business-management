import { Link } from 'react-router';
import { Pagina } from '../../componentes/Pagina';
import { RELATORIOS } from './definicoes';

/** Spec 7.9: cartões em forma de pergunta. */
export function Relatorios() {
  return (
    <Pagina titulo="Relatórios">
      <ul className="grid gap-4 sm:grid-cols-2" data-tour="relatorios-cartoes">
        {RELATORIOS.map((r) => (
          <li key={r.nome}>
            <Link to={`/relatorios/${r.nome}`} data-tour={`relatorio-${r.nome}`}
              className="flex min-h-12 flex-col gap-1 rounded-canto border border-linha bg-superficie p-5 text-texto no-underline hover:border-marca">
              <span className="text-bloco font-semibold">{r.pergunta}</span>
              <span className="text-apoio text-texto-2">{r.explicacao}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Pagina>
  );
}
