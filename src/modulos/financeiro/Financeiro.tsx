import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { CartaoValor } from '../../componentes/CartaoValor';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { EstadoVazio } from '../../componentes/EstadoVazio';
import { Pagina } from '../../componentes/Pagina';
import { SeletorPeriodo, usePeriodo } from '../../componentes/SeletorPeriodo';
import { Situacao } from '../../componentes/Situacao';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { useChaveOperacao } from '../../servicos/operacao';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { excluirLancamento, useLancamentos, useResumoFinanceiro, type Lancamento } from './api';
import { rotuloCategoria } from './NovoLancamento';

/** Taxas das formas de pagamento: o que foi recebido e não ficou no caixa. */
export function taxasDoPeriodo(r: { recebido: number; outras_receitas: number; despesas_pagas: number; sobrou_no_caixa: number }) {
  return Math.max(0, r.recebido + r.outras_receitas - r.despesas_pagas - r.sobrou_no_caixa);
}

/** 7.8 Financeiro. */
export function Financeiro() {
  const hoje = hojeEmSaoPaulo();
  const local = useLocation();
  const avisoInicial = (local.state as { aviso?: string } | null)?.aviso ?? '';
  const [aviso, setAviso] = useState(avisoInicial);
  const periodo = usePeriodo(hoje);
  const { de, ate } = periodo.intervalo;
  const resumo = useResumoFinanceiro(periodo.invalido ? '' : de, periodo.invalido ? '' : ate);
  const lancamentos = useLancamentos(periodo.invalido ? '' : de, periodo.invalido ? '' : ate);
  const cliente = useQueryClient();
  const operacao = useChaveOperacao();
  const [excluindo, setExcluindo] = useState<Lancamento | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erroExcluir, setErroExcluir] = useState('');

  async function excluir() {
    if (!excluindo) return;
    setOcupado(true);
    setErroExcluir('');
    try {
      await excluirLancamento(operacao.chave(), excluindo.id);
      operacao.renovar();
      await Promise.all([
        cliente.invalidateQueries({ queryKey: ['lancamentos'] }),
        cliente.invalidateQueries({ queryKey: ['resumo-financeiro'] }),
      ]);
      setAviso(`"${excluindo.descricao}" foi apagado.`);
      setExcluindo(null);
    } catch (e) {
      setErroExcluir(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setOcupado(false);
    }
  }

  const r = resumo.data;
  const lista = lancamentos.data ?? [];
  const temDespesas = lista.some((l) => l.tipo === 'despesa');

  return (
    <Pagina titulo="Financeiro"
      acoes={<Link to="/financeiro/novo" data-tour="financeiro-novo" className="botao-link principal">Anotar despesa ou receita</Link>}>
      <div className="flex flex-col gap-5">
        {aviso && <Aviso aoFechar={() => { setAviso(''); }}>{aviso}</Aviso>}
        <SeletorPeriodo estado={periodo} hoje={hoje} tour="financeiro-periodo" />
        {resumo.isError ? (
          <EstadoErro mensagem={mensagemDeErro(codigoDoErro(resumo.error))} />
        ) : !r ? (
          periodo.invalido ? null : <Esqueleto linhas={4} />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2" data-tour="financeiro-cartoes">
              <CartaoValor titulo="Vendido" valor={r.vendido} tour="financeiro-vendido" />
              <CartaoValor titulo="Recebido" valor={r.recebido} tour="financeiro-recebido" />
              <CartaoValor titulo="Falta receber" valor={r.falta_receber} para="/receber" tour="financeiro-falta" />
              <CartaoValor titulo="Despesas pagas" valor={r.despesas_pagas} tour="financeiro-despesas" />
              <CartaoValor titulo="Sobrou no caixa" valor={r.sobrou_no_caixa} tour="financeiro-caixa" />
              <CartaoValor titulo="Lucro estimado" valor={r.lucro_estimado} tour="financeiro-lucro"
                explicacao="É uma estimativa: usa o preço de custo das peças vendidas." />
            </div>
            <section aria-labelledby="titulo-formula" className="rounded-canto border-2 p-4" data-tour="financeiro-formula">
              <h2 id="titulo-formula" className="m-0 mb-2 text-lg font-semibold">Como cheguei no lucro estimado</h2>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 numeros">
                <li>Recebido: {formatarDinheiro(r.recebido)}</li>
                <li>+ Outras receitas: {formatarDinheiro(r.outras_receitas)}</li>
                <li>− Custo das peças vendidas: {formatarDinheiro(r.custo_pecas)}</li>
                <li>− Despesas pagas: {formatarDinheiro(r.despesas_pagas)}</li>
                <li>− Taxas das formas de pagamento: {formatarDinheiro(taxasDoPeriodo(r))}</li>
                <li>− Perdas: {formatarDinheiro(r.perdas)}</li>
                <li className="font-semibold">= Lucro estimado: {formatarDinheiro(r.lucro_estimado)}</li>
              </ul>
            </section>
            {r.estimativa_incompleta && (
              <p role="status" className="m-0 rounded-canto bg-aviso-fundo p-3 text-aviso">
                Estimativa incompleta: {r.itens_sem_custo} {r.itens_sem_custo === 1 ? 'peça vendida está' : 'peças vendidas estão'} sem preço de custo.{' '}
                <Link to="/produtos?sem_custo=1" data-tour="financeiro-completar-custos" className="font-semibold underline">Completar custos</Link>
              </p>
            )}
          </>
        )}
        <section aria-labelledby="titulo-lancamentos" className="flex flex-col gap-2">
          <h2 id="titulo-lancamentos" className="m-0 text-lg font-semibold">Despesas e outras receitas</h2>
          {lancamentos.isError ? (
            <EstadoErro mensagem={mensagemDeErro(codigoDoErro(lancamentos.error))} />
          ) : lancamentos.isPending ? (
            periodo.invalido ? null : <Esqueleto linhas={3} />
          ) : (
            <>
              {!temDespesas && <EstadoVazio mensagem="Você ainda não anotou despesas deste mês." />}
              {lista.length > 0 && (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {lista.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-canto border-2 p-3">
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="font-semibold">{l.descricao}</span>
                        <span>{l.tipo === 'despesa' ? 'Despesa' : 'Receita'} · {rotuloCategoria(l.categoria)} · vence {dataPorExtenso(l.vencimento, hoje)}</span>
                      </div>
                      <span className="numeros font-semibold">{l.tipo === 'despesa' ? '−' : '+'} {formatarDinheiro(l.valor)}</span>
                      <Situacao texto={l.pago_em ? 'Pago' : 'A pagar'} tom={l.pago_em ? 'sucesso' : 'aviso'} />
                      <Botao variante="perigo" tour="financeiro-apagar" onClick={() => { setErroExcluir(''); setExcluindo(l); }}>Apagar</Botao>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      </div>
      <Confirmacao aberta={excluindo !== null} titulo="Apagar este lançamento?" perigo
        textoConfirmar="Sim, apagar" textoVoltar="Não apagar" ocupado={ocupado}
        aoConfirmar={() => { void excluir(); }} aoVoltar={() => { setExcluindo(null); }}>
        <p className="m-0">{excluindo?.descricao}: {excluindo ? formatarDinheiro(excluindo.valor) : ''}. Ele sai das contas do período. O registro fica no histórico.</p>
        {erroExcluir && <EstadoErro mensagem={erroExcluir} />}
      </Confirmacao>
    </Pagina>
  );
}
