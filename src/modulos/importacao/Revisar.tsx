import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Escolha } from '../../componentes/Escolha';
import { ItemDeLista } from '../../componentes/ItemDeLista';
import { Pagina } from '../../componentes/Pagina';
import { Situacao } from '../../componentes/Situacao';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { analisarRepetidos, criarCategoria, decidirLinhas, linhasImportacao, salvarLinhas, useChavePorAssinatura } from './api';
import {
  abaInicial as calcularAbaInicial, aplicarQuantidadeUm, campoPorChave, categoriasFaltantes, contarResumo,
  descricaoRepeticao, linhasDaAba, nomeDaLinha, opcoesDecisao, partesResumo, payloadLinha, quantidadeSemPreencher,
  resumoDaLinha, tituloDaRevisao, validarCorrecao, valoresDaLinha, valoresExistentes, type Aba,
} from './resumo';
import type { DecisaoFinal, LinhaImportacao, TipoImportacao } from './tipos';

export interface RevisarProps {
  tipo: TipoImportacao;
  id: string;
  nomeArquivo: string;
  linhasIniciais: LinhaImportacao[];
  abaPedida?: Aba | undefined;
  dddPadrao?: string | undefined;
  categorias: string[];
  aoAdicionarCategorias: (nomes: string[]) => void;
  aoConfirmar: (linhas: LinhaImportacao[]) => void;
}

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'prontos', rotulo: 'Prontos' },
  { id: 'corrigir', rotulo: 'Para corrigir' },
  { id: 'repetidos', rotulo: 'Parecem repetidos' },
];

const estiloAba = (ativa: boolean) =>
  `min-h-13 rounded-canto border-2 px-4 font-semibold ${ativa ? 'border-marca bg-marca-suave text-marca-forte' : 'border-borda-campo bg-superficie text-texto hover:border-marca'}`;

/** Campos que a linha precisa mostrar para resolver os problemas atuais. */
function camposComProblema(linha: LinhaImportacao): string[] {
  const campos = new Set<string>();
  for (const p of linha.problemas) {
    campos.add(p.campo);
    if (p.campo === 'vencimento' && p.mensagem.includes('valor que já deve')) campos.add('valor_devido');
  }
  return [...campos];
}

