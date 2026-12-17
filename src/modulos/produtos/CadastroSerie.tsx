import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, useSyncExternalStore, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoQuantidade } from '../../componentes/CampoQuantidade';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { salvarProduto, useCategorias } from './api';
import { CampoFoto, type FotoEscolhida } from './CampoFoto';
import { EscolhaFornecedor } from './EscolhaFornecedor';
import { enviarFoto } from './foto';
import { CampoComSugestoes, EscolhaCategoria, lembrarCategoria, ultimaCategoria } from './partes';

interface Comum { categoria: string | null; fornecedor: string | null; material: string }
interface Salva { id: string; nome: string; preco: number; quantidade: number; foto: 'sem' | 'enviando' | 'ok' | 'falhou'; arquivo: FotoEscolhida | null }

/**
 * A série vive fora da tela: "Corrigir" abre outra tela, e ao voltar a lista de salvas e as fotos em
 * envio continuam lá. Some ao recarregar a página (nada aqui é dado do negócio: tudo já foi salvo).
 */
const memoria: { comum: Comum; comecou: boolean; salvas: Salva[] } = { comum: { categoria: null, fornecedor: null, material: '' }, comecou: false, salvas: [] };
const ouvintes = new Set<() => void>();
function avisar() { for (const o of ouvintes) o(); }
function assinar(o: () => void) { ouvintes.add(o); return () => { ouvintes.delete(o); }; }
function trocarSalvas(f: (s: Salva[]) => Salva[]) { memoria.salvas = f(memoria.salvas); avisar(); }
function useSalvas(): Salva[] { return useSyncExternalStore(assinar, () => memoria.salvas); }

/**
 * Cadastro em série (7.3, RF-11): escolhe uma vez a categoria (e, se quiser, fornecedor e material);
 * depois, para cada peça, nome, preço e quantidade. A foto sobe em segundo plano e não trava a próxima.
 */
export function CadastroSerie() {
  const categorias = useCategorias();
  const [comum, setComumLocal] = useState<Comum>(() => (memoria.comecou ? memoria.comum : { categoria: ultimaCategoria(), fornecedor: null, material: '' }));
  const [comecou, setComecouLocal] = useState(memoria.comecou);
  const setComum = (f: (c: Comum) => Comum) => { setComumLocal((c) => { const n = f(c); memoria.comum = n; return n; }); };
  const setComecou = (v: boolean) => { memoria.comecou = v; setComecouLocal(v); };
  const [erroCategoria, setErroCategoria] = useState<string | undefined>();

  if (categorias.isPending) return <Pagina titulo="Cadastrar em série" voltar><Esqueleto /></Pagina>;
  if (categorias.isError) {
    return <Pagina titulo="Cadastrar em série" voltar><EstadoErro mensagem={mensagemDeErro(codigoDoErro(categorias.error), 'ler')} aoTentarDeNovo={() => { void categorias.refetch(); }} /></Pagina>;
  }
  const nomeCategoria = categorias.data.find((c) => c.id === comum.categoria)?.nome ?? '';

  if (!comecou) {
    return (
      <Pagina titulo="Cadastrar em série" voltar
        rodape={<Botao variante="principal" tour="serie-comecar" onClick={() => {
          if (!comum.categoria) { setErroCategoria('Escolha a categoria.'); return; }
          lembrarCategoria(comum.categoria);
          setComecou(true);
        }}>Começar a cadastrar</Botao>}>
        <p className="m-0">Para quando você tem as peças na mão. Escolha uma vez o que elas têm em comum.</p>
        <div className="flex max-w-2xl flex-col gap-6">
          <div data-tour="serie-categoria"><EscolhaCategoria categorias={categorias.data} valor={comum.categoria} erro={erroCategoria}
            aoMudar={(c) => { setComum((x) => ({ ...x, categoria: c })); setErroCategoria(undefined); }} /></div>
          <EscolhaFornecedor valor={comum.fornecedor} aoMudar={(f) => { setComum((x) => ({ ...x, fornecedor: f })); }} />
          <CampoComSugestoes campo="material" rotulo="Material" opcional value={comum.material}
            onChange={(e) => { setComum((x) => ({ ...x, material: e.target.value })); }} ajuda="Exemplo: ouro 18k, prata" />
        </div>
      </Pagina>
    );
  }
  return <Serie comum={comum} nomeCategoria={nomeCategoria} aoTrocar={() => { setComecou(false); }} />;
}

