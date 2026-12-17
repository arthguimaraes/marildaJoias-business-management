import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { classeEntrada } from '../../componentes/Campo';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { type DestinoDevolucao, registrarDevolucao, useFormas, useVenda } from './api';

export interface Escolha { quantidade: number; estoque: boolean }

/** Valor proporcional das peças escolhidas, em centavos. */
export function valorDasPecas(itens: { id: string; quantidade: number; total: number }[], escolhas: Record<string, Escolha>): number {
  return itens.reduce((soma, item) => {
    const q = escolhas[item.id]?.quantidade ?? 0;
    return q > 0 ? soma + Math.round((item.total * q) / item.quantidade) : soma;
  }, 0);
}

/** Código do primeiro problema antes de revisar, ou null. */
export function problemaDevolucao(qtdItens: number, destino: DestinoDevolucao | null, forma: string, motivo: string): string | null {
  if (qtdItens === 0) return 'ITENS_INVALIDOS_DEVOLUCAO';
  if (!destino) return 'DESTINO_OBRIGATORIO';
  if (destino === 'dinheiro' && !forma) return 'FORMA_INVALIDA';
  if (motivo.trim().length === 0) return 'MOTIVO_INVALIDO';
  return null;
}

/** Devolução ou troca de peças de uma venda (7.7). */
export function DevolverVenda() {
  const { id } = useParams();
  const venda = useVenda(id);
  const formas = useFormas();
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({});
  const [destino, setDestino] = useState<DestinoDevolucao | null>(null);
  const [forma, setForma] = useState('');
  const [motivo, setMotivo] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (venda.isPending) return <Pagina titulo="Devolver ou trocar" voltar><Esqueleto /></Pagina>;
  if (venda.isError) {
    return (
      <Pagina titulo="Devolver ou trocar" voltar>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(venda.error), 'ler')} aoTentarDeNovo={() => { void venda.refetch(); }} />
      </Pagina>
    );
  }
  const v = venda.data;
  const temCliente = v.cliente_id !== null;
  const itens = Object.entries(escolhas).filter(([, e]) => e.quantidade > 0);
  const valor = valorDasPecas(v.itens, escolhas);
  const formasDinheiro = (formas.data ?? []).filter((f) => f.ativa && f.tipo !== 'credito_cliente');

  function mudar(itemId: string, parte: Partial<Escolha>) {
    setEscolhas((atual) => ({ ...atual, [itemId]: { quantidade: 0, estoque: true, ...atual[itemId], ...parte } }));
  }

  function revisar() {
    const problema = problemaDevolucao(itens.length, destino, forma, motivo);
    if (problema) { setErro(mensagemDeErro(problema)); return; }
    setErro(null); setConfirmar(true);
  }

  async function salvar() {
    if (!destino) return;
    setOcupado(true);
    try {
      await registrarDevolucao(operacao.chave(), v.id,
        itens.map(([itemId, e]) => ({ venda_item_id: itemId, quantidade: e.quantidade, volta_ao_estoque: e.estoque })),
        destino, destino === 'dinheiro' ? forma : null, motivo.trim());
      operacao.renovar();
      void consultas.invalidateQueries();
      if (destino === 'troca') void navegar('/vendas/nova', { replace: true });
      else void navegar(`/vendas/${v.id}`, { replace: true });
    } catch (e) {
      setConfirmar(false);
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally { setOcupado(false); }
  }

  const textoDestino = destino === 'dinheiro' ? 'devolver o dinheiro' : destino === 'credito' ? 'guardar como crédito da cliente' : 'usar na troca';

  return (
    <Pagina titulo="Devolver ou trocar" voltar>
      <div className="flex flex-col gap-5">
        <section aria-labelledby="pecas-devolver">
          <h2 id="pecas-devolver" className="mb-2 font-semibold">Quais peças voltaram?</h2>
          <ul className="flex flex-col gap-3">
            {v.itens.map((item) => {
              const e = escolhas[item.id] ?? { quantidade: 0, estoque: true };
              return (
                <li key={item.id} className="rounded-lg border p-3">
                  <p className="font-semibold">{item.descricao}</p>
                  <p className="text-sm">Vendida: {item.quantidade} · {formatarDinheiro(item.total)}</p>
                  <label className="mt-2 flex items-center gap-2">
                    Quantas voltaram
                    <input type="number" min={0} max={item.quantidade} inputMode="numeric" className={`${classeEntrada} w-24`}
                      data-tour="devolver-quantidade" value={e.quantidade}
                      onChange={(ev) => { mudar(item.id, { quantidade: Math.max(0, Math.min(item.quantidade, Number(ev.target.value) || 0)) }); }} />
                  </label>
                  <label className="mt-2 flex items-center gap-2">
                    <input type="checkbox" data-tour="devolver-estoque" checked={e.estoque}
                      onChange={(ev) => { mudar(item.id, { estoque: ev.target.checked }); }} />
                    Volta para o estoque
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="font-semibold">Valor das peças: {formatarDinheiro(valor)}</p>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">O que fazer com o valor?</legend>
          <label className="flex items-center gap-2"><input type="radio" name="destino" data-tour="devolver-dinheiro" checked={destino === 'dinheiro'} onChange={() => { setDestino('dinheiro'); }} />Devolver o dinheiro</label>
          {temCliente ? <>
            <label className="flex items-center gap-2"><input type="radio" name="destino" data-tour="devolver-credito" checked={destino === 'credito'} onChange={() => { setDestino('credito'); }} />Guardar como crédito da cliente</label>
            <label className="flex items-center gap-2"><input type="radio" name="destino" data-tour="devolver-troca" checked={destino === 'troca'} onChange={() => { setDestino('troca'); }} />Trocar por outras peças</label>
          </> : <Aviso>{mensagemDeErro('CREDITO_SEM_CLIENTE')}</Aviso>}
        </fieldset>

        {destino === 'dinheiro' && (
          <label className="flex flex-col gap-1">
            Forma de devolução
            <select className={classeEntrada} data-tour="devolver-forma" value={forma} onChange={(ev) => { setForma(ev.target.value); }}>
              <option value="">Escolha</option>
              {formasDinheiro.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </label>
        )}

        <CampoTexto rotulo="Motivo da devolução" tour="devolver-motivo" value={motivo} maxLength={300}
          onChange={(ev) => { setMotivo(ev.target.value); }} />

        {erro && <Aviso tom="perigo">{erro}</Aviso>}
        <Botao tour="devolver-revisar" onClick={revisar}>Revisar devolução</Botao>
      </div>

      <Confirmacao aberta={confirmar} titulo="Confirmar devolução?" textoConfirmar="Confirmar devolução" textoVoltar="Não, revisar de novo"
        ocupado={ocupado} aoConfirmar={() => { void salvar(); }} aoVoltar={() => { setConfirmar(false); }}>
        <p>{itens.length} peça(s), {formatarDinheiro(valor)}. Vamos {textoDestino}.</p>
      </Confirmacao>
    </Pagina>
  );
}
