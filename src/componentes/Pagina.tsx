import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { marcarFimNavegacao } from '../servicos/medicoes';

export interface PaginaProps {
  titulo: string;
  /** Toda tela interna tem "Voltar" com texto (5.1). */
  voltar?: boolean;
  acoes?: ReactNode;
  /** Um único botão principal, no rodapé: à direita no computador, largura total no celular. */
  rodape?: ReactNode;
  children: ReactNode;
}

export function Pagina({ titulo, voltar, acoes, rodape, children }: PaginaProps) {
  const navegar = useNavigate();
  useEffect(() => { document.title = titulo; marcarFimNavegacao(); }, [titulo]);
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pb-8 pt-4 sm:px-8">
      {voltar && (
        <button type="button" className="sem-impressao min-h-12 self-start rounded-canto px-2 font-semibold text-marca underline underline-offset-4" onClick={() => { void navegar(-1); }}>
          ← Voltar
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="m-0 text-[1.3333rem] font-[650] sm:text-titulo">{titulo}</h1>
        {acoes}
      </div>
      {children}
      {rodape && <div className="sticky bottom-0 -mx-4 flex justify-end border-t border-linha bg-fundo px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:px-0 [&>*]:w-full sm:[&>*]:w-auto">{rodape}</div>}
    </div>
  );
}
