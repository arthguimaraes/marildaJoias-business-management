import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import {
  analisarRepetidos, descartarImportacao, iniciarImportacao, linhasImportacao, salvarLinhas,
  useCategoriasImportacao, useChavePorAssinatura, useImportacaoEmRevisao,
} from './api';
import { ConferirColunas } from './Colunas';
import { ConfirmarImportacao, ResultadoDaImportacao } from './Confirmar';
import { MENSAGEM_ARQUIVO } from './leitura/arquivo';
import { colunasNaoReconhecidas, obrigatoriosFaltando, reconhecerColunas, type Mapa } from './leitura/colunas';
import { lerNoWorker } from './leitura/lerNoWorker';
import { precisaDdd, validarTabela } from './leitura/validar';
import { ErroLeitura } from './leitura/xlsx';
import { Revisar } from './Revisar';
import { inferirDdd, nomeDoTipo, type Aba } from './resumo';
import type {
  ImportacaoEmRevisao, LinhaImportacao, LinhaParaSalvar, ResultadoDesfazer, ResultadoImportacao, TipoImportacao,
} from './tipos';

const LIMITE_BYTES = 5 * 1024 * 1024;
const TAMANHO_BLOCO = 200;

type Progresso =
  | { fase: 'lendo' }
  | { fase: 'conferindo' }
  | { fase: 'guardando'; enviadas: number; total: number }
  | { fase: 'repetidos' };

function textoProgresso(p: Progresso): string {
  if (p.fase === 'lendo') return 'Lendo planilha…';
  if (p.fase === 'conferindo') return 'Conferindo linhas…';
  if (p.fase === 'guardando') return `Guardando linhas… ${String(p.enviadas)} de ${String(p.total)}`;
  return 'Procurando repetidos…';
}

function tituloProgresso(p: Progresso): string {
  if (p.fase === 'lendo') return 'Lendo a planilha';
  if (p.fase === 'conferindo') return 'Conferindo a planilha';
  if (p.fase === 'guardando') return 'Guardando a planilha';
  return 'Procurando repetidos';
}

interface Pendente {
  nomeArquivo: string;
  tabela: string[][];
  mapa: Mapa;
  dddPadrao: string | undefined;
}

interface Fluxo {
  id: string;
  tipo: TipoImportacao;
  nomeArquivo: string;
  linhas: LinhaImportacao[];
  dddPadrao: string | undefined;
}

type Etapa = 'arquivo' | 'colunas' | 'revisar' | 'confirmar' | 'resultado';

function tituloDaEscolha(tipo: TipoImportacao): string {
  return tipo === 'produtos' ? 'Trazer produtos de uma planilha' : 'Trazer clientes de uma planilha';
}

/**
 * Importação em massa (seção 16): escolher o arquivo, conferir colunas, revisar, decidir os
 * repetidos, confirmar e ver o resultado. A planilha é lida no aparelho, num Web Worker.
 */
