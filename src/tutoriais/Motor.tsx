import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Botao } from '../componentes/Botao';
import { Confirmacao } from '../componentes/Confirmacao';
import { tutorialPorId } from './roteiros';
import type { BotaoPasso, Passo, StatusTutorial, Tutorial } from './tipos';

export interface MotorProps {
  tutorial: Tutorial;
  passoInicial: number;
  aoMudarPasso: (passo: number) => void;
  aoFechar: (status: StatusTutorial, passo: number, proximo?: string) => void;
}

interface Caixa { top: number; left: number; width: number; height: number }

const ESPERA_ALVO_MS = 3000;
const FOLGA = 6;
const FUNDO = 'rgba(0,0,0,0.45)';

/** Primeiro elemento visível entre os data-tour do passo (o menu muda entre computador e celular). */
export function acharAlvo(alvo: Passo['alvo']): HTMLElement | null {
  const nomes = Array.isArray(alvo) ? alvo : [alvo];
  for (const nome of nomes) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(nome)}"]`)) {
      abrirDetalhes(el);
      if (el.getClientRects().length > 0) return el;
    }
  }
  return null;
}

function abrirDetalhes(el: HTMLElement) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p instanceof HTMLDetailsElement && !p.open) p.open = true;
  }
}

function caixaDe(el: HTMLElement): Caixa {
  const r = el.getBoundingClientRect();
  return { top: r.top - FOLGA, left: r.left - FOLGA, width: r.width + FOLGA * 2, height: r.height + FOLGA * 2 };
}

function tecladoAberto(): boolean {
  const vv = window.visualViewport;
  return !!vv && vv.height < window.innerHeight * 0.75;
}

function primeiraFrase(texto: string): string {
  const m = /^.*?[.!?](\s|$)/.exec(texto);
  return m ? m[0].trim() : texto;
}

