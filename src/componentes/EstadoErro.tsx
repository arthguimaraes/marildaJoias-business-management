import { Botao } from './Botao';

/** Diz o que houve e o que fazer, sem culpar (5.2). Nunca mostra código técnico. */
export function EstadoErro({ mensagem, aoTentarDeNovo }: { mensagem: string; aoTentarDeNovo?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-canto border-2 border-perigo bg-perigo-fundo p-5 text-perigo">
      <p className="m-0 font-semibold">{mensagem}</p>
      {aoTentarDeNovo && <Botao variante="secundario" onClick={aoTentarDeNovo}>Tentar de novo</Botao>}
    </div>
  );
}
