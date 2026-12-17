import { useState } from 'react';
import { Botao } from '../../componentes/Botao';
import { useSessao } from '../../servicos/sessao';

/** Conta de login sem perfil ativo: não vê nada (CA-01) e recebe uma explicação. */
export function SemPerfil() {
  const { sair } = useSessao();
  const [ocupado, setOcupado] = useState(false);
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="flex w-full max-w-md flex-col gap-5 rounded-canto border border-linha bg-superficie p-6">
        <h1 className="m-0 text-[1.3333rem] font-[650]">Seu acesso ainda não está liberado</h1>
        <p className="m-0">Esta conta entrou, mas ainda não tem permissão para usar o sistema. Fale com o suporte.</p>
        <Botao variante="principal" ocupado={ocupado} textoOcupado="Saindo…" onClick={() => { setOcupado(true); void sair().catch(() => { setOcupado(false); }); }}>Sair</Botao>
      </div>
    </main>
  );
}
