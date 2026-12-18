import { useState } from 'react';
import { formatarDinheiro, lerDinheiro } from '../dominio/dinheiro';
import { MolduraCampo, classeEntrada } from './Campo';

export interface CampoDinheiroProps {
  rotulo: string;
  /** Valor em centavos, ou null se vazio. */
  valor: number | null;
  aoMudar: (centavos: number | null) => void;
  ajuda?: string;
  erro?: string | undefined;
  opcional?: boolean;
  tour?: string;
  nome?: string;
}

const MOTIVOS = {
  VAZIO: '',
  NEGATIVO: 'O valor não pode ser negativo.',
  FORMATO: 'Escreva o preço só com números. Exemplo: 150 ou 150,90',
  MUITO_GRANDE: 'Esse valor é grande demais. Confira o número.',
} as const;

/**
 * A pessoa digita naturalmente: 150 vira R$ 150,00 ao sair do campo (5.4). Sem máscara que
 * preenche da direita para a esquerda.
 */
export function CampoDinheiro({ rotulo, valor, aoMudar, ajuda, erro, opcional, tour, nome }: CampoDinheiroProps) {
  const [texto, setTexto] = useState(valor === null ? '' : formatarDinheiro(valor));
  const [erroLocal, setErroLocal] = useState<string | undefined>();
  const [confira, setConfira] = useState(false);

  function aoSair() {
    const r = lerDinheiro(texto);
    if (r.ok) {
      setTexto(formatarDinheiro(r.centavos));
      setErroLocal(undefined);
      setConfira(r.confira);
      aoMudar(r.centavos);
    } else {
      setConfira(false);
      setErroLocal(MOTIVOS[r.motivo] || undefined);
      aoMudar(null);
    }
  }

  const ajudaFinal = confira ? `Confira: entendi ${texto}.` : ajuda;
  return (
    <MolduraCampo rotulo={rotulo} ajuda={ajudaFinal} erro={erro ?? erroLocal} opcional={opcional}>
      {({ id, descricao, invalido }) => (
        <input
          id={id}
          name={nome}
          data-tour={tour}
          inputMode="decimal"
          autoComplete="off"
          aria-describedby={descricao}
          aria-invalid={invalido}
          className={`${classeEntrada} numeros`}
          value={texto}
          onChange={(e) => { setTexto(e.target.value); }}
          onBlur={aoSair}
        />
      )}
    </MolduraCampo>
  );
}
