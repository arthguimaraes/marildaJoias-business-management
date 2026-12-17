import type { InputHTMLAttributes, Ref } from 'react';
import { MolduraCampo, classeEntrada } from './Campo';

export interface CampoTextoProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  rotulo: string;
  ref?: Ref<HTMLInputElement>;
  ajuda?: string | undefined;
  erro?: string | undefined;
  opcional?: boolean;
  tour?: string;
}

export function CampoTexto({ rotulo, ajuda, erro, opcional, tour, className = '', ...resto }: CampoTextoProps) {
  return (
    <MolduraCampo rotulo={rotulo} ajuda={ajuda} erro={erro} opcional={opcional}>
      {({ id, descricao, invalido }) => (
        <input id={id} data-tour={tour} aria-describedby={descricao} aria-invalid={invalido} className={`${classeEntrada} ${className}`} {...resto} />
      )}
    </MolduraCampo>
  );
}
