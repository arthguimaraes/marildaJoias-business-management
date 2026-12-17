import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CampoData } from '../../componentes/CampoData';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { hojeEmSaoPaulo } from '../../dominio/datas';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useResumoFinanceiro, useLancamentos } from './api';

type Periodo = 'mes' | 'passado' | 'escolher';
const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: 'passado', rotulo: 'Mês passado' },
  { valor: 'escolher', rotulo: 'Escolher' },
];

function intervaloPeriodo(valor: string, hoje: string): { de: string; ate: string } {
  const d = new Date(`${hoje}T12:00:00Z`);
  if (valor === 'mes') {
    d.setUTCDate(1);
    return { de: d.toISOString().slice(0, 10), ate: hoje };
  }
  d.setUTCMonth(d.getUTCMonth() - 1);
  d.setUTCDate(1);
  const de = d.toISOString().slice(0, 10);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return { de, ate: d.toISOString().slice(0, 10) };
}

/** Financeiro (7.8): Vendido, Recebido, Falta receber; abaixo, Despesas, Sobrou no caixa, Lucro estimado. */
export function Financeiro() {
  const hoje = hojeEmSaoPaulo();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [deManual, setDeManual] = useState<string>(intervaloPeriodo('mes', hoje).de);
  const [ateManual, setAteManual] = useState<string>(hoje);

  const { de: deEfetivo, ate: ateEfetivo } = useMemo(() => {
    if (periodo === 'escolher') return { de: deManual, ate: ateManual };
    return intervaloPeriodo(periodo, hoje);
  }, [periodo, deManual, ateManual, hoje]);

  const resumo = useResumoFinanceiro(deEfetivo, ateEfetivo);
  const lancamentos = useLancamentos(deEfetivo, ateEfetivo);

  const carregando = resumo.isPending || lancamentos.isPending;
  if (carregando || !resumo.data || !lancamentos.data) return <Pagina titulo="Financeiro"><Esqueleto linhas={6} /></Pagina>;
  if (resumo.isError || lancamentos.isError) {
    return (
      <Pagina titulo="Financeiro">
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(resumo.error ?? lancamentos.error), 'ler')} />
      </Pagina>
    );
  }
  const r = resumo.data;
  const lista = lancamentos.data;

  const acoes = (
    <button type="button" className="botao-link" onClick={() => { }} data-tour="financeiro-novo-lancamento">Novo lançamento</button>
  );

  return (
    <Pagina titulo="Financeiro" acoes={acoes}>
      <section aria-labelledby="periodo" className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 id="periodo" className="m-0 text-bloco font-semibold">Período</h2>
        <Escolha rotulo="Escolha o período" opcoes={PERIODOS} valor={periodo} aoMudar={setPeriodo} tour="financeiro-periodo" />
        {periodo === 'escolher' && (
          <div className="flex flex-wrap gap-3">
            <CampoData rotulo="De" valor={deManual} aoMudar={setDeManual} hoje={hoje} tour="financeiro-de" />
            <CampoData rotulo="Até" valor={ateManual} aoMudar={setAteManual} hoje={hoje} tour="financeiro-ate" />
          </div>
        )}
        <p className="m-0 text-texto-2">
          {deEfetivo} a {ateEfetivo}{deEfetivo === ateEfetivo ? ' (este dia)' : ''}.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3" data-tour="financeiro-blocos">
        <div className="rounded-canto border border-linha bg-superficie p-5" data-tour="financeiro-vendido">
          <h3 className="m-0 text-bloco font-semibold">Vendido</h3>
          <p className="m-0 text-2xl font-semibold numeros">{formatarDinheiro(r.vendido)}</p>
          <p className="m-0 text-apoio text-texto-2">Tudo o que você vendeu no período, pago ou não.</p>
        </div>
        <div className="rounded-canto border border-linha bg-superficie p-5" data-tour="financeiro-recebido">
          <h3 className="m-0 text-bloco font-semibold">Recebido</h3>
          <p className="m-0 text-2xl font-semibold numeros">{formatarDinheiro(r.recebido)}</p>
          <p className="m-0 text-apoio text-texto-2">Dinheiro que entrou no período, inclusive de vendas antigas.</p>
        </div>
        <div className="rounded-canto border border-linha bg-superficie p-5" data-tour="financeiro-falta">
          <h3 className="m-0 text-bloco font-semibold">Falta receber</h3>
          <p className="m-0 text-2xl font-semibold numeros">{formatarDinheiro(r.falta_receber)}</p>
          <p className="m-0 text-apoio text-texto-2">O que suas clientes ainda devem hoje, de qualquer época.</p>
          {r.atrasado > 0 && (
            <p className="m-0 font-semibold text-perigo" data-tour="financeiro-atrasado">{formatarDinheiro(r.atrasado)} atrasado</p>
          )}
        </div>
      </section>

      <section aria-labelledby="caixa" className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5" data-tour="financeiro-caixa">
        <h2 id="caixa" className="m-0 text-bloco font-semibold">Sobrou no caixa</h2>
        <p className="m-0 text-2xl font-semibold numeros" data-tour="financeiro-sobrou">{formatarDinheiro(r.sobrou_no_caixa)}</p>
        <p className="m-0 text-texto-2">Recebido − taxas + outras receitas − despesas pagas.</p>
      </section>

      <section aria-labelledby="lucro" className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5" data-tour="financeiro-lucro">
        <h2 id="lucro" className="m-0 text-bloco font-semibold">Lucro estimado</h2>
        <p className="m-0 text-2xl font-semibold numeros" data-tour="financeiro-lucro-valor">{formatarDinheiro(r.lucro_estimado)}</p>
        <p className="m-0 text-apoio text-texto-2">Sempre uma estimativa: custo das peças, perdas, taxas e despesas já descontados.</p>
        {r.estimativa_incompleta && (
          <p className="m-0 font-semibold text-aviso" data-tour="financeiro-estimativa-incompleta">
            Estimativa incompleta: {String(r.itens_sem_custo)} {r.itens_sem_custo === 1 ? 'peça vendida' : 'peças vendidas'} estão sem preço de custo.
            <Link to="/produtos" className="text-marca">Completar custos</Link>.
          </p>
        )}
        {!r.estimativa_incompleta && r.custo_pecas === 0 && r.vendido > 0 && (
          <p className="m-0 text-apoio text-texto-2">Nenhuma peça vendida no período tem preço de custo cadastrado.</p>
        )}
        <details className="mt-4 text-texto-2 text-sm" data-tour="financeiro-como-chegamos">
          <summary className="font-semibold cursor-pointer">Como chegamos nesse valor</summary>
          <ul className="m-0 flex flex-col gap-2 mt-2 text-texto-2" data-tour="financeiro-fórmula">
            <li>Vendido: {formatarDinheiro(r.vendido)}</li>
            <li>− Custo das peças: {formatarDinheiro(r.custo_pecas)}</li>
            <li>− Perdas: {formatarDinheiro(r.perdas)}</li>
            <li>− Taxas: {formatarDinheiro(Math.max(0, r.vendido - r.recebido))}</li>
            <li>+ Outras receitas: {formatarDinheiro(r.outras_receitas)}</li>
            <li>− Despesas pagas (exceto mercadoria): {formatarDinheiro(r.despesas_pagas)}</li>
          </ul>
        </details>
      </section>

      <section aria-labelledby="lancamentos" className="flex flex-col gap-3" data-tour="financeiro-lancamentos">
        <div className="flex items-basename justify-between gap-3">
          <h2 className="m-0 text-bloco font-semibold">Despesas e outras receitas</h2>
          <p className="m-0 text-texto-2">Pagas e a vencer no período.</p>
        </div>
        {lista.length === 0 ? (
          <p className="m-0 text-texto-2">Você ainda não anotou despesas ou receitas neste período.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0" data-tour="financeiro-lista-lancamentos">
            {lista.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 border-b border-linha pb-2 last:border-b-0 last:pb-0">
                <div className="flex flex-col gap-1">
                  <span className="font-semibold">{l.descricao}</span>
                  <span className="text-texto-2">{l.categoria} · {l.vencimento}{l.pago_em ? ` · pago em ${l.pago_em}` : ''}</span>
                </div>
                <span className={`numeros font-semibold ${l.tipo === 'despesa' ? 'text-perigo' : 'text-sucesso'}`}>
                  {l.tipo === 'despesa' ? '−' : '+'} {formatarDinheiro(l.valor)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Pagina>
  );
}
