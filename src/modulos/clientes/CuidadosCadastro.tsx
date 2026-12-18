import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { Confirmacao } from '../../componentes/Confirmacao';
import { EstadoErro } from '../../componentes/EstadoErro';
import { formatarTelefone } from '../../dominio/telefone';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { useSessao } from '../../servicos/sessao';
import { anonimizarCliente, juntarClientes, parecidos, type Cliente, type Parecido } from './api';

/** RF-19: juntar cadastros repetidos. O cadastro aberto é o que fica. */
export function JuntarCadastros({ c, aoConcluir }: { c: Cliente; aoConcluir: (texto: string) => void }) {
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const candidatos = useQuery({
    queryKey: ['parecidos', c.id, c.nome, c.telefone],
    queryFn: () => parecidos(c.nome, c.telefone, c.id),
  });
  const [escolhido, setEscolhido] = useState<Parecido | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function juntar() {
    if (!escolhido) return;
    setOcupado(true);
    setErro(null);
    try {
      const r = await juntarClientes(operacao.chave(), c.id, escolhido.id);
      operacao.renovar();
      setEscolhido(null);
      await Promise.all([
        consultas.invalidateQueries({ queryKey: ['cliente', c.id] }),
        consultas.invalidateQueries({ queryKey: ['clientes'] }),
        consultas.invalidateQueries({ queryKey: ['parecidos', c.id] }),
      ]);
      aoConcluir(`Cadastros juntados. ${String(r.vendas_movidas)} venda(s) passaram para este cadastro.`);
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setOcupado(false);
    }
  }

  const lista = candidatos.data ?? [];
  return (
    <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
      <h2 className="m-0 text-bloco font-semibold">Cadastros parecidos</h2>
      {candidatos.isError && <EstadoErro mensagem={mensagemDeErro(codigoDoErro(candidatos.error), 'ler')} aoTentarDeNovo={() => { void candidatos.refetch(); }} />}
      {erro && <EstadoErro mensagem={erro} />}
      {candidatos.isSuccess && lista.length === 0 && <p className="m-0 text-texto-2">Nenhum cadastro parecido com este.</p>}
      {lista.length > 0 && (
        <>
          <p className="m-0">Se for a mesma pessoa, junte os cadastros. As compras e o saldo passam para este cadastro.</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {lista.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3">
                <span>{p.nome}{p.telefone ? ` · ${formatarTelefone(p.telefone)}` : ''}</span>
                <Botao variante="secundario" tour="cliente-juntar" onClick={() => { setEscolhido(p); }}>Juntar com este</Botao>
              </li>
            ))}
          </ul>
        </>
      )}
      <Confirmacao
        aberta={escolhido !== null}
        titulo="Juntar os cadastros?"
        textoConfirmar="Juntar os cadastros"
        textoVoltar="Voltar sem juntar"
        ocupado={ocupado}
        tour="cliente-juntar"
        aoConfirmar={() => { void juntar(); }}
        aoVoltar={() => { setEscolhido(null); }}
      >
        <p className="m-0">As compras e o saldo de <strong>{escolhido?.nome}</strong> passam para <strong>{c.nome}</strong>. O outro cadastro sai da lista.</p>
      </Confirmacao>
    </section>
  );
}

/** RF-61: remover os dados pessoais. Só o suporte, sem volta. */
export function AnonimizarCadastro({ c }: { c: Cliente }) {
  const { estado } = useSessao();
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [aberta, setAberta] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (estado.fase !== 'dentro' || estado.perfil.papel !== 'suporte') return null;

  async function anonimizar() {
    setOcupado(true);
    setErro(null);
    try {
      const r = await anonimizarCliente(operacao.chave(), c.id);
      operacao.renovar();
      setAberta(false);
      await consultas.invalidateQueries({ queryKey: ['clientes'] });
      consultas.removeQueries({ queryKey: ['cliente', c.id] });
      void navegar('/clientes', { state: { aviso: `Dados pessoais removidos. O cadastro agora é "Cliente removida nº ${String(r.numero)}".` } });
    } catch (e) {
      setAberta(false);
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
      <h2 className="m-0 text-bloco font-semibold">Remover dados pessoais</h2>
      <p className="m-0">Apaga nome, telefone, e-mail, endereço e observações deste cadastro. As vendas continuam nos relatórios, sem o nome. Não é possível desfazer.</p>
      {erro && <EstadoErro mensagem={erro} />}
      <Botao variante="secundario" className="self-start" tour="cliente-anonimizar" onClick={() => { setAberta(true); }}>Remover dados pessoais</Botao>
      <Confirmacao
        aberta={aberta}
        titulo="Remover os dados pessoais?"
        textoConfirmar="Remover os dados"
        textoVoltar="Voltar sem remover"
        perigo
        ocupado={ocupado}
        tour="cliente-anonimizar"
        aoConfirmar={() => { void anonimizar(); }}
        aoVoltar={() => { setAberta(false); }}
      >
        <p className="m-0">Os dados pessoais de <strong>{c.nome}</strong> serão apagados para sempre. Se houver valor a receber ou crédito, acerte o saldo antes.</p>
      </Confirmacao>
    </section>
  );
}
