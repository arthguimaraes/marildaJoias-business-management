import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { CampoTelefone } from '../../componentes/CampoTelefone';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { lerDataCurta } from '../../dominio/datas';
import { formatarTelefone } from '../../dominio/telefone';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { parecidos, salvarCliente, useCliente, type Cliente, type DadosCliente, type Parecido } from './api';

interface Valores {
  nome: string; telefone: string | null; ehWhatsapp: boolean; email: string; aniversario: string;
  endereco: string; observacoes: string; aceitaMensagens: boolean;
}

function deCliente(c: Cliente | undefined): Valores {
  if (!c) return { nome: '', telefone: null, ehWhatsapp: true, email: '', aniversario: '', endereco: '', observacoes: '', aceitaMensagens: true };
  const aniversario = c.aniversario_dia && c.aniversario_mes
    ? `${String(c.aniversario_dia).padStart(2, '0')}/${String(c.aniversario_mes).padStart(2, '0')}${c.aniversario_ano ? `/${String(c.aniversario_ano)}` : ''}` : '';
  return {
    nome: c.nome, telefone: c.telefone ?? c.whatsapp, ehWhatsapp: c.whatsapp !== null || c.telefone === null, email: c.email ?? '',
    aniversario, endereco: c.endereco ?? '', observacoes: c.observacoes ?? '', aceitaMensagens: c.aceita_mensagens,
  };
}

type Erros = Partial<Record<'nome' | 'email' | 'aniversario', string>>;

function validar(v: Valores): Erros {
  const e: Erros = {};
  if (v.nome.trim().length < 2) e.nome = v.nome.trim() === '' ? 'Falta o nome.' : 'Escreva um nome com pelo menos 2 letras.';
  if (v.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) e.email = 'Escreva o e-mail completo. Exemplo: maria@gmail.com';
  if (v.aniversario.trim() && !lerDataCurta(v.aniversario).ok) e.aniversario = 'Escreva dia e mês. Exemplo: 15/03 ou 15/03/1970';
  return e;
}

function paraDados(v: Valores): DadosCliente {
  const t = (s: string) => (s.trim() === '' ? null : s.trim());
  const a = lerDataCurta(v.aniversario);
  return {
    nome: v.nome.trim(), telefone: v.telefone, whatsapp: v.ehWhatsapp ? v.telefone : null, email: t(v.email),
    aniversario_dia: a.ok ? a.dia : null, aniversario_mes: a.ok ? a.mes : null, aniversario_ano: a.ok ? a.ano : null,
    endereco: t(v.endereco), observacoes: t(v.observacoes), aceita_mensagens: v.aceitaMensagens,
  };
}

/** Cadastro e edição de cliente (7.4, RF-16). Obrigatório só o nome; sem CPF (13.5). */
export function FormCliente() {
  const { id } = useParams();
  const cliente = useCliente(id);
  const titulo = id ? 'Editar cliente' : 'Cadastrar cliente';
  if (id && cliente.isPending) return <Pagina titulo={titulo} voltar><Esqueleto /></Pagina>;
  if (cliente.isError) {
    return <Pagina titulo={titulo} voltar><EstadoErro mensagem={mensagemDeErro(codigoDoErro(cliente.error), 'ler')} aoTentarDeNovo={() => { void cliente.refetch(); }} /></Pagina>;
  }
  return <Formulario key={id ?? 'novo'} id={id ?? null} inicial={deCliente(cliente.data)} titulo={titulo} />;
}

