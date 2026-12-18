import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoQuantidade } from '../../componentes/CampoQuantidade';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { salvarProduto, useCategorias, useProduto, type DadosProduto, type ProdutoDetalhe } from './api';
import { CampoFoto, type FotoEscolhida } from './CampoFoto';
import { enviarFoto } from './foto';
import { EscolhaFornecedor } from './EscolhaFornecedor';
import { CampoComSugestoes, EscolhaCategoria, lembrarCategoria, ultimaCategoria } from './partes';

interface Valores {
  nome: string; categoria: string | null; preco: number | null; quantidade: number;
  custo: number | null; codigo: string; tamanho: string; material: string; minimo: string;
  fornecedor: string | null; descricao: string; observacoes: string;
}

function vazio(): Valores {
  return { nome: '', categoria: ultimaCategoria(), preco: null, quantidade: 1, custo: null, codigo: '', tamanho: '', material: '',
    minimo: '', fornecedor: null, descricao: '', observacoes: '' };
}

/** Duplicar copia tudo, menos quantidade, código e foto (7.3). Editar copia tudo. */
function deProduto(p: ProdutoDetalhe, duplicar: boolean): Valores {
  return {
    nome: p.nome, categoria: p.categoria_id, preco: p.preco_venda, quantidade: 1, custo: p.preco_custo,
    codigo: duplicar ? '' : p.codigo, tamanho: p.tamanho ?? '', material: p.material ?? '',
    minimo: p.estoque_minimo === null ? '' : String(p.estoque_minimo), fornecedor: p.fornecedor_id,
    descricao: p.descricao ?? '', observacoes: p.observacoes ?? '',
  };
}

type Erros = Partial<Record<'nome' | 'categoria' | 'preco' | 'minimo', string>>;

function validar(v: Valores): Erros {
  const e: Erros = {};
  if (v.nome.trim().length < 2) e.nome = v.nome.trim() === '' ? 'Falta o nome do produto.' : 'Escreva um nome com pelo menos 2 letras.';
  if (!v.categoria) e.categoria = 'Escolha a categoria.';
  if (v.preco === null || v.preco <= 0) e.preco = 'Falta o preço de venda.';
  if (v.minimo.trim() !== '' && !/^[1-9]\d{0,4}$/.test(v.minimo.trim())) e.minimo = 'Escreva 1 ou mais. Para não avisar, deixe em branco.';
  return e;
}

function paraDados(v: Valores): DadosProduto {
  const t = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    nome: v.nome.trim(), categoria_id: v.categoria ?? '', preco_venda: v.preco ?? 0, preco_custo: v.custo, codigo: t(v.codigo),
    estoque_minimo: v.minimo.trim() === '' ? null : Number(v.minimo), tamanho: t(v.tamanho), material: t(v.material),
    descricao: t(v.descricao), observacoes: t(v.observacoes), fornecedor_id: v.fornecedor,
  };
}

/** Cadastro, edição e duplicação de produto (7.3, RF-06, RF-10). */
export function FormProduto() {
  const { id } = useParams();
  const [busca] = useSearchParams();
  const de = busca.get('de') ?? undefined;
  const origem = useProduto(id ?? de);
  const categorias = useCategorias();

  if ((id ?? de) && origem.isPending) return <Pagina titulo={id ? 'Editar produto' : 'Cadastrar produto'} voltar><Esqueleto /></Pagina>;
  if (origem.isError || categorias.isError) {
    return (
      <Pagina titulo={id ? 'Editar produto' : 'Cadastrar produto'} voltar>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(origem.error ?? categorias.error), 'ler')} aoTentarDeNovo={() => { void origem.refetch(); void categorias.refetch(); }} />
      </Pagina>
    );
  }
  if (categorias.isPending) return <Pagina titulo="Cadastrar produto" voltar><Esqueleto /></Pagina>;
  const inicial = origem.data ? deProduto(origem.data, !id) : vazio();
  return <Formulario key={`${id ?? ''}${de ?? ''}`} id={id ?? null} inicial={inicial} duplicado={Boolean(de)} categorias={categorias.data} />;
}

