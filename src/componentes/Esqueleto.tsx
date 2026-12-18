import { useEffect, useState } from 'react';

/**
 * Até 300 ms nada aparece; depois, blocos com o formato do conteúdo; acima de 5 s, a frase
 * "Está demorando mais que o normal" (18.4).
 */
export function Esqueleto({ linhas = 3, altura = 'h-14' }: { linhas?: number; altura?: string }) {
  const [fase, setFase] = useState<'nada' | 'blocos' | 'demorando'>('nada');
  useEffect(() => {
    const a = setTimeout(() => { setFase('blocos'); }, 300);
    const b = setTimeout(() => { setFase('demorando'); }, 5000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  if (fase === 'nada') return <div aria-busy="true" />;
  return (
    <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-2">
      {Array.from({ length: linhas }, (_, i) => <div key={i} className={`${altura} rounded-canto bg-marca-suave pulso`} />)}
      {fase === 'demorando' && <p role="status" className="text-texto-2">Está demorando mais que o normal.</p>}
    </div>
  );
}
