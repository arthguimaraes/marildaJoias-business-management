import { ambiente } from '../servicos/ambiente';

type Props = { tamanho?: 'grande' | 'pequeno'; centralizada?: boolean };

/** Logotipo e nome da loja (5.3). O desenho é o mesmo do ícone do app, embutido para não depender de rede. */
export function Marca({ tamanho = 'pequeno', centralizada = false }: Props) {
  const grande = tamanho === 'grande';
  return (
    <div className={`flex flex-col gap-2 ${centralizada ? 'items-center text-center' : 'items-start'}`}>
      <div className={`flex items-center gap-3 ${centralizada ? 'flex-col' : ''}`}>
        <svg viewBox="0 0 512 512" aria-hidden="true" className={grande ? 'h-16 w-16' : 'h-9 w-9'}>
          <rect width="512" height="512" rx="96" fill="#5B2C74" />
          <g fill="none" stroke="#FFFFFF" strokeWidth="22" strokeLinejoin="round" strokeLinecap="round">
            <path d="M150 200 L196 140 H316 L362 200 L256 372 Z" />
            <path d="M150 200 H362 M196 140 L226 200 L256 372 L286 200 L316 140" />
          </g>
          <path d="M176 420 H336" stroke="#A9843A" strokeWidth="12" strokeLinecap="round" />
        </svg>
        <p className={`fonte-marca m-0 uppercase text-marca-forte ${grande ? 'text-[1.75rem] tracking-[0.18em]' : 'text-[1.125rem] tracking-[0.12em]'}`}>
          {ambiente.nomeLoja}
        </p>
      </div>
      <div className="h-0.5 w-16 bg-ouro" aria-hidden="true" />
    </div>
  );
}
