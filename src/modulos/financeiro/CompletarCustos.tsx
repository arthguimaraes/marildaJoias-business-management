import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { EstadoVazio } from '../../componentes/EstadoVazio';
import { Pagina } from '../../componentes/Pagina';
import { SeletorPeriodo, usePeriodo } from '../../componentes/SeletorPeriodo';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { useChaveOperacao } from '../../servicos/operacao';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { completarCusto, useItensSemCusto, type ItemSemCusto } from './api';

/** RF-50 / RN-22: completar o custo das peças vendidas sem preço de custo. */
export function CompletarCustos() {
  const hoje = hojeEmSaoPaulo();
  const navegar = useNavigate();
  const periodo = usePeriodo(hoje);
  const { de, ate } = periodo.intervalo;
  const itens = useItensSemCusto(periodo.invalido ? '' : de, periodo.invalido ? '' : ate);
  const cliente = useQueryClient();
  const operacao = useChaveOperacao();
  const [aberto, setAberto] = useState<ItemSemCusto | null>(null);
  const [custo, setCusto] = useState<number | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  function abrir(i: ItemSemCusto) {
    setAberto(i);
    setCusto(null);
    setErro('');
  }

  function pedirConfirmacao() {
    if (custo === null || custo < 0) {
      setErro('Informe o preço de custo da peça.');
      return;
    }
    setConfirmar(true);
  }

  async function salvar() {
    if (!aberto || custo === null) return;
    setOcupado(true);
    setErro('');
    try {
      await completarCusto(operacao.chave(), aberto.id, custo);
      operacao.renovar();
      await Promise.all([
        cliente.invalidateQueries({ queryKey: ['itens-sem-custo'] }),
        cliente.invalidateQueries({ queryKey: ['resumo-financeiro'] }),
      ]);
      setAviso(`Custo de "${aberto.descricao}" salvo.`);
      setAberto(null);
      setConfirmar(false);
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
      setConfirmar(false);
    } finally {
      setOcupado(false);
    }
  }

  const lista = itens.data ?? [];

  return (
    <Pagina titulo="Completar custos" voltar aoVoltar={() => { void navegar('/financeiro'); }}>
      <div className="flex flex-col gap-4">
        {aviso && <Aviso aoFechar={() => { setAviso(''); }}>{aviso}</Aviso>}
        <p className="text-sm">Sem o preço de custo, o lucro fica estimado pela metade. Depois de salvo, o custo da peça vendida não muda.</p>
        <SeletorPeriodo estado={periodo} hoje={hoje} tour="custos-periodo" />
        {itens.isPending && !periodo.invalido && <Esqueleto linhas={4} />}
        {itens.isError && <EstadoErro mensagem={mensagemDeErro(codigoDoErro(itens.error), 'ler')} aoTentarDeNovo={() => { void itens.refetch(); }} />}
        {itens.isSuccess && lista.length === 0 && (
          <EstadoVazio mensagem="Nenhuma peça sem custo neste período." />
        )}
        <ul className="flex flex-col gap-2">
          {lista.map((i) => (
            <li key={i.id} className="cartao flex flex-col gap-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{i.descricao}</p>
                  <p className="text-sm">{dataPorExtenso(i.data_venda, hoje)} · {i.quantidade} {i.quantidade === 1 ? 'unidade' : 'unidades'} · vendida por {formatarDinheiro(i.total)}</p>
                </div>
                {aberto?.id !== i.id && (
                  <Botao variante="secundario" tour="custos-preencher" onClick={() => { abrir(i); }}>Preencher custo</Botao>
                )}
              </div>
              {aberto?.id === i.id && (
                <div className="flex flex-col gap-2">
                  <CampoDinheiro rotulo="Preço de custo de cada unidade" valor={custo} aoMudar={setCusto} erro={erro || undefined} tour="custos-valor" nome="custo" />
                  <div className="flex gap-2">
                    <Botao tour="custos-salvar" onClick={pedirConfirmacao}>Salvar custo</Botao>
                    <Botao variante="secundario" tour="custos-cancelar" onClick={() => { setAberto(null); }}>Voltar</Botao>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
      <Confirmacao aberta={confirmar} titulo={`Salvar custo de ${formatarDinheiro(custo ?? 0)} por unidade em "${aberto?.descricao ?? ''}"? Depois não dá para mudar.`}
        textoConfirmar="Salvar custo" textoVoltar="Voltar" ocupado={ocupado}
        aoConfirmar={() => { void salvar(); }} aoVoltar={() => { setConfirmar(false); }} />
    </Pagina>
  );
}
