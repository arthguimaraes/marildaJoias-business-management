import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Pagina } from '../../componentes/Pagina';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { concluirImportacao, desfazerImportacao, invalidarDadosImportacao } from './api';
import {
  bloqueiosParaConcluir, categoriasFaltantes, descreverMantido, fraseConfirmacao, frasesResultado, linkDoTipo, linhasDesfeitas,
} from './resumo';
import type { Aba } from './resumo';
import type { LinhaImportacao, ResultadoDesfazer, ResultadoImportacao, TipoImportacao } from './tipos';

export interface ConfirmarImportacaoProps {
  tipo: TipoImportacao;
  id: string;
  nomeArquivo: string;
  linhas: LinhaImportacao[];
  categorias: string[];
  aoVoltarParaRevisar: (aba?: Aba) => void;
  aoConcluir: (resultado: ResultadoImportacao) => void;
}

/** Etapa "Confirmar" (16.3, item 5): a pessoa lê o que vai acontecer e só então conclui. */
export function ConfirmarImportacao({ tipo, id, nomeArquivo, linhas, categorias, aoVoltarParaRevisar, aoConcluir }: ConfirmarImportacaoProps) {
  const consultas = useQueryClient();
  const chave = useChaveOperacao();
  const [concluindo, setConcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const bloqueios = bloqueiosParaConcluir(tipo, linhas);
  const frase = fraseConfirmacao(tipo, linhas);
  const faltantes = tipo === 'produtos' ? categoriasFaltantes(linhas, categorias) : [];
  const temProblema = linhas.some((l) => l.problemas.length > 0);
  const temPendente = linhas.some((l) => l.decisao === 'pendente');
  const abaSugerida: Aba | undefined = temProblema ? 'corrigir' : temPendente ? 'repetidos' : undefined;

  async function concluir() {
    if (bloqueios.length > 0 || concluindo) return;
    setConcluindo(true);
    setErro(null);
    try {
      const r = await concluirImportacao(chave.chave(), id);
      chave.renovar();
      invalidarDadosImportacao(consultas);
      aoConcluir(r);
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setConcluindo(false);
    }
  }

  return (
    <Pagina titulo="Confirmar importação" voltar aoVoltar={() => { if (!concluindo) aoVoltarParaRevisar(abaSugerida); }}
      rodape={
        <Botao variante="principal" larguraTotal tour="importar-concluir"
          ocupado={concluindo} textoOcupado="Concluindo importação…"
          disabled={bloqueios.length > 0}
          onClick={() => { void concluir(); }}>
          Concluir importação
        </Botao>
      }>
      <div className="flex min-w-0 flex-col gap-4">
        <p className="m-0 break-words text-texto-2">Arquivo: {nomeArquivo}</p>
        {erro && <Aviso tom="perigo" aoFechar={() => { setErro(null); }}>{erro}</Aviso>}

        <section aria-labelledby="confirmar-titulo" className="flex flex-col gap-3 rounded-canto border-2 border-marca bg-marca-suave p-5">
          <h2 id="confirmar-titulo" className="m-0 text-bloco font-semibold">Confira antes de concluir</h2>
          <p className="m-0 text-bloco" data-tour="importar-frase-final">{frase}</p>
          {faltantes.length > 0 && (
            <p className="m-0">
              As categorias novas serão criadas automaticamente: <strong>{faltantes.map((f) => f.nome).join(', ')}</strong>.
            </p>
          )}
          <p className="m-0 text-apoio text-texto-2">
            {tipo === 'produtos'
              ? 'Depois de concluir, dá para desfazer enquanto as peças não forem usadas.'
              : 'Depois de concluir, dá para desfazer enquanto as clientes não tiverem compras nem pagamentos.'}
          </p>
        </section>

        {bloqueios.length > 0 && (
          <section role="alert" className="flex flex-col gap-2 rounded-canto border-2 border-aviso bg-aviso-fundo p-4 text-aviso">
            <h2 className="m-0 text-bloco font-semibold">Ainda falta um pouco</h2>
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
              {bloqueios.map((b) => <li key={b}>{b}</li>)}
            </ul>
          </section>
        )}

        <div>
          <Botao variante="secundario" onClick={() => { aoVoltarParaRevisar(abaSugerida); }}>
            {bloqueios.length > 0 ? 'Voltar para revisar' : 'Voltar e conferir'}
          </Botao>
        </div>
      </div>
    </Pagina>
  );
}

export interface ResultadoProps {
  tipo: TipoImportacao;
  id: string;
  resultado: ResultadoImportacao;
  desfeito: ResultadoDesfazer | null;
  aoDesfazer: (resultado: ResultadoDesfazer) => void;
}

/** Etapa "Resultado" (16.3, item 6): totais, ver a lista e desfazer se precisar. */
export function ResultadoDaImportacao({ tipo, id, resultado, desfeito, aoDesfazer }: ResultadoProps) {
  const consultas = useQueryClient();
  const chave = useChaveOperacao();
  const [confirmando, setConfirmando] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const link = linkDoTipo(tipo);
  const frases = frasesResultado(tipo, resultado);

  async function desfazer() {
    if (desfazendo) return;
    setDesfazendo(true);
    setErro(null);
    try {
      const r = await desfazerImportacao(chave.chave(), id);
      chave.renovar();
      invalidarDadosImportacao(consultas);
      setConfirmando(false);
      aoDesfazer(r);
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setDesfazendo(false);
    }
  }

  return (
    <Pagina titulo={desfeito ? 'Importação desfeita' : 'Importação concluída'} voltar
      rodape={<Link to={link.para} className="botao-link principal" data-tour="importar-ver-lista">{link.rotulo}</Link>}>
      <div className="flex min-w-0 flex-col gap-5">
        {desfeito ? (
          <section aria-labelledby="desfeito-titulo" role="status" className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
            <h2 id="desfeito-titulo" className="m-0 text-bloco font-semibold">Importação desfeita</h2>
            <p className="m-0">{linhasDesfeitas(desfeito)}</p>
            {desfeito.mantidos.length > 0 && (
              <>
                <p className="m-0 font-semibold">Estes continuam cadastrados:</p>
                <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
                  {desfeito.mantidos.map((m) => <li key={`${String(m.linha)}-${m.motivo}`}>{descreverMantido(m)}</li>)}
                </ul>
              </>
            )}
            <p className="m-0 text-apoio text-texto-2">Você já pode conferir a lista.</p>
          </section>
        ) : (
          <>
            <section aria-labelledby="resultado-titulo" className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
              <h2 id="resultado-titulo" className="m-0 text-bloco font-semibold">Tudo pronto!</h2>
              <ul className="m-0 flex list-disc flex-col gap-1 pl-5" data-tour="importar-resultado">
                {frases.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </section>
            <div className="flex flex-col items-start gap-2">
              <Botao variante="perigo" onClick={() => { setConfirmando(true); }}>Desfazer esta importação</Botao>
              <p className="m-0 text-apoio text-texto-2">
                {tipo === 'produtos'
                  ? 'Dá para desfazer enquanto as peças criadas não forem vendidas e o estoque somado não for usado.'
                  : 'Dá para desfazer enquanto as clientes criadas não tiverem compras e os valores que já deviam não forem pagos.'}
              </p>
            </div>
          </>
        )}
      </div>

      <Confirmacao aberta={confirmando} titulo="Desfazer esta importação?"
        textoConfirmar="Desfazer esta importação" textoVoltar="Manter importação" perigo
        ocupado={desfazendo} aoConfirmar={() => { void desfazer(); }}
        aoVoltar={() => { setConfirmando(false); setErro(null); }}>
        <div className="flex flex-col gap-3">
          <p className="m-0">
            {tipo === 'produtos'
              ? 'O que foi criado agora será removido e o estoque somado volta ao que era. O que já foi vendido ou usado continua cadastrado.'
              : 'As clientes criadas agora serão removidas e os valores que já deviam serão cancelados. O que já foi usado continua cadastrado.'}
          </p>
          {erro && <p role="alert" className="m-0 font-semibold text-perigo">{erro}</p>}
        </div>
      </Confirmacao>
    </Pagina>
  );
}