function Formulario({ id, inicial, duplicado, categorias }: { id: string | null; inicial: Valores; duplicado: boolean; categorias: Parameters<typeof EscolhaCategoria>[0]['categorias'] }) {
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [v, setV] = useState<Valores>(inicial);
  const [erros, setErros] = useState<Erros>({});
  const [foto, setFoto] = useState<FotoEscolhida | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<{ id: string; fotoFalhou: boolean } | null>(null);
  const alterado = !salvo && (JSON.stringify(v) !== JSON.stringify(inicial) || foto !== null);
  const mudar = <K extends keyof Valores>(k: K, valor: Valores[K]) => { setV((x) => ({ ...x, [k]: valor })); setErroGeral(null); };

  async function salvar(e: SyntheticEvent) {
    e.preventDefault();
    const encontrados = validar(v);
    setErros(encontrados);
    if (Object.keys(encontrados).length > 0) {
      document.querySelector<HTMLElement>('#form-produto [aria-invalid="true"], #form-produto fieldset[aria-describedby] button')?.focus();
      return;
    }
    setSalvando(true);
    setErroGeral(null);
    try {
      const r = await salvarProduto(operacao.chave(), paraDados(v), id, id ? null : v.quantidade);
      operacao.renovar();
      if (v.categoria) lembrarCategoria(v.categoria);
      let fotoFalhou = false;
      if (foto) {
        try { await enviarFoto(r.id, foto.reduzida); } catch (erroFoto) { console.error(erroFoto); fotoFalhou = true; }
      }
      void consultas.invalidateQueries({ queryKey: ['produtos'] });
      void consultas.invalidateQueries({ queryKey: ['produto', r.id] });
      if (id && !fotoFalhou) {
        void navegar(`/produtos/${r.id}`, { replace: true, state: { aviso: 'Produto salvo' } });
        return;
      }
      setSalvo({ id: r.id, fotoFalhou });
    } catch (erro) {
      setErroGeral(mensagemDeErro(codigoDoErro(erro)));
    } finally {
      setSalvando(false);
    }
  }

  if (salvo) {
    return (
      <Pagina titulo="Produto salvo">
        <Aviso tom="sucesso">Produto salvo</Aviso>
        {salvo.fotoFalhou && <EstadoErro mensagem={mensagemDeErro('FOTO_FALHOU')} aoTentarDeNovo={() => { void navegar(`/produtos/${salvo.id}`); }} />}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap" data-tour="produto-salvo-acoes">
          {!id && <Link to={`/produtos/novo?de=${salvo.id}`} className="botao-link principal" data-tour="produto-outro-parecido">Cadastrar outro parecido</Link>}
          {!id && <Botao variante="secundario" tour="produto-outro" onClick={() => { setV(vazio()); setFoto(null); setErros({}); setSalvo(null); }}>Cadastrar outro</Botao>}
          <Link to={`/produtos/${salvo.id}`} className="botao-link">Ver produto</Link>
        </div>
      </Pagina>
    );
  }

  const titulo = id ? 'Editar produto' : duplicado ? 'Cadastrar produto parecido' : 'Cadastrar produto';
  return (
    <Pagina titulo={titulo} voltar alterado={alterado}
      rodape={<Botao variante="principal" type="submit" form="form-produto" ocupado={salvando} tour="produto-salvar">Salvar produto</Botao>}>
      <form id="form-produto" noValidate onSubmit={(e) => { void salvar(e); }} className="flex max-w-2xl flex-col gap-6">
        {!id && <CampoFoto foto={foto} aoMudar={setFoto} />}
        <CampoComSugestoes campo="nome" rotulo="Nome" value={v.nome} autoFocus={!id}
          onFocus={duplicado ? (e) => { e.currentTarget.select(); } : undefined}
          onChange={(e) => { mudar('nome', e.target.value); }} erro={erros.nome} tour="produto-nome" maxLength={120} />
        <EscolhaCategoria categorias={categorias} valor={v.categoria} aoMudar={(c) => { mudar('categoria', c); }} erro={erros.categoria} />
        <CampoDinheiro rotulo="Preço de venda" valor={v.preco} aoMudar={(c) => { mudar('preco', c); }} erro={erros.preco} tour="produto-preco" />
        {!id && <CampoQuantidade rotulo="Quantidade" valor={v.quantidade} aoMudar={(q) => { mudar('quantidade', q); }} tour="produto-quantidade" />}

        <details className="rounded-canto border border-linha bg-superficie p-4" open={Boolean(erros.minimo)} data-tour="produto-mais">
          <summary className="min-h-12 cursor-pointer py-2 font-semibold">Mais informações (opcional): custo, código, tamanho, material, aviso de estoque, fornecedor e observações</summary>
          <div className="mt-4 flex flex-col gap-5">
            <CampoDinheiro rotulo="Preço de custo" opcional valor={v.custo} aoMudar={(c) => { mudar('custo', c); }} ajuda="Só você vê. Serve para calcular seu lucro." />
            <CampoTexto rotulo="Código" opcional value={v.codigo} onChange={(e) => { mudar('codigo', e.target.value); }} maxLength={30}
              ajuda={id ? undefined : 'Se deixar em branco, o sistema cria um.'} />
            <CampoComSugestoes campo="tamanho" rotulo="Tamanho" opcional value={v.tamanho} onChange={(e) => { mudar('tamanho', e.target.value); }} ajuda="Exemplo: aro 16, 45 cm" />
            <CampoComSugestoes campo="material" rotulo="Material" opcional value={v.material} onChange={(e) => { mudar('material', e.target.value); }} ajuda="Exemplo: ouro 18k, prata" />
            <CampoTexto rotulo="Avisar quando restarem" opcional inputMode="numeric" value={v.minimo} erro={erros.minimo}
              onChange={(e) => { mudar('minimo', e.target.value.replace(/\D/g, '')); }}
              ajuda="Deixe em branco para não avisar, como em peças únicas." />
            <EscolhaFornecedor valor={v.fornecedor} aoMudar={(f) => { mudar('fornecedor', f); }} />
            <CampoTexto rotulo="Descrição" opcional value={v.descricao} onChange={(e) => { mudar('descricao', e.target.value); }} />
            <CampoTexto rotulo="Observações" opcional value={v.observacoes} onChange={(e) => { mudar('observacoes', e.target.value); }} />
          </div>
        </details>
        {erroGeral && <EstadoErro mensagem={erroGeral} />}
      </form>
    </Pagina>
  );
}
