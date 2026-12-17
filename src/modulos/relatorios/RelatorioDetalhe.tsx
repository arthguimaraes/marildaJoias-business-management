import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { BarraSimples } from '../../componentes/BarraSimples';
import { Botao } from '../../componentes/Botao';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { EstadoVazio } from '../../componentes/EstadoVazio';
import { Pagina } from '../../componentes/Pagina';
import { SeletorPeriodo, usePeriodo } from '../../componentes/SeletorPeriodo';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { baixarXlsx, reais, type Aba } from '../../servicos/planilha';
import { useRelatorio } from './api';
import { acharRelatorio, textoCelula, type DefinicaoRelatorio, type Linha } from './definicoes';

type Agrupamento = 'dia' | 'semana' | 'mes';

/** Planilha do relatório: dinheiro em reais, datas em ISO, o resto como está. */
export function abaDoRelatorio(def: DefinicaoRelatorio, linhas: Linha[]): Aba {
  return {
    nome: def.pergunta.replace(/[?:\\/*[\]]/g, '').slice(0, 31),
    linhas: [
      def.colunas.map((c) => c.rotulo),
      ...linhas.map((l) => def.colunas.map((c) => {
        const v = l[c.chave];
        if (v === null || v === undefined) return '';
        if (c.tipo === 'dinheiro') return reais(Number(v));
        if (c.tipo === 'numero' || c.tipo === 'pct') return Number(v);
        return String(v);
      })),
    ],
  };
}

export function RelatorioDetalhe() {
  const { nome } = useParams();
  const def = acharRelatorio(nome);
  const navegar = useNavigate();
  if (!def) {
    return (
      <Pagina titulo="Relatórios" voltar aoVoltar={() => { void navegar('/relatorios'); }}>
        <EstadoVazio mensagem="Esse relatório não existe." />
      </Pagina>
    );
  }
  return <Conteudo def={def} aoVoltar={() => { void navegar('/relatorios'); }} />;
}

function Conteudo({ def, aoVoltar }: { def: DefinicaoRelatorio; aoVoltar: () => void }) {
  const hoje = hojeEmSaoPaulo();
  const periodo = usePeriodo(hoje);
  const [agrupamento, setAgrupamento] = useState<Agrupamento>('dia');
  const { de, ate } = periodo.intervalo;
  const args: Record<string, unknown> = def.usaPeriodo ? { p_de: de, p_ate: ate } : {};
  if (def.agrupavel) args.p_agrupamento = agrupamento;
  const consulta = useRelatorio<Linha>(def.funcao, args, !def.usaPeriodo || !periodo.invalido);
  const linhas = consulta.data ?? [];
  const total = def.total(linhas);
  const barra = def.barra;
  const tipoBarra = def.colunas.find((c) => c.chave === barra)?.tipo ?? 'numero';
  const maximo = barra ? Math.max(0, ...linhas.map((l) => Number(l[barra] ?? 0))) : 0;
  const porExtenso = (iso: string) => dataPorExtenso(iso, hoje);

  return (
    <Pagina titulo={def.pergunta} voltar aoVoltar={aoVoltar}>
      <div className="flex flex-col gap-5">
        {def.usaPeriodo && (
          <div className="sem-impressao flex flex-col gap-4">
            <SeletorPeriodo estado={periodo} hoje={hoje} tour="relatorio-periodo" />
            {def.agrupavel && (
              <Escolha<Agrupamento> rotulo="Ver por" valor={agrupamento} aoMudar={setAgrupamento} tour="relatorio-agrupamento"
                opcoes={[{ valor: 'dia', rotulo: 'Dia' }, { valor: 'semana', rotulo: 'Semana' }, { valor: 'mes', rotulo: 'Mês' }]} />
            )}
          </div>
        )}
        {consulta.isPending && consulta.fetchStatus !== 'idle' ? <Esqueleto linhas={5} altura="h-12" />
          : consulta.isError ? (
            <EstadoErro mensagem={mensagemDeErro(codigoDoErro(consulta.error), 'ler')} aoTentarDeNovo={() => void consulta.refetch()} />
          ) : linhas.length === 0 ? <EstadoVazio mensagem={def.vazio} />
          : (
            <>
              <section aria-label={total.rotulo} className="flex flex-col gap-1">
                <span className="text-texto-2">{total.rotulo}</span>
                <span className="numeros text-valor font-semibold">{total.texto}</span>
              </section>
              {barra && (
                <div className="flex flex-col gap-3">
                  {linhas.slice(0, 10).map((l, i) => (
                    <BarraSimples key={i} rotulo={String(l[def.rotulo] ?? '')} valor={Number(l[barra] ?? 0)} maximo={maximo}
                      textoValor={textoCelula(l[barra], tipoBarra, porExtenso)} />
                  ))}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr>{def.colunas.map((c) => <th key={c.chave} scope="col" className="p-2">{c.rotulo}</th>)}</tr>
                  </thead>
                  <tbody>
                    {linhas.map((l, i) => (
                      <tr key={i} className="border-t border-linha">
                        {def.colunas.map((c) => (
                          <td key={c.chave} className={`p-2 ${c.tipo === 'texto' ? '' : 'numeros'}`}>{textoCelula(l[c.chave], c.tipo, porExtenso)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="sem-impressao flex flex-wrap gap-3">
                <Botao tour="relatorio-excel" onClick={() => { baixarXlsx(`${def.nome}-${hoje}.xlsx`, [abaDoRelatorio(def, linhas)]); }}>Baixar em Excel</Botao>
                <Botao variante="secundario" tour="relatorio-imprimir" onClick={() => { window.print(); }}>Imprimir</Botao>
              </div>
            </>
          )}
      </div>
    </Pagina>
  );
}
