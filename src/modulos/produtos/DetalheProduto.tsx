import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { Situacao } from '../../componentes/Situacao';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { fraseMovimento } from '../../dominio/estoque';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { arquivarProduto, estaAcabando, excluirProduto, quantidadeEmPalavras, useProduto, type ProdutoDetalhe } from './api';
import { CampoFoto, type FotoEscolhida } from './CampoFoto';
import { enderecoFoto, enviarFoto } from './foto';

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  if (!valor) return null;
  return (
    <div className="flex flex-col sm:flex-row sm:gap-4">
      <dt className="font-semibold sm:w-48">{rotulo}</dt>
      <dd className="m-0">{valor}</dd>
    </div>
  );
}

/** Detalhe do produto com histórico em frases (7.3, RF-15). */
export function DetalheProduto() {
  const { id } = useParams();
  const produto = useProduto(id);
  if (produto.isPending) return <Pagina titulo="Produto" voltar><Esqueleto linhas={4} /></Pagina>;
  if (produto.isError) {
    return <Pagina titulo="Produto" voltar><EstadoErro mensagem={mensagemDeErro(codigoDoErro(produto.error), 'ler')} aoTentarDeNovo={() => { void produto.refetch(); }} /></Pagina>;
  }
  return <Conteudo p={produto.data} />;
}

