/** Quantos formulários estão com alterações não salvas. O aviso de versão nova espera chegar a zero (15). */
let abertos = 0;
const EVENTO = 'formulario-alterado';

export function marcarFormularioAlterado(): () => void {
  abertos += 1;
  window.dispatchEvent(new Event(EVENTO));
  return () => { abertos = Math.max(0, abertos - 1); window.dispatchEvent(new Event(EVENTO)); };
}

export function haFormularioAlterado(): boolean { return abertos > 0; }

export function aoMudarFormulario(f: () => void): () => void {
  window.addEventListener(EVENTO, f);
  return () => { window.removeEventListener(EVENTO, f); };
}
