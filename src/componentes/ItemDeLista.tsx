import type { ReactNode } from 'react';
import { Link } from 'react-router';

export interface ItemDeListaProps {
  titulo: ReactNode;
  detalhe?: ReactNode;
  lateral?: ReactNode;
  imagem?: ReactNode;
  /** Endereço do detalhe. Sem ele, a linha não é clicável. */
  para?: string;
  /** Alterna o fundo da linha (linhas alternadas da lista). */
  alternado?: boolean;
  tour?: string;
}

/** Linha de lista: cartão no celular, linha no computador (17.1). */
export function ItemDeLista({ titulo, detalhe, lateral, imagem, para, alternado, tour }: ItemDeListaProps) {
  const conteudo = (
    <>
      {imagem && <span className="shrink-0">{imagem}</span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{titulo}</span>
        {detalhe && <span className="text-apoio text-texto-2">{detalhe}</span>}
      </span>
      {lateral && <span className="shrink-0 text-right numeros">{lateral}</span>}
    </>
  );
  const fundo = alternado ? 'bg-linha-alternada' : 'bg-superficie';
  const classe = `flex min-h-14 items-center gap-4 rounded-card sombra-card border border-linha ${fundo} px-4 py-3 [content-visibility:auto] hover:bg-marca-suave`;
  return (
    <li className="list-none" data-tour={tour}>
      {para ? <Link to={para} className={`${classe} text-texto no-underline hover:border-marca`}>{conteudo}</Link> : <div className={classe}>{conteudo}</div>}
    </li>
  );
}
