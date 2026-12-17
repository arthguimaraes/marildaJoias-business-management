import { useEffect, useEffectEvent, useId, useState, type ReactNode } from 'react';
import { classeEntrada } from './Campo';

export interface BuscaComListaProps<T> {
  rotulo: string;
  dica?: string;
  /** Busca no servidor. Recebe o sinal para cancelar a anterior (18.4). */
  buscar: (texto: string, sinal: AbortSignal) => Promise<T[]>;
  chave: (item: T) => string;
  desenhar: (item: T) => ReactNode;
  aoEscolher: (item: T) => void;
  focoAutomatico?: boolean;
  semResultado?: ReactNode;
  tour?: string;
  /** Espera após a última tecla (18.4: 200 ms) e mínimo de letras (2). */
  espera?: number;
  minimo?: number;
}

type Estado<T> = { fase: 'parado' } | { fase: 'buscando'; anteriores: T[] } | { fase: 'pronto'; itens: T[] } | { fase: 'erro' };

/**
 * Campo de busca com lista de resultados. Espera 200 ms, a partir de 2 letras, cancela a busca
 * anterior e mantém o resultado antigo visível enquanto busca (18.4).
 */
export function BuscaComLista<T>({ rotulo, dica, buscar, chave, desenhar, aoEscolher, focoAutomatico, semResultado, tour, espera = 200, minimo = 2 }: BuscaComListaProps<T>) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<Estado<T>>({ fase: 'parado' });
  const executarBusca = useEffectEvent((t: string, sinal: AbortSignal) => buscar(t, sinal));
  const curto = texto.trim().length < minimo;

  useEffect(() => {
    const t = texto.trim();
    if (t.length < minimo) return;
    const controle = new AbortController();
    const relogio = setTimeout(() => {
      setEstado((e) => ({ fase: 'buscando', anteriores: e.fase === 'pronto' ? e.itens : e.fase === 'buscando' ? e.anteriores : [] }));
      executarBusca(t, controle.signal).then(
        (itens) => { if (!controle.signal.aborted) setEstado({ fase: 'pronto', itens }); },
        (erro: unknown) => { if (!controle.signal.aborted) { console.error(erro); setEstado({ fase: 'erro' }); } },
      );
    }, espera);
    return () => { clearTimeout(relogio); controle.abort(); };
  }, [texto, espera, minimo]);

  // Abaixo do mínimo de letras, a lista some (sem guardar estado à parte).
  const visivel: Estado<T> = curto ? { fase: 'parado' } : estado;
  const itens = visivel.fase === 'pronto' ? visivel.itens : visivel.fase === 'buscando' ? visivel.anteriores : [];
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold">{rotulo}</label>
      <input
        id={id}
        type="search"
        data-tour={tour}
        autoComplete="off"
        autoFocus={focoAutomatico}
        placeholder={dica}
        className={classeEntrada}
        value={texto}
        aria-controls={itens.length > 0 ? `${id}-lista` : undefined}
        onChange={(e) => { setTexto(e.target.value); if (e.target.value.trim().length < minimo) setEstado({ fase: 'parado' }); }}
      />
      <p className="sr-only" aria-live="polite">
        {visivel.fase === 'pronto' ? `${visivel.itens.length} encontrados` : visivel.fase === 'erro' ? 'Não consegui buscar agora' : ''}
      </p>
      {visivel.fase === 'erro' && <p className="font-semibold text-perigo">Não consegui buscar agora. Confira a internet e tente de novo.</p>}
      {visivel.fase === 'pronto' && itens.length === 0 && (semResultado ?? <p className="text-texto-2">Nada encontrado com “{texto.trim()}”.</p>)}
      {itens.length > 0 && (
        <ul id={`${id}-lista`} className={`m-0 flex list-none flex-col gap-1 p-0 ${visivel.fase === 'buscando' ? 'opacity-70' : ''}`}>
          {itens.map((item) => (
            <li key={chave(item)}>
              <button type="button" className="min-h-13 w-full rounded-canto border border-linha bg-superficie px-4 py-2 text-left hover:border-marca" onClick={() => { aoEscolher(item); }}>
                {desenhar(item)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
