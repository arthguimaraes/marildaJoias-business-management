import { useEffect, useId, useRef, useState } from 'react';
import { Botao } from '../../componentes/Botao';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { reduzirFoto, type FotoReduzida } from './foto';

export interface FotoEscolhida { reduzida: FotoReduzida; previa: string }

/** "Tirar foto" só aparece quando o aparelho tem câmera (17.4, item 7). */
function useTemCamera(): boolean {
  const [tem, setTem] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    if (tem || !('mediaDevices' in navigator)) return;
    let ativo = true;
    navigator.mediaDevices.enumerateDevices().then(
      (lista) => { if (ativo) setTem(lista.some((d) => d.kind === 'videoinput')); },
      () => { /* sem permissão para listar: fica só "Escolher foto" */ },
    );
    return () => { ativo = false; };
  }, [tem]);
  return tem;
}

/** Foto opcional (7.3): reduzida no aparelho logo ao escolher, enviada depois de salvar o produto. */
export function CampoFoto({ foto, aoMudar, rotulo = 'Foto' }: { foto: FotoEscolhida | null; aoMudar: (f: FotoEscolhida | null) => void; rotulo?: string }) {
  const id = useId();
  const camera = useRef<HTMLInputElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const temCamera = useTemCamera();
  const [preparando, setPreparando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.previa); }, [foto]);

  async function escolher(lista: FileList | null) {
    const f = lista?.[0];
    if (!f) return;
    setPreparando(true);
    setErro(null);
    try {
      const reduzida = await reduzirFoto(f);
      aoMudar({ reduzida, previa: URL.createObjectURL(reduzida.miniatura) });
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setPreparando(false);
      if (camera.current) camera.current.value = '';
      if (arquivo.current) arquivo.current.value = '';
    }
  }

  return (
    <div className="flex flex-col gap-2" role="group" aria-labelledby={`${id}-rotulo`} data-tour="produto-foto">
      <p id={`${id}-rotulo`} className="m-0 font-semibold">{rotulo} <span className="font-normal text-texto-2">(opcional)</span></p>
      {foto ? (
        <div className="flex flex-wrap items-center gap-4">
          <img src={foto.previa} alt="Foto escolhida" width={96} height={96} className="rounded-canto object-cover" />
          <Botao variante="discreto" onClick={() => { aoMudar(null); }}>Tirar esta foto</Botao>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            {temCamera && <Botao variante="secundario" ocupado={preparando} textoOcupado="Preparando a foto…" onClick={() => camera.current?.click()}>Tirar foto</Botao>}
            <Botao variante="secundario" ocupado={preparando} textoOcupado="Preparando a foto…" onClick={() => arquivo.current?.click()}>Escolher foto</Botao>
          </div>
          <p className="m-0 text-apoio text-texto-2">Pode deixar para depois.</p>
        </>
      )}
      {erro && <p role="alert" className="m-0 font-semibold text-perigo">{erro}</p>}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} aria-hidden="true" onChange={(e) => { void escolher(e.target.files); }} />
      <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp" hidden tabIndex={-1} aria-hidden="true" onChange={(e) => { void escolher(e.target.files); }} />
    </div>
  );
}