export function Motor({ tutorial, passoInicial, aoMudarPasso, aoFechar }: MotorProps) {
  const navegar = useNavigate();
  const local = useLocation();
  const [indice, setIndice] = useState(passoInicial);
  const [alvoEl, setAlvoEl] = useState<HTMLElement | null>(null);
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const [procurando, setProcurando] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);
  const [preenchido, setPreenchido] = useState(false);
  const [sair, setSair] = useState(false);
  const [teclado, setTeclado] = useState(false);
  const [largura, setLargura] = useState(window.innerWidth);
  const balao = useRef<HTMLDivElement>(null);

  const passo = tutorial.passos[Math.min(indice, tutorial.passos.length - 1)] as (typeof tutorial.passos)[number];
  const total = tutorial.passos.length;
  const ultimo = indice === total - 1;
  const telaInteira = Array.isArray(passo.alvo) && passo.alvo.length === 0;

  const irPara = useCallback((n: number) => {
    if (n >= total) { aoFechar('concluido', total - 1); return; }
    setIndice(Math.max(0, n));
  }, [total, aoFechar]);
  const avancar = useCallback(() => { irPara(indice + 1); }, [irPara, indice]);

  useEffect(() => { aoMudarPasso(indice); }, [indice]); // eslint-disable-line react-hooks/exhaustive-deps -- grava só na troca de passo

  // Vai para a tela do passo e espera o alvo aparecer (até 3 s).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- zera o balão a cada troca de passo
    setAlvoEl(null); setCaixa(null); setAviso(null); setPreenchido(false); setProcurando(true);
    if (passo.rota && local.pathname !== passo.rota) void navegar(passo.rota);
    if (telaInteira) { setProcurando(false); return; }
    const inicio = Date.now();
    let parar = false;
    const procurar = () => {
      if (parar) return;
      const el = acharAlvo(passo.alvo);
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        setAlvoEl(el); setProcurando(false); return;
      }
      if (Date.now() - inicio < ESPERA_ALVO_MS) { setTimeout(procurar, 100); return; }
      setProcurando(false);
      if (passo.seAusente === 'encerrar') {
        setAviso(tutorial.requisito ?? 'Não encontrei isto nesta tela. Você pode voltar pela Ajuda quando quiser.');
      } else {
        irPara(indice + 1);
      }
    };
    procurar();
    return () => { parar = true; };
  }, [indice]); // eslint-disable-line react-hooks/exhaustive-deps -- procura uma vez por passo

  // Acompanha o alvo quando a tela rola ou muda de tamanho.
  useLayoutEffect(() => {
    let quadro = 0;
    const medir = () => {
      setLargura(window.innerWidth);
      setTeclado(tecladoAberto());
      if (alvoEl) {
        if (!alvoEl.isConnected) { const novo = acharAlvo(passo.alvo); if (novo) setAlvoEl(novo); return; }
        setCaixa(caixaDe(alvoEl));
      }
    };
    const agendar = () => { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(medir); };
    medir();
    window.addEventListener('scroll', agendar, true);
    window.addEventListener('resize', agendar);
    window.visualViewport?.addEventListener('resize', agendar);
    const intervalo = setInterval(agendar, 400);
    return () => {
      cancelAnimationFrame(quadro); clearInterval(intervalo);
      window.removeEventListener('scroll', agendar, true);
      window.removeEventListener('resize', agendar);
      window.visualViewport?.removeEventListener('resize', agendar);
    };
  }, [alvoEl, passo.alvo]);

  // "Clicar": tocar no alvo avança. "Preencher": escrever libera o Avançar.
  useEffect(() => {
    if (!alvoEl) return;
    if (passo.tipo === 'clicar') {
      const aoClicar = () => setTimeout(avancar, 50);
      alvoEl.addEventListener('click', aoClicar);
      return () => { alvoEl.removeEventListener('click', aoClicar); };
    }
    if (passo.tipo === 'preencher') {
      const aoEscrever = () => { setPreenchido(true); };
      alvoEl.addEventListener('input', aoEscrever);
      return () => { alvoEl.removeEventListener('input', aoEscrever); };
    }
    return undefined;
  }, [alvoEl, passo.tipo, avancar]);

  // O foco vai para o balão a cada passo; Esc pede para sair.
  useEffect(() => { if (!procurando) balao.current?.focus(); }, [procurando, indice]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !sair) { e.preventDefault(); setSair(true); } };
    window.addEventListener('keydown', tecla);
    return () => { window.removeEventListener('keydown', tecla); };
  }, [sair]);

  function usarBotao(b: BotaoPasso) {
    if (b.acao === 'avancar') avancar();
    else if (b.acao === 'sair') aoFechar('dispensado', indice);
    else if (b.acao === 'concluir') aoFechar('concluido', indice);
    else if (tutorialPorId(b.acao.iniciar)) aoFechar('concluido', indice, b.acao.iniciar);
    else aoFechar('concluido', indice);
  }

  function decidir(deVerdade: boolean) {
    if (deVerdade) alvoEl?.click();
    else passo.aoTreinar?.();
    aoFechar('concluido', indice);
    if (!deVerdade) void navegar(-1);
  }

  const desktop = largura >= 1024;
  const compacto = !desktop && teclado;
  const texto = compacto ? primeiraFrase(aviso ?? passo.texto) : (aviso ?? passo.texto);
  const posicao = posicaoBalao(caixa, desktop, teclado);

  return (
    <div data-tour="tutorial" aria-live="off">
      {/* Quatro faixas escurecem tudo menos o alvo, que continua tocável. */}
      {caixa ? (
        <>
          <div style={faixa({ top: 0, left: 0, right: 0, height: Math.max(0, caixa.top) })} />
          <div style={faixa({ top: caixa.top + caixa.height, left: 0, right: 0, bottom: 0 })} />
          <div style={faixa({ top: caixa.top, left: 0, width: Math.max(0, caixa.left), height: caixa.height })} />
          <div style={faixa({ top: caixa.top, left: caixa.left + caixa.width, right: 0, height: caixa.height })} />
          <div aria-hidden="true" className="pointer-events-none fixed z-[61] rounded-canto outline outline-[3px] outline-offset-0 outline-ouro"
            style={{ top: caixa.top, left: caixa.left, width: caixa.width, height: caixa.height }} />
        </>
      ) : (
        <div style={faixa({ inset: 0 })} />
      )}

      {procurando && !telaInteira && (
        <div role="status" data-tour="tutorial-procurando"
          className="fixed bottom-4 left-1/2 z-[62] flex -translate-x-1/2 items-center gap-3 rounded-canto border border-linha bg-superficie p-3 shadow-lg">
          <p className="m-0">Um momento, abrindo a tela…</p>
          <Botao variante="discreto" tour="tutorial-sair-procurando" onClick={() => { setSair(true); }}>Sair do tutorial</Botao>
        </div>
      )}

      {!procurando && (
        <div ref={balao} role="dialog" aria-modal="false" aria-labelledby="tutorial-titulo" aria-describedby="tutorial-texto" tabIndex={-1}
          data-tour="tutorial-balao"
          className="fixed z-[62] flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-4 shadow-lg outline-none motion-safe:transition-all"
          style={posicao}>
          <div aria-live="polite" className="flex flex-col gap-2">
            <h2 id="tutorial-titulo" className="m-0 text-bloco font-semibold">{aviso ? tutorial.nome : passo.titulo}</h2>
            <p id="tutorial-texto" className="m-0">{texto}</p>
          </div>
          {!aviso && !compacto && (
            <div>
              <p className="m-0 text-apoio">Passo {indice + 1} de {total}</p>
              <div className="mt-1 h-1.5 w-full rounded-full bg-linha" role="progressbar" aria-label="Andamento do tutorial"
                aria-valuemin={1} aria-valuemax={total} aria-valuenow={indice + 1}>
                <div className="h-1.5 rounded-full bg-marca" style={{ width: `${((indice + 1) / total) * 100}%` }} />
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {aviso ? (
              <Botao tour="tutorial-entendi" onClick={() => { aoFechar('em_andamento', indice); }}>Entendi</Botao>
            ) : passo.botoes ? (
              passo.botoes.map((b, i) => (
                <Botao key={b.texto} variante={i === 0 ? 'principal' : 'secundario'} tour={`tutorial-botao-${i}`} onClick={() => { usarBotao(b); }}>{b.texto}</Botao>
              ))
            ) : passo.tipo === 'decidir_salvar' ? (
              <>
                <Botao tour="tutorial-de-verdade" onClick={() => { decidir(true); }}>Era de verdade, pode salvar</Botao>
                <Botao variante="secundario" tour="tutorial-treino" onClick={() => { decidir(false); }}>Era só treino, não salvar</Botao>
              </>
            ) : (
              <>
                {indice > 0 && <Botao variante="secundario" tour="tutorial-voltar" onClick={() => { irPara(indice - 1); }}>Voltar</Botao>}
                <Botao tour="tutorial-avancar" disabled={passo.tipo === 'preencher' && !preenchido && !passo.opcional}
                  onClick={() => { if (passo.tipo === 'clicar' && alvoEl?.isConnected) alvoEl.click(); else avancar(); }}>{ultimo ? 'Concluir' : 'Avançar'}</Botao>
              </>
            )}
            {!aviso && <Botao variante="discreto" tour="tutorial-sair" onClick={() => { setSair(true); }}>Sair do tutorial</Botao>}
          </div>
        </div>
      )}

      <Confirmacao aberta={sair} titulo="Sair do tutorial?" textoConfirmar="Sair do tutorial" textoVoltar="Continuar o tutorial"
        aoConfirmar={() => { setSair(false); aoFechar('em_andamento', indice); }} aoVoltar={() => { setSair(false); }}>
        Você pode voltar pela Ajuda, de onde parou.
      </Confirmacao>
    </div>
  );
}

function faixa(s: CSSProperties): CSSProperties {
  return { position: 'fixed', zIndex: 60, background: FUNDO, ...s };
}

/** Computador: ao lado do alvo. Celular: faixa do lado oposto; com teclado aberto, no alto. */
export function posicaoBalao(c: Caixa | null, desktop: boolean, teclado: boolean): CSSProperties {
  const largura = 340;
  if (!c) return desktop
    ? { top: '50%', left: '50%', width: largura, transform: 'translate(-50%, -50%)' }
    : { left: 8, right: 8, bottom: 'calc(5rem + env(safe-area-inset-bottom))' };
  if (desktop) {
    const cabeDireita = c.left + c.width + 16 + largura < window.innerWidth;
    const cabeEsquerda = c.left - 16 - largura > 0;
    const top = Math.min(Math.max(8, c.top), window.innerHeight - 240);
    if (cabeDireita) return { top, left: c.left + c.width + 16, width: largura };
    if (cabeEsquerda) return { top, left: c.left - 16 - largura, width: largura };
    const abaixo = c.top + c.height + 16 + 220 < window.innerHeight;
    return { left: Math.min(Math.max(8, c.left), window.innerWidth - largura - 8), width: largura,
      ...(abaixo ? { top: c.top + c.height + 16 } : { bottom: window.innerHeight - c.top + 16 }) };
  }
  if (teclado) return { left: 8, right: 8, top: 8 };
  const alvoEmBaixo = c.top + c.height / 2 > window.innerHeight / 2;
  return alvoEmBaixo ? { left: 8, right: 8, top: 8 } : { left: 8, right: 8, bottom: 'calc(5rem + env(safe-area-inset-bottom))' };
}
