import { useEffect, useId, useState } from 'react';
import { CampoTexto, type CampoTextoProps } from '../../componentes/CampoTexto';
import { Escolha } from '../../componentes/Escolha';
import { arvoreCategorias, sugestoes, type Categoria } from './api';
import { enderecoFoto } from './foto';

/** Miniatura da lista: largura e altura declaradas, carregamento tardio (18.4). */
export function Miniatura({ caminho, tamanho = 56 }: { caminho: string | null; tamanho?: number }) {
  if (!caminho) {
    return <span aria-hidden="true" className="block rounded-canto bg-marca-suave" style={{ width: tamanho, height: tamanho }} />;
  }
  return <img src={enderecoFoto(caminho)} alt="" width={tamanho} height={tamanho} loading="lazy" decoding="async" className="block rounded-canto object-cover" style={{ width: tamanho, height: tamanho }} />;
}

const ULTIMA_CATEGORIA = 'loja-ultima-categoria';
export function ultimaCategoria(): string | null {
  return localStorage.getItem(ULTIMA_CATEGORIA);
}
export function lembrarCategoria(id: string): void {
  localStorage.setItem(ULTIMA_CATEGORIA, id);
}

/**
 * Categoria em botões grandes (7.3), em dois passos: a principal e, se ela tiver divisões, a divisão.
 * O valor é sempre a categoria final (a divisão, quando existe); null enquanto falta escolher.
 */
export function EscolhaCategoria({ categorias, valor, aoMudar, erro }: {
  categorias: Categoria[]; valor: string | null; aoMudar: (id: string | null) => void; erro?: string | undefined;
}) {
  const arvore = arvoreCategorias(categorias);
  const atual = categorias.find((c) => c.id === valor);
  const [maeEscolhida, setMaeEscolhida] = useState<string | null>(null);
  const maeId = atual ? (atual.categoria_pai_id ?? atual.id) : maeEscolhida;
  const mae = arvore.find((m) => m.id === maeId);
  const temDivisoes = Boolean(mae && mae.filhas.length > 0);

  function escolherMae(id: string) {
    const m = arvore.find((x) => x.id === id);
    setMaeEscolhida(id);
    aoMudar(m && m.filhas.length > 0 ? null : id);
  }

  return (
    <div className="flex flex-col gap-4" data-tour="produto-categoria">
      <Escolha rotulo="Categoria" opcoes={arvore.map((m) => ({ valor: m.id, rotulo: m.nome }))} valor={maeId} aoMudar={escolherMae}
        erro={temDivisoes ? undefined : erro} />
      {mae && temDivisoes && (
        <Escolha rotulo={`Que tipo de ${mae.nome.toLowerCase()}?`} opcoes={mae.filhas.map((f) => ({ valor: f.id, rotulo: f.nome }))}
          valor={atual?.categoria_pai_id ? atual.id : null} aoMudar={aoMudar} erro={erro} />
      )}
    </div>
  );
}

/** Campo de texto com sugestões já usadas (nome, tamanho, material), em lista nativa. */
export function CampoComSugestoes({ campo, ...props }: CampoTextoProps & { campo: 'nome' | 'tamanho' | 'material'; value: string }) {
  const idLista = useId();
  const [opcoes, setOpcoes] = useState<string[]>([]);
  const texto = props.value.trim();
  useEffect(() => {
    if (texto.length < 2) return;
    const controle = new AbortController();
    const relogio = setTimeout(() => {
      sugestoes(campo, texto, controle.signal).then(
        (lista) => { if (!controle.signal.aborted) setOpcoes(lista.filter((o) => o !== texto)); },
        (e: unknown) => { if (!controle.signal.aborted) console.warn('Sugestões indisponíveis', e); },
      );
    }, 250);
    return () => { clearTimeout(relogio); controle.abort(); };
  }, [campo, texto]);
  return (
    <>
      <CampoTexto {...props} list={idLista} autoComplete="off" />
      <datalist id={idLista}>{(texto.length < 2 ? [] : opcoes).map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}
