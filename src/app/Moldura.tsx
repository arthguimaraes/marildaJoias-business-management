import { NavLink, Outlet, useLocation } from 'react-router';
import { Icone, type NomeIcone } from '../componentes/Icone';
import { usePerfil } from '../servicos/sessao';
import { useSemInternet } from '../servicos/conexao';
import { ambiente } from '../servicos/ambiente';
import { useEffect, useState } from 'react';
import { Botao } from '../componentes/Botao';
import { aoHaverVersaoNova, atualizarAgora, versaoEsperando } from '../servicos/aplicativo';
import { aoMudarFormulario, haFormularioAlterado } from '../servicos/formulario-alterado';
import { TutorialProvider } from '../tutoriais/contexto';

/** Aviso de versão nova (23.6): só aparece quando nenhum formulário tem algo por salvar. */
export function useVersaoNova(): boolean {
  const calcular = () => versaoEsperando() && !haFormularioAlterado();
  const [mostrar, setMostrar] = useState(calcular);
  useEffect(() => {
    const atualizar = () => { setMostrar(calcular()); };
    const a = aoHaverVersaoNova(atualizar);
    const b = aoMudarFormulario(atualizar);
    return () => { a(); b(); };
  }, []);
  return mostrar;
}

export interface ItemMenu { para: string; rotulo: string; icone: NomeIcone; tour: string; fim?: boolean }

/**
 * Só aparece o que já funciona (24.2, item 12). Fase 1: Clientes e Produtos. As próximas fases
 * acrescentam Vendas, A receber, Financeiro, Relatórios, Nova venda e Ajuda, na ordem de 6.2.
 * No celular, a barra inferior passa a ser a de 6.3 (com "Mais") quando houver mais de cinco itens.
 */
const PRINCIPAIS: ItemMenu[] = [
  { para: '/', rotulo: 'Início', icone: 'inicio', tour: 'menu-inicio', fim: true },
  { para: '/vendas', rotulo: 'Vendas', icone: 'vendas', tour: 'menu-vendas' },
  { para: '/a-receber', rotulo: 'A receber', icone: 'receber', tour: 'menu-receber' },
  { para: '/financeiro', rotulo: 'Financeiro', icone: 'financeiro', tour: 'menu-financeiro' },
  { para: '/clientes', rotulo: 'Clientes', icone: 'clientes', tour: 'menu-clientes' },
  { para: '/produtos', rotulo: 'Produtos', icone: 'produtos', tour: 'menu-produtos' },
];
/** Barra inferior do celular (6.3): cinco itens, "Nova venda" no centro. */
const INFERIOR: ItemMenu[] = [
  { para: '/', rotulo: 'Início', icone: 'inicio', tour: 'menu-inicio', fim: true },
  { para: '/vendas', rotulo: 'Vendas', icone: 'vendas', tour: 'menu-vendas' },
  { para: '/vendas/nova', rotulo: 'Nova venda', icone: 'nova', tour: 'menu-nova-venda', fim: true },
  { para: '/a-receber', rotulo: 'A receber', icone: 'receber', tour: 'menu-receber' },
  { para: '/mais', rotulo: 'Mais', icone: 'mais', tour: 'menu-mais' },
];
export const MAIS: ItemMenu[] = [
  { para: '/clientes', rotulo: 'Clientes', icone: 'clientes', tour: 'mais-clientes' },
  { para: '/produtos', rotulo: 'Produtos', icone: 'produtos', tour: 'mais-produtos' },
  { para: '/relatorios', rotulo: 'Relatórios', icone: 'relatorios', tour: 'mais-relatorios' },
  { para: '/ajuda', rotulo: 'Ajuda', icone: 'ajuda', tour: 'mais-ajuda' },
  { para: '/ajustes', rotulo: 'Ajustes', icone: 'ajustes', tour: 'mais-ajustes' },
];
const RODAPE: ItemMenu[] = [{ para: '/ajustes', rotulo: 'Ajustes', icone: 'ajustes', tour: 'menu-ajustes' }];

