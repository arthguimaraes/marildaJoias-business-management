/// <reference lib="webworker" />
import { lerArquivo } from './arquivo';
import { ErroLeitura } from './xlsx';

export type PedidoLeitura = { nome: string; bytes: ArrayBuffer };
export type RespostaLeitura = { ok: true; tabela: string[][] } | { ok: false; codigo: ErroLeitura['codigo'] };

/** Lê a planilha fora da tela, para não travar o app em arquivos grandes. */
self.onmessage = (e: MessageEvent<PedidoLeitura>) => {
  let resposta: RespostaLeitura;
  try {
    resposta = { ok: true, tabela: lerArquivo(e.data.nome, new Uint8Array(e.data.bytes)) };
  } catch (erro) {
    resposta = { ok: false, codigo: erro instanceof ErroLeitura ? erro.codigo : 'ILEGIVEL' };
  }
  self.postMessage(resposta);
};
