import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { Situacao } from '../../componentes/Situacao';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { formatarTelefone } from '../../dominio/telefone';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { aniversarioPorExtenso, arquivarCliente, useCliente, type Cliente } from './api';

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  if (!valor) return null;
  return (
    <div className="flex flex-col sm:flex-row sm:gap-4">
      <dt className="font-semibold sm:w-48">{rotulo}</dt>
      <dd className="m-0 whitespace-pre-line">{valor}</dd>
    </div>
  );
}

/**
 * Ficha da cliente (7.4). Nesta fase: dados, saldo e arquivar. Compras, parcelas, Receber pagamento,
 * Nova venda, Ligar e WhatsApp chegam com as vendas (Fase 2, RF-17 e RF-21).
 */
export function FichaCliente() {
  const { id } = useParams();
  const cliente = useCliente(id);
  if (cliente.isPending) return <Pagina titulo="Cliente" voltar><Esqueleto linhas={4} /></Pagina>;
  if (cliente.isError) {
    return <Pagina titulo="Cliente" voltar><EstadoErro mensagem={mensagemDeErro(codigoDoErro(cliente.error), 'ler')} aoTentarDeNovo={() => { void cliente.refetch(); }} /></Pagina>;
  }
  return <Ficha c={cliente.data} />;
}

function Ficha({ c }: { c: Cliente }) {
  const local = useLocation();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [aviso, setAviso] = useState<string | null>((local.state as { aviso?: string } | null)?.aviso ?? null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Arquivar é reversível: executa e oferece "Desfazer" (5.1).
  async function arquivar(arquivo: boolean) {
    setOcupado(true);
    setErro(null);
    try {
      await arquivarCliente(operacao.chave(), c.id, arquivo);
      operacao.renovar();
      await Promise.all([consultas.invalidateQueries({ queryKey: ['cliente', c.id] }), consultas.invalidateQueries({ queryKey: ['clientes'] })]);
      setAviso(arquivo ? 'Cliente arquivado. Saiu da lista, e o histórico continua guardado.' : 'Cliente de volta à lista.');
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setOcupado(false);
    }
  }

  const telefone = c.telefone ?? c.whatsapp;
  return (
    <Pagina titulo={c.nome} voltar rodape={<Link to={`/clientes/${c.id}/editar`} className="botao-link principal" data-tour="cliente-editar">Editar</Link>}>
      {aviso && (
        <Aviso tom="sucesso" aoFechar={() => { setAviso(null); }}
          {...(aviso.startsWith('Cliente arquivado') ? { acao: { rotulo: 'Desfazer', aoClicar: () => { void arquivar(false); } } } : {})}>
          {aviso}
        </Aviso>
      )}
      {erro && <EstadoErro mensagem={erro} />}

      <p className="m-0 flex flex-wrap items-center gap-3 text-bloco" data-tour="cliente-saldo">
        {c.saldo > 0 ? <span>Deve <span className="font-semibold numeros">{formatarDinheiro(c.saldo)}</span></span> : <span>Não deve nada</span>}
        {!c.ativo && <Situacao texto="Arquivado" />}
      </p>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Dados e observações</h2>
        <dl className="m-0 flex flex-col gap-2">
          <Linha rotulo="Telefone" valor={telefone ? `${formatarTelefone(telefone)}${c.whatsapp ? ' · WhatsApp' : ''}` : 'Não informado'} />
          <Linha rotulo="E-mail" valor={c.email} />
          <Linha rotulo="Aniversário" valor={aniversarioPorExtenso(c)} />
          <Linha rotulo="Endereço" valor={c.endereco} />
          <Linha rotulo="Observações" valor={c.observacoes} />
          <Linha rotulo="Mensagens de novidades" valor={c.aceita_mensagens ? 'Pode receber' : 'Não quer receber'} />
          <Linha rotulo="Cadastrado em" valor={new Date(c.criado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} />
        </dl>
      </section>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">{c.ativo ? 'Tirar da lista' : 'Cliente arquivado'}</h2>
        {c.ativo ? (
          <>
            <p className="m-0">Arquivar tira o cadastro da lista. As compras antigas continuam guardadas.</p>
            <Botao variante="secundario" className="self-start" ocupado={ocupado} textoOcupado="Arquivando…" tour="cliente-arquivar" onClick={() => { void arquivar(true); }}>Arquivar cliente</Botao>
          </>
        ) : (
          <Botao variante="secundario" className="self-start" ocupado={ocupado} onClick={() => { void arquivar(false); }}>Trazer de volta para a lista</Botao>
        )}
      </section>
    </Pagina>
  );
}
