import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { classeEntrada } from '../../componentes/Campo';
import { CampoData } from '../../componentes/CampoData';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import {
  type RecebimentoVenda, type VendaDetalhe, alterarVencimentos, anularRecebimento, buscarClientesVenda, cancelarVenda,
  editarVenda, useFormas, useVenda,
} from './api';

type Dialogo = 'cancelar' | 'vencimentos' | 'editar' | { anular: RecebimentoVenda } | null;
const dataCurta = (iso: string) => iso.split('-').reverse().join('/');

/** Detalhe da venda com as ações de 7.7. */
export function DetalheVenda() {
  const { id } = useParams();
  const venda = useVenda(id);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (venda.isPending) return <Pagina titulo="Venda" voltar><Esqueleto /></Pagina>;
  if (venda.isError) {
    return (
      <Pagina titulo="Venda" voltar>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(venda.error), 'ler')} aoTentarDeNovo={() => { void venda.refetch(); }} />
      </Pagina>
    );
  }
  const v = venda.data;
  const hoje = hojeEmSaoPaulo();
  const cancelada = v.status === 'cancelada';
  const pendentes = v.parcelas.filter((p) => p.pendente > 0);
  const fechar = (msg?: string) => { setDialogo(null); if (msg) setAviso(msg); };

  return (
    <Pagina titulo={`Venda nº ${String(v.numero)}`} voltar>
      <div className="mx-auto max-w-xl space-y-6">
        {aviso && <Aviso>{aviso}</Aviso>}
        {cancelada && <Aviso tom="perigo">Venda cancelada{v.motivo_cancelamento ? `: ${v.motivo_cancelamento}` : ''}. Ela não conta nos totais.</Aviso>}
        {v.substitui && <Aviso>Esta venda é a correção de uma venda anterior.</Aviso>}
        {v.corrigida_por && <Aviso>Esta venda foi corrigida. <Link className="underline" to={`/vendas/${v.corrigida_por.id}`}>Ver a venda nº {v.corrigida_por.numero}</Link></Aviso>}

        <section aria-labelledby="dados-venda" className="rounded-lg border border-borda bg-superficie p-4" data-tour="venda-dados">
          <h2 id="dados-venda" className="text-lg font-semibold">Venda nº {v.numero}</h2>
          <p className="text-texto-suave">
            {dataPorExtenso(v.data_venda, hoje)} · {v.cliente_id && v.cliente ? <Link className="underline" to={`/clientes/${v.cliente_id}`}>{v.cliente}</Link> : 'Venda sem cliente'}
          </p>
          <ul className="mt-3 space-y-1">
            {v.itens.map((i) => (
              <li key={i.id} className="flex justify-between gap-4">
                <span>{i.quantidade > 1 ? `${String(i.quantidade)} × ` : ''}{i.descricao}</span>
                <span className="tabular-nums">{formatarDinheiro(i.total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-borda pt-3">
            <div className="flex justify-between font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatarDinheiro(v.total)}</dd></div>
            <div className="flex justify-between"><dt>Pagou</dt><dd className="tabular-nums">{formatarDinheiro(v.pago)}</dd></div>
            {v.devolvido > 0 && <div className="flex justify-between"><dt>Devolvido</dt><dd className="tabular-nums">{formatarDinheiro(v.devolvido)}</dd></div>}
            {v.saldo > 0 && <div className="flex justify-between"><dt>Falta pagar</dt><dd className="tabular-nums">{formatarDinheiro(v.saldo)}</dd></div>}
          </dl>
          {v.observacoes && <p className="mt-3">Observação: {v.observacoes}</p>}
        </section>

        {pendentes.length > 0 && !cancelada && (
          <section aria-labelledby="parcelas-venda" data-tour="venda-parcelas">
            <h2 id="parcelas-venda" className="text-lg font-semibold">Falta receber</h2>
            <ol className="space-y-1">
              {pendentes.map((p) => <li key={p.numero}>{formatarDinheiro(p.pendente)} em {dataCurta(p.vencimento)}</li>)}
            </ol>
          </section>
        )}

        <section aria-labelledby="recebimentos-venda" data-tour="venda-recebimentos">
          <h2 id="recebimentos-venda" className="text-lg font-semibold">Pagamentos</h2>
          {v.recebimentos.length === 0 ? <p>Nenhum pagamento registrado.</p> : (
            <ul className="space-y-2">
              {v.recebimentos.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className={r.anulado_em ? 'line-through' : ''}>
                    {dataCurta(r.data)} · {r.forma} · <span className="tabular-nums">{formatarDinheiro(r.valor)}</span>
                  </span>
                  {r.anulado_em ? <span className="font-semibold">Anulado{r.motivo_anulacao ? ` (${r.motivo_anulacao})` : ''}</span>
                    : !cancelada && <Botao variante="discreto" tour="venda-anular-recebimento" onClick={() => { setDialogo({ anular: r }); }}>Anular pagamento</Botao>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {!cancelada && (
          <div className="flex flex-col gap-3">
            {pendentes.length > 0 && <Botao variante="secundario" tour="venda-vencimentos" onClick={() => { setDialogo('vencimentos'); }}>Mudar data de vencimento</Botao>}
            <Botao variante="secundario" tour="venda-editar" onClick={() => { setDialogo('editar'); }}>Editar observação ou cliente</Botao>
            {v.itens.length > 0 && <Link className="botao-link secundario text-center" to={`/vendas/${v.id}/devolver`} data-tour="venda-devolver">Devolver ou trocar peças</Link>}
            {v.tem_devolucao ? <Aviso>{mensagemDeErro('VENDA_COM_DEVOLUCAO')}</Aviso> : <>
              <Link className="botao-link secundario text-center" to={`/vendas/${v.id}/corrigir`} data-tour="venda-corrigir">Corrigir venda</Link>
              <Botao variante="perigo" tour="venda-cancelar" onClick={() => { setDialogo('cancelar'); }}>Cancelar venda</Botao>
            </>}
          </div>
        )}
      </div>

      {dialogo === 'cancelar' && <DialogoCancelar v={v} aoFechar={fechar} />}
      {dialogo === 'vencimentos' && <DialogoVencimentos v={v} aoFechar={fechar} />}
      {dialogo === 'editar' && <DialogoEditar v={v} aoFechar={fechar} />}
      {dialogo !== null && typeof dialogo === 'object' && <DialogoAnular r={dialogo.anular} aoFechar={fechar} />}
    </Pagina>
  );
}

/** Executa uma escrita com chave de idempotência e trata o erro. */
function useEscrita(aoFechar: (msg?: string) => void) {
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function executar(acao: (chave: string) => Promise<unknown>, sucesso: string) {
    setOcupado(true); setErro(null);
    try {
      await acao(operacao.chave());
      operacao.renovar();
      void consultas.invalidateQueries();
      aoFechar(sucesso);
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally { setOcupado(false); }
  }
  return { ocupado, erro, setErro, executar };
}

interface PropsDialogo { v: VendaDetalhe; aoFechar: (msg?: string) => void }

function DialogoCancelar({ v, aoFechar }: PropsDialogo) {
  const formas = useFormas();
  const { ocupado, erro, setErro, executar } = useEscrita(aoFechar);
  const [destino, setDestino] = useState<'devolver' | 'credito' | null>(null);
  const [forma, setForma] = useState('');
  const [motivo, setMotivo] = useState('');
  const pagoLiquido = v.pago - v.devolvido;
  const primeiroNome = v.cliente?.split(' ')[0] ?? 'O cliente';
  const pecas = v.itens.map((i) => i.descricao).join(', ');
  const ativas = (formas.data ?? []).filter((f) => f.ativa && f.tipo !== 'credito');
  const formaEscolhida = forma || ativas[0]?.id || '';

  function confirmar() {
    if (!motivo.trim()) { setErro(mensagemDeErro('MOTIVO_OBRIGATORIO')); return; }
    if (pagoLiquido > 0 && !destino) { setErro(mensagemDeErro('DESTINO_OBRIGATORIO')); return; }
    const d = pagoLiquido <= 0 ? null : destino === 'credito' ? { tipo: 'credito' as const } : { tipo: 'devolver' as const, forma_pagamento_id: formaEscolhida };
    void executar((chave) => cancelarVenda(chave, v.id, motivo.trim(), d), `Venda nº ${String(v.numero)} cancelada`);
  }

  return (
    <Confirmacao aberta titulo={`Cancelar a venda nº ${String(v.numero)}${v.cliente ? ` de ${v.cliente}` : ''}?`}
      textoConfirmar="Cancelar esta venda" textoVoltar="Não, manter a venda" perigo ocupado={ocupado}
      aoConfirmar={confirmar} aoVoltar={() => { aoFechar(); }}>
      <ul className="space-y-1">
        <li>{v.itens.length > 1 ? `As peças ${pecas} voltam` : `O ${pecas} volta`} para o estoque.</li>
        {v.saldo > 0 && <li>Os {formatarDinheiro(v.saldo)} que faltavam deixam de ser cobrados.</li>}
      </ul>
      {pagoLiquido > 0 && (
        <fieldset className="mt-3 space-y-2" data-tour="cancelar-destino">
          <legend>{primeiroNome} já pagou {formatarDinheiro(pagoLiquido)}. O que você fez com esse dinheiro?</legend>
          <label className="flex flex-wrap items-center gap-2">
            <input type="radio" name="destino" checked={destino === 'devolver'} onChange={() => { setDestino('devolver'); }} />
            Devolvi para {v.cliente ? 'ela' : 'o cliente'}, em
            <select aria-label="Forma da devolução" className={classeEntrada} value={formaEscolhida}
              onChange={(e) => { setForma(e.target.value); setDestino('devolver'); }}>
              {ativas.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </label>
          {v.cliente_id && (
            <label className="flex items-center gap-2">
              <input type="radio" name="destino" checked={destino === 'credito'} onChange={() => { setDestino('credito'); }} />
              Ficou como crédito para outra compra
            </label>
          )}
        </fieldset>
      )}
      <CampoTexto rotulo="Motivo do cancelamento" tour="cancelar-motivo" value={motivo} onChange={(e) => { setMotivo(e.target.value); }} />
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Confirmacao>
  );
}

function DialogoVencimentos({ v, aoFechar }: PropsDialogo) {
  const hoje = hojeEmSaoPaulo();
  const { ocupado, erro, setErro, executar } = useEscrita(aoFechar);
  const [parcelas, setParcelas] = useState<{ vencimento: string; valor: number | null }[]>(() => v.parcelas.filter((p) => p.pendente > 0).map((p) => ({ vencimento: p.vencimento, valor: p.pendente })));
  const soma = parcelas.reduce((s, p) => s + (p.valor ?? 0), 0);
  const mudar = (i: number, m: Partial<(typeof parcelas)[number]>) => { setParcelas((ps) => ps.map((p, j) => (j === i ? { ...p, ...m } : p))); };

  function confirmar() {
    if (soma !== v.saldo) { setErro(mensagemDeErro('SOMA_DIFERENTE')); return; }
    void executar((chave) => alterarVencimentos(chave, v.id, parcelas.map((p) => ({ vencimento: p.vencimento, valor: p.valor ?? 0 }))), 'Vencimentos alterados');
  }

  return (
    <Confirmacao aberta titulo="Mudar data de vencimento" textoConfirmar="Salvar vencimentos" textoVoltar="Voltar" ocupado={ocupado}
      aoConfirmar={confirmar} aoVoltar={() => { aoFechar(); }}>
      <div className="space-y-3" data-tour="vencimentos-lista">
        {parcelas.map((p, i) => (
          <div key={i} className="flex flex-wrap gap-3">
            <CampoData rotulo={`Vencimento ${String(i + 1)}`} valor={p.vencimento} hoje={hoje} permitirFutura aoMudar={(d) => { mudar(i, { vencimento: d }); }} />
            <CampoDinheiro rotulo={`Valor ${String(i + 1)}`} valor={p.valor} aoMudar={(c) => { mudar(i, { valor: c }); }} />
          </div>
        ))}
        <p>Soma: {formatarDinheiro(soma)} de {formatarDinheiro(v.saldo)} que faltam.</p>
        {erro && <Aviso tom="perigo">{erro}</Aviso>}
      </div>
    </Confirmacao>
  );
}

function DialogoEditar({ v, aoFechar }: PropsDialogo) {
  const { ocupado, erro, executar } = useEscrita(aoFechar);
  const [obs, setObs] = useState(v.observacoes ?? '');
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(v.cliente_id ? { id: v.cliente_id, nome: v.cliente ?? '' } : null);
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<{ id: string; nome: string }[]>([]);

  async function procurar(texto: string) {
    setBusca(texto);
    if (texto.trim().length < 2) { setAchados([]); return; }
    try { setAchados(await buscarClientesVenda(texto, new AbortController().signal)); } catch { setAchados([]); }
  }

  return (
    <Confirmacao aberta titulo="Editar observação ou cliente" textoConfirmar="Salvar alterações" textoVoltar="Voltar" ocupado={ocupado}
      aoConfirmar={() => { void executar((chave) => editarVenda(chave, v.id, obs.trim() || null, cliente?.id ?? null), 'Venda alterada'); }}
      aoVoltar={() => { aoFechar(); }}>
      <div className="space-y-3">
        <CampoTexto rotulo="Observação" opcional tour="editar-observacao" value={obs} onChange={(e) => { setObs(e.target.value); }} />
        <p>Cliente: <strong>{cliente?.nome ?? 'Sem cliente'}</strong></p>
        {cliente && <Botao variante="discreto" tour="editar-tirar-cliente" onClick={() => { setCliente(null); }}>Tirar o cliente</Botao>}
        <CampoTexto rotulo="Trocar o cliente" opcional tour="editar-buscar-cliente" type="search" value={busca} onChange={(e) => { void procurar(e.target.value); }} />
        {achados.length > 0 && (
          <ul className="space-y-1">
            {achados.map((c) => (
              <li key={c.id}><Botao variante="secundario" onClick={() => { setCliente(c); setBusca(''); setAchados([]); }}>{c.nome}</Botao></li>
            ))}
          </ul>
        )}
        {erro && <Aviso tom="perigo">{erro}</Aviso>}
      </div>
    </Confirmacao>
  );
}

function DialogoAnular({ r, aoFechar }: { r: RecebimentoVenda; aoFechar: (msg?: string) => void }) {
  const { ocupado, erro, setErro, executar } = useEscrita(aoFechar);
  const [motivo, setMotivo] = useState('');
  return (
    <Confirmacao aberta titulo={`Anular o pagamento de ${formatarDinheiro(r.valor)}?`} textoConfirmar="Anular pagamento" textoVoltar="Voltar"
      perigo ocupado={ocupado} aoVoltar={() => { aoFechar(); }}
      aoConfirmar={() => {
        if (!motivo.trim()) { setErro(mensagemDeErro('MOTIVO_OBRIGATORIO')); return; }
        void executar((chave) => anularRecebimento(chave, r.id, motivo.trim()), 'Pagamento anulado');
      }}>
      <p>O valor volta a ficar em aberto. O pagamento continua visível, riscado, como anulado.</p>
      {r.outras_vendas.length > 0 && <p>Este pagamento também quitou outras vendas; elas voltam a ficar em aberto.</p>}
      <CampoTexto rotulo="Motivo" tour="anular-motivo" value={motivo} onChange={(e) => { setMotivo(e.target.value); }} />
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Confirmacao>
  );
}