function Formulario({ id, inicial, titulo }: { id: string | null; inicial: Valores; titulo: string }) {
  const navegar = useNavigate();
  const [busca] = useSearchParams();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [v, setV] = useState(inicial);
  const [erros, setErros] = useState<Erros>({});
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [repetidos, setRepetidos] = useState<Parecido[] | null>(null);
  const alterado = JSON.stringify(v) !== JSON.stringify(inicial);
  const mudar = <K extends keyof Valores>(k: K, valor: Valores[K]) => { setV((x) => ({ ...x, [k]: valor })); setErro(null); setRepetidos(null); };

  async function gravar() {
    setSalvando(true);
    setErro(null);
    try {
      const r = await salvarCliente(operacao.chave(), paraDados(v), id);
      operacao.renovar();
      void consultas.invalidateQueries({ queryKey: ['clientes'] });
      void consultas.invalidateQueries({ queryKey: ['cliente', r.id] });
      if (busca.get('para') === 'venda') void navegar(`/vendas/nova?cliente=${r.id}`, { replace: true, state: { aviso: 'Cliente salvo' } });
      else void navegar(`/clientes/${r.id}`, { replace: true, state: { aviso: 'Cliente salvo' } });
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
      setSalvando(false);
    }
  }

  async function salvar(e: SyntheticEvent) {
    e.preventDefault();
    const encontrados = validar(v);
    setErros(encontrados);
    if (Object.keys(encontrados).length > 0) {
      if (encontrados.email || encontrados.aniversario) document.querySelector('details#cliente-mais')?.setAttribute('open', '');
      document.querySelector<HTMLElement>('#form-cliente [aria-invalid="true"]')?.focus();
      return;
    }
    // RF-18 e RN-26: avisa possível repetido, mas não bloqueia. Só pergunta uma vez por tentativa.
    const mudouNomeOuTelefone = !id || v.nome !== inicial.nome || v.telefone !== inicial.telefone;
    if (repetidos === null && mudouNomeOuTelefone) {
      setSalvando(true);
      try {
        const lista = await parecidos(v.nome.trim(), v.telefone, id);
        if (lista.length > 0) { setRepetidos(lista); setSalvando(false); return; }
      } catch (falha) {
        // Sem a conferência, salva assim mesmo: o aviso de repetido não pode impedir o cadastro.
        console.warn('Conferência de repetidos indisponível', falha);
      }
    }
    await gravar();
  }

  return (
    <Pagina titulo={titulo} voltar alterado={alterado}
      rodape={<Botao variante="principal" type="submit" form="form-cliente" ocupado={salvando} tour="cliente-salvar">Salvar cliente</Botao>}>
      <form id="form-cliente" noValidate onSubmit={(e) => { void salvar(e); }} className="flex max-w-2xl flex-col gap-6">
        <CampoTexto rotulo="Nome" value={v.nome} erro={erros.nome} autoFocus={!id} maxLength={120} autoComplete="off"
          onChange={(e) => { mudar('nome', e.target.value); }} tour="cliente-nome" />
        <div className="flex flex-col gap-2">
          <CampoTelefone rotulo="Telefone" opcional valor={v.telefone} aoMudar={(t) => { mudar('telefone', t); }} tour="cliente-telefone" />
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" className="size-6" checked={v.ehWhatsapp} onChange={(e) => { mudar('ehWhatsapp', e.target.checked); }} />
            Este número também é WhatsApp
          </label>
        </div>

        <details id="cliente-mais" className="rounded-canto border border-linha bg-superficie p-4" data-tour="cliente-mais">
          <summary className="min-h-12 cursor-pointer py-2 font-semibold">Mais informações (opcional): e-mail, aniversário, endereço e observações</summary>
          <div className="mt-4 flex flex-col gap-5">
            <CampoTexto rotulo="E-mail" opcional type="email" inputMode="email" autoComplete="off" value={v.email} erro={erros.email}
              onChange={(e) => { mudar('email', e.target.value); }} />
            <CampoTexto rotulo="Aniversário" opcional inputMode="numeric" value={v.aniversario} erro={erros.aniversario}
              onChange={(e) => { mudar('aniversario', e.target.value); }} ajuda="Dia e mês. O ano é opcional. Exemplo: 15/03" />
            <CampoTexto rotulo="Endereço" opcional value={v.endereco} onChange={(e) => { mudar('endereco', e.target.value); }} />
            <CampoTexto rotulo="Observações" opcional value={v.observacoes} onChange={(e) => { mudar('observacoes', e.target.value); }}
              ajuda="Ex.: prefere dourado, usa aro 16. Não anote saúde, religião ou assuntos íntimos." />
            <label className="flex min-h-12 items-center gap-3">
              <input type="checkbox" className="size-6" checked={v.aceitaMensagens} onChange={(e) => { mudar('aceitaMensagens', e.target.checked); }} />
              Pode receber mensagens de novidades
            </label>
          </div>
        </details>

        {repetidos && repetidos.length > 0 && (
          <section role="alert" className="flex flex-col gap-3 rounded-canto border-2 border-aviso bg-aviso-fundo p-5 text-texto" data-tour="cliente-repetido">
            {repetidos.map((r) => (
              <div key={r.id} className="flex flex-col gap-3">
                <p className="m-0 font-semibold">
                  {r.motivo === 'telefone'
                    ? `Já existe ${r.nome} com este telefone. É a mesma pessoa?`
                    : `Já existe ${r.nome}${r.telefone ? `, ${formatarTelefone(r.telefone)}` : ''}, com nome muito parecido. É a mesma pessoa?`}
                </p>
                <Botao variante="secundario" className="self-start" onClick={() => { void navegar(`/clientes/${r.id}`); }}>Usar o cadastro de {r.nome}</Botao>
              </div>
            ))}
            <Botao variante="secundario" className="self-start" ocupado={salvando} onClick={() => { void gravar(); }}>São pessoas diferentes</Botao>
          </section>
        )}
        {erro && <EstadoErro mensagem={erro} />}
      </form>
    </Pagina>
  );
}
