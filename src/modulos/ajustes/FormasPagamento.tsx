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
import { useFormas, type FormaPagamento } from '../vendas/api';

const TIPOS = [
  { valor: 'dinheiro', nome: 'Dinheiro' }, { valor: 'pix', nome: 'Pix' }, { valor: 'credito', nome: 'Cartão de crédito' },
  { valor: 'debito', nome: 'Cartão de débito' }, { valor: 'outra', nome: 'Outra' },
] as const;

interface Edicao { id: string | null; nome: string; tipo: string; taxa: string; ativa: boolean; soNome: boolean }

/** Converte "3,5" em 350 pontos-base. Devolve null quando o texto não é uma taxa válida (0 a 50%). */
export function taxaParaPontos(texto: string): number | null {
  const t = texto.trim().replace('%', '').replace(',', '.');
  if (t === '') return 0;
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const p = Math.round(Number(t) * 100);
  return p <= 5000 ? p : null;
}

export function pontosParaTaxa(p: number): string {
  return (p / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/** Formas de pagamento (7.10). Forma em desuso é desativada, nunca apagada. */
export function FormasPagamento() {
  const consultas = useQueryClient();
  const formas = useFormas();
  const operacao = useChaveOperacao();
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erroNome, setErroNome] = useState<string | undefined>();
  const [erroTaxa, setErroTaxa] = useState<string | undefined>();
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function editar(f: FormaPagamento | null) {
    setEdicao(f
      ? { id: f.id, nome: f.nome, tipo: f.tipo, taxa: pontosParaTaxa(f.taxa_pontos_base), ativa: f.ativa, soNome: f.tipo === 'credito_cliente' }
      : { id: null, nome: '', tipo: '', taxa: '', ativa: true, soNome: false });
    setErroNome(undefined); setErroTaxa(undefined); setErro(null);
  }

  async function salvar(e: SyntheticEvent) {
    e.preventDefault();
    if (!edicao) return;
    let falhou = false;
    if (edicao.nome.trim() === '') { setErroNome('Falta o nome da forma de pagamento.'); falhou = true; }
    const pontos = taxaParaPontos(edicao.taxa);
    if (pontos === null) { setErroTaxa('Use um número entre 0 e 50, como 3,5.'); falhou = true; }
    if (!edicao.id && edicao.tipo === '') { setErro(mensagemDeErro('TIPO_INVALIDO')); falhou = true; }
    if (falhou) return;
    setSalvando(true); setErro(null);
    try {
      const dados: Record<string, unknown> = edicao.soNome
        ? { nome: edicao.nome.trim() }
        : { nome: edicao.nome.trim(), taxa_pontos_base: pontos, ativa: edicao.ativa, ...(edicao.id ? {} : { tipo: edicao.tipo }) };
      await rpc('salvar_forma_pagamento', { p_chave: operacao.chave(), p_id: edicao.id, p_dados: dados });
      operacao.renovar();
      await consultas.invalidateQueries({ queryKey: ['formas'] });
      setAviso('Forma de pagamento salva');
      setEdicao(null);
    } catch (falha) {
      setErro(mensagemDeErro(codigoDoErro(falha)));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Pagina titulo="Formas de pagamento" voltar alterado={edicao !== null}
      acoes={edicao ? undefined : <Botao variante="secundario" tour="formas-nova" onClick={() => { editar(null); }}>Criar forma de pagamento</Botao>}>
      {aviso && <Aviso aoFechar={() => { setAviso(null); }}>{aviso}</Aviso>}
      {edicao && (
        <form noValidate onSubmit={(e) => { void salvar(e); }} className="flex flex-col gap-4 rounded-canto border-2 border-marca bg-superficie p-5" data-tour="formas-edicao">
          <h2 className="m-0 text-bloco font-semibold">{edicao.id ? 'Editar forma de pagamento' : 'Nova forma de pagamento'}</h2>
          <CampoTexto rotulo="Nome" value={edicao.nome} erro={erroNome} maxLength={40} autoFocus
            onChange={(e) => { setEdicao({ ...edicao, nome: e.target.value }); setErroNome(undefined); }} />
          {edicao.soNome && <p className="m-0 text-texto-2">Esta forma é o crédito da cliente. Só o nome pode mudar.</p>}
          {!edicao.id && (
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 font-semibold">Tipo</legend>
              {TIPOS.map((t) => (
                <label key={t.valor} className="flex min-h-12 items-center gap-3">
                  <input type="radio" name="tipo" className="size-6" checked={edicao.tipo === t.valor}
                    onChange={() => { setEdicao({ ...edicao, tipo: t.valor }); setErro(null); }} />
                  {t.nome}
                </label>
              ))}
            </fieldset>
          )}
          {!edicao.soNome && (
            <>
              <CampoTexto rotulo="Taxa da maquininha (%)" opcional inputMode="decimal" value={edicao.taxa} erro={erroTaxa}
                onChange={(e) => { setEdicao({ ...edicao, taxa: e.target.value }); setErroTaxa(undefined); }} />
              {edicao.id && (
                <label className="flex min-h-12 items-center gap-3">
                  <input type="checkbox" className="size-6" checked={edicao.ativa} onChange={(e) => { setEdicao({ ...edicao, ativa: e.target.checked }); }} />
                  Aparece na hora de vender e receber
                </label>
              )}
            </>
          )}
          {erro && <EstadoErro mensagem={erro} />}
          <div className="flex flex-wrap gap-3">
            <Botao variante="principal" type="submit" ocupado={salvando}>Salvar forma de pagamento</Botao>
            <Botao variante="secundario" onClick={() => { setEdicao(null); }}>Desistir</Botao>
          </div>
        </form>
      )}
      {formas.isPending ? <Esqueleto linhas={4} /> : formas.isError ? (
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(formas.error), 'ler')} aoTentarDeNovo={() => { void formas.refetch(); }} />
      ) : formas.data.length === 0 ? (
        <EstadoVazio mensagem="Nenhuma forma de pagamento cadastrada." />
      ) : (
        <ul className="m-0 flex flex-col gap-2 p-0" data-tour="formas-lista">
          {formas.data.map((f) => (
            <li key={f.id} className="flex list-none flex-wrap items-center gap-3 rounded-canto border border-linha bg-superficie px-4 py-3">
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">{f.nome}</span>
                {f.taxa_pontos_base > 0 && <span className="text-apoio text-texto-2">Taxa {pontosParaTaxa(f.taxa_pontos_base)}%</span>}
              </span>
              {!f.ativa && <Situacao texto="Desativada" />}
              <Botao variante="discreto" onClick={() => { editar(f); }}>Editar {f.nome}</Botao>
            </li>
          ))}
        </ul>
      )}
    </Pagina>
  );
}