function Serie({ comum, nomeCategoria, aoTrocar }: { comum: Comum; nomeCategoria: string; aoTrocar: () => void }) {
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const nomeRef = useRef<HTMLInputElement>(null);
  const [rodada, setRodada] = useState(0);
  const [nome, setNome] = useState('');
  const [preco, setPreco] = useState<number | null>(null);
  const [quantidade, setQuantidade] = useState(1);
  const [foto, setFoto] = useState<FotoEscolhida | null>(null);
  const [erros, setErros] = useState<{ nome?: string | undefined; preco?: string | undefined }>({});
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const salvas = useSalvas();
  const setSalvas = trocarSalvas;
  const alterado = nome !== '' || preco !== null || foto !== null;

  function marcarFoto(id: string, estado: Salva['foto']) {
    setSalvas((lista) => lista.map((s) => (s.id === id ? { ...s, foto: estado, arquivo: estado === 'ok' ? null : s.arquivo } : s)));
  }

  function subirFoto(id: string, arquivo: FotoEscolhida) {
    marcarFoto(id, 'enviando');
    enviarFoto(id, arquivo.reduzida).then(
      () => { marcarFoto(id, 'ok'); URL.revokeObjectURL(arquivo.previa); void consultas.invalidateQueries({ queryKey: ['produtos'] }); },
      (e: unknown) => { console.error(e); marcarFoto(id, 'falhou'); },
    );
  }

  async function salvar(e: SyntheticEvent) {
    e.preventDefault();
    const encontrados: typeof erros = {};
    if (nome.trim().length < 2) encontrados.nome = nome.trim() === '' ? 'Falta o nome do produto.' : 'Escreva um nome com pelo menos 2 letras.';
    if (preco === null || preco <= 0) encontrados.preco = 'Falta o preço de venda.';
    setErros(encontrados);
    if (Object.keys(encontrados).length > 0) { document.querySelector<HTMLElement>('#form-serie [aria-invalid="true"]')?.focus(); return; }
    setSalvando(true);
    setErro(null);
    try {
      const r = await salvarProduto(operacao.chave(), {
        nome: nome.trim(), categoria_id: comum.categoria ?? '', preco_venda: preco ?? 0, preco_custo: null, codigo: null,
        estoque_minimo: null, tamanho: null, material: comum.material.trim() || null, descricao: null, observacoes: null,
        fornecedor_id: comum.fornecedor,
      }, null, quantidade);
      operacao.renovar();
      const nova: Salva = { id: r.id, nome: nome.trim(), preco: preco ?? 0, quantidade, foto: foto ? 'enviando' : 'sem', arquivo: foto };
      setSalvas((lista) => [nova, ...lista]);
      if (foto) subirFoto(r.id, foto);
      void consultas.invalidateQueries({ queryKey: ['produtos'] });
      setNome(''); setPreco(null); setQuantidade(1); setFoto(null);
      setRodada((n) => n + 1);
      nomeRef.current?.focus();
    } catch (falha) {
      setErro(mensagemDeErro(codigoDoErro(falha)));
    } finally {
      setSalvando(false);
    }
  }

  const ultimas = salvas.slice(0, 5);
  const falharam = salvas.filter((s) => s.foto === 'falhou');
  return (
    <Pagina titulo="Cadastrar em série" voltar alterado={alterado}
      rodape={<Botao variante="principal" type="submit" form="form-serie" ocupado={salvando} tour="serie-salvar">Salvar e ir para a próxima</Botao>}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0">Categoria: <span className="font-semibold">{nomeCategoria}</span>{comum.material.trim() && <> · Material: <span className="font-semibold">{comum.material.trim()}</span></>}</p>
        <Botao variante="discreto" onClick={aoTrocar}>Trocar o que elas têm em comum</Botao>
        {salvas.length > 0 && <Botao variante="discreto" onClick={() => { trocarSalvas(() => []); aoTrocar(); }}>Terminar esta série</Botao>}
      </div>
      <p className="m-0 text-texto-2" aria-live="polite">{salvas.length === 0 ? 'Nenhuma peça salva ainda.' : `${String(salvas.length)} ${salvas.length === 1 ? 'peça salva' : 'peças salvas'} nesta série.`}</p>

      <form id="form-serie" key={rodada} noValidate onSubmit={(e) => { void salvar(e); }} className="flex max-w-2xl flex-col gap-6">
        <CampoFoto foto={foto} aoMudar={setFoto} />
        <CampoComSugestoes campo="nome" rotulo="Nome" ref={nomeRef} autoFocus value={nome} erro={erros.nome} maxLength={120}
          onChange={(e) => { setNome(e.target.value); setErros((x) => ({ ...x, nome: undefined })); }} tour="serie-nome" />
        <CampoDinheiro rotulo="Preço de venda" valor={preco} aoMudar={(c) => { setPreco(c); setErros((x) => ({ ...x, preco: undefined })); }} erro={erros.preco} tour="serie-preco" />
        <CampoQuantidade rotulo="Quantidade" valor={quantidade} aoMudar={setQuantidade} tour="serie-quantidade" />
        {erro && <EstadoErro mensagem={erro} />}
      </form>

      {falharam.length > 0 && (
        <section className="flex flex-col gap-2 rounded-canto border-2 border-perigo bg-perigo-fundo p-4" aria-labelledby="fotos-falharam">
          <h2 id="fotos-falharam" className="m-0 text-bloco font-semibold text-perigo">Fotos que não foram enviadas</h2>
          <p className="m-0">Os produtos estão salvos. Só a foto ficou para trás.</p>
          <ul className="m-0 flex flex-col gap-2 p-0">
            {falharam.map((s) => (
              <li key={s.id} className="flex list-none flex-wrap items-center justify-between gap-3">
                <span className="font-semibold">{s.nome}</span>
                <Botao variante="secundario" onClick={() => { if (s.arquivo) subirFoto(s.id, s.arquivo); }}>Tentar de novo</Botao>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ultimas.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="ultimas-salvas" data-tour="serie-ultimas">
          <h2 id="ultimas-salvas" className="m-0 text-bloco font-semibold">Últimas salvas</h2>
          <ul className="m-0 flex flex-col gap-2 p-0">
            {ultimas.map((s) => (
              <li key={s.id} className="flex list-none flex-wrap items-center gap-3 rounded-canto border border-linha bg-superficie px-4 py-3">
                <span className="flex-1"><span className="font-semibold">{s.nome}</span> · <span className="numeros">{formatarDinheiro(s.preco)} · {String(s.quantidade)} em estoque</span>
                  {s.foto === 'enviando' && <span className="text-texto-2"> · enviando a foto…</span>}
                  {s.foto === 'falhou' && <span className="font-semibold text-perigo"> · foto não enviada</span>}</span>
                <Link to={`/produtos/${s.id}/editar`} className="botao-link">Corrigir</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Pagina>
  );
}
