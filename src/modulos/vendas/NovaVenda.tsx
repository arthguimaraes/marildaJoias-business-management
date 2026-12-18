import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { BuscaComLista } from '../../componentes/BuscaComLista';
import { CampoData } from '../../componentes/CampoData';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoQuantidade } from '../../componentes/CampoQuantidade';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { formatarTelefone } from '../../dominio/telefone';
import {
  descontoAcimaDoLimite, montarParcelas, payloadVenda, percentualDe, somar, subtotal, valorDoDesconto,
  type Desconto, type LinhaVenda, type ModoPagamento, type Parcela, type PartePaga,
} from '../../dominio/venda';
import { ErroApp, codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { useCliente } from '../clientes/api';
import { buscarClientesVenda, buscarPecas, corrigirVenda, registrarVenda, useVenda, useConfiguracoes, useFormas, type FaltaEstoque, type FormaPagamento } from './api';

const RASCUNHO = 'rascunho-nova-venda-v1';

interface Divisao { chave: string; formaId: string | null; valor: number | null; parcelasCartao: number }

interface Estado {
  linhas: LinhaVenda[];
  desconto: Desconto;
  cliente: { id: string; nome: string } | null;
  semCliente: boolean;
  modo: ModoPagamento | null;
  formaId: string | null;
  parcelasCartao: number;
  dividir: boolean;
  divisao: Divisao[];
  valorAgora: number | null;
  plano: 'uma' | 'parcelas';
  quantidadeParcelas: number;
  primeiraData: string;
  editadas: { assinatura: string; lista: Parcela[] } | null;
  dataVenda: string;
}

function daquiA(dias: number, hoje: string): string {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function vazio(hoje: string): Estado {
  return {
    linhas: [], desconto: null, cliente: null, semCliente: false, modo: null, formaId: null, parcelasCartao: 1, dividir: false,
    divisao: [], valorAgora: null, plano: 'uma', quantidadeParcelas: 2, primeiraData: daquiA(30, hoje), editadas: null, dataVenda: hoje,
  };
}

function lerRascunho(chave: string = RASCUNHO): Estado | null {
  try {
    const t = sessionStorage.getItem(chave);
    return t ? (JSON.parse(t) as Estado) : null;
  } catch {
    return null; // rascunho ilegível: começa do zero
  }
}

type Erros = Partial<Record<'itens' | 'desconto' | 'cliente' | 'modo' | 'forma' | 'valorAgora' | 'divisao' | 'parcelas', string>>;

/** Nova venda (7.5, RF-21 a RF-28). Três blocos; resumo fixo; uma confirmação só. */
export function NovaVenda() {
  const formas = useFormas();
  const config = useConfiguracoes();
  if (formas.isPending || config.isPending) return <Pagina titulo="Nova venda" voltar><Esqueleto /></Pagina>;
  if (formas.isError || config.isError) {
    return (
      <Pagina titulo="Nova venda" voltar>
        <EstadoErro mensagem={mensagemDeErro('SEM_CONEXAO', 'ler')} aoTentarDeNovo={() => { void formas.refetch(); void config.refetch(); }} />
      </Pagina>
    );
  }
  return <Formulario formas={formas.data.filter((f) => f.ativa)} limiteDesconto={config.data.desconto_alerta_percentual} />;
}

/** Correção de venda (RF-35, RN-14, RN-16): abre a venda como nova, com a mesma data. */
export function CorrigirVenda() {
  const { id } = useParams();
  const formas = useFormas();
  const config = useConfiguracoes();
  const venda = useVenda(id);
  const titulo = venda.data ? `Corrigir venda nº ${String(venda.data.numero)}` : 'Corrigir venda';
  if (formas.isPending || config.isPending || venda.isPending) return <Pagina titulo={titulo} voltar><Esqueleto /></Pagina>;
  if (formas.isError || config.isError || venda.isError) {
    return (
      <Pagina titulo={titulo} voltar>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(venda.error ?? formas.error ?? config.error), 'ler')}
          aoTentarDeNovo={() => { void formas.refetch(); void config.refetch(); void venda.refetch(); }} />
      </Pagina>
    );
  }
  const v = venda.data;
  if (v.status === 'cancelada' || v.tem_devolucao) {
    return (
      <Pagina titulo={titulo} voltar>
        <Aviso>{mensagemDeErro(v.tem_devolucao ? 'VENDA_COM_DEVOLUCAO' : 'VENDA_JA_CANCELADA')}</Aviso>
      </Pagina>
    );
  }
  const inicial: Estado = {
    ...vazio(v.data_venda),
    linhas: v.itens.map((i) => ({
      chave: i.id, produtoId: i.produto_id, descricao: i.descricao, quantidade: i.quantidade, precoUnitario: i.preco_unitario,
      disponivel: null, aceitarSemEstoque: true,
    })),
    cliente: v.cliente_id ? { id: v.cliente_id, nome: v.cliente ?? '' } : null,
    semCliente: v.cliente_id === null,
    dataVenda: v.data_venda,
  };
  return <Formulario formas={formas.data.filter((f) => f.ativa)} limiteDesconto={config.data.desconto_alerta_percentual}
    correcao={{ id: v.id, numero: v.numero, inicial }} />;
}

