import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { marcarFimNavegacao } from '../servicos/medicoes';
import { Confirmacao } from './Confirmacao';
import { marcarFormularioAlterado } from '../servicos/formulario-alterado';

export interface PaginaProps {
  titulo: string;
  /** Toda tela interna tem "Voltar" com texto (5.1). */
  voltar?: boolean;
  /** Quando o "Voltar" é uma etapa anterior dentro da mesma tela, em vez do histórico. */
  aoVoltar?: (() => void) | undefined;
  acoes?: ReactNode;
  /** Um único botão principal, no rodapé: à direita no computador, largura total no celular. */
  rodape?: ReactNode;
  /** Formulário alterado: sair pela tela pergunta "Sair sem salvar?" (5.1). */
  alterado?: boolean;
  children: ReactNode;
}

type Saida = { tipo: 'voltar' } | { tipo: 'link'; para: string };

export function Pagina({ titulo, voltar, aoVoltar, acoes, rodape, alterado = false, children }: PaginaProps) {
  const navegar = useNavigate();
  const [saida, setSaida] = useState<Saida | null>(null);
  useEffect(() => { document.title = titulo; marcarFimNavegacao(); }, [titulo]);

  useEffect(() => (alterado ? marcarFormularioAlterado() : undefined), [alterado]);

  // Com o formulário alterado, links internos (menu, atalhos) e fechar a janela perguntam antes.
  useEffect(() => {
    if (!alterado) return;
    const aoClicar = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest('a');
      if (!a || a.origin !== location.origin || a.target === '_blank' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      setSaida({ tipo: 'link', para: a.pathname + a.search });
    };
    const aoFechar = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    document.addEventListener('click', aoClicar, true);
    window.addEventListener('beforeunload', aoFechar);
    return () => { document.removeEventListener('click', aoClicar, true); window.removeEventListener('beforeunload', aoFechar); };
  }, [alterado]);

  function sair(s: Saida) {
    setSaida(null);
    if (s.tipo === 'voltar') {
      if (aoVoltar) aoVoltar();
      else void navegar(-1);
    } else void navegar(s.para);
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pb-8 pt-4 sm:px-8">
      {voltar && (
        <button type="button" data-tour="pagina-voltar" className="sem-impressao min-h-12 self-start rounded-canto px-2 font-semibold text-marca underline underline-offset-4"
          onClick={() => { if (alterado) setSaida({ tipo: 'voltar' }); else if (aoVoltar) aoVoltar(); else void navegar(-1); }}>
          ← Voltar
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="fonte-marca m-0 text-bloco font-semibold sm:text-titulo">{titulo}</h1>
        <div className="h-0.5 w-12 bg-ouro" aria-hidden="true" />
        {acoes}
      </div>
      {children}
      {rodape && <div className="sticky bottom-0 -mx-4 flex justify-end border-t border-linha bg-fundo px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:px-0 [&>*]:w-full sm:[&>*]:w-auto">{rodape}</div>}
      <Confirmacao
        aberta={saida !== null}
        titulo="Sair sem salvar?"
        textoConfirmar="Sair sem salvar"
        textoVoltar="Continuar preenchendo"
        perigo
        aoConfirmar={() => { if (saida) sair(saida); }}
        aoVoltar={() => { setSaida(null); }}
      >
        <p className="m-0">O que você preencheu nesta tela vai se perder.</p>
      </Confirmacao>
    </div>
  );
}