function classeLateral({ isActive }: { isActive: boolean }) {
  return `flex min-h-13 items-center gap-3 rounded-canto px-4 font-semibold no-underline ${isActive ? 'bg-marca-suave text-marca-forte' : 'text-texto hover:bg-marca-suave'}`;
}
function classeInferior({ isActive }: { isActive: boolean }) {
  return `flex min-h-16 min-w-16 flex-1 flex-col items-center justify-center gap-1 text-apoio font-semibold no-underline ${isActive ? 'text-marca-forte bg-marca-suave' : 'text-texto'}`;
}

function saudacao(): string {
  const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
  return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
}

export function Moldura() {
  const perfil = usePerfil();
  const semInternet = useSemInternet();
  const versaoNova = useVersaoNova();
  const local = useLocation();

  return (
    <TutorialProvider>
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-canto focus:bg-superficie focus:p-3">Ir para o conteúdo</a>

      {/* Computador e tablet deitado: barra lateral fixa (6.2). */}
      <aside className="sem-impressao sticky top-0 hidden h-dvh flex-col border-r border-linha bg-superficie p-4 lg:flex" aria-label="Menu">
        <div className="mb-6 px-2">
          <p className="m-0 text-bloco font-semibold">{ambiente.nomeLoja}</p>
          <div className="mt-2 h-0.5 w-16 bg-ouro" aria-hidden="true" />
        </div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {PRINCIPAIS.map((i) => (
            <NavLink key={i.para} to={i.para} end={i.fim ?? false} data-tour={i.tour} className={classeLateral}><Icone nome={i.icone} />{i.rotulo}</NavLink>
          ))}
        </nav>
        <nav aria-label="Configurações" className="flex flex-col gap-1">
          {RODAPE.map((i) => (
            <NavLink key={i.para} to={i.para} data-tour={i.tour} className={classeLateral}><Icone nome={i.icone} />{i.rotulo}</NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="sem-impressao flex min-h-16 items-center justify-between gap-4 border-b border-linha bg-superficie px-4 sm:px-8">
          <p className="m-0 font-semibold">
            <span className="lg:hidden">{ambiente.nomeLoja} · </span>
            {saudacao()}, {perfil.nome}!
          </p>
          <NavLink to="/ajuda" state={{ de: local.pathname === '/ajuda' ? undefined : local.pathname }} data-tour="botao-ajuda" className="flex min-h-12 items-center gap-2 rounded-canto px-3 font-semibold text-marca-forte no-underline hover:bg-marca-suave">
            <Icone nome="ajuda" />Ajuda
          </NavLink>
        </header>

        {semInternet && (
          <div role="status" className="sticky top-0 z-10 bg-aviso-fundo px-4 py-3 font-semibold text-aviso sm:px-8">
            Sem internet. Você pode continuar preenchendo. Para salvar, espere a conexão voltar.
          </div>
        )}

        {versaoNova && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 bg-info-fundo px-4 py-3 font-semibold text-info sm:px-8">
            Há uma versão nova.
            <Botao tour="atualizar-agora" onClick={atualizarAgora}>Atualizar agora</Botao>
          </div>
        )}

        <main id="conteudo" className="flex-1" tabIndex={-1}>
          <div key={local.pathname} className="tela-entrando">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Celular e tablet em pé: barra inferior fixa (6.3). */}
      <nav aria-label="Principal" className="sem-impressao fixed inset-x-0 bottom-0 z-20 flex border-t border-linha bg-superficie pb-[env(safe-area-inset-bottom)] lg:hidden">
        {INFERIOR.map((i) => (
          <NavLink key={i.para} to={i.para} end={i.fim ?? false} data-tour={i.tour}
            className={i.icone === 'nova' ? 'flex min-h-16 min-w-16 flex-1 flex-col items-center justify-center gap-1 bg-marca text-apoio font-semibold text-white no-underline' : classeInferior}><Icone nome={i.icone} />{i.rotulo}</NavLink>
        ))}
      </nav>
    </div>
    </TutorialProvider>
  );
}
