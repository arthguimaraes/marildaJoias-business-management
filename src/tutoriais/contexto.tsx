import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CHAVE_PROGRESSO, listarProgresso, salvarProgresso } from './progresso';
import { tutorialPorId } from './roteiros';
import type { ProgressoTutorial, StatusTutorial } from './tipos';

const Motor = lazy(() => import('./Motor').then((m) => ({ default: m.Motor })));

interface Ativo { id: string; passo: number }
interface ContextoTutorial {
  progresso: ProgressoTutorial[];
  ativo: string | null;
  /** Começa do primeiro passo ou, com `continuar`, de onde parou. */
  iniciar: (id: string, continuar?: boolean) => void;
}

const Contexto = createContext<ContextoTutorial | null>(null);

export function useTutoriais(): ContextoTutorial {
  const c = useContext(Contexto);
  if (!c) throw new Error('useTutoriais fora do TutorialProvider');
  return c;
}

export function TutorialProvider({ children }: { children: ReactNode }) {
  const local = useLocation();
  const qc = useQueryClient();
  const consulta = useQuery({ queryKey: CHAVE_PROGRESSO, queryFn: ({ signal }) => listarProgresso(signal) });
  const progresso = useMemo(() => consulta.data ?? [], [consulta.data]);
  const [ativo, setAtivo] = useState<Ativo | null>(null);
  const autoIniciado = useRef(false);

  const iniciar = useCallback((id: string, continuar = false) => {
    const t = tutorialPorId(id);
    if (!t) return;
    const p = progresso.find((x) => x.tutorial === id);
    const passo = continuar && p && p.versao === t.versao && p.status === 'em_andamento' ? Math.min(p.passo, t.passos.length - 1) : 0;
    setAtivo({ id, passo });
  }, [progresso]);

  // T-00 abre sozinho no primeiro acesso, na tela inicial (15.4).
  useEffect(() => {
    if (autoIniciado.current || !consulta.isSuccess || ativo) return;
    if (local.pathname !== '/') return;
    autoIniciado.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- abre o T-00 uma única vez, depois de ler o progresso
    if (!progresso.some((x) => x.tutorial === 'T-00')) setAtivo({ id: 'T-00', passo: 0 });
  }, [consulta.isSuccess, progresso, local.pathname, ativo]);

  const gravar = useCallback(async (id: string, passo: number, status: StatusTutorial) => {
    const t = tutorialPorId(id);
    if (!t) return;
    try {
      await salvarProgresso(id, t.versao, passo, status);
    } catch (erro) {
      // O tutorial não pode travar a tela: o progresso fica só nesta visita.
      console.warn('Não consegui guardar o progresso do tutorial', erro);
    }
    await qc.invalidateQueries({ queryKey: CHAVE_PROGRESSO });
  }, [qc]);

  const tutorial = ativo ? tutorialPorId(ativo.id) : undefined;
  const valor = useMemo(() => ({ progresso, ativo: ativo?.id ?? null, iniciar }), [progresso, ativo, iniciar]);

  return (
    <Contexto.Provider value={valor}>
      {children}
      {tutorial && ativo && (
        <Suspense fallback={null}>
          <Motor
            key={`${ativo.id}-${ativo.passo}-inicio`}
            tutorial={tutorial}
            passoInicial={ativo.passo}
            aoMudarPasso={(passo) => void gravar(tutorial.id, passo, 'em_andamento')}
            aoFechar={(status, passo, proximo) => {
              void gravar(tutorial.id, passo, status);
              setAtivo(proximo ? { id: proximo, passo: 0 } : null);
            }}
          />
        </Suspense>
      )}
    </Contexto.Provider>
  );
}
