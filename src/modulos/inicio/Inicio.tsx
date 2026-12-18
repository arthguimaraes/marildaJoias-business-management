import { Link } from 'react-router';
import { CartaoValor } from '../../componentes/CartaoValor';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Icone } from '../../componentes/Icone';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { usePerfil } from '../../servicos/sessao';
import { linkWhatsApp } from '../vendas/api';
import { baseVazia, mensagemParabens, quandoFaz, useAniversariantes, useEsconderValores, usePainel, type Painel } from './api';

function Aniversariantes() {
  const q = useAniversariantes();
  if (!Array.isArray(q.data) || q.data.length === 0) return null;
  return (
    <section aria-labelledby="aniversarios" className="flex flex-col gap-2" data-tour="inicio-aniversarios">
      <h2 id="aniversarios" className="m-0 text-bloco">Aniversários da semana</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {q.data.map((a) => (
          <li key={a.cliente_id} className="flex items-center justify-between gap-3">
            <Link to={`/clientes/${a.cliente_id}`}>{a.nome} · {quandoFaz(a.faltam)}</Link>
            {a.whatsapp && <a className="botao-link secundario" href={linkWhatsApp(a.whatsapp, mensagemParabens(a.nome))} target="_blank" rel="noreferrer" data-tour="inicio-parabens">Mandar parabéns</a>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function vezes(n: number, um: string, varios: string) {
  return `${String(n)} ${n === 1 ? um : varios}`;
}

/** Início (7.2): tudo vem de painel_inicial. */
export function Inicio() {
  const perfil = usePerfil();
  const painel = usePainel();
  const [esconder, alternar] = useEsconderValores();
  const acoes = (
    <>
      <button type="button" className="botao-link" onClick={alternar} aria-pressed={esconder} data-tour="inicio-esconder">
        <Icone nome={esconder ? 'olhoFechado' : 'olho'} tamanho={20} /> {esconder ? 'Mostrar valores' : 'Esconder valores'}
      </button>
      <Link to="/vendas/nova" className="botao-link principal" data-tour="inicio-nova-venda">Nova venda</Link>
    </>
  );
  const titulo = `Olá, ${perfil.nome}`;
  if (painel.isPending) return <Pagina titulo={titulo} acoes={acoes}><Esqueleto linhas={6} /></Pagina>;
  if (painel.isError) {
    return (
      <Pagina titulo={titulo} acoes={acoes}>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(painel.error), 'ler')} aoTentarDeNovo={() => { void painel.refetch(); }} />
      </Pagina>
    );
  }
  const p = painel.data;
  const v = (c: number) => (esconder ? '•••' : formatarDinheiro(c));
  return (
    <Pagina titulo={titulo} acoes={acoes}>
      <div className="grid gap-4 sm:grid-cols-3" data-tour="inicio-cartoes">
        <CartaoValor titulo="Vendido hoje" valor={p.vendido_hoje.valor} esconder={esconder} para="/vendas"
          legenda={vezes(p.vendido_hoje.quantidade, 'venda', 'vendas')} tour="inicio-hoje" />
        <CartaoValor titulo="Vendido no mês" valor={p.vendido_mes.valor} esconder={esconder} para="/vendas"
          legenda={<>{vezes(p.vendido_mes.quantidade, 'venda', 'vendas')} · recebido {v(p.vendido_mes.recebido)}</>} tour="inicio-mes" />
        <CartaoValor titulo="A receber" valor={p.a_receber.total} esconder={esconder} para="/a-receber"
          legenda={p.a_receber.atrasado > 0 ? <>{v(p.a_receber.atrasado)} atrasado</> : 'Nada atrasado'} tour="inicio-receber" />
      </div>
      <nav aria-label="Atalhos" className="grid grid-cols-2 gap-3 sm:grid-cols-5" data-tour="inicio-atalhos">
        <Link to="/produtos/novo" className="botao-link">Cadastrar produto</Link>
        <Link to="/clientes/novo" className="botao-link">Cadastrar cliente</Link>
        <Link to="/produtos" className="botao-link">Ver estoque · {p.totais.produtos}</Link>
        <Link to="/clientes" className="botao-link">Ver clientes · {p.totais.clientes}</Link>
        <Link to="/vendas" className="botao-link">Ver vendas</Link>
      </nav>
      {baseVazia(p) ? <VamosComecar /> : <Blocos p={p} v={v} />}
    </Pagina>
  );
}

function VamosComecar() {
  return (
    <section aria-labelledby="comecar" className="flex flex-col gap-3" data-tour="inicio-comecar">
      <h2 id="comecar" className="m-0 text-bloco">Vamos começar</h2>
      <ol className="m-0 flex flex-col gap-2 pl-5">
        <li>
          <Link to="/produtos/novo">Cadastre seus produtos</Link> ou{' '}
          <Link to="/importar/produtos">traga seus produtos de uma planilha</Link>
        </li>
        <li>
          <Link to="/clientes/novo">Cadastre suas clientes</Link> ou{' '}
          <Link to="/importar/clientes">traga suas clientes de uma planilha</Link>
        </li>
        <li><Link to="/a-receber/divida-antiga">Anote quem já deve</Link></li>
      </ol>
    </section>
  );
}

function Blocos({ p, v }: { p: Painel; v: (c: number) => string }) {
  const avisos = [
    p.avisos.acabou > 0 && { texto: vezes(p.avisos.acabou, 'produto acabou', 'produtos acabaram'), para: '/produtos' },
    p.avisos.acabando > 0 && { texto: vezes(p.avisos.acabando, 'produto acabando', 'produtos acabando'), para: '/produtos' },
  ].filter((a): a is { texto: string; para: string } => Boolean(a));
  return (
    <>
      <section aria-labelledby="receber-agora" className="flex flex-col gap-2" data-tour="inicio-receber-agora">
        <h2 id="receber-agora" className="m-0 text-bloco">Para receber agora</h2>
        {p.receber_agora.length === 0 ? <p className="m-0 text-texto-2">Nenhuma parcela vencida ou vencendo nos próximos 7 dias.</p> : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {p.receber_agora.map((r) => (
              <li key={`${r.venda_id}-${r.vencimento}`} className="flex items-center justify-between gap-3">
                <span>{r.cliente} · {dataPorExtenso(r.vencimento, p.hoje)} · <span className="numeros">{v(r.valor)}</span></span>
                <Link to={`/receber/${r.cliente_id}`} className="botao-link principal">Receber</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="ultimas" className="flex flex-col gap-2" data-tour="inicio-ultimas">
        <h2 id="ultimas" className="m-0 text-bloco">Últimas vendas</h2>
        {p.ultimas_vendas.length === 0 ? <p className="m-0 text-texto-2">Nenhuma venda ainda.</p> : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {p.ultimas_vendas.map((u) => (
              <li key={u.id}>
                <Link to={`/vendas/${u.id}`}>Nº {u.numero} · {u.cliente ?? 'Sem cliente'} · <span className="numeros">{v(u.total)}</span>
                  {u.status === 'cancelada' ? ' · cancelada' : ''}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {avisos.length > 0 && (
        <section aria-labelledby="avisos" className="flex flex-col gap-2" data-tour="inicio-avisos">
          <h2 id="avisos" className="m-0 text-bloco">Avisos</h2>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {avisos.map((a) => <li key={a.texto}><Link to={a.para}>{a.texto}</Link></li>)}
          </ul>
        </section>
      )}
      <Aniversariantes />
      {p.mais_vendidos.length > 0 && (
        <section aria-labelledby="mais-vendidos" className="flex flex-col gap-2" data-tour="inicio-mais-vendidos">
          <h2 id="mais-vendidos" className="m-0 text-bloco">Mais vendidos no mês</h2>
          <p className="m-0">{p.mais_vendidos.map((m) => `${m.descricao} (${String(m.quantidade)})`).join(', ')}</p>
        </section>
      )}
    </>
  );
}
