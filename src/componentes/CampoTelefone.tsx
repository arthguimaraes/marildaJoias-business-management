import { useState } from 'react';
import { formatarTelefone, normalizarTelefone } from '../dominio/telefone';
import { MolduraCampo, classeEntrada } from './Campo';

export interface CampoTelefoneProps {
  rotulo: string;
  /** Só dígitos, com 55 na frente, ou null. */
  valor: string | null;
  aoMudar: (valor: string | null) => void;
  ajuda?: string;
  erro?: string | undefined;
  opcional?: boolean;
  tour?: string;
}

const MOTIVOS = {
  VAZIO: '',
  SEM_DDD: 'Falta o DDD. Exemplo: (48) 99999-1234',
  NOTACAO_CIENTIFICA: 'Este número veio estragado da planilha. Escreva o telefone de novo.',
  INVALIDO: 'Confira o número. Exemplo: (48) 99999-1234',
} as const;

export function CampoTelefone({ rotulo, valor, aoMudar, ajuda, erro, opcional, tour }: CampoTelefoneProps) {
  const [texto, setTexto] = useState(valor ? formatarTelefone(valor) : '');
  const [erroLocal, setErroLocal] = useState<string | undefined>();
  function aoSair() {
    const r = normalizarTelefone(texto);
    if (r.ok) {
      setTexto(formatarTelefone(r.valor));
      setErroLocal(undefined);
      aoMudar(r.valor);
    } else {
      setErroLocal(MOTIVOS[r.motivo] || undefined);
      aoMudar(null);
    }
  }
  return (
    <MolduraCampo rotulo={rotulo} ajuda={ajuda} erro={erro ?? erroLocal} opcional={opcional}>
      {({ id, descricao, invalido }) => (
        <input id={id} data-tour={tour} type="tel" inputMode="tel" autoComplete="tel" aria-describedby={descricao} aria-invalid={invalido}
          className={`${classeEntrada} numeros`} value={texto} onChange={(e) => { setTexto(e.target.value); }} onBlur={aoSair} />
      )}
    </MolduraCampo>
  );
}
