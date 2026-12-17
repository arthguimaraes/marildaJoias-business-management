import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { BuscaComLista } from '../../componentes/BuscaComLista';
import { CampoData } from '../../componentes/CampoData';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoQuantidade } from '../../componentes/CampoQuantidade';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Confirmacao } from '../../componentes/Confirmacao';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { useCliente } from '../clientes/api';
import { buscarClientesVenda } from '../vendas/api';
import { registrarSaldoAnterior } from './api';

/** Divide o valor em parcelas mensais; os centavos que sobram vão na primeira. */
export function dividirEmParcelas(total: number, quantidade: number, primeiro: string): { vencimento: string; valor: number }[] {
  const base = Math.floor(total / quantidade);
  const sobra = total - base * quantidade;
  const [a, m, d] = primeiro.split('-').map(Number) as [number, number, number];
  return Array.from({ length: quantidade }, (_, i) => {
    const alvo = new Date(Date.UTC(a, m - 1 + i, 1));
    const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
    alvo.setUTCDate(Math.min(d, ultimo));
    return { vencimento: alvo.toISOString().slice(0, 10), valor: base + (i === 0 ? sobra : 0) };
  });
}

/** Anotar dívida antiga (7.7): o que a cliente já devia antes do sistema. */
export function SaldoAnterior() {
  const [busca] = useSearchParams();
  const hoje = hojeEmSaoPaulo();
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(null);
  const daUrl = useCliente(busca.get('cliente') ?? undefined);
  const escolhida = cliente ?? (daUrl.data ? { id: daUrl.data.id, nome: daUrl.data.nome } : null);
  const [valor, setValor] = useState<number | null>(null);
  const [data, setData] = useState(hoje);
  const [vencimento, setVencimento] = useState(hoje);
  const [quantas, setQuantas] = useState(1);
  const [obs, setObs] = useState('');
  const [erros, setErros] = useState<{ cliente?: string | undefined; valor?: string | undefined }>({});
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const parcelas = valor ? dividirEmParcelas(valor, quantas, vencimento) : [];

  function revisar(e: SyntheticEvent) {
    e.preventDefault();
    setErro(null);
    const novos: typeof erros = {};
    if (!escolhida) novos.cliente = 'Escolha de quem é a dívida.';
    if (!valor || valor <= 0) novos.valor = 'Escreva quanto ela devia.';
    else if (quantas > valor) novos.valor = 'O valor é pequeno demais para tantas parcelas.';
    setErros(novos);
    if (Object.keys(novos).length === 0) setConfirmar(true);
  }

  async function salvar() {
    if (!escolhida || !valor) return;
    setSalvando(true);
    try {
      await registrarSaldoAnterior(operacao.chave(), { cliente: escolhida.id, valor, data, parcelas, observacoes: obs.trim() || null });
      operacao.renovar();
      await Promise.all([
        consultas.invalidateQueries({ queryKey: ['cliente', escolhida.id] }), consultas.invalidateQueries({ queryKey: ['a-receber'] }),
        consultas.invalidateQueries({ queryKey: ['clientes'] }), consultas.invalidateQueries({ queryKey: ['painel'] }),
      ]);
      void navegar(`/clientes/${escolhida.id}`, { replace: true, state: { aviso: `Dívida antiga de ${formatarDinheiro(valor)} anotada.` } });
    } catch (e) {
      setConfirmar(false);
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Pagina titulo="Anotar dívida antiga" voltar alterado={valor !== null || obs !== ''}
      rodape={<Botao variante="principal" type="submit" form="form-divida" tour="divida-salvar">Anotar dívida</Botao>}>
      <p className="m-0">Use para o que a cliente já devia antes de você usar o sistema.</p>
      <form id="form-divida" noValidate onSubmit={revisar} className="flex max-w-2xl flex-col gap-6">
        {escolhida ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-canto border border-linha bg-superficie p-4">
            <p className="m-0 font-semibold">{escolhida.nome}</p>
            {!busca.get('cliente') && <Botao variante="discreto" onClick={() => { setCliente(null); }}>Trocar cliente</Botao>}
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <BuscaComLista rotulo="De quem é a dívida?" dica="Nome ou telefone" tour="divida-cliente" buscar={buscarClientesVenda} chave={(c) => c.id}
              aoEscolher={(c) => { setCliente({ id: c.id, nome: c.nome }); setErros((x) => ({ ...x, cliente: undefined })); }}
              desenhar={(c) => <span className="font-semibold">{c.nome}</span>} />
            {erros.cliente && <p className="m-0 font-semibold text-perigo">{erros.cliente}</p>}
          </div>
        )}
        <CampoDinheiro rotulo="Quanto ela devia?" valor={valor} erro={erros.valor} tour="divida-valor"
          aoMudar={(v) => { setValor(v); setErros((x) => ({ ...x, valor: undefined })); }} />
        <CampoData rotulo="Quando foi, mais ou menos?" valor={data} aoMudar={setData} hoje={hoje} tour="divida-data" />
        <CampoQuantidade rotulo="Em quantas parcelas ela vai pagar?" valor={quantas} minimo={1} maximo={24} aoMudar={setQuantas} />
        <CampoData rotulo={quantas > 1 ? 'Primeiro vencimento' : 'Vencimento'} valor={vencimento} aoMudar={setVencimento} hoje={hoje} permitirFutura tour="divida-vencimento" />
        {quantas > 1 && parcelas.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1 p-0" data-tour="divida-parcelas">
            {parcelas.map((p, i) => <li key={p.vencimento}>{String(i + 1)}ª: <span className="numeros font-semibold">{formatarDinheiro(p.valor)}</span> · {dataPorExtenso(p.vencimento, hoje)}</li>)}
          </ul>
        )}
        <CampoTexto rotulo="Observação" opcional value={obs} maxLength={500} onChange={(e) => { setObs(e.target.value); }} tour="divida-obs" />
        {erro && <EstadoErro mensagem={erro} />}
      </form>
      <Confirmacao aberta={confirmar} titulo={`Anotar dívida antiga de ${valor ? formatarDinheiro(valor) : ''}?`} textoConfirmar="Anotar dívida" textoVoltar="Voltar"
        ocupado={salvando} aoConfirmar={() => { void salvar(); }} aoVoltar={() => { setConfirmar(false); }}>
        <p>{escolhida?.nome} · {quantas > 1 ? `${String(quantas)} parcelas` : `vence ${vencimento ? dataPorExtenso(vencimento, hoje) : ''}`}</p>
      </Confirmacao>
    </Pagina>
  );
}