export function Importar({ tipo }: { tipo: TipoImportacao }) {
  const consultas = useQueryClient();
  const emRevisao = useImportacaoEmRevisao();
  const categoriasQuery = useCategoriasImportacao();
  const chaveInicio = useChaveOperacao();
  const chaveDescarte = useChaveOperacao();
  const chaves = useChavePorAssinatura();
  const arquivoRef = useRef<HTMLInputElement>(null);

  const [etapa, setEtapa] = useState<Etapa>('arquivo');
  const [tabelaPendente, setTabelaPendente] = useState<{ nomeArquivo: string; tabela: string[][]; mapaInicial: Mapa } | null>(null);
  const [paraSalvar, setParaSalvar] = useState<Pendente | null>(null);
  const [fluxo, setFluxo] = useState<Fluxo | null>(null);
  const [abaPedida, setAbaPedida] = useState<Aba | undefined>(undefined);
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);
  const [desfeito, setDesfeito] = useState<ResultadoDesfazer | null>(null);
  const [progresso, setProgresso] = useState<Progresso | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [baixandoModelo, setBaixandoModelo] = useState(false);
  const [categoriasExtras, setCategoriasExtras] = useState<string[]>([]);
  const [continuando, setContinuando] = useState(false);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [erroDescarte, setErroDescarte] = useState<string | null>(null);

  const nomesCategorias = useMemo(() => {
    const base = categoriasQuery.data?.map((c) => c.nome) ?? [];
    return [...new Set([...base, ...categoriasExtras])];
  }, [categoriasQuery.data, categoriasExtras]);

  const titulo = tituloDaEscolha(tipo);
  const ocupado = progresso !== null || baixandoModelo;

  async function categoriasAtuais(): Promise<string[]> {
    if (categoriasQuery.data) return nomesCategorias;
    const r = await categoriasQuery.refetch();
    const base = (r.data ?? []).map((c) => c.nome);
    return [...new Set([...base, ...categoriasExtras])];
  }

  async function baixarModelo() {
    if (baixandoModelo) return;
    setBaixandoModelo(true);
    setErro(null);
    try {
      const { gerarModelo } = await import('./leitura/modelo');
      const bytes = gerarModelo(tipo);
      const copia = new Uint8Array(bytes.byteLength);
      copia.set(bytes);
      const blob = new Blob([copia.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const endereco = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = endereco;
      link.download = `modelo-${tipo}.xlsx`;
      link.style.display = 'none';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => { URL.revokeObjectURL(endereco); }, 1000);
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setBaixandoModelo(false);
    }
  }

  async function validarEGuardar(p: Pendente) {
    setErro(null);
    setParaSalvar(p);
    setProgresso({ fase: 'conferindo' });
    try {
      const categorias = await categoriasAtuais();
      let linhas: LinhaParaSalvar[];
      try {
        linhas = validarTabela(tipo, p.tabela, p.mapa, {
          categorias,
          ...(p.dddPadrao ? { dddPadrao: p.dddPadrao } : {}),
        });
      } catch (e) {
        setErro(e instanceof ErroLeitura ? MENSAGEM_ARQUIVO[e.codigo] : mensagemDeErro(codigoDoErro(e)));
        setParaSalvar(null);
        setTabelaPendente(null);
        setEtapa('arquivo');
        return;
      }
      if (linhas.length === 0) {
        setErro(mensagemDeErro('PLANILHA_SEM_LINHAS'));
        setParaSalvar(null);
        setTabelaPendente(null);
        setEtapa('arquivo');
        return;
      }
      const { id } = await iniciarImportacao(chaveInicio.chave(), tipo, p.nomeArquivo);
      setProgresso({ fase: 'guardando', enviadas: 0, total: linhas.length });
      for (let i = 0; i < linhas.length; i += TAMANHO_BLOCO) {
        const bloco = linhas.slice(i, i + TAMANHO_BLOCO);
        const assinatura = `salvar:${id}:${String(i)}:${String(bloco.length)}`;
        await salvarLinhas(chaves.chave(assinatura), id, bloco);
        chaves.concluir(assinatura);
        setProgresso({ fase: 'guardando', enviadas: Math.min(i + TAMANHO_BLOCO, linhas.length), total: linhas.length });
      }
      setProgresso({ fase: 'repetidos' });
      const assinaturaAnalise = `analisar:${id}`;
      await analisarRepetidos(chaves.chave(assinaturaAnalise), id);
      const frescas = await linhasImportacao(id);
      chaves.concluir(assinaturaAnalise);
      chaveInicio.renovar();
      setFluxo({ id, tipo, nomeArquivo: p.nomeArquivo, linhas: frescas, dddPadrao: p.dddPadrao });
      setTabelaPendente(null);
      setParaSalvar(null);
      setAbaPedida(undefined);
      setResultado(null);
      setDesfeito(null);
      setEtapa('revisar');
      void consultas.invalidateQueries({ queryKey: ['importacao-em-revisao'] });
    } catch (e) {
      const codigo = codigoDoErro(e);
      setErro(mensagemDeErro(codigo));
      setTabelaPendente(null);
      setEtapa('arquivo');
      if (codigo === 'IMPORTACAO_EM_ANDAMENTO') {
        setParaSalvar(null);
        void consultas.invalidateQueries({ queryKey: ['importacao-em-revisao'] });
      }
    } finally {
      setProgresso(null);
    }
  }

  async function aceitarArquivo(arquivo: File) {
    if (progresso) return;
    if (paraSalvar) {
      // Nova tentativa com outro arquivo: a chave anterior pode já pertencer a uma importação iniciada.
      chaveInicio.renovar();
      setParaSalvar(null);
    }
    setErro(null);
    if (arquivo.size > LIMITE_BYTES) {
      setErro(mensagemDeErro('ARQUIVO_GRANDE'));
      return;
    }
    setProgresso({ fase: 'lendo' });
    try {
      const resposta = await lerNoWorker(arquivo);
      if (!resposta.ok) {
        setErro(MENSAGEM_ARQUIVO[resposta.codigo]);
        return;
      }
      const tabela = resposta.tabela;
      if (tabela.length === 0) {
        setErro(MENSAGEM_ARQUIVO.VAZIO);
        return;
      }
      const cabecalho = tabela[0] ?? [];
      if (cabecalho.every((c) => c.trim() === '')) {
        setErro(mensagemDeErro('PLANILHA_SEM_CABECALHO'));
        return;
      }
      const mapa = reconhecerColunas(tipo, cabecalho);
      const faltaObrigatoria = obrigatoriosFaltando(tipo, mapa).length > 0;
      const sobraColuna = colunasNaoReconhecidas(cabecalho, mapa).length > 0;
      if (faltaObrigatoria || sobraColuna || precisaDdd(tipo, tabela, mapa)) {
        setTabelaPendente({ nomeArquivo: arquivo.name, tabela, mapaInicial: mapa });
        setEtapa('colunas');
        return;
      }
      await validarEGuardar({ nomeArquivo: arquivo.name, tabela, mapa, dddPadrao: undefined });
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setProgresso(null);
    }
  }

  async function continuarRevisao(revisao: ImportacaoEmRevisao) {
    if (continuando) return;
    setContinuando(true);
    setErro(null);
    try {
      const linhas = await linhasImportacao(revisao.id);
      setFluxo({
        id: revisao.id,
        tipo: revisao.tipo,
        nomeArquivo: revisao.nome_arquivo,
        linhas,
        dddPadrao: revisao.tipo === 'clientes' ? inferirDdd(linhas) : undefined,
      });
      setAbaPedida(undefined);
      setResultado(null);
      setDesfeito(null);
      setEtapa('revisar');
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setContinuando(false);
    }
  }

  async function descartar(revisao: ImportacaoEmRevisao) {
    if (descartando) return;
    setDescartando(true);
    setErroDescarte(null);
    try {
      await descartarImportacao(chaveDescarte.chave(), revisao.id);
      chaveDescarte.renovar();
      consultas.setQueryData(['importacao-em-revisao'], null);
      void consultas.invalidateQueries({ queryKey: ['importacao-em-revisao'] });
      setConfirmarDescarte(false);
      setErro(null);
      setParaSalvar(null);
      setEtapa('arquivo');
    } catch (e) {
      setErroDescarte(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setDescartando(false);
    }
  }

  function adicionarCategorias(nomes: string[]) {
    setCategoriasExtras((atual) => [...new Set([...atual, ...nomes])]);
    void consultas.invalidateQueries({ queryKey: ['categorias'] });
  }

  function voltarParaArquivo() {
    setTabelaPendente(null);
    setErro(null);
    setEtapa('arquivo');
  }

  function aoArrastarSobre(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastando(true);
  }

  function aoSoltar(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastando(false);
    const arquivo = e.dataTransfer.files[0];
    if (arquivo) void aceitarArquivo(arquivo);
  }

  if (progresso) {
    return (
      <Pagina titulo={tituloProgresso(progresso)} voltar={false}>
        <div role="status" aria-live="polite" className="flex flex-col gap-4">
          <p className="m-0 text-bloco font-semibold">{textoProgresso(progresso)}</p>
          <p className="m-0 text-texto-2">
            {progresso.fase === 'lendo' ? 'A planilha é lida no seu aparelho. Espere um instante.' : 'Espere um instante.'}
          </p>
          <Esqueleto linhas={4} />
        </div>
      </Pagina>
    );
  }

  if (etapa === 'revisar' && fluxo) {
    return (
      <Revisar
        key={fluxo.id}
        tipo={fluxo.tipo}
        id={fluxo.id}
        nomeArquivo={fluxo.nomeArquivo}
        linhasIniciais={fluxo.linhas}
        abaPedida={abaPedida}
        dddPadrao={fluxo.dddPadrao}
        categorias={nomesCategorias}
        aoAdicionarCategorias={adicionarCategorias}
        aoConfirmar={(linhas) => {
          setFluxo({ ...fluxo, linhas });
          setAbaPedida(undefined);
          setEtapa('confirmar');
        }}
      />
    );
  }

  if (etapa === 'confirmar' && fluxo) {
    return (
      <ConfirmarImportacao
        tipo={fluxo.tipo}
        id={fluxo.id}
        nomeArquivo={fluxo.nomeArquivo}
        linhas={fluxo.linhas}
        categorias={nomesCategorias}
        aoVoltarParaRevisar={(aba) => {
          setAbaPedida(aba);
          setEtapa('revisar');
        }}
        aoConcluir={(r) => {
          setResultado(r);
          setDesfeito(null);
          setEtapa('resultado');
        }}
      />
    );
  }

  if (etapa === 'resultado' && fluxo && resultado) {
    return (
      <ResultadoDaImportacao
        tipo={fluxo.tipo}
        id={fluxo.id}
        resultado={resultado}
        desfeito={desfeito}
        aoDesfazer={(r) => { setDesfeito(r); }}
      />
    );
  }

  if (etapa === 'colunas' && tabelaPendente) {
    return (
      <ConferirColunas
        tipo={tipo}
        nomeArquivo={tabelaPendente.nomeArquivo}
        tabela={tabelaPendente.tabela}
        mapaInicial={tabelaPendente.mapaInicial}
        aoVoltar={voltarParaArquivo}
        aoTrocarArquivo={voltarParaArquivo}
        aoConcluir={(mapa, dddPadrao) => {
          const p: Pendente = { nomeArquivo: tabelaPendente.nomeArquivo, tabela: tabelaPendente.tabela, mapa, dddPadrao };
          setTabelaPendente(null);
          void validarEGuardar(p);
        }}
      />
    );
  }

  if (emRevisao.isPending) {
    return <Pagina titulo={titulo} voltar><Esqueleto linhas={4} /></Pagina>;
  }
  if (emRevisao.isError) {
    return (
      <Pagina titulo={titulo} voltar>
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(emRevisao.error), 'ler')} aoTentarDeNovo={() => { void emRevisao.refetch(); }} />
      </Pagina>
    );
  }

  const revisao = emRevisao.data;
  if (revisao) {
    const outroTipo = revisao.tipo !== tipo;
    return (
      <Pagina
        titulo={titulo}
        voltar
        rodape={
          <Botao variante="principal" larguraTotal ocupado={continuando} textoOcupado="Abrindo revisão…"
            onClick={() => { void continuarRevisao(revisao); }}>
            Continuar
          </Botao>
        }
      >
        <section aria-labelledby="retomada-titulo" className="flex flex-col gap-4 rounded-canto border border-linha bg-superficie p-5">
          <h2 id="retomada-titulo" className="m-0 text-bloco font-semibold">Você tem uma planilha em revisão.</h2>
          <p className="m-0 break-words">Arquivo: {revisao.nome_arquivo}</p>
          <p className="m-0 text-texto-2">
            Planilha de {nomeDoTipo(revisao.tipo)} com {revisao.linhas} {revisao.linhas === 1 ? 'linha' : 'linhas'}.
            {revisao.com_problema > 0 ? ` ${String(revisao.com_problema)} para corrigir.` : ''}
            {revisao.pendentes > 0 ? ` ${String(revisao.pendentes)} ${revisao.pendentes === 1 ? 'repetido sem decisão' : 'repetidos sem decisão'}.` : ''}
          </p>
          {outroTipo && (
            <p className="m-0 rounded-canto bg-info-fundo p-3 text-info">
              Esta planilha é de {nomeDoTipo(revisao.tipo)}. Continue a revisão ou descarte para importar {nomeDoTipo(tipo)}.
            </p>
          )}
          {erro && <Aviso tom="perigo" aoFechar={() => { setErro(null); }}>{erro}</Aviso>}
          <div>
            <Botao variante="secundario" disabled={continuando} onClick={() => { setConfirmarDescarte(true); }}>
              Descartar
            </Botao>
          </div>
        </section>

        <Confirmacao
          aberta={confirmarDescarte}
          titulo="Descartar esta planilha?"
          textoConfirmar="Descartar planilha"
          textoVoltar="Manter planilha"
          perigo
          ocupado={descartando}
          aoConfirmar={() => { void descartar(revisao); }}
          aoVoltar={() => { setConfirmarDescarte(false); setErroDescarte(null); }}
        >
          <div className="flex flex-col gap-3">
            <p className="m-0">As linhas desta planilha serão apagadas. Você poderá escolher outra depois.</p>
            {erroDescarte && <p role="alert" className="m-0 font-semibold text-perigo">{erroDescarte}</p>}
          </div>
        </Confirmacao>
      </Pagina>
    );
  }

  return (
    <Pagina
      titulo={titulo}
      voltar
      rodape={
        <Botao variante="principal" larguraTotal tour="importar-arquivo" ocupado={ocupado} textoOcupado="Lendo planilha…"
          onClick={() => { arquivoRef.current?.click(); }}>
          Escolher planilha
        </Botao>
      }
    >
      <div className="flex flex-col gap-6">
        {erro && (paraSalvar ? (
          <Aviso tom="perigo" acao={{
            rotulo: 'Tentar de novo',
            aoClicar: () => { setErro(null); void validarEGuardar(paraSalvar); },
          }}>
            {erro}
          </Aviso>
        ) : (
          <Aviso tom="perigo" aoFechar={() => { setErro(null); }}>{erro}</Aviso>
        ))}

        <section aria-labelledby="tenho-planilha" className="flex flex-col gap-3">
          <h2 id="tenho-planilha" className="m-0 text-bloco font-semibold">Tenho uma planilha</h2>
          <p className="m-0 text-texto-2">Use um arquivo .xlsx ou .csv com até 2.000 linhas e 5 MB.</p>
          <div
            onDragOver={aoArrastarSobre}
            onDragEnter={aoArrastarSobre}
            onDragLeave={() => { setArrastando(false); }}
            onDrop={aoSoltar}
            className={`flex flex-col gap-1 rounded-canto border-2 border-dashed p-5 ${arrastando ? 'border-marca bg-marca-suave' : 'border-borda-campo bg-superficie'}`}
          >
            <p className="m-0 font-semibold">Arraste a planilha até aqui.</p>
            <p className="m-0 text-apoio text-texto-2">Ou use o botão Escolher planilha.</p>
          </div>
        </section>

        <section aria-labelledby="quero-planilha" className="flex flex-col items-start gap-3">
          <h2 id="quero-planilha" className="m-0 text-bloco font-semibold">Quero preencher uma planilha</h2>
          <p className="m-0 text-texto-2">
            Baixe o modelo, preencha no computador e volte aqui para importar. O modelo já vem com as
            colunas certas e uma aba explicando como preencher.
          </p>
          <Botao variante="secundario" tour="importar-modelo" ocupado={baixandoModelo} textoOcupado="Preparando o modelo…"
            onClick={() => { void baixarModelo(); }}>
            Baixar modelo
          </Botao>
        </section>

        {tipo === 'produtos' && (
          <p className="m-0 text-apoio text-texto-2">
            Prefere cadastrar sem planilha? <Link to="/produtos/serie">Cadastre várias peças em série</Link>.
          </p>
        )}
      </div>

      <input
        ref={arquivoRef}
        type="file"
        accept=".xlsx,.xls,.xlsm,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = '';
          if (arquivo) void aceitarArquivo(arquivo);
        }}
      />
    </Pagina>
  );
}

export function ImportarProdutos() {
  return <Importar tipo="produtos" />;
}

export function ImportarClientes() {
  return <Importar tipo="clientes" />;
}
