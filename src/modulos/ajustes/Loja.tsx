import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { CampoTexto } from '../../componentes/CampoTexto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Esqueleto } from '../../componentes/Esqueleto';
import { Pagina } from '../../componentes/Pagina';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { rpc } from '../../servicos/supabase';
import { useConfiguracoes, type Configuracoes } from '../vendas/api';

interface Form { nome: string; telefone: string; alerta: string; cobranca: string; comprovante: string }
type Erros = Partial<Record<keyof Form, string>>;

function paraForm(c: Configuracoes): Form {
  return { nome: c.nome_negocio, telefone: c.telefone_suporte ?? '', alerta: String(c.desconto_alerta_percentual), cobranca: c.mensagem_cobranca, comprovante: c.mensagem_comprovante };
}

export function validarLoja(f: Form): Erros {
  const e: Erros = {};
  if (f.nome.trim() === '') e.nome = 'Falta o nome da loja.';
  const a = Number(f.alerta);
  if (!/^\d{1,3}$/.test(f.alerta.trim()) || a < 1 || a > 100) e.alerta = 'Use um número entre 1 e 100.';
  if (f.cobranca.trim() === '') e.cobranca = 'A mensagem não pode ficar vazia.';
  if (f.comprovante.trim() === '') e.comprovante = 'A mensagem não pode ficar vazia.';
  return e;
}

/** Ajustes da loja (7.10): nome, mensagens do WhatsApp, alerta de desconto e telefone do suporte. */
export function Loja() {
  const configuracoes = useConfiguracoes();
  if (configuracoes.isPending) return <Pagina titulo="Loja" voltar><Esqueleto linhas={5} /></Pagina>;
  if (configuracoes.isError) {
    return (
      <Pagina titulo="Loja" voltar>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(configuracoes.error), 'ler')} aoTentarDeNovo={() => { void configuracoes.refetch(); }} />
      </Pagina>
    );
  }
  return <FormLoja inicial={paraForm(configuracoes.data)} />;
}

function FormLoja({ inicial }: { inicial: Form }) {
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [form, setForm] = useState(inicial);
  const [erros, setErros] = useState<Erros>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const alterado = JSON.stringify(form) !== JSON.stringify(inicial);

  function mudar(campo: keyof Form, valor: string) {
    setForm({ ...form, [campo]: valor });
    setErros({ ...erros, [campo]: undefined });
  }

  async function salvar(e: SyntheticEvent) {
    e.preventDefault();
    const v = validarLoja(form);
    setErros(v);
    if (Object.keys(v).length > 0) return;
    setSalvando(true); setErro(null);
    try {
      await rpc('salvar_configuracoes', {
        p_chave: operacao.chave(),
        p_dados: {
          nome_negocio: form.nome.trim(), telefone_suporte: form.telefone.trim(), desconto_alerta_percentual: Number(form.alerta),
          mensagem_cobranca: form.cobranca.trim(), mensagem_comprovante: form.comprovante.trim(),
        },
      });
      operacao.renovar();
      await consultas.invalidateQueries({ queryKey: ['configuracoes'] });
      setAviso('Ajustes da loja salvos');
    } catch (falha) {
      setErro(mensagemDeErro(codigoDoErro(falha)));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Pagina titulo="Loja" voltar alterado={alterado}>
      {aviso && <Aviso aoFechar={() => { setAviso(null); }}>{aviso}</Aviso>}
      <form noValidate onSubmit={(e) => { void salvar(e); }} className="flex flex-col gap-4" data-tour="loja-form">
        <CampoTexto rotulo="Nome da loja" value={form.nome} erro={erros.nome} maxLength={60} onChange={(e) => { mudar('nome', e.target.value); }} />
        <CampoTexto rotulo="Telefone do suporte" opcional inputMode="tel" value={form.telefone} onChange={(e) => { mudar('telefone', e.target.value); }} />
        <CampoTexto rotulo="Avisar quando o desconto passar de (%)" inputMode="numeric" value={form.alerta} erro={erros.alerta}
          onChange={(e) => { mudar('alerta', e.target.value); }} />
        <p className="m-0 text-texto-2">Nas mensagens, use {'{nome}'}, {'{valor}'} e {'{data}'}. O app troca pelos dados da cliente.</p>
        <Mensagem rotulo="Mensagem de cobrança no WhatsApp" valor={form.cobranca} erro={erros.cobranca} aoMudar={(v) => { mudar('cobranca', v); }} />
        <Mensagem rotulo="Mensagem do comprovante no WhatsApp" valor={form.comprovante} erro={erros.comprovante} aoMudar={(v) => { mudar('comprovante', v); }} />
        {erro && <EstadoErro mensagem={erro} />}
        <Botao variante="principal" type="submit" ocupado={salvando} tour="loja-salvar">Salvar ajustes da loja</Botao>
      </form>
    </Pagina>
  );
}

function Mensagem({ rotulo, valor, erro, aoMudar }: { rotulo: string; valor: string; erro: string | undefined; aoMudar: (v: string) => void }) {
  const id = rotulo.replace(/\W+/g, '-').toLowerCase();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{rotulo}</label>
      <textarea id={id} rows={4} value={valor} aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${id}-erro` : undefined}
        className="rounded-canto border-2 border-linha bg-superficie p-3" onChange={(e) => { aoMudar(e.target.value); }} />
      {erro && <span id={`${id}-erro`} className="font-semibold text-perigo">{erro}</span>}
    </div>
  );
}
