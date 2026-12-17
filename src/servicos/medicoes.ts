/** Medições locais para o Diagnóstico (18.6). Ficam só na memória; nada é enviado. */
const navegacoes: { rota: string; ms: number }[] = [];
let inicio: { rota: string; t: number } | null = null;

export function marcarInicioNavegacao(rota: string): void {
  inicio = { rota, t: performance.now() };
}

export function marcarFimNavegacao(): void {
  if (!inicio) return;
  navegacoes.unshift({ rota: inicio.rota, ms: Math.round(performance.now() - inicio.t) });
  navegacoes.length = Math.min(navegacoes.length, 20);
  inicio = null;
}

export function ultimasNavegacoes(): readonly { rota: string; ms: number }[] {
  return navegacoes;
}

/** Memória do processo da página, quando o navegador informa (só Chromium). */
export function memoriaUsadaMb(): number | null {
  const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return m ? Math.round(m.usedJSHeapSize / 1_048_576) : null;
}

/** Versão da casca do Windows, injetada por ela (17.4). Nunca usada para decidir permissão. */
export function versaoDesktop(): string | null {
  const d = (window as Window & { __APP_DESKTOP__?: { versao?: string } }).__APP_DESKTOP__;
  return d?.versao ?? null;
}