function Conteudo({ p }: { p: ProdutoDetalhe }) {
  const navegar = useNavigate();
  const local = useLocation();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [aviso, setAviso] = useState<string | null>((local.state as { aviso?: string } | null)?.aviso ?? null);
  const [confirmar, setConfirmar] = useState<'excluir' | null>(null);
  const [ocupado, setOcupado] = useState<'arquivar' | 'excluir' | 'foto' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [foto, setFoto] = useState<FotoEscolhida | null>(null);

  async function atualizar() {
    await Promise.all([consultas.invalidateQueries({ queryKey: ['produto', p.id] }), consultas.invalidateQueries({ queryKey: ['produtos'] })]);
  }

  // Arquivar é reversível: executa e oferece "Desfazer" (5.1).
  async function arquivar(arquivo: boolean) {
    setOcupado('arquivar');
    setErro(null);
    try {
      await arquivarProduto(operacao.chave(), p.id, arquivo);
      operacao.renovar();
      await atualizar();
      setAviso(arquivo ? 'Produto arquivado. Ele saiu da lista, e o histórico continua guardado.' : 'Produto de volta à lista.');
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setOcupado(null);
    }
  }

  async function excluir() {
    setOcupado('excluir');
    setErro(null);
    try {
      await excluirProduto(operacao.chave(), p.id);
      operacao.renovar();
      consultas.removeQueries({ queryKey: ['produto', p.id] });
      void consultas.invalidateQueries({ queryKey: ['produtos'] });
      void navegar('/produtos', { replace: true });
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
      setConfirmar(null);
    } finally {
      setOcupado(null);
    }
  }

  async function salvarFoto(f: FotoEscolhida | null) {
    setFoto(f);
    if (!f) return;
    setOcupado('foto');
    setErro(null);
    try {
      await enviarFoto(p.id, f.reduzida);
      await atualizar();
      setFoto(null);
      setAviso('Foto salva');
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setOcupado(null);
    }
  }

  return (
    <Pagina titulo={p.nome} voltar
      rodape={p.ativo ? <Link to={`/produtos/${p.id}/estoque`} className="botao-link principal" data-tour="produto-ajustar">Ajustar estoque</Link> : undefined}>
      {aviso && (
        <Aviso tom="sucesso" aoFechar={() => { setAviso(null); }}
          {...(aviso.startsWith('Produto arquivado') ? { acao: { rotulo: 'Desfazer', aoClicar: () => { void arquivar(false); } } } : {})}>
          {aviso}
        </Aviso>
      )}
      {erro && <EstadoErro mensagem={erro} {...(foto ? { aoTentarDeNovo: () => { void salvarFoto(foto); } } : {})} />}

      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="shrink-0">
          {p.imagem_path ? (
            <img src={enderecoFoto(p.imagem_path)} alt={`Foto de ${p.nome}`} width={280} height={280} decoding="async" className="h-auto w-full max-w-72 rounded-canto object-cover" />
          ) : ocupado === 'foto' ? <p role="status">Enviando a foto…</p> : (
            <CampoFoto foto={foto} aoMudar={(f) => { void salvarFoto(f); }} />
          )}
        </div>
        <div className="flex flex-col gap-3">
          <p className="m-0 text-valor font-semibold numeros" data-tour="produto-preco-detalhe">{formatarDinheiro(p.preco_venda)}</p>
          <p className="m-0 flex flex-wrap items-center gap-3 text-bloco" data-tour="produto-quantidade-detalhe">
            <span className="numeros">{quantidadeEmPalavras(p.quantidade)}</span>
            {!p.ativo && <Situacao texto="Arquivado" />}
            {p.ativo && estaAcabando(p) && <Situacao texto="Acabando" tom="aviso" />}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to={`/produtos/${p.id}/editar`} className="botao-link" data-tour="produto-editar">Editar</Link>
            <Link to={`/produtos/novo?de=${p.id}`} className="botao-link" data-tour="produto-duplicar">Duplicar</Link>
          </div>
        </div>
      </div>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Dados</h2>
        <dl className="m-0 flex flex-col gap-2">
          <Linha rotulo="Categoria" valor={p.categoria} />
          <Linha rotulo="Código" valor={p.codigo} />
          <Linha rotulo="Preço de custo" valor={p.preco_custo === null ? 'Não informado' : formatarDinheiro(p.preco_custo)} />
          <Linha rotulo="Tamanho" valor={p.tamanho} />
          <Linha rotulo="Material" valor={p.material} />
          <Linha rotulo="Avisar quando restarem" valor={p.estoque_minimo === null ? 'Não avisar' : String(p.estoque_minimo)} />
          <Linha rotulo="Fornecedor" valor={p.fornecedor} />
          <Linha rotulo="Descrição" valor={p.descricao} />
          <Linha rotulo="Observações" valor={p.observacoes} />
          <Linha rotulo="Cadastrado em" valor={new Date(p.criado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} />
        </dl>
      </section>

      <section className="flex flex-col gap-3" data-tour="produto-historico">
        <h2 className="m-0 text-bloco font-semibold">Histórico do estoque</h2>
        {p.historico.length === 0 ? <p className="m-0 text-texto-2">Nenhum movimento ainda. O produto foi cadastrado sem peças.</p> : (
          <ul className="m-0 flex flex-col gap-1 p-0">
            {p.historico.map((m) => <li key={m.id} className="list-none rounded-canto border border-linha bg-superficie px-4 py-3 numeros">{fraseMovimento(m)}</li>)}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">{p.ativo ? 'Tirar da lista' : 'Produto arquivado'}</h2>
        {p.ativo ? (
          <>
            <p className="m-0">Arquivar tira o produto da lista. As vendas antigas continuam guardadas.</p>
            <div className="flex flex-wrap gap-3">
              <Botao variante="secundario" ocupado={ocupado === 'arquivar'} textoOcupado="Arquivando…" tour="produto-arquivar" onClick={() => { void arquivar(true); }}>Arquivar produto</Botao>
              {p.pode_excluir && <Botao variante="discreto" tour="produto-excluir" onClick={() => { setConfirmar('excluir'); }}>Excluir produto</Botao>}
            </div>
          </>
        ) : (
          <Botao variante="secundario" className="self-start" ocupado={ocupado === 'arquivar'} onClick={() => { void arquivar(false); }}>Trazer de volta para a lista</Botao>
        )}
      </section>

      <Confirmacao aberta={confirmar === 'excluir'} titulo={`Excluir "${p.nome}"?`} perigo
        textoConfirmar="Excluir produto" textoVoltar="Não, manter o produto" ocupado={ocupado === 'excluir'}
        aoConfirmar={() => { void excluir(); }} aoVoltar={() => { setConfirmar(null); }}>
        <p className="m-0">Ele nunca foi vendido nem ajustado, então sai de vez do sistema, junto com o estoque inicial.</p>
      </Confirmacao>
    </Pagina>
  );
}