export function Revisar({
  tipo, id, nomeArquivo, linhasIniciais, abaPedida, dddPadrao, categorias, aoAdicionarCategorias, aoConfirmar,
}: RevisarProps) {
  const [linhas, setLinhas] = useState<LinhaImportacao[]>(linhasIniciais);
  const [aba, setAba] = useState<Aba>(abaPedida ?? calcularAbaInicial(linhasIniciais));
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; tom: 'sucesso' | 'info' } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const [decidindo, setDecidindo] = useState(false);
  const [criandoCategorias, setCriandoCategorias] = useState(false);
  const [abertas, setAbertas] = useState<Record<number, string[]>>({});
  const [reanalisar, setReanalisar] = useState(false);
  const sujos = useRef(new Set<number>());
  const [sujosQtd, setSujosQtd] = useState(0);
  const chaves = useChavePorAssinatura();
  const linhasRef = useRef(linhas);
  useEffect(() => { linhasRef.current = linhas; }, [linhas]);

  const contagem = useMemo(() => contarResumo(linhas), [linhas]);
  const partes = partesResumo(contagem);
  const faltantes = useMemo(() => categoriasFaltantes(linhas, categorias), [linhas, categorias]);
  const semQuantidade = useMemo(() => quantidadeSemPreencher(linhas), [linhas]);
  const linhasCorrigir = useMemo(
    () => linhas.filter((l) => l.problemas.length > 0 || abertas[l.numero] !== undefined),
    [linhas, abertas],
  );

  function editarCampo(linha: LinhaImportacao, campo: string, valor: string) {
    setAbertas((atual) => {
      if (atual[linha.numero]) return atual;
      return { ...atual, [linha.numero]: camposComProblema(linha) };
    });
    const original = { ...linha.original, [campo]: valor };
    const r = validarCorrecao(tipo, linha.numero, original, categorias, dddPadrao);
    setLinhas((atual) => atual.map((l) => (l.numero === linha.numero ? { ...l, original: r.original, dados: r.dados, problemas: r.problemas } : l)));
    sujos.current.add(linha.numero);
    setSujosQtd(sujos.current.size);
  }

  function usarQuantidadeUm() {
    const r = aplicarQuantidadeUm(tipo, linhasRef.current, categorias, dddPadrao);
    if (r.alteradas.length === 0) return;
    setLinhas(r.linhas);
    for (const n of r.alteradas) sujos.current.add(n);
    setSujosQtd(sujos.current.size);
    setAviso({ tom: 'info', texto: r.alteradas.length === 1 ? '1 linha preenchida com quantidade 1.' : `${String(r.alteradas.length)} linhas preenchidas com quantidade 1.` });
  }

  function refletirCategorias(nomes: string[]): void {
    if (nomes.length === 0) return;
    aoAdicionarCategorias(nomes);
    const todas = [...categorias, ...nomes.filter((n) => !categorias.includes(n))];
    const antes = linhasRef.current;
    const atualizadas = antes.map((l) => {
      const r = validarCorrecao(tipo, l.numero, l.original, todas, dddPadrao);
      if (JSON.stringify(r.dados) === JSON.stringify(l.dados) && JSON.stringify(r.problemas) === JSON.stringify(l.problemas)) return l;
      sujos.current.add(l.numero);
      return { ...l, dados: r.dados, problemas: r.problemas };
    });
    const mudou = atualizadas.some((l, i) => l !== antes[i]);
    if (mudou) {
      setLinhas(atualizadas);
      setSujosQtd(sujos.current.size);
    }
  }

  async function criarCategorias() {
    if (faltantes.length === 0 || criandoCategorias) return;
    setCriandoCategorias(true);
    setErro(null);
    const criadas: string[] = [];
    try {
      for (const c of faltantes) {
        const assinatura = `categoria:${c.nome}`;
        try {
          await criarCategoria(chaves.chave(assinatura), c.nome);
          chaves.concluir(assinatura);
          criadas.push(c.nome);
        } catch (e) {
          if (codigoDoErro(e) === 'CATEGORIA_REPETIDA') {
            chaves.concluir(assinatura);
            criadas.push(c.nome);
          } else {
            throw e;
          }
        }
      }
      refletirCategorias(criadas);
      setAviso({ tom: 'sucesso', texto: criadas.length === 1 ? `Categoria criada: ${criadas[0] ?? ''}.` : `Categorias criadas: ${criadas.join(', ')}.` });
    } catch (e) {
      if (criadas.length > 0) {
        refletirCategorias(criadas);
        setAviso({ tom: 'info', texto: `${String(criadas.length)} ${criadas.length === 1 ? 'categoria criada' : 'categorias criadas'} antes do erro.` });
      }
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setCriandoCategorias(false);
    }
  }

  async function decidir(alvos: LinhaImportacao[], decisao: DecisaoFinal, lote: boolean) {
    if (alvos.length === 0 || decidindo) return;
    const numeros = alvos.map((l) => l.numero).sort((a, b) => a - b);
    const assinatura = `decidir:${decisao}:${numeros.join(',')}`;
    setDecidindo(true);
    setErro(null);
    try {
      await decidirLinhas(chaves.chave(assinatura), id, numeros, decisao);
      chaves.concluir(assinatura);
      const marcados = new Set(numeros);
      setLinhas((atual) => atual.map((l) => (marcados.has(l.numero) ? { ...l, decisao } : l)));
      if (lote) {
        setAviso({
          tom: 'sucesso',
          texto: alvos.length === 1 ? 'Decisão aplicada à outra linha.' : `Decisão aplicada às outras ${String(alvos.length)} linhas.`,
        });
      }
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setDecidindo(false);
    }
  }

  async function salvarSujos(numeros: number[]): Promise<boolean> {
    if (numeros.length === 0) return true;
    setSalvando(true);
    setErro(null);
    try {
      const atuais = linhasRef.current;
      for (let i = 0; i < numeros.length; i += 200) {
        const blocoNums = numeros.slice(i, i + 200);
        const conjunto = new Set(blocoNums);
        const bloco = atuais.filter((l) => conjunto.has(l.numero)).map(payloadLinha);
        const assinatura = `salvar:${blocoNums.join(',')}`;
        await salvarLinhas(chaves.chave(assinatura), id, bloco);
        chaves.concluir(assinatura);
      }
      for (const n of numeros) sujos.current.delete(n);
      setSujosQtd(sujos.current.size);
      return true;
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function concluirRevisao() {
    if (salvando || atualizando) return;
    const numeros = [...sujos.current].sort((a, b) => a - b);
    if (numeros.length > 0) {
      const ok = await salvarSujos(numeros);
      if (!ok) return;
    }
    if (numeros.length > 0 || reanalisar) {
      setAtualizando(true);
      setErro(null);
      const assinatura = `analisar:${id}`;
      try {
        await analisarRepetidos(chaves.chave(assinatura), id);
        chaves.concluir(assinatura);
        const frescas = await linhasImportacao(id);
        setLinhas(frescas);
        setAbertas({});
        setReanalisar(false);
        aoConfirmar(frescas);
      } catch (e) {
        setReanalisar(true);
        setErro(mensagemDeErro(codigoDoErro(e)));
      } finally {
        setAtualizando(false);
      }
      return;
    }
    aoConfirmar(linhasRef.current);
  }

  const ocupado = salvando || atualizando;

  return (
    <Pagina titulo={tituloDaRevisao(tipo)} voltar alterado={sujosQtd > 0}
      rodape={
        <Botao variante="principal" larguraTotal ocupado={ocupado}
          textoOcupado={atualizando ? 'Conferindo repetidos…' : 'Guardando correções…'}
          onClick={() => { void concluirRevisao(); }}>
          Revisar e concluir
        </Botao>
      }>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="m-0 break-words text-texto-2">Arquivo: {nomeArquivo}</p>
          <p className="m-0 text-bloco" data-tour="importar-resumo">
            {partes.map((p, i) => (
              <Fragment key={p}>{i > 0 && ' · '}<strong>{p}</strong></Fragment>
            ))}
          </p>
        </div>

        {erro && <Aviso tom="perigo" aoFechar={() => { setErro(null); }}>{erro}</Aviso>}
        {aviso && <Aviso tom={aviso.tom} aoFechar={() => { setAviso(null); }}>{aviso.texto}</Aviso>}
        {sujosQtd > 0 && (
          <p className="m-0 text-apoio text-texto-2">
            {sujosQtd === 1 ? 'Você tem 1 correção para guardar. Ela é salva ao continuar.' : `Você tem ${String(sujosQtd)} correções para guardar. Elas são salvas ao continuar.`}
          </p>
        )}

        <div role="tablist" aria-label="Partes da revisão" className="flex flex-wrap gap-2">
          {ABAS.map((a) => {
            const quantidade = a.id === 'prontos' ? contagem.prontos : a.id === 'corrigir' ? contagem.corrigir : contagem.repetidos;
            return (
              <button key={a.id} type="button" role="tab" id={`aba-${a.id}`} aria-selected={aba === a.id} aria-controls={`painel-${a.id}`}
                data-tour={a.id === 'corrigir' ? 'importar-problemas' : a.id === 'repetidos' ? 'importar-repetidos' : undefined}
                onClick={() => {
                  setAba(a.id);
                  if (a.id !== 'corrigir') setAbertas({});
                }} className={estiloAba(aba === a.id)}>
                {a.rotulo} <span className="numeros">({quantidade})</span>
              </button>
            );
          })}
        </div>

        <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`} className="flex min-w-0 flex-col gap-4">
          {aba === 'prontos' && <PainelProntos tipo={tipo} linhas={linhasDaAba(linhas, 'prontos')} />}
          {aba === 'corrigir' && (
            <PainelCorrigir tipo={tipo} linhas={linhasCorrigir} camposAbertos={abertas}
              faltantes={faltantes} criandoCategorias={criandoCategorias} aoCriarCategorias={() => { void criarCategorias(); }}
              semQuantidade={semQuantidade} aoUsarQuantidadeUm={usarQuantidadeUm} aoEditar={editarCampo} />
          )}
          {aba === 'repetidos' && (
            <PainelRepetidos tipo={tipo} todas={linhas} linhas={linhasDaAba(linhas, 'repetidos')}
              decidindo={decidindo}
              aoDecidir={(alvos, decisao, lote) => { void decidir(alvos, decisao, lote); }} />
          )}
        </div>
      </div>
    </Pagina>
  );
}

function PainelProntos({ tipo, linhas }: { tipo: TipoImportacao; linhas: LinhaImportacao[] }) {
  const [limite, setLimite] = useState(100);
  if (linhas.length === 0) return <p className="m-0">Nenhuma linha pronta ainda.</p>;
  const visiveis = linhas.slice(0, limite);
  return (
    <>
      <p className="m-0 text-texto-2">Estas linhas estão prontas para cadastrar.</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {visiveis.map((l, i) => (
          <ItemDeLista key={l.numero} titulo={nomeDaLinha(l)} detalhe={resumoDaLinha(tipo, l) || undefined} alternado={i % 2 === 1} lateral={`Linha ${String(l.numero)}`} />
        ))}
      </ul>
      {linhas.length > limite && (
        <Botao variante="secundario" className="self-center" onClick={() => { setLimite((atual) => atual + 100); }}>Mostrar mais</Botao>
      )}
    </>
  );
}

interface PainelCorrigirProps {
  tipo: TipoImportacao;
  linhas: LinhaImportacao[];
  camposAbertos: Record<number, string[]>;
  faltantes: { nome: string; linhas: number }[];
  criandoCategorias: boolean;
  aoCriarCategorias: () => void;
  semQuantidade: number;
  aoUsarQuantidadeUm: () => void;
  aoEditar: (linha: LinhaImportacao, campo: string, valor: string) => void;
}

function PainelCorrigir({
  tipo, linhas, camposAbertos, faltantes, criandoCategorias, aoCriarCategorias, semQuantidade, aoUsarQuantidadeUm, aoEditar,
}: PainelCorrigirProps) {
  const [limite, setLimite] = useState(100);
  const visiveis = linhas.slice(0, limite);
  return (
    <>
      {(faltantes.length > 0 || (tipo === 'produtos' && semQuantidade > 0)) && (
        <section aria-labelledby="acoes-lote" className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-4">
          <h2 id="acoes-lote" className="m-0 text-bloco font-semibold">Arrumar várias linhas de uma vez</h2>
          {faltantes.length > 0 && (
            <div className="flex flex-col items-start gap-2">
              <p className="m-0">
                Categorias que ainda não existem: <strong>{faltantes.map((f) => f.nome).join(', ')}</strong>.
              </p>
              <Botao variante="secundario" ocupado={criandoCategorias} textoOcupado="Criando…" onClick={aoCriarCategorias}>
                Criar as categorias que faltam
              </Botao>
            </div>
          )}
          {tipo === 'produtos' && semQuantidade > 0 && (
            <div className="flex flex-col items-start gap-2">
              <p className="m-0">
                {semQuantidade === 1 ? '1 linha está sem quantidade.' : `${String(semQuantidade)} linhas estão sem quantidade.`}
              </p>
              <Botao variante="secundario" onClick={aoUsarQuantidadeUm}>Usar quantidade 1 onde está vazio</Botao>
            </div>
          )}
        </section>
      )}

      {linhas.length === 0 ? (
        <p className="m-0">Nenhuma linha para corrigir.</p>
      ) : (
        <>
          <p className="m-0 text-texto-2">Cada linha mostra só o campo que precisa de atenção.</p>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {visiveis.map((linha) => {
              const nome = nomeDaLinha(linha);
              const campos = [...new Set([...camposComProblema(linha), ...(camposAbertos[linha.numero] ?? [])])];
              const temProblema = linha.problemas.length > 0;
              return (
                <li key={linha.numero} className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-4">
                  <h3 className="m-0 break-words text-bloco font-semibold">
                    Linha {linha.numero}{linha.dados.nome ? ` · ${nome}` : ''}
                  </h3>
                  {!temProblema && (
                    <p role="status" className="m-0 font-semibold text-sucesso">Tudo certo com esta linha.</p>
                  )}
                  {campos.map((chave) => {
                    const problema = linha.problemas.find((p) => p.campo === chave);
                    const campo = campoPorChave(tipo, chave);
                    const tipoEntrada = chave === 'email' ? 'email' : chave === 'telefone' || chave === 'whatsapp' ? 'tel' : 'text';
                    const modo = ['preco_venda', 'preco_custo', 'valor_devido'].includes(chave) ? 'decimal'
                      : ['quantidade', 'estoque_minimo'].includes(chave) ? 'numeric'
                        : chave === 'telefone' || chave === 'whatsapp' ? 'tel' : undefined;
                    return (
                      <CampoTexto key={chave} rotulo={campo?.titulo ?? chave}
                        value={linha.original[chave] ?? ''} erro={problema?.mensagem} ajuda={campo?.ajuda}
                        type={tipoEntrada} inputMode={modo} autoComplete="off"
                        onChange={(e) => { aoEditar(linha, chave, e.target.value); }} />
                    );
                  })}
                </li>
              );
            })}
          </ul>
          {linhas.length > limite && (
            <Botao variante="secundario" className="self-center" onClick={() => { setLimite((atual) => atual + 100); }}>Mostrar mais</Botao>
          )}
        </>
      )}
    </>
  );
}

function outrosParaAplicar(todas: LinhaImportacao[], linha: LinhaImportacao): LinhaImportacao[] {
  if (linha.repetido === null || linha.repetido === 'possivel' || linha.decisao === 'pendente') return [];
  const decisao = linha.decisao;
  return todas.filter((o) =>
    o.numero !== linha.numero && o.decisao === 'pendente' && o.repetido === linha.repetido && o.problemas.length === 0
    && (decisao === 'criar' || decisao === 'ignorar' || o.existente !== null));
}

interface PainelRepetidosProps {
  tipo: TipoImportacao;
  todas: LinhaImportacao[];
  linhas: LinhaImportacao[];
  decidindo: boolean;
  aoDecidir: (alvos: LinhaImportacao[], decisao: DecisaoFinal, lote: boolean) => void;
}

function PainelRepetidos({ tipo, todas, linhas, decidindo, aoDecidir }: PainelRepetidosProps) {
  const [limite, setLimite] = useState(50);
  if (linhas.length === 0) return <p className="m-0">Nenhuma linha parece repetida.</p>;
  const visiveis = linhas.slice(0, limite);
  return (
    <>
      <p className="m-0 text-texto-2">Compare o que já existe com o que veio na planilha e escolha o que fazer.</p>
      {visiveis.map((linha) => {
        const possivel = linha.repetido === 'possivel';
        const referencia = !linha.existente && linha.repetido_linha !== null
          ? todas.find((l) => l.numero === linha.repetido_linha) ?? null
          : null;
        const ladoEsquerdo = linha.existente ? valoresExistentes(tipo, linha.existente)
          : referencia ? valoresDaLinha(tipo, referencia) : [];
        const outros = outrosParaAplicar(todas, linha);
        return (
          <article key={linha.numero} aria-labelledby={`rep-${String(linha.numero)}`}
            className="flex min-w-0 flex-col gap-4 rounded-canto border border-linha bg-superficie p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={`rep-${String(linha.numero)}`} className="m-0 min-w-0 break-words text-bloco font-semibold">
                Linha {linha.numero} · {nomeDaLinha(linha)}
              </h3>
              <Situacao texto={possivel ? 'Pode ser repetido' : 'Parece repetido'} tom={possivel ? 'aviso' : 'info'} />
            </div>
            <p className="m-0 text-texto-2">{descricaoRepeticao(tipo, linha)}</p>
            <div className="grid min-w-0 grid-cols-2 gap-3">
              <section aria-label="Já existe" className="flex min-w-0 flex-col gap-2 rounded-canto bg-marca-suave p-3">
                <h4 className="m-0 text-apoio font-semibold uppercase tracking-wide text-texto-2">Já existe</h4>
                {referencia && <p className="m-0 text-apoio">Na linha {referencia.numero} da planilha</p>}
                <dl className="m-0 flex flex-col gap-2">
                  {ladoEsquerdo.map((v) => (
                    <div key={v.rotulo} className="flex min-w-0 flex-col">
                      <dt className="text-apoio text-texto-2">{v.rotulo}</dt>
                      <dd className="m-0 break-words font-semibold">{v.valor}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section aria-label="Na planilha" className="flex min-w-0 flex-col gap-2 rounded-canto border border-linha p-3">
                <h4 className="m-0 text-apoio font-semibold uppercase tracking-wide text-texto-2">Na planilha</h4>
                <dl className="m-0 flex flex-col gap-2">
                  {valoresDaLinha(tipo, linha).map((v) => (
                    <div key={v.rotulo} className="flex min-w-0 flex-col">
                      <dt className="text-apoio text-texto-2">{v.rotulo}</dt>
                      <dd className="m-0 break-words font-semibold">{v.valor}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>

            {possivel ? (
              <p className="m-0 rounded-canto bg-aviso-fundo p-3 text-aviso">
                Só um aviso: se for a mesma, você pode ajustar depois. Esta linha vai ser criada como nova.
              </p>
            ) : (
              <>
                <Escolha rotulo="O que fazer com esta linha?" opcoes={opcoesDecisao(tipo, linha)}
                  valor={linha.decisao === 'pendente' ? null : linha.decisao}
                  aoMudar={(d) => {
                    if (d === linha.decisao) return;
                    aoDecidir([linha], d, false);
                  }} />
                {linha.decisao !== 'pendente' && outros.length > 0 && (
                  <div className="flex flex-col items-start gap-2">
                    <p className="m-0 text-apoio text-texto-2">
                      {outros.length === 1 ? 'Há mais 1 linha parecida sem decisão.' : `Há mais ${String(outros.length)} linhas parecidas sem decisão.`}
                    </p>
                    <Botao variante="secundario" ocupado={decidindo} textoOcupado="Aplicando…"
                      onClick={() => { aoDecidir(outros, linha.decisao as DecisaoFinal, true); }}>
                      Fazer o mesmo com os outros
                    </Botao>
                  </div>
                )}
              </>
            )}
          </article>
        );
      })}
      {linhas.length > limite && (
        <Botao variante="secundario" className="self-center" onClick={() => { setLimite((atual) => atual + 50); }}>Mostrar mais</Botao>
      )}
    </>
  );
}