interface Correcao { id: string; numero: number; inicial: Estado }

function Formulario({ formas, limiteDesconto, correcao }: { formas: FormaPagamento[]; limiteDesconto: number; correcao?: Correcao }) {
  const chaveRascunho = correcao ? `rascunho-corrigir-${correcao.id}` : RASCUNHO;
  const tituloPagina = correcao ? `Corrigir venda nº ${String(correcao.numero)}` : 'Nova venda';
  const hoje = hojeEmSaoPaulo();
  const navegar = useNavigate();
  const local = useLocation();
  const [aviso, setAviso] = useState<string | null>((local.state as { aviso?: string } | null)?.aviso ?? null);
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [busca] = useSearchParams();
  const clienteDaUrl = busca.get('cliente');

  const [continuando, setContinuando] = useState(() => !correcao && (lerRascunho()?.linhas.length ?? 0) > 0);
  const [e, setE] = useState<Estado>(() => {
    const base = lerRascunho(chaveRascunho) ?? correcao?.inicial ?? vazio(hoje);
    return clienteDaUrl ? { ...base, cliente: { id: clienteDaUrl, nome: '' }, semCliente: false } : base;
  });
  const [erros, setErros] = useState<Erros>({});
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [mudarData, setMudarData] = useState(e.dataVenda !== hoje);
  const [abrirDesconto, setAbrirDesconto] = useState(e.desconto !== null);
  const [avulsa, setAvulsa] = useState<{ descricao: string; preco: number | null; erro: string | null } | null>(null);

  useEffect(() => { sessionStorage.setItem(chaveRascunho, JSON.stringify(e)); }, [e, chaveRascunho]);

  const ficha = useCliente(e.cliente?.id);
  const fichaDados = ficha.data as (typeof ficha.data & { credito?: number }) | undefined;
  const credito = fichaDados?.credito ?? 0;
  const nomeCliente = e.cliente?.nome || fichaDados?.nome || '';

  const mudar = (parcial: Partial<Estado>) => { setE((x) => ({ ...x, ...parcial })); setErro(null); setErros({}); };

  // ---------- contas ----------
  const sub = subtotal(e.linhas);
  const desconto = valorDoDesconto(sub, e.desconto);
  const total = Math.max(0, sub - desconto);
  const formaDe = (id: string | null) => formas.find((f) => f.id === id);
  const pagos: PartePaga[] = total === 0 || e.modo === 'depois' || e.modo === null ? []
    : e.modo === 'tudo'
      ? e.dividir
        ? e.divisao.map((d) => ({ formaId: d.formaId ?? '', valor: d.valor ?? 0, parcelasCartao: formaDe(d.formaId)?.tipo === 'credito' ? d.parcelasCartao : null }))
        : [{ formaId: e.formaId ?? '', valor: total, parcelasCartao: formaDe(e.formaId)?.tipo === 'credito' ? e.parcelasCartao : null }]
      : [{ formaId: e.formaId ?? '', valor: e.valorAgora ?? 0, parcelasCartao: formaDe(e.formaId)?.tipo === 'credito' ? e.parcelasCartao : null }];
  const pagoAgora = somar(pagos);
  const resto = Math.max(0, total - pagoAgora);
  const assinatura = `${String(resto)}|${String(e.quantidadeParcelas)}|${e.primeiraData}`;
  const parcelas: Parcela[] = resto === 0 || e.modo === 'tudo' ? []
    : e.plano === 'uma' ? [{ vencimento: e.primeiraData, valor: resto }]
      : e.editadas?.assinatura === assinatura ? e.editadas.lista
        : resto >= e.quantidadeParcelas ? montarParcelas(resto, e.quantidadeParcelas, e.primeiraData) : [];
  const usoCredito = pagos.filter((p) => formaDe(p.formaId)?.tipo === 'credito_cliente').reduce((s, p) => s + p.valor, 0);
  const formasVisiveis = formas.filter((f) => f.tipo !== 'credito_cliente' || (e.cliente && credito > 0));
  const opcoesForma = formasVisiveis.map((f) => ({
    valor: f.id, rotulo: f.tipo === 'credito_cliente' ? `${f.nome} (${formatarDinheiro(credito)})` : f.nome, tour: `venda-forma-${f.tipo}`,
  }));

  // Peças pedidas além do estoque, somando linhas do mesmo produto (RN-03).
  const pedidoPorProduto = new Map<string, number>();
  for (const l of e.linhas) if (l.produtoId) pedidoPorProduto.set(l.produtoId, (pedidoPorProduto.get(l.produtoId) ?? 0) + l.quantidade);
  const semEstoque = (l: LinhaVenda) => l.produtoId !== null && l.disponivel !== null && (pedidoPorProduto.get(l.produtoId) ?? 0) > l.disponivel;
  const pendentesDeEstoque = e.linhas.filter((l) => semEstoque(l) && !l.aceitarSemEstoque);

  // ---------- ações das peças ----------
  function porPeca(p: { id: string; nome: string; tamanho: string | null; preco_venda: number; quantidade: number }) {
    setContinuando(false);
    setE((x) => {
      const existente = x.linhas.find((l) => l.produtoId === p.id);
      if (existente) return { ...x, linhas: x.linhas.map((l) => (l === existente ? { ...l, quantidade: l.quantidade + 1, disponivel: p.quantidade } : l)) };
      const descricao = p.tamanho ? `${p.nome} · ${p.tamanho}` : p.nome;
      return { ...x, linhas: [...x.linhas, { chave: crypto.randomUUID(), produtoId: p.id, descricao, quantidade: 1, precoUnitario: p.preco_venda, disponivel: p.quantidade, aceitarSemEstoque: false }] };
    });
    setErros({});
    setErro(null);
  }
  function porAvulsa() {
    if (!avulsa) return;
    if (avulsa.descricao.trim().length < 1) { setAvulsa({ ...avulsa, erro: 'Escreva o nome da peça.' }); return; }
    if (!avulsa.preco || avulsa.preco <= 0) { setAvulsa({ ...avulsa, erro: 'Escreva o preço da peça.' }); return; }
    const linha: LinhaVenda = { chave: crypto.randomUUID(), produtoId: null, descricao: avulsa.descricao.trim(), quantidade: 1, precoUnitario: avulsa.preco, disponivel: null, aceitarSemEstoque: false };
    mudar({ linhas: [...e.linhas, linha] });
    setAvulsa(null);
  }
  const mudarLinha = (chave: string, parcial: Partial<LinhaVenda>) => { mudar({ linhas: e.linhas.map((l) => (l.chave === chave ? { ...l, ...parcial } : l)) }); };

  // ---------- validar e salvar ----------
  function validar(): Erros {
    const r: Erros = {};
    if (e.linhas.length === 0) r.itens = 'Escolha pelo menos uma peça.';
    else if (pendentesDeEstoque.length > 0) r.itens = 'Confira o estoque das peças marcadas antes de confirmar.';
    if (desconto > sub) r.desconto = 'O desconto não pode passar do valor da venda.';
    if (total > 0) {
      if (!e.modo) r.modo = 'Escolha como ela vai pagar.';
      else if (e.modo === 'tudo' && e.dividir) {
        if (e.divisao.some((d) => !d.formaId || !d.valor)) r.divisao = 'Escolha a forma e o valor de cada parte.';
        else if (pagoAgora !== total) r.divisao = pagoAgora < total ? `Faltam ${formatarDinheiro(total - pagoAgora)} para fechar o total.` : `Passou ${formatarDinheiro(pagoAgora - total)} do total.`;
      } else if (e.modo !== 'depois' && !e.formaId) r.forma = 'Escolha a forma de pagamento.';
      if (e.modo === 'parte' && (!e.valorAgora || e.valorAgora >= total)) r.valorAgora = `Escreva quanto ela pagou agora, menos que ${formatarDinheiro(total)}.`;
      if (resto > 0 && e.modo !== 'tudo') {
        if (parcelas.length === 0) r.parcelas = `Para ${String(e.quantidadeParcelas)} parcelas, o valor precisa ser maior. Escolha menos parcelas.`;
        else if (somar(parcelas) !== resto) r.parcelas = `As parcelas precisam somar ${formatarDinheiro(resto)}. Agora somam ${formatarDinheiro(somar(parcelas))}.`;
        else if (parcelas.some((p) => p.vencimento < e.dataVenda)) r.parcelas = 'Os vencimentos precisam ser depois da data da venda.';
      }
      if (usoCredito > credito) r.forma = `A cliente tem ${formatarDinheiro(credito)} de crédito.`;
    }
    if (resto > 0 && !e.cliente) r.cliente = 'Para deixar fiado, escolha a cliente.';
    if (usoCredito > 0 && !e.cliente) r.cliente = 'Para usar crédito, escolha a cliente.';
    return r;
  }

  function pedirConfirmacao() {
    const r = validar();
    setErros(r);
    if (Object.keys(r).length > 0) {
      requestAnimationFrame(() => {
        const alvo = document.querySelector<HTMLElement>('[data-erro="sim"]');
        alvo?.scrollIntoView({ block: 'center' });
        alvo?.focus();
      });
      return;
    }
    setConfirmando(true);
  }

  async function salvar() {
    setSalvando(true);
    setErro(null);
    try {
      const dados = payloadVenda({
        linhas: e.linhas, desconto: e.desconto, clienteId: e.cliente?.id ?? null, dataVenda: e.dataVenda, hoje, pagos, parcelas, total,
      });
      const r = correcao
        ? await corrigirVenda(operacao.chave(), correcao.id, dados)
        : await registrarVenda(operacao.chave(), dados);
      operacao.renovar();
      sessionStorage.removeItem(chaveRascunho);
      for (const k of ['produtos', 'produto', 'clientes', 'cliente', 'painel', 'vendas', 'venda', 'a-receber']) void consultas.invalidateQueries({ queryKey: [k] });
      void navegar(`/vendas/${r.id}/salva`, { replace: true });
    } catch (falha) {
      setSalvando(false);
      setConfirmando(false);
      const codigo = codigoDoErro(falha);
      if (codigo === 'SEM_ESTOQUE' && falha instanceof ErroApp && Array.isArray(falha.detalhes)) {
        // O estoque mudou desde a busca: atualiza o que a tela sabe e pede a confirmação da peça.
        const faltas = falha.detalhes as FaltaEstoque[];
        setE((x) => ({ ...x, linhas: x.linhas.map((l) => { const f = faltas.find((y) => y.produto_id === l.produtoId); return f ? { ...l, disponivel: f.disponivel, aceitarSemEstoque: false } : l; }) }));
        operacao.renovar(); // o pedido vai mudar (confirmação da peça)
        setErros({ itens: 'Confira o estoque das peças marcadas antes de confirmar.' });
        return;
      }
      if (codigo === 'TOTAL_MUDOU' && falha instanceof ErroApp) {
        const novo = (falha.detalhes as { total?: number } | undefined)?.total;
        setErro(novo === undefined ? mensagemDeErro(codigo) : `O total ficou ${formatarDinheiro(novo)}. Confira e confirme de novo.`);
        return;
      }
      setErro(mensagemDeErro(codigo));
    }
  }

  const descontoAlto = descontoAcimaDoLimite(sub, desconto, limiteDesconto);
  const marcar = (k: keyof Erros) => (erros[k] ? { 'data-erro': 'sim' as const, tabIndex: -1 } : {});

  const resumo = (
    <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 numeros">
      <dt>Total</dt><dd className="m-0 text-right font-semibold" data-tour="venda-total">{formatarDinheiro(total)}</dd>
      {e.modo && e.modo !== 'tudo' && total > 0 && <>
        <dt>Paga agora</dt><dd className="m-0 text-right">{formatarDinheiro(pagoAgora)}</dd>
        <dt>Fica devendo</dt><dd className="m-0 text-right font-semibold">{formatarDinheiro(resto)}</dd>
      </>}
    </dl>
  );

  return (
    <Pagina titulo={tituloPagina} voltar alterado={e.linhas.length > 0 && !salvando}
      rodape={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          <div className="lg:hidden">{resumo}</div>
          <Botao variante="principal" onClick={pedirConfirmacao} tour="venda-confirmar">{correcao ? 'Confirmar correção' : 'Confirmar venda'}</Botao>
        </div>
      }>
      {aviso && <Aviso tom="sucesso" aoFechar={() => { setAviso(null); }}>{aviso}</Aviso>}
      {continuando && (
        <Aviso tom="info" acao={{ rotulo: 'Começar outra venda', aoClicar: () => { sessionStorage.removeItem(RASCUNHO); setE(vazio(hoje)); setContinuando(false); } }}
          aoFechar={() => { setContinuando(false); }}>
          Continuando a venda que você começou.
        </Aviso>
      )}
      {erro && <p role="alert" className="m-0 rounded-canto border-2 border-perigo bg-perigo-fundo p-4 font-semibold text-perigo">{erro}</p>}

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="flex flex-col gap-8">
          {/* 1 · Peças */}
          <Bloco numero={1} titulo="O que ela vai levar?" tour="venda-pecas">
            <BuscaComLista rotulo="Buscar peça" dica="Nome ou código da peça" focoAutomatico tour="venda-busca-peca"
              buscar={buscarPecas} chave={(p) => p.id} aoEscolher={porPeca}
              desenhar={(p) => (
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span><span className="font-semibold">{p.nome}</span>{p.tamanho ? ` · ${p.tamanho}` : ''}</span>
                  <span className="numeros">{formatarDinheiro(p.preco_venda)} · {p.quantidade === 0 ? 'Acabou' : `${String(p.quantidade)} em estoque`}</span>
                </span>
              )} />
            {avulsa ? (
              <div className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-4">
                <CampoTexto rotulo="Nome da peça" value={avulsa.descricao} maxLength={120} autoFocus
                  onChange={(x) => { setAvulsa({ ...avulsa, descricao: x.target.value, erro: null }); }} ajuda="Peça que não está no cadastro. Não mexe no estoque." />
                <CampoDinheiro rotulo="Preço" valor={avulsa.preco} aoMudar={(c) => { setAvulsa({ ...avulsa, preco: c, erro: null }); }} erro={avulsa.erro ?? undefined} />
                <div className="flex flex-wrap gap-3">
                  <Botao variante="principal" onClick={porAvulsa}>Pôr na venda</Botao>
                  <Botao variante="discreto" onClick={() => { setAvulsa(null); }}>Desistir desta peça</Botao>
                </div>
              </div>
            ) : (
              <Botao variante="discreto" className="self-start" tour="venda-avulsa" onClick={() => { setAvulsa({ descricao: '', preco: null, erro: null }); }}>Peça não cadastrada</Botao>
            )}

            {e.linhas.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Peças da venda">
                {e.linhas.map((l) => (
                  <li key={l.chave} className={`flex flex-col gap-2 rounded-canto border bg-superficie p-3 ${semEstoque(l) && !l.aceitarSemEstoque ? 'border-2 border-aviso' : 'border-linha'}`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="min-w-40 flex-1 font-semibold">{l.descricao}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" className="min-h-12 min-w-12 rounded-canto border-2 border-marca bg-superficie text-bloco font-semibold text-marca disabled:opacity-50"
                          aria-label={`Diminuir quantidade de ${l.descricao}`} disabled={l.quantidade <= 1} onClick={() => { mudarLinha(l.chave, { quantidade: l.quantidade - 1 }); }}>−</button>
                        <span className="min-w-10 text-center numeros" aria-live="polite" aria-label={`Quantidade: ${String(l.quantidade)}`}>{l.quantidade}</span>
                        <button type="button" className="min-h-12 min-w-12 rounded-canto border-2 border-marca bg-superficie text-bloco font-semibold text-marca"
                          aria-label={`Aumentar quantidade de ${l.descricao}`} onClick={() => { mudarLinha(l.chave, { quantidade: Math.min(9999, l.quantidade + 1) }); }}>+</button>
                      </div>
                      <span className="min-w-24 text-right numeros">{formatarDinheiro(l.quantidade * l.precoUnitario)}</span>
                      <Botao variante="discreto" aria-label={`Tirar ${l.descricao} da venda`} onClick={() => { mudar({ linhas: e.linhas.filter((x) => x.chave !== l.chave) }); }}>Tirar</Botao>
                    </div>
                    {semEstoque(l) && (
                      <div className="flex flex-col gap-2 text-aviso">
                        <p className="m-0 font-semibold">
                          {l.disponivel === 0 ? 'No sistema, esta peça acabou.' : `No sistema, só tem ${String(l.disponivel)}.`}
                        </p>
                        <label className="flex min-h-12 items-center gap-3 text-texto">
                          <input type="checkbox" className="size-6" checked={l.aceitarSemEstoque}
                            onChange={(x) => { mudar({ linhas: e.linhas.map((y) => (y.produtoId === l.produtoId ? { ...y, aceitarSemEstoque: x.target.checked } : y)) }); }} />
                          A peça está aqui. Vender assim mesmo e corrigir o estoque.
                        </label>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {erros.itens && <p {...marcar('itens')} className="m-0 font-semibold text-perigo">{erros.itens}</p>}

            {e.linhas.length > 0 && (abrirDesconto ? (
              <CampoDescontoVenda desconto={e.desconto} subtotal={sub} erro={erros.desconto}
                aoMudar={(d) => { mudar({ desconto: d }); }} aoTirar={() => { mudar({ desconto: null }); setAbrirDesconto(false); }} />
            ) : (
              <Botao variante="discreto" className="self-start" tour="venda-desconto" onClick={() => { setAbrirDesconto(true); }}>Dar desconto</Botao>
            ))}
          </Bloco>

          {/* 2 · Cliente */}
          <Bloco numero={2} titulo="Para quem?" tour="venda-cliente">
            {e.cliente ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-canto border border-linha bg-superficie p-4">
                <div>
                  <p className="m-0 font-semibold">{nomeCliente || 'Carregando cliente…'}</p>
                  {credito > 0 && <p className="m-0 text-texto-2">Tem {formatarDinheiro(credito)} de crédito</p>}
                </div>
                <Botao variante="discreto" onClick={() => { mudar({ cliente: null, formaId: formaDe(e.formaId)?.tipo === 'credito_cliente' ? null : e.formaId }); }}>Trocar cliente</Botao>
              </div>
            ) : e.semCliente ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-canto border border-linha bg-superficie p-4">
                <p className="m-0 font-semibold">Venda sem cliente</p>
                <Botao variante="discreto" onClick={() => { mudar({ semCliente: false }); }}>Escolher cliente</Botao>
              </div>
            ) : (
              <>
                <BuscaComLista rotulo="Buscar cliente" dica="Nome ou telefone" tour="venda-busca-cliente" buscar={buscarClientesVenda} chave={(c) => c.id}
                  aoEscolher={(c) => { mudar({ cliente: { id: c.id, nome: c.nome }, semCliente: false }); }}
                  desenhar={(c) => (
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{c.nome}</span>
                      <span className="text-texto-2">{c.whatsapp ?? c.telefone ? formatarTelefone(c.whatsapp ?? c.telefone ?? '') : ''}{c.saldo > 0 ? ` · deve ${formatarDinheiro(c.saldo)}` : ''}</span>
                    </span>
                  )} />
                <div className="flex flex-wrap gap-3">
                  <Botao variante="secundario" tour="venda-cliente-nova" onClick={() => { void navegar('/clientes/novo?para=venda'); }}>Cliente nova</Botao>
                  <Botao variante="secundario" tour="venda-sem-cliente" onClick={() => { mudar({ semCliente: true }); }}>Venda sem cliente</Botao>
                </div>
              </>
            )}
            {erros.cliente && <p {...marcar('cliente')} className="m-0 font-semibold text-perigo">{erros.cliente}</p>}
          </Bloco>

          {/* 3 · Pagamento */}
          <Bloco numero={3} titulo="Como ela vai pagar?" tour="venda-pagamento">
            {total === 0 && e.linhas.length > 0 ? <p className="m-0">Com este desconto, não há nada a pagar.</p> : <>
              <div {...marcar('modo')}>
                <Escolha rotulo="Pagamento" valor={e.modo} erro={erros.modo} tour="venda-modo"
                  opcoes={[{ valor: 'tudo', rotulo: 'Pagou tudo agora' }, { valor: 'parte', rotulo: 'Pagou uma parte' }, { valor: 'depois', rotulo: 'Vai pagar depois' }] as const}
                  aoMudar={(m) => { mudar({ modo: m }); }} />
              </div>

              {e.modo === 'parte' && (
                <div {...marcar('valorAgora')}>
                  <CampoDinheiro rotulo="Quanto ela pagou agora?" valor={e.valorAgora} erro={erros.valorAgora} tour="venda-valor-agora"
                    aoMudar={(c) => { mudar({ valorAgora: c }); }} />
                </div>
              )}

              {(e.modo === 'parte' || (e.modo === 'tudo' && !e.dividir)) && (
                <div {...marcar('forma')} className="flex flex-col gap-3">
                  <Escolha rotulo="Forma" valor={e.formaId} opcoes={opcoesForma} erro={erros.forma} aoMudar={(f) => { mudar({ formaId: f }); }} />
                  {formaDe(e.formaId)?.tipo === 'credito' && (
                    <CampoQuantidade rotulo="Em quantas vezes no cartão?" valor={e.parcelasCartao} minimo={1} maximo={24}
                      ajuda="Só para anotar. Para você, a venda está paga." aoMudar={(n) => { mudar({ parcelasCartao: n }); }} />
                  )}
                </div>
              )}

              {e.modo === 'tudo' && (e.dividir ? (
                <div {...marcar('divisao')} className="flex flex-col gap-3">
                  {e.divisao.map((d, i) => (
                    <fieldset key={d.chave} className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-4">
                      <legend className="px-1 font-semibold">Parte {i + 1}</legend>
                      <Escolha rotulo="Forma" valor={d.formaId} opcoes={opcoesForma}
                        aoMudar={(f) => { mudar({ divisao: e.divisao.map((x) => (x.chave === d.chave ? { ...x, formaId: f } : x)) }); }} />
                      <CampoDinheiro rotulo="Valor" valor={d.valor} aoMudar={(c) => { mudar({ divisao: e.divisao.map((x) => (x.chave === d.chave ? { ...x, valor: c } : x)) }); }} />
                      {e.divisao.length > 2 && (
                        <Botao variante="discreto" className="self-start" onClick={() => { mudar({ divisao: e.divisao.filter((x) => x.chave !== d.chave) }); }}>Tirar esta parte</Botao>
                      )}
                    </fieldset>
                  ))}
                  <p className="m-0 numeros">
                    {pagoAgora === total ? 'As partes fecham o total.' : pagoAgora < total ? `Falta dividir ${formatarDinheiro(total - pagoAgora)}.` : `Passou ${formatarDinheiro(pagoAgora - total)} do total.`}
                  </p>
                  {erros.divisao && <p className="m-0 font-semibold text-perigo">{erros.divisao}</p>}
                  <div className="flex flex-wrap gap-3">
                    <Botao variante="secundario" onClick={() => { mudar({ divisao: [...e.divisao, { chave: crypto.randomUUID(), formaId: null, valor: null, parcelasCartao: 1 }] }); }}>Pôr outra forma</Botao>
                    <Botao variante="discreto" onClick={() => { mudar({ dividir: false, divisao: [] }); }}>Usar uma forma só</Botao>
                  </div>
                </div>
              ) : (
                <Botao variante="discreto" className="self-start" tour="venda-dividir"
                  onClick={() => { mudar({ dividir: true, divisao: [{ chave: crypto.randomUUID(), formaId: e.formaId, valor: null, parcelasCartao: 1 }, { chave: crypto.randomUUID(), formaId: null, valor: null, parcelasCartao: 1 }] }); }}>
                  Usar mais de uma forma
                </Botao>
              ))}

              {(e.modo === 'parte' || e.modo === 'depois') && resto > 0 && (
                <div {...marcar('parcelas')} className="flex flex-col gap-4 rounded-canto border border-linha bg-superficie p-4" data-tour="venda-plano">
                  <Escolha rotulo={`Como vai pagar os ${formatarDinheiro(resto)}?`} valor={e.plano}
                    opcoes={[{ valor: 'uma', rotulo: 'De uma vez' }, { valor: 'parcelas', rotulo: 'Em parcelas' }] as const} aoMudar={(p) => { mudar({ plano: p }); }} />
                  {e.plano === 'parcelas' && (
                    <CampoQuantidade rotulo="Quantas parcelas?" valor={e.quantidadeParcelas} minimo={2} maximo={12} aoMudar={(n) => { mudar({ quantidadeParcelas: n }); }} />
                  )}
                  <CampoData rotulo={e.plano === 'uma' ? 'Quando ela vai pagar?' : 'Data da primeira parcela'} valor={e.primeiraData} hoje={hoje} permitirFutura
                    aoMudar={(d) => { mudar({ primeiraData: d }); }} />
                  {e.plano === 'parcelas' && parcelas.length > 0 && (
                    <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-label="Parcelas">
                      {parcelas.map((p, i) => {
                        const editar = (parcial: Partial<Parcela>) => { mudar({ editadas: { assinatura, lista: parcelas.map((x, j) => (j === i ? { ...x, ...parcial } : x)) } }); };
                        return (
                          <li key={`${assinatura}-${String(i)}`} className="grid gap-3 border-t border-linha pt-3 sm:grid-cols-2">
                            <CampoData rotulo={`${String(i + 1)}ª parcela: vencimento`} valor={p.vencimento} hoje={hoje} permitirFutura aoMudar={(d) => { editar({ vencimento: d }); }} />
                            <CampoDinheiro rotulo={`${String(i + 1)}ª parcela: valor`} valor={p.valor} aoMudar={(c) => { editar({ valor: c ?? 0 }); }} />
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  {erros.parcelas && <p className="m-0 font-semibold text-perigo">{erros.parcelas}</p>}
                </div>
              )}
            </>}

            <div className="flex flex-col gap-2">
              {correcao ? (
                <p className="m-0">Data: <strong>{dataPorExtenso(e.dataVenda, hoje)}</strong> (a correção mantém a data da venda)</p>
              ) : mudarData ? (
                <CampoData rotulo="Data da venda" valor={e.dataVenda} hoje={hoje} aoMudar={(d) => { mudar({ dataVenda: d }); }} />
              ) : (
                <p className="m-0 flex flex-wrap items-center gap-3">
                  <span>Data: <strong>Hoje</strong></span>
                  <Botao variante="discreto" tour="venda-mudar-data" onClick={() => { setMudarData(true); }}>Mudar a data</Botao>
                </p>
              )}
            </div>
          </Bloco>
        </div>

        <aside className="hidden lg:block" aria-label="Resumo da venda">
          <div className="sticky top-4 flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
            <h2 className="m-0 text-bloco font-semibold">Resumo</h2>
            <p className="m-0 text-texto-2">{e.linhas.length === 0 ? 'Nenhuma peça ainda.' : `${String(e.linhas.reduce((s, l) => s + l.quantidade, 0))} peça(s)`}</p>
            {desconto > 0 && <p className="m-0 numeros">Desconto: {formatarDinheiro(desconto)}</p>}
            {resumo}
          </div>
        </aside>
      </div>

      <Confirmacao aberta={confirmando} titulo={correcao ? `Confirmar correção da venda nº ${String(correcao.numero)}` : 'Confirmar venda'} textoConfirmar={correcao ? 'Confirmar correção' : 'Confirmar'} textoVoltar="Voltar e mudar"
        ocupado={salvando} aoVoltar={() => { setConfirmando(false); }} aoConfirmar={() => { void salvar(); }}>
        <div className="flex flex-col gap-3">
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {e.linhas.map((l) => (
              <li key={l.chave} className="flex justify-between gap-4 numeros">
                <span>{l.quantidade > 1 ? `${String(l.quantidade)} × ` : ''}{l.descricao}</span><span>{formatarDinheiro(l.quantidade * l.precoUnitario)}</span>
              </li>
            ))}
          </ul>
          {desconto > 0 && (
            <p className={`m-0 numeros ${descontoAlto ? 'rounded-canto border-2 border-aviso bg-aviso-fundo p-3 font-semibold text-aviso' : ''}`}>
              {descontoAlto ? `Desconto de ${formatarDinheiro(desconto)} (${String(percentualDe(desconto, sub))}%). Está certo?` : `Desconto: ${formatarDinheiro(desconto)}`}
            </p>
          )}
          <p className="m-0">Para: <strong>{e.cliente ? nomeCliente : 'venda sem cliente'}</strong>{e.dataVenda !== hoje ? ` · data ${dataPorExtenso(e.dataVenda, hoje)}` : ''}</p>
          <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 numeros">
            <dt className="font-semibold">Total</dt><dd className="m-0 text-right font-semibold">{formatarDinheiro(total)}</dd>
            <dt>Pagou</dt><dd className="m-0 text-right">{formatarDinheiro(pagoAgora)}</dd>
            <dt>Falta</dt><dd className="m-0 text-right">{formatarDinheiro(resto)}</dd>
          </dl>
          {parcelas.length > 0 && (
            <ul className="m-0 list-none p-0 text-texto-2">
              {parcelas.map((p, i) => <li key={`${p.vencimento}-${String(i)}`} className="numeros">{parcelas.length > 1 ? `${String(i + 1)}ª parcela: ` : 'Vence: '}{formatarDinheiro(p.valor)} em {dataPorExtenso(p.vencimento, hoje)}</li>)}
            </ul>
          )}
        </div>
      </Confirmacao>
    </Pagina>
  );
}

function Bloco({ numero, titulo, tour, children }: { numero: number; titulo: string; tour: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4" data-tour={tour} aria-labelledby={`bloco-${String(numero)}`}>
      <h2 id={`bloco-${String(numero)}`} className="m-0 flex items-center gap-3 text-bloco font-semibold">
        <span aria-hidden="true" className="inline-flex size-9 items-center justify-center rounded-full bg-marca-suave text-marca-forte">{numero}</span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/** Desconto em reais ou porcentagem, sobre a venda inteira (RF-24). */
function CampoDescontoVenda({ desconto, subtotal: sub, erro, aoMudar, aoTirar }: {
  desconto: Desconto; subtotal: number; erro: string | undefined; aoMudar: (d: Desconto) => void; aoTirar: () => void;
}) {
  const [tipo, setTipo] = useState<'valor' | 'percentual'>(desconto?.tipo ?? 'valor');
  const [texto, setTexto] = useState(desconto?.tipo === 'percentual' ? String(desconto.pontosBase / 100).replace('.', ',') : '');
  const [erroLocal, setErroLocal] = useState<string | undefined>();
  function lerPercentual(t: string) {
    setTexto(t);
    const n = Number(t.replace(',', '.').replace('%', '').trim());
    if (t.trim() === '') { setErroLocal(undefined); aoMudar(null); return; }
    if (!Number.isFinite(n) || n <= 0 || n > 100) { setErroLocal('Escreva uma porcentagem entre 1 e 100. Exemplo: 10'); aoMudar(null); return; }
    setErroLocal(undefined);
    aoMudar({ tipo: 'percentual', pontosBase: Math.round(n * 100) });
  }
  return (
    <div className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-4" data-tour="venda-desconto" {...(erro ? { 'data-erro': 'sim', tabIndex: -1 } : {})}>
      <Escolha rotulo="Desconto" valor={tipo} opcoes={[{ valor: 'valor', rotulo: 'Em reais' }, { valor: 'percentual', rotulo: 'Em porcentagem' }] as const}
        aoMudar={(t) => { setTipo(t); setTexto(''); setErroLocal(undefined); aoMudar(null); }} />
      {tipo === 'valor' ? (
        <CampoDinheiro key="valor" rotulo="Valor do desconto" valor={desconto?.tipo === 'valor' ? desconto.valor : null} erro={erro}
          aoMudar={(c) => { aoMudar(c ? { tipo: 'valor', valor: c } : null); }} />
      ) : (
        <CampoTexto key="percentual" rotulo="Porcentagem do desconto" inputMode="decimal" value={texto} erro={erroLocal ?? erro}
          ajuda={desconto?.tipo === 'percentual' ? `Dá ${formatarDinheiro(valorDoDesconto(sub, desconto))}.` : 'Exemplo: 10 para 10%'}
          onChange={(x) => { lerPercentual(x.target.value); }} />
      )}
      <Botao variante="discreto" className="self-start" onClick={aoTirar}>Tirar o desconto</Botao>
    </div>
  );
}
