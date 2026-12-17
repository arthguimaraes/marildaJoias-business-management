import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { CampoTexto } from '../../componentes/CampoTexto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { EstadoVazio } from '../../componentes/EstadoVazio';
import { Esqueleto } from '../../componentes/Esqueleto';
import { Pagina } from '../../componentes/Pagina';
import { Situacao } from '../../componentes/Situacao';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { rpc } from '../../servicos/supabase';
import { useFornecedores, type Fornecedor } from '../produtos/api';

interface Edicao { id: string | null; nome: string; telefone: string; observacoes: string; ativo: boolean }

/** Fornecedores (6.1, Ajustes). Fornecedor em desuso é desativado, nunca apagado. */
export function Fornecedores() {
  const consultas = useQueryClient();
  const fornecedores = useFornecedores();
  const operacao = useChaveOperacao();
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erroNome, setErroNome] = useState<string | undefined>();
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function editar(f: Fornecedor | null) {
    setEdicao(f ? { id: f.id, nome: f.nome, telefone: f.telefone ?? '', observacoes: f.observacoes ?? '', ativo: f.ativo }
      : { id: null, nome: '', telefone: '', observacoes: '', ativo: true });
    setErroNome(undefined);
    setErro(null);
  }

  async function salvar(e: SyntheticEvent) {
    e.preventDefault();
    if (!edicao) return;
    if (edicao.nome.trim() === '') { setErroNome('Falta o nome do fornecedor.'); return; }
    setSalvando(true);
    setErro(null);
    try {
      await rpc('salvar_fornecedor', {
        p_chave: operacao.chave(), p_id: edicao.id,
        p_dados: { nome: edicao.nome.trim(), telefone: edicao.telefone.trim(), observacoes: edicao.observacoes.trim(), ativo: edicao.ativo },
      });
      operacao.renovar();
      await consultas.invalidateQueries({ queryKey: ['fornecedores'] });
      setAviso('Fornecedor salvo');
      setEdicao(null);
    } catch (falha) {
      setErro(mensagemDeErro(codigoDoErro(falha)));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Pagina titulo="Fornecedores" voltar alterado={edicao !== null}
      acoes={edicao ? undefined : <Botao variante="secundario" tour="fornecedores-novo" onClick={() => { editar(null); }}>Cadastrar fornecedor</Botao>}>
      {aviso && <Aviso aoFechar={() => { setAviso(null); }}>{aviso}</Aviso>}
      {edicao && (
        <form noValidate onSubmit={(e) => { void salvar(e); }} className="flex flex-col gap-4 rounded-canto border-2 border-marca bg-superficie p-5">
          <h2 className="m-0 text-bloco font-semibold">{edicao.id ? 'Editar fornecedor' : 'Novo fornecedor'}</h2>
          <CampoTexto rotulo="Nome" value={edicao.nome} erro={erroNome} maxLength={80} autoFocus
            onChange={(e) => { setEdicao({ ...edicao, nome: e.target.value }); setErroNome(undefined); }} />
          <CampoTexto rotulo="Telefone ou contato" opcional value={edicao.telefone} onChange={(e) => { setEdicao({ ...edicao, telefone: e.target.value }); }} />
          <CampoTexto rotulo="Observações" opcional value={edicao.observacoes} onChange={(e) => { setEdicao({ ...edicao, observacoes: e.target.value }); }} />
          {edicao.id && (
            <label className="flex min-h-12 items-center gap-3">
              <input type="checkbox" className="size-6" checked={edicao.ativo} onChange={(e) => { setEdicao({ ...edicao, ativo: e.target.checked }); }} />
              Aparece no cadastro de produtos
            </label>
          )}
          {erro && <EstadoErro mensagem={erro} />}
          <div className="flex flex-wrap gap-3">
            <Botao variante="principal" type="submit" ocupado={salvando}>Salvar fornecedor</Botao>
            <Botao variante="secundario" onClick={() => { setEdicao(null); }}>Desistir</Botao>
          </div>
        </form>
      )}
      {fornecedores.isPending ? <Esqueleto linhas={4} /> : fornecedores.isError ? (
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(fornecedores.error), 'ler')} aoTentarDeNovo={() => { void fornecedores.refetch(); }} />
      ) : fornecedores.data.length === 0 ? (
        <EstadoVazio mensagem="Nenhum fornecedor cadastrado. Ele é opcional: serve para saber de quem você comprou cada peça." />
      ) : (
        <ul className="m-0 flex flex-col gap-2 p-0" data-tour="fornecedores-lista">
          {fornecedores.data.map((f) => (
            <li key={f.id} className="flex list-none flex-wrap items-center gap-3 rounded-canto border border-linha bg-superficie px-4 py-3">
              <span className="flex flex-1 flex-col"><span className="font-semibold">{f.nome}</span>{f.telefone && <span className="text-apoio text-texto-2">{f.telefone}</span>}</span>
              {!f.ativo && <Situacao texto="Escondido" />}
              <Botao variante="discreto" onClick={() => { editar(f); }}>Editar {f.nome}</Botao>
            </li>
          ))}
        </ul>
      )}
    </Pagina>
  );
}
