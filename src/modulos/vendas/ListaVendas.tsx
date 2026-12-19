import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { classeEntrada } from '../../componentes/Campo';
import { CampoData } from '../../componentes/CampoData';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { EstadoVazio } from '../../componentes/EstadoVazio';
import { ItemDeLista } from '../../componentes/ItemDeLista';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { type SituacaoVendas, type VendaLista, useVendas } from './api';

const FILTROS = [
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: 'periodo', rotulo: 'Escolher período' },
  { valor: 'falta', rotulo: 'Falta receber' },
  { valor: 'canceladas', rotulo: 'Canceladas' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];
const ehFiltro = (s: string | null): s is Filtro => FILTROS.some((f) => f.valor === s);

/** Lista de vendas agrupada por dia (7.6). Filtros ficam no endereço (6.1). */
export function ListaVendas() {
  const [params, setParams] = useSearchParams();
  const hoje = hojeEmSaoPaulo();
  const bruto = params.get('filtro');
  const filtro: Filtro = ehFiltro(bruto) ? bruto : 'mes';
  const busca = params.get('busca') ?? '';
  const [texto, setTexto] = useState(busca);

  function trocar(chave: string, valor: string) {
    setParams((p) => { const n = new URLSearchParams(p); if (valor) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });
  }
  useEffect(() => {
    const t = setTimeout(() => { if (texto !== busca) trocar('busca', texto); }, 200);
    return () => { clearTimeout(t); };
  });

  const inicioMes = `${hoje.slice(0, 8)}01`;
  let de: string | null = null; let ate: string | null = null;
  let situacao: SituacaoVendas = 'todas';
  if (filtro === 'hoje') { de = hoje; ate = hoje; }
  else if (filtro === 'mes') { de = inicioMes; ate = hoje; }
  else if (filtro === 'periodo') { de = params.get('de') ?? inicioMes; ate = params.get('ate') ?? hoje; }
  else if (filtro === 'falta') situacao = 'falta_receber';
  else situacao = 'canceladas';

  const lista = useVendas({ texto: busca, situacao, de, ate });
  const vendas = lista.data?.pages.flat() ?? [];
  const grupos: { dia: string; vendas: VendaLista[] }[] = [];
  for (const v of vendas) {
    const ultimo = grupos.at(-1);
    if (ultimo?.dia === v.data_venda) ultimo.vendas.push(v); else grupos.push({ dia: v.data_venda, vendas: [v] });
  }

  return (
    <Pagina titulo="Vendas">
      <div className="flex flex-col gap-3">
        <Link to="/vendas/nova" className="botao-link principal self-start" data-tour="vendas-nova">Nova venda</Link>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Buscar por cliente, peça ou número</span>
          <input type="search" className={classeEntrada} value={texto} data-tour="vendas-busca"
            onChange={(e) => { setTexto(e.target.value); }} />
        </label>
        <Escolha rotulo="Mostrar" opcoes={FILTROS} valor={filtro} aoMudar={(f) => { trocar('filtro', f); }} tour="vendas-filtro" />
        {filtro === 'periodo' && de && ate && (
          <div className="flex flex-wrap gap-3">
            <CampoData rotulo="De" valor={de} hoje={hoje} aoMudar={(d) => { trocar('de', d); }} />
            <CampoData rotulo="Até" valor={ate} hoje={hoje} aoMudar={(d) => { trocar('ate', d); }} />
          </div>
        )}
        <p className="sr-only" aria-live="polite">{lista.isSuccess ? `${String(vendas.length)} vendas na lista` : ''}</p>
        {lista.isPending ? <Esqueleto /> : lista.isError ? (
          <EstadoErro mensagem={mensagemDeErro(codigoDoErro(lista.error), 'ler')} aoTentarDeNovo={() => { void lista.refetch(); }} />
        ) : vendas.length === 0 ? (
          <EstadoVazio mensagem="Nenhuma venda encontrada com esses filtros." />
        ) : (
          <div className="flex flex-col gap-4" data-tour="vendas-lista">
            {grupos.map((g) => (
              <section key={g.dia} aria-label={dataPorExtenso(g.dia, hoje)}>
                <h2 className="mb-2 text-base font-semibold">{dataPorExtenso(g.dia, hoje)}</h2>
                <ul className="m-0 flex flex-col gap-2 p-0">
                  {g.vendas.map((v, i) => (
                    <ItemDeLista key={v.id} para={`/vendas/${v.id}`} tour="vendas-item" alternado={i % 2 === 1}
                      titulo={`Nº ${String(v.numero)} · ${v.cliente ?? 'Sem cliente'}`}
                      detalhe={[v.pecas, v.status === 'cancelada' ? 'Cancelada' : v.saldo > 0 ? `Falta receber ${formatarDinheiro(v.saldo)}` : null, v.corrigida ? 'Corrigida' : null].filter(Boolean).join(' · ')}
                      lateral={<span className={v.status === 'cancelada' ? 'line-through' : ''}>{formatarDinheiro(v.total)}</span>} />
                  ))}
                </ul>
              </section>
            ))}
            {lista.hasNextPage && (
              <Botao variante="secundario" className="self-center" ocupado={lista.isFetchingNextPage} textoOcupado="Carregando…"
                onClick={() => { void lista.fetchNextPage(); }}>Mostrar mais</Botao>
            )}
          </div>
        )}
      </div>
    </Pagina>
  );
}
