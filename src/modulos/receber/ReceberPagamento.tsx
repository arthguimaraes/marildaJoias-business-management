import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { CampoData } from '../../componentes/CampoData';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoQuantidade } from '../../componentes/CampoQuantidade';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { ErroApp, codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { useCliente, type Cliente } from '../clientes/api';
import { useFormas, type FormaPagamento } from '../vendas/api';
import { preverDistribuicao, registrarRecebimento } from './api';

/** Receber pagamento (7.7): sugere a parcela mais antiga e mostra como o valor vai ser distribuído. */
export function ReceberPagamento() {
  const { clienteId } = useParams();
  const cliente = useCliente(clienteId);
  const formas = useFormas();
  if (cliente.isPending || formas.isPending) return <Pagina titulo="Receber pagamento" voltar><Esqueleto linhas={5} /></Pagina>;
  if (cliente.isError || formas.isError) {
    return (
      <Pagina titulo="Receber pagamento" voltar>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(cliente.error ?? formas.error), 'ler')} aoTentarDeNovo={() => { void cliente.refetch(); void formas.refetch(); }} />
      </Pagina>
    );
  }
  return <Formulario c={cliente.data} formas={formas.data.filter((f) => f.ativa && (f.tipo !== 'credito_cliente' || cliente.data.credito > 0))} />;
}

