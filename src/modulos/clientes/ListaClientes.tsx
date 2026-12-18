import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { classeEntrada } from '../../componentes/Campo';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { EstadoVazio } from '../../componentes/EstadoVazio';
import { ItemDeLista } from '../../componentes/ItemDeLista';
import { Pagina } from '../../componentes/Pagina';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { formatarTelefone } from '../../dominio/telefone';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useClientes } from './api';

const FILTROS = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'com-saldo', rotulo: 'Com valor a receber' },
  { valor: 'arquivados', rotulo: 'Arquivados' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];
const ehFiltro = (s: string | null): s is Filtro => FILTROS.some((f) => f.valor === s);

/** Lista de clientes (7.4). Busca e filtro ficam no endereço (6.1). */
export function ListaClientes() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const bruto = params.get('filtro');
  const filtro: Filtro = ehFiltro(bruto) ? bruto : 'todos';
  const [texto, setTexto] = useState(q);
  const local = useLocation();
  const [aviso, setAviso] = useState<string | null>((local.state as { aviso?: string } | null)?.aviso ?? null);
  const lista = useClientes(q.trim().length >= 2 ? q.trim() : '', filtro === 'com-saldo', filtro === 'arquivados');

  function trocar(chave: string, valor: string | null) {
    setParams((p) => { const n = new URLSearchParams(p); if (valor) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });
  }
  useEffect(() => {
    if (texto === q) return;
    const relogio = setTimeout(() => { trocar('q', texto.trim() || null); }, 200);
    return () => { clearTimeout(relogio); };
  });

  const clientes = lista.data?.pages.flat() ?? [];
  const filtrando = q.trim().length >= 2 || filtro !== 'todos';
  return (
    <Pagina titulo="Clientes"
      acoes={<Link to="/importar/clientes" className="botao-link" data-tour="clientes-importar">Trazer de uma planilha</Link>}
      rodape={<Link to="/clientes/novo" className="botao-link principal" data-tour="clientes-novo">Cadastrar cliente</Link>}>
      {aviso && <Aviso tom="sucesso" aoFechar={() => { setAviso(null); }}>{aviso}</Aviso>}
      <div className="flex flex-col gap-2">
        <label htmlFor="busca-clientes" className="font-semibold">Buscar cliente</label>
        <input id="busca-clientes" type="search" className={classeEntrada} data-tour="clientes-busca" autoComplete="off"
          autoFocus={window.matchMedia('(min-width: 1024px)').matches}
          placeholder="Nome ou telefone" value={texto} onChange={(e) => { setTexto(e.target.value); }} />
      </div>
      <Escolha rotulo="Mostrar" opcoes={FILTROS} valor={filtro} aoMudar={(f) => { trocar('filtro', f === 'todos' ? null : f); }} tour="clientes-filtro" />
      <p className="sr-only" aria-live="polite">{lista.isSuccess ? `${String(clientes.length)}${lista.hasNextPage ? ' ou mais' : ''} clientes na lista` : ''}</p>

      {lista.isPending ? <Esqueleto linhas={5} /> : lista.isError ? (
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(lista.error), 'ler')} aoTentarDeNovo={() => { void lista.refetch(); }} />
      ) : clientes.length === 0 ? (
        filtrando
          ? <EstadoVazio mensagem={filtro === 'com-saldo' && q.trim().length < 2 ? 'Ninguém está devendo agora.' : 'Nenhum cliente encontrado. Confira a busca ou mude o filtro.'} />
          : <EstadoVazio mensagem="Você ainda não cadastrou clientes. Comece por quem compra sempre ou traga tudo de uma planilha."
              acoes={<><Link to="/clientes/novo" className="botao-link">Cadastrar cliente</Link><Link to="/importar/clientes" className="botao-link">Trazer de uma planilha</Link></>} />
      ) : (
        <>
          <ul className="m-0 flex flex-col gap-2 p-0" data-tour="clientes-lista">
            {clientes.map((c, i) => {
              const tel = c.telefone ?? c.whatsapp;
              return (
                <ItemDeLista key={c.id} para={`/clientes/${c.id}`} titulo={c.nome} alternado={i % 2 === 1}
                  detalhe={tel ? formatarTelefone(tel) : undefined}
                  lateral={c.saldo > 0 ? <span>Deve <span className="font-semibold">{formatarDinheiro(c.saldo)}</span></span> : undefined} />
              );
            })}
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
