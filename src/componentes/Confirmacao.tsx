import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Botao } from './Botao';

export interface ConfirmacaoProps {
  aberta: boolean;
  titulo: string;
  children?: ReactNode;
  /** Repetem a ação: "Cancelar esta venda" / "Não, manter a venda". Nunca Sim/Não (5.2). */
  textoConfirmar: string;
  textoVoltar: string;
  aoConfirmar: () => void;
  aoVoltar: () => void;
  perigo?: boolean;
  ocupado?: boolean;
  /** Prefixo do data-tour dos botões. */
  tour?: string;
}

/** Diálogo nativo <dialog>: foco preso, Esc volta. Em tela cheia no celular (17.2). */
export function Confirmacao({ aberta, titulo, children, textoConfirmar, textoVoltar, aoConfirmar, aoVoltar, perigo, ocupado, tour = 'confirmacao' }: ConfirmacaoProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) d.close();
  }, [aberta]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => { e.preventDefault(); if (!ocupado) aoVoltar(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-superficie p-6 text-texto shadow-xl sm:m-auto sm:h-auto sm:max-w-xl sm:rounded-canto"
    >
      <div className="flex h-full flex-col gap-4">
        <h2 id={idTitulo} className="m-0 text-bloco font-semibold">{titulo}</h2>
        <div className="flex-1">{children}</div>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Botao variante="secundario" tour={`${tour}-voltar`} onClick={aoVoltar} disabled={ocupado}>{textoVoltar}</Botao>
          <Botao variante={perigo ? 'perigo' : 'principal'} tour={`${tour}-confirmar`} onClick={aoConfirmar} ocupado={ocupado ?? false}>{textoConfirmar}</Botao>
        </div>
      </div>
    </dialog>
  );
}
