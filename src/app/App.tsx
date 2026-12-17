import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { BrowserRouter } from 'react-router';
import { ProvedorSessao } from '../servicos/sessao';
import { marcarInicioNavegacao } from '../servicos/medicoes';
import { Rotas } from './Rotas';

// Cache em memória, sem consulta periódica (18.4).
const cliente = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: (q) => Date.now() - q.state.dataUpdatedAt > 60_000, retry: 1 },
    mutations: { retry: 0 },
  },
});

/** Início da navegação: toque em link interno ou botão Voltar. O fim é marcado quando a tela desenha. */
function MedirNavegacao() {
  useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest('a');
      if (a && a.origin === location.origin) marcarInicioNavegacao(a.pathname);
    };
    const aoVoltar = () => { marcarInicioNavegacao(location.pathname); };
    document.addEventListener('click', aoClicar, true);
    window.addEventListener('popstate', aoVoltar);
    return () => { document.removeEventListener('click', aoClicar, true); window.removeEventListener('popstate', aoVoltar); };
  }, []);
  return null;
}

export function App() {
  return (
    <QueryClientProvider client={cliente}>
      <BrowserRouter>
        <MedirNavegacao />
        <ProvedorSessao>
          <Rotas />
        </ProvedorSessao>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