function Formulario({ c, formas }: { c: Cliente; formas: FormaPagamento[] }) {
  const hoje = hojeEmSaoPaulo();
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const abertas = [...c.parcelas].filter((p) => p.pendente > 0).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.numero - b.numero);
  const maisAntiga = abertas[0]?.pendente ?? null;
  const [valor, setValor] = useState<number | null>(maisAntiga);
  const [forma, setForma] = useState<string | null>(formas.length === 1 ? (formas[0]?.id ?? null) : null);
  const [parcelasCartao, setParcelasCartao] = useState(1);
  const [data, setData] = useState(hoje);
  const [erroValor, setErroValor] = useState<string>();
  const [erroForma, setErroForma] = useState<string>();
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const tipoForma = formas.find((f) => f.id === forma)?.tipo;
  const previa = valor ? preverDistribuicao(abertas, valor) : [];

  if (c.saldo <= 0) {
    return <Pagina titulo="Receber pagamento" voltar><p className="m-0 text-bloco">{c.nome} não deve nada.</p></Pagina>;
  }

  function revisar(e: SyntheticEvent) {
    e.preventDefault();
    setErro(null);
    let ok = true;
    if (!valor || valor <= 0) { setErroValor('Escreva quanto ela pagou.'); ok = false; }
    else if (valor > c.saldo) { setErroValor(acimaDoSaldo(c.saldo)); ok = false; }
    if (!forma) { setErroForma('Escolha como ela pagou.'); ok = false; }
    if (ok) setConfirmar(true);
  }

  async function salvar() {
    if (!valor || !forma) return;
    setSalvando(true);
    try {
      const r = await registrarRecebimento(operacao.chave(), {
        cliente: c.id, venda: null, valor, forma, data, parcelasCartao: tipoForma === 'credito' ? parcelasCartao : null,
      });
      operacao.renovar();
      await Promise.all([
        consultas.invalidateQueries({ queryKey: ['cliente', c.id] }), consultas.invalidateQueries({ queryKey: ['a-receber'] }),
        consultas.invalidateQueries({ queryKey: ['clientes'] }), consultas.invalidateQueries({ queryKey: ['painel'] }),
      ]);
      const resto = r.saldo_restante > 0 ? ` Ainda deve ${formatarDinheiro(r.saldo_restante)}.` : ' Não deve mais nada.';
      void navegar(`/clientes/${c.id}`, { replace: true, state: { aviso: `Pagamento de ${formatarDinheiro(valor)} anotado.${resto}` } });
    } catch (e) {
      setConfirmar(false);
      const codigo = codigoDoErro(e);
      if (codigo === 'VALOR_ACIMA_DO_SALDO') {
        const det = e instanceof ErroApp ? (e.detalhes as { saldo?: number } | undefined) : undefined;
        operacao.renovar();
        setErroValor(acimaDoSaldo(det?.saldo ?? c.saldo));
      } else {
        setErro(mensagemDeErro(codigo));
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Pagina titulo="Receber pagamento" voltar alterado={valor !== maisAntiga || forma !== null}
      rodape={<Botao variante="principal" type="submit" form="form-receber" tour="receber-confirmar">Anotar pagamento</Botao>}>
      <p className="m-0 text-bloco"><span className="font-semibold">{c.nome}</span> deve <span className="numeros font-semibold">{formatarDinheiro(c.saldo)}</span></p>
      <form id="form-receber" noValidate onSubmit={revisar} className="flex max-w-2xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <CampoDinheiro rotulo="Quanto ela pagou?" valor={valor} erro={erroValor} tour="receber-valor"
            aoMudar={(v) => { setValor(v); setErroValor(undefined); }} />
          <div className="flex flex-wrap gap-2">
            {maisAntiga !== null && <Botao type="button" tour="receber-esta-parcela" onClick={() => { setValor(maisAntiga); setErroValor(undefined); }}>Esta parcela ({formatarDinheiro(maisAntiga)})</Botao>}
            <Botao type="button" tour="receber-tudo" onClick={() => { setValor(c.saldo); setErroValor(undefined); }}>Tudo o que deve ({formatarDinheiro(c.saldo)})</Botao>
          </div>
        </div>
        <Escolha rotulo="Como ela pagou?" opcoes={formas.map((f) => ({ valor: f.id, rotulo: f.nome, tour: `receber-forma-${f.tipo}` }))}
          valor={forma} erro={erroForma} tour="receber-forma" aoMudar={(f) => { setForma(f); setErroForma(undefined); }} />
        {tipoForma === 'credito' && <CampoQuantidade rotulo="Em quantas vezes no cartão?" valor={parcelasCartao} minimo={1} maximo={24} aoMudar={setParcelasCartao} />}
        <CampoData rotulo="Quando ela pagou?" valor={data} aoMudar={setData} hoje={hoje} tour="receber-data" />
        {previa.length > 0 && (
          <section className="flex flex-col gap-2 rounded-canto border border-linha bg-superficie p-5" data-tour="receber-previa" aria-live="polite">
            <h2 className="m-0 text-bloco font-semibold">Como vai ficar</h2>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {previa.map((d) => (
                <li key={d.venda_id}><span className="numeros font-semibold">{formatarDinheiro(d.valor)}</span> para {rotuloVenda(c, d.venda_id, d.numero)}</li>
              ))}
            </ul>
            <p className="m-0">Depois disso, ela fica devendo <span className="numeros font-semibold">{formatarDinheiro(Math.max(0, c.saldo - (valor ?? 0)))}</span>.</p>
          </section>
        )}
        {erro && <EstadoErro mensagem={erro} />}
      </form>
      <Confirmacao aberta={confirmar} titulo={`Anotar pagamento de ${valor ? formatarDinheiro(valor) : ''}?`} textoConfirmar="Anotar pagamento" textoVoltar="Voltar"
        ocupado={salvando} aoConfirmar={() => { void salvar(); }} aoVoltar={() => { setConfirmar(false); }}>
        <p>{c.nome} · {dataPorExtenso(data, hoje)}</p>
      </Confirmacao>
    </Pagina>
  );
}

function acimaDoSaldo(saldo: number) {
  return `Ela deve ${formatarDinheiro(saldo)}. Se pagou em dinheiro e teve troco, anote só o que ficou com você.`;
}

function rotuloVenda(c: Cliente, vendaId: string, numero: number) {
  return c.parcelas.find((p) => p.venda_id === vendaId)?.tipo === 'saldo_anterior' ? 'a dívida antiga' : `a venda nº ${String(numero)}`;
}
