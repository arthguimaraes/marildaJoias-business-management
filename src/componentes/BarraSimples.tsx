/** Barra horizontal em HTML e CSS, com o valor escrito (12.3, 7.9). */
export function BarraSimples({ rotulo, valor, maximo, textoValor }: { rotulo: string; valor: number; maximo: number; textoValor: string }) {
  const largura = maximo > 0 ? Math.max(0, Math.min(100, (valor / maximo) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-4">
        <span>{rotulo}</span>
        <span className="numeros font-semibold">{textoValor}</span>
      </div>
      <div className="h-3 rounded-canto bg-marca-suave" aria-hidden="true">
        <div className="h-3 rounded-canto bg-marca" style={{ width: `${largura}%` }} />
      </div>
    </div>
  );
}
