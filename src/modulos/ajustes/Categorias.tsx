import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { Situacao } from '../../componentes/Situacao';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { rpc } from '../../servicos/supabase';
import { arvoreCategorias, useCategorias, type Categoria } from '../produtos/api';

interface Edicao { id: string | null; nome: string; mae: string; ativa: boolean }

/** Categorias em dois níveis, editáveis (RF-08). Nada é apagado: categoria em desuso é desativada. */
export function Categorias() {
  const consultas = useQueryClient();
  const categorias = useCategorias();
  const operacao = useChaveOperacao();
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erroNome, setErroNome] = useState<string | undefined>();
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  if (categorias.isPending) return <Pagina titulo="Categorias" voltar><Esqueleto linhas={5} /></Pagina>;
  if (categorias.isError) {
    return <Pagina titulo="Categorias" voltar><EstadoErro mensagem={mensagemDeErro(codigoDoErro(categorias.error), 'ler')} aoTentarDeNovo={() => { void categorias.refetch(); }} /></Pagina>;
  }
  const arvore = arvoreCategorias(categorias.data, true);
  const temFilhas = (id: string | null) => id !== null && categorias.data.some((c) => c.categoria_pai_id === id);

  function editar(c: Categoria | null, mae: string | null = null) {
    setEdicao(c ? { id: c.id, nome: c.nome, mae: c.categoria_pai_id ?? 'principal', ativa: c.ativa } : { id: null, nome: '', mae: mae ?? 'principal', ativa: true });
    setErroNome(undefined);
    setErro(null);
  }

  async function salvar(e: SyntheticEvent) {
    e.preventDefault();
    if (!edicao) return;
    if (edicao.nome.trim() === '') { setErroNome('Falta o nome da categoria.'); return; }
    setSalvando(true);
    setErro(null);
    try {
      await rpc('salvar_categoria', {
        p_chave: operacao.chave(), p_id: edicao.id,
        p_dados: { nome: edicao.nome.trim(), categoria_pai_id: edicao.mae === 'principal' ? null : edicao.mae, ativa: edicao.ativa },
      });
      operacao.renovar();
      await consultas.invalidateQueries({ queryKey: ['categorias'] });
      setAviso('Categoria salva');
      setEdicao(null);
    } catch (falha) {
      setErro(mensagemDeErro(codigoDoErro(falha)));
    } finally {
      setSalvando(false);
    }
  }

  const formulario = edicao && (
    <form noValidate onSubmit={(e) => { void salvar(e); }} className="flex flex-col gap-4 rounded-canto border-2 border-marca bg-superficie p-5" data-tour="categoria-form">
      <h2 className="m-0 text-bloco font-semibold">{edicao.id ? 'Editar categoria' : 'Nova categoria'}</h2>
      <CampoTexto rotulo="Nome" value={edicao.nome} erro={erroNome} maxLength={40} autoFocus
        onChange={(e) => { setEdicao({ ...edicao, nome: e.target.value }); setErroNome(undefined); }} />
      {!temFilhas(edicao.id) && (
        <Escolha rotulo="Onde ela fica?" valor={edicao.mae} aoMudar={(m) => { setEdicao({ ...edicao, mae: m }); }}
          opcoes={[{ valor: 'principal', rotulo: 'É uma categoria principal' },
            ...arvore.filter((m) => m.id !== edicao.id).map((m) => ({ valor: m.id, rotulo: `Dentro de ${m.nome}` }))]} />
      )}
      {edicao.id && (
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="size-6" checked={edicao.ativa} onChange={(e) => { setEdicao({ ...edicao, ativa: e.target.checked }); }} />
          Aparece no cadastro de produtos
        </label>
      )}
      {erro && <EstadoErro mensagem={erro} />}
      <div className="flex flex-wrap gap-3">
        <Botao variante="principal" type="submit" ocupado={salvando}>Salvar categoria</Botao>
        <Botao variante="secundario" onClick={() => { setEdicao(null); }}>Desistir</Botao>
      </div>
    </form>
  );

  return (
    <Pagina titulo="Categorias" voltar alterado={edicao !== null}
      acoes={edicao ? undefined : <Botao variante="secundario" tour="categorias-nova" onClick={() => { editar(null); }}>Nova categoria</Botao>}>
      {aviso && <Aviso aoFechar={() => { setAviso(null); }}>{aviso}</Aviso>}
      <p className="m-0 text-texto-2">Uma categoria pode ter divisões, como Joias → Anéis. Categoria sem uso pode ser escondida do cadastro; os produtos antigos continuam nela.</p>
      {formulario}
      <ul className="m-0 flex flex-col gap-3 p-0" data-tour="categorias-lista">
        {arvore.map((m) => (
          <li key={m.id} className="flex list-none flex-col gap-2 rounded-canto border border-linha bg-superficie p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex-1 font-semibold">{m.nome}</span>
              {!m.ativa && <Situacao texto="Escondida" />}
              <Botao variante="discreto" onClick={() => { editar(m); }}>Editar {m.nome}</Botao>
            </div>
            {m.filhas.length > 0 && (
              <ul className="m-0 flex flex-col gap-1 pl-4">
                {m.filhas.map((f) => (
                  <li key={f.id} className="flex list-none flex-wrap items-center gap-3">
                    <span className="flex-1">{f.nome}</span>
                    {!f.ativa && <Situacao texto="Escondida" />}
                    <Botao variante="discreto" onClick={() => { editar(f); }}>Editar {f.nome}</Botao>
                  </li>
                ))}
              </ul>
            )}
            <Botao variante="discreto" className="self-start" onClick={() => { editar(null, m.id); }}>Nova divisão em {m.nome}</Botao>
          </li>
        ))}
      </ul>
    </Pagina>
  );
}
