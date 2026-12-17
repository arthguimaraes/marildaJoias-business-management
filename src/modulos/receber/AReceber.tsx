import { Link } from 'react-router';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { linkWhatsApp, useConfiguracoes } from '../vendas/api';
import { ROTULO_GRUPO, grupoDoVencimento, textoCobranca, useAReceber, type Grupo, type ItemAReceber } from './api';

const ORDEM: Grupo[] = ['atrasados', 'hoje', 'semana', 'depois'];

/** A receber (7.7): o que falta receber, separado por vencimento. */
export function AReceber() {
  const lista = useAReceber();
  const config = useConfiguracoes();
  const hoje = hojeEmSaoPaulo();
  const acoes = <Link to="/a-receber/divida-antiga" className="botao-link" data-tour="receber-divida-antiga">Anotar dívida antiga</Link>;

  if (lista.isPending || config.isPending) return <Pagina titulo="A receber" acoes={acoes}><Esqueleto linhas={5} /></Pagina>;
  if (lista.isError || config.isError) {
    return (
      <Pagina titulo="A receber" acoes={acoes}>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(lista.error ?? config.error), 'ler')} aoTentarDeNovo={() => { void lista.refetch(); void config.refetch(); }} />
      </Pagina>
    );
  }
  const itens = lista.data;
  const total = itens.reduce((s, i) => s + i.pendente, 0);
  const grupos = new Map<Grupo, ItemAReceber[]>();
  for (const i of itens) {
    const g = grupoDoVencimento(i.vencimento, hoje);
    grupos.set(g, [...(grupos.get(g) ?? []), i]);
  }

  return (
    <Pagina titulo="A receber" acoes={acoes}>
      <p className="m-0 text-bloco" data-tour="receber-total">
        {total > 0 ? <>Falta receber <span className="font-semibold numeros">{formatarDinheiro(total)}</span></> : 'Ninguém deve nada. Tudo recebido.'}
      </p>
      {ORDEM.filter((g) => grupos.has(g)).map((g) => {
        const doGrupo = grupos.get(g) ?? [];
        return (
          <section key={g} className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5" data-tour={`receber-grupo-${g}`}>
            <h2 className="m-0 text-bloco font-semibold">{ROTULO_GRUPO[g]} · <span className="numeros">{formatarDinheiro(doGrupo.reduce((s, i) => s + i.pendente, 0))}</span></h2>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {doGrupo.map((i) => {
                const data = dataPorExtenso(i.vencimento, hoje);
                const mensagem = textoCobranca(config.data.mensagem_cobranca, i.cliente, formatarDinheiro(i.pendente), data);
                return (
                  <li key={`${i.venda_id}-${String(i.numero_parcela)}`} className="flex flex-col gap-2 border-t border-linha pt-3 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col">
                      <Link to={`/clientes/${i.cliente_id}`} className="font-semibold">{i.cliente}</Link>
                      <span>
                        <span className="numeros font-semibold">{formatarDinheiro(i.pendente)}</span> · {g === 'atrasados' ? `venceu ${data}` : `vence ${data}`}
                        {i.tipo === 'saldo_anterior' ? ' · dívida antiga' : ` · venda nº ${String(i.numero)}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/receber/${i.cliente_id}`} className="botao-link principal" data-tour="receber-linha-receber">Receber</Link>
                      {i.telefone && (
                        <a href={linkWhatsApp(i.telefone, mensagem)} target="_blank" rel="noreferrer" className="botao-link" data-tour="receber-linha-whatsapp">Lembrar no WhatsApp</a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Pagina>
  );
}
