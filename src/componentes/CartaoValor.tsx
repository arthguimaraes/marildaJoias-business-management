import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { formatarDinheiro } from '../dominio/dinheiro';

export interface CartaoValorProps {
  titulo: string;
  /** Centavos. */
  valor: number;
  /** Frase de apoio sempre visível (RN-19). */
  explicacao?: ReactNode;
  legenda?: ReactNode;
  para?: string;
  /** "Esconder valores" troca números por ••• (7.2). */
  esconder?: boolean;
  tour?: string;
}

export function CartaoValor({ titulo, valor, explicacao, legenda, para, esconder, tour }: CartaoValorProps) {
  const corpo = (
    <>
      <span className="text-apoio font-semibold uppercase tracking-[0.12em]">{titulo}</span>
      <span className="fonte-marca numeros text-valor font-semibold" aria-label={esconder ? `${titulo}: valor escondido` : undefined}>
        {esconder ? '•••' : formatarDinheiro(valor)}
      </span>
      {legenda && <span className="text-texto-2">{legenda}</span>}
      {explicacao && <span className="text-apoio text-texto-2">{explicacao}</span>}
    </>
  );
  const classe = 'flex flex-col gap-1 rounded-card sombra-card border border-linha bg-superficie p-5 text-texto no-underline';
  return para ? (
    <Link to={para} data-tour={tour} className={`${classe} hover:border-marca`}>{corpo}</Link>
  ) : (
    <div data-tour={tour} className={classe}>{corpo}</div>
  );
}
