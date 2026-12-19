import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { classeEntrada } from '../../componentes/Campo';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { EstadoVazio } from '../../componentes/EstadoVazio';
import { ItemDeLista } from '../../componentes/ItemDeLista';
import { Pagina } from '../../componentes/Pagina';
import { Situacao as Etiqueta } from '../../componentes/Situacao';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { arvoreCategorias, estaAcabando, quantidadeEmPalavras, useCategorias, useProdutos, type Situacao } from './api';
import { Miniatura } from './partes';

const SITUACOES = [
  { valor: 'ativos', rotulo: 'Todos' },
  { valor: 'acabando', rotulo: 'Acabando' },
  { valor: 'acabou', rotulo: 'Acabou' },
  { valor: 'arquivados', rotulo: 'Arquivados' },
] as const satisfies readonly { valor: Situacao; rotulo: string }[];

const ehSituacao = (s: string | null): s is Situacao => SITUACOES.some((x) => x.valor === s);

/**
 * Lista de produtos (7.3). Busca, filtros e página ficam no endereço: o Voltar do navegador
 * devolve a lista como estava (6.1).
 */
export function ListaProdutos() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const categoria = params.get('categoria');
  const situacao: Situacao = ehSituacao(params.get('situacao')) ? params.get('situacao') as Situacao : 'ativos';
  const [texto, setTexto] = useState(q);
  const categorias = useCategorias();
  const lista = useProdutos(q.trim().length >= 2 ? q.trim() : '', categoria, situacao);

  function trocar(chave: string, valor: string | null) {
    setParams((p) => { const n = new URLSearchParams(p); if (valor) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });
  }

  // Espera 200 ms depois da última tecla (18.4) antes de buscar.
  useEffect(() => {
    if (texto === q) return;
    const relogio = setTimeout(() => { trocar('q', texto.trim() || null); }, 200);
    return () => { clearTimeout(relogio); };
  });

  const maes = arvoreCategorias(categorias.data ?? []);
  const produtos = lista.data?.pages.flat() ?? [];
  const filtrando = q.trim().length >= 2 || categoria !== null || situacao !== 'ativos';

  return (
    <Pagina titulo="Produtos"
      acoes={
        <>
          <Link to="/produtos/serie" className="botao-link" data-tour="produtos-serie">Cadastrar em série</Link>
          <Link to="/importar/produtos" className="botao-link" data-tour="produtos-importar">Trazer de uma planilha</Link>
        </>
      }
      rodape={<Link to="/produtos/novo" className="botao-link principal" data-tour="produtos-novo">Cadastrar produto</Link>}>
      <div className="flex flex-col gap-2">
        <label htmlFor="busca-produtos" className="font-semibold">Buscar produto</label>
        <input id="busca-produtos" type="search" className={classeEntrada} data-tour="produtos-busca" autoComplete="off"
          autoFocus={window.matchMedia('(min-width: 1024px)').matches}
          placeholder="Nome, código, tamanho ou material" value={texto} onChange={(e) => { setTexto(e.target.value); }} />
      </div>

      <Escolha rotulo="Mostrar" opcoes={SITUACOES} valor={situacao} aoMudar={(s) => { trocar('situacao', s === 'ativos' ? null : s); }} tour="produtos-situacao" />
      {maes.length > 0 && (
        <Escolha rotulo="Categoria" tour="produtos-categoria"
          opcoes={[{ valor: 'todas', rotulo: 'Todas' }, ...maes.map((m) => ({ valor: m.id, rotulo: m.nome }))]}
          valor={categoria ?? 'todas'} aoMudar={(c) => { trocar('categoria', c === 'todas' ? null : c); }} />
      )}

      <p className="sr-only" aria-live="polite">{lista.isSuccess ? `${String(produtos.length)}${lista.hasNextPage ? ' ou mais' : ''} produtos na lista` : ''}</p>

      {lista.isPending ? <Esqueleto linhas={5} /> : lista.isError ? (
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(lista.error), 'ler')} aoTentarDeNovo={() => { void lista.refetch(); }} />
      ) : produtos.length === 0 ? (
        filtrando
          ? <EstadoVazio mensagem="Nenhum produto encontrado. Confira a busca ou mude o filtro." />
          : <EstadoVazio mensagem="Você ainda não cadastrou produtos. Comece pela peça que mais vende ou traga tudo de uma planilha."
              acoes={<><Link to="/produtos/novo" className="botao-link">Cadastrar produto</Link><Link to="/importar/produtos" className="botao-link">Trazer de uma planilha</Link></>} />
      ) : (
        <>
          <ul className="m-0 flex flex-col gap-2 p-0" data-tour="produtos-lista">
            {produtos.map((p, i) => (
              <ItemDeLista key={p.id} para={`/produtos/${p.id}`} tour="produto-linha" alternado={i % 2 === 1}
                imagem={<Miniatura caminho={p.miniatura_path} />}
                titulo={p.nome}
                detalhe={[p.categoria, p.tamanho].filter(Boolean).join(' · ')}
                lateral={
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-semibold">{formatarDinheiro(p.preco_venda)}</span>
                    {!p.ativo ? <Etiqueta texto="Arquivado" />
                      : p.quantidade <= 0 ? <Etiqueta texto="Acabou" tom="perigo" />
                      : estaAcabando(p) ? <Etiqueta texto={`Acabando: ${quantidadeEmPalavras(p.quantidade)}`} tom="aviso" />
                      : <span>{quantidadeEmPalavras(p.quantidade)}</span>}
                  </span>
                } />
            ))}
          </ul>
          {lista.hasNextPage && (
            <Botao variante="secundario" className="self-center" ocupado={lista.isFetchingNextPage} textoOcupado="Carregando…"
              onClick={() => { void lista.fetchNextPage(); }}>Mostrar mais</Botao>
          )}
        </>
      )}
    </Pagina>
  );
}
