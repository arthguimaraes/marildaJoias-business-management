import { useMemo, useState } from 'react';
import { Botao } from '../../componentes/Botao';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Pagina } from '../../componentes/Pagina';
import { normalizarTelefone } from '../../dominio/telefone';
import { colunasNaoReconhecidas, exemplosDaColuna, obrigatoriosFaltando, type Mapa } from './leitura/colunas';
import { precisaDdd } from './leitura/validar';
import type { TipoImportacao } from './tipos';

export interface ConferirColunasProps {
  tipo: TipoImportacao;
  nomeArquivo: string;
  tabela: string[][];
  mapaInicial: Mapa;
  aoVoltar: () => void;
  aoTrocarArquivo: () => void;
  aoConcluir: (mapa: Mapa, dddPadrao: string | undefined) => void;
}

const ehLinhaExemplo = (l: string[]) => l.some((c) => /exemplo\s*\(apague esta linha\)/i.test(c));

/** Etapa "Conferir as colunas" (16.3): só aparece quando falta obrigatória ou sobra coluna. */
export function ConferirColunas({ tipo, nomeArquivo, tabela, mapaInicial, aoVoltar, aoTrocarArquivo, aoConcluir }: ConferirColunasProps) {
  const cabecalho = useMemo(() => tabela[0] ?? [], [tabela]);
  const corpo = useMemo(() => tabela.slice(1).filter((l) => !ehLinhaExemplo(l)), [tabela]);
  const faltando = useMemo(() => obrigatoriosFaltando(tipo, mapaInicial), [tipo, mapaInicial]);
  const [escolhas, setEscolhas] = useState<Record<string, number | undefined>>({});
  const [erros, setErros] = useState<Record<string, string | undefined>>({});
  const [ddd, setDdd] = useState('');
  const [erroDdd, setErroDdd] = useState<string | undefined>();

  const colunas = useMemo(
    () => cabecalho.map((titulo, i) => ({
      indice: i,
      titulo: titulo.trim() || `Coluna ${String(i + 1)}`,
      exemplos: exemplosDaColuna(corpo, i),
    })),
    [cabecalho, corpo],
  );
  const usadas = useMemo(() => new Set(Object.values(mapaInicial)), [mapaInicial]);

  const mapaAtual = useMemo(() => {
    const m: Mapa = { ...mapaInicial };
    for (const campo of faltando) {
      const i = escolhas[campo.chave];
      if (i !== undefined) m[campo.chave] = i;
    }
    return m;
  }, [mapaInicial, faltando, escolhas]);

  const ignoradas = useMemo(() => colunasNaoReconhecidas(cabecalho, mapaAtual), [cabecalho, mapaAtual]);
  const precisaDeDdd = faltando.every((c) => escolhas[c.chave] !== undefined) && precisaDdd(tipo, tabela, mapaAtual);

  function opcoesDoCampo(chave: string) {
    const escolhidasPorOutros = new Set(
      Object.entries(escolhas)
        .filter(([outra, indice]) => outra !== chave && indice !== undefined)
        .map(([, indice]) => indice),
    );
    return colunas.filter((c) => (!usadas.has(c.indice) && !escolhidasPorOutros.has(c.indice)) || escolhas[chave] === c.indice);
  }

  function continuar() {
    const novosErros: Record<string, string | undefined> = {};
    for (const campo of faltando) {
      if (escolhas[campo.chave] === undefined) novosErros[campo.chave] = `Escolha a coluna que tem ${campo.titulo.toLowerCase()}.`;
    }
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;
    if (precisaDeDdd) {
      const limpo = ddd.trim();
      const valido = /^\d{2}$/.test(limpo) && normalizarTelefone('999999999', limpo).ok;
      if (!valido) {
        setErroDdd('Escreva o DDD com 2 números. Exemplo: 48.');
        return;
      }
      aoConcluir(mapaAtual, limpo);
      return;
    }
    aoConcluir(mapaAtual, undefined);
  }

  return (
    <Pagina titulo="Conferir colunas da planilha" voltar aoVoltar={aoVoltar}
      rodape={<Botao variante="principal" larguraTotal onClick={continuar}>Continuar</Botao>}>
      <section className="flex flex-col gap-5" data-tour="importar-colunas" aria-labelledby="colunas-titulo">
        <div className="flex flex-col gap-1">
          <h2 id="colunas-titulo" className="m-0 text-bloco font-semibold">
            {faltando.length > 0 ? 'Só falta entender algumas colunas' : precisaDeDdd ? 'Falta o DDD dos telefones' : 'Algumas colunas não serão importadas'}
          </h2>
          <p className="m-0 break-words text-texto-2">Arquivo: {nomeArquivo}</p>
        </div>

        {faltando.map((campo) => {
          const erro = erros[campo.chave];
          const opcoes = opcoesDoCampo(campo.chave);
          const idErro = `erro-coluna-${campo.chave}`;
          return (
            <fieldset key={campo.chave} className="flex min-w-0 flex-col gap-2 border-0 p-0" aria-describedby={erro ? idErro : undefined}>
              <legend className="mb-2 text-bloco font-semibold">{campo.pergunta}</legend>
              <p className="-mt-1 mb-2 text-apoio text-texto-2">{campo.ajuda}</p>
              {opcoes.length === 0 ? (
                <p className="m-0 rounded-canto bg-aviso-fundo p-3 text-aviso">
                  Não há outra coluna disponível na planilha. Escolha outro arquivo ou use o modelo.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {opcoes.map((c) => {
                    const marcada = escolhas[campo.chave] === c.indice;
                    return (
                      <label key={c.indice}
                        className={`flex min-h-13 cursor-pointer items-start gap-3 rounded-canto border-2 px-4 py-3 ${marcada ? 'border-marca bg-marca-suave' : 'border-borda-campo bg-superficie hover:border-marca'}`}>
                        <input type="radio" name={`coluna-${campo.chave}`} className="mt-1 size-5 shrink-0 accent-[var(--color-marca)]"
                          checked={marcada}
                          onChange={() => {
                            setEscolhas((e) => ({ ...e, [campo.chave]: c.indice }));
                            setErros((e) => ({ ...e, [campo.chave]: undefined }));
                          }} />
                        <span className="flex min-w-0 flex-col">
                          <span className="break-words font-semibold">{c.titulo}</span>
                          <span className="break-words text-apoio text-texto-2">
                            {c.exemplos.length > 0 ? `Ex.: ${c.exemplos.join(' · ')}` : 'Coluna vazia'}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {erro && <p id={idErro} role="alert" className="m-0 font-semibold text-perigo">{erro}</p>}
            </fieldset>
          );
        })}

        {precisaDeDdd && (
          <CampoTexto rotulo="Qual o DDD desses telefones?" ajuda="Os telefones da planilha estão sem DDD. Exemplo: 48."
            inputMode="numeric" autoComplete="off" maxLength={2} value={ddd}
            erro={erroDdd}
            onChange={(e) => {
              setDdd(e.target.value.replace(/\D/g, '').slice(0, 2));
              setErroDdd(undefined);
            }} />
        )}

        {ignoradas.length > 0 && (
          <p className="m-0 rounded-canto border border-linha bg-superficie p-4">
            {ignoradas.length === 1 ? 'Esta coluna não será importada: ' : 'Estas colunas não serão importadas: '}
            <strong>{ignoradas.map((i) => cabecalho[i]?.trim() || `Coluna ${String(i + 1)}`).join(', ')}</strong>.
          </p>
        )}

        <div>
          <Botao variante="discreto" onClick={aoTrocarArquivo}>Escolher outro arquivo</Botao>
        </div>
      </section>
    </Pagina>
  );
}
