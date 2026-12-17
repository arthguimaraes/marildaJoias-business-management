import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { Esqueleto } from '../componentes/Esqueleto';
import { EstadoErro } from '../componentes/EstadoErro';
import { mensagemDeErro } from '../servicos/mensagens-erro';
import { useSessao } from '../servicos/sessao';
import { Moldura } from './Moldura';

// Divisão por rota (18.4).
const Entrar = lazy(() => import('../modulos/acesso/Entrar').then((m) => ({ default: m.Entrar })));
const EsqueciSenha = lazy(() => import('../modulos/acesso/EsqueciSenha').then((m) => ({ default: m.EsqueciSenha })));
const SemPerfil = lazy(() => import('../modulos/acesso/SemPerfil').then((m) => ({ default: m.SemPerfil })));
const Inicio = lazy(() => import('../modulos/inicio/Inicio').then((m) => ({ default: m.Inicio })));
const Ajustes = lazy(() => import('../modulos/ajustes/Ajustes').then((m) => ({ default: m.Ajustes })));
const Diagnostico = lazy(() => import('../modulos/diagnostico/Diagnostico').then((m) => ({ default: m.Diagnostico })));

function Carregando() {
  return <div className="p-6"><Esqueleto /></div>;
}

function SoSuporte({ children }: { children: ReactNode }) {
  const { estado } = useSessao();
  if (estado.fase !== 'dentro' || estado.perfil.papel !== 'suporte') return <Navigate to="/ajustes" replace />;
  return children;
}

export function Rotas() {
  const { estado, recarregar } = useSessao();

  if (estado.fase === 'carregando') return <Carregando />;
  if (estado.fase === 'erro') {
    return <div className="mx-auto max-w-md p-6"><EstadoErro mensagem={mensagemDeErro(estado.codigo, 'ler')} aoTentarDeNovo={recarregar} /></div>;
  }

  return (
    <Suspense fallback={<Carregando />}>
      {estado.fase === 'fora' ? (
        <Routes>
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/esqueci-a-senha" element={<EsqueciSenha />} />
          <Route path="*" element={<Navigate to="/entrar" replace />} />
        </Routes>
      ) : estado.fase === 'sem_perfil' ? (
        <SemPerfil />
      ) : (
        <Routes>
          <Route element={<Moldura />}>
            <Route index element={<Inicio />} />
            <Route path="ajustes" element={<Ajustes />} />
            <Route path="ajustes/diagnostico" element={<SoSuporte><Diagnostico /></SoSuporte>} />
          </Route>
          <Route path="/entrar" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </Suspense>
  );
}
