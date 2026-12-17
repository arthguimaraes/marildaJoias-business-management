import type { RespostaLeitura } from './worker';

/** Manda o arquivo para o Web Worker e devolve a tabela lida. */
export function lerNoWorker(arquivo: File): Promise<RespostaLeitura> {
  return arquivo.arrayBuffer().then(
    (bytes) =>
      new Promise((resolver) => {
        const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<RespostaLeitura>) => {
          resolver(e.data);
          w.terminate();
        };
        w.onerror = () => {
          resolver({ ok: false, codigo: 'ILEGIVEL' });
          w.terminate();
        };
        w.postMessage({ nome: arquivo.name, bytes }, [bytes]);
      }),
  );
}
