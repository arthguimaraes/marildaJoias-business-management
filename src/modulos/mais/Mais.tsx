import { Link } from 'react-router';
import { MAIS } from '../../app/Moldura';
import { Icone } from '../../componentes/Icone';
import { Pagina } from '../../componentes/Pagina';

/** Página "Mais" do celular (6.3): botões grandes para o resto do sistema. */
export function Mais() {
  return (
    <Pagina titulo="Mais">
      <nav aria-label="Mais opções" className="grid max-w-2xl grid-cols-2 gap-3">
        {MAIS.map((i) => (
          <Link key={i.para} to={i.para} data-tour={i.tour}
            className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-canto border border-linha bg-superficie p-4 font-semibold text-texto no-underline hover:bg-marca-suave">
            <Icone nome={i.icone} />{i.rotulo}
          </Link>
        ))}
      </nav>
    </Pagina>
  );
}
