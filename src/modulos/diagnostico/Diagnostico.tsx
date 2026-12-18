import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Botao } from '../../componentes/Botao';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Esqueleto } from '../../componentes/Esqueleto';
import { Pagina } from '../../componentes/Pagina';
import { Situacao } from '../../componentes/Situacao';
import { ambiente } from '../../servicos/ambiente';
import { memoriaUsadaMb, ultimasNavegacoes, versaoDesktop } from '../../servicos/medicoes';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { rpc } from '../../servicos/supabase';

interface DadosServidor {
  versao_banco: string;
  hoje: string;
  tamanho_banco_bytes: number;
  contagens: Record<string, number>;
  ultimo_backup: { concluido_em: string; status: string } | null;
  integridade_total: number;
  integridade_problemas: { regra: string; registro: string; detalhe: string }[];
}

interface Latencia { mediana: number; pior: number; amostras: number[] }

/** Mede o tempo até o banco no próprio aparelho: 10 chamadas, mediana e pior (18.6). */
async function medirLatencia(): Promise<Latencia> {
  const amostras: number[] = [];
  for (let i = 0; i < 10; i++) {
    const t = performance.now();
    await rpc('ping');
    amostras.push(Math.round(performance.now() - t));
  }
  const ordenadas = [...amostras].sort((a, b) => a - b);
  return { mediana: Math.round(((ordenadas[4] ?? 0) + (ordenadas[5] ?? 0)) / 2), pior: ordenadas[9] ?? 0, amostras };
}

const NOMES: Record<string, string> = { produtos: 'Produtos', clientes: 'Clientes', vendas: 'Vendas', recebimentos: 'Recebimentos', movimentos_estoque: 'Movimentos de estoque' };

const mb = (bytes: number) => `${(bytes / 1_048_576).toFixed(1).replace('.', ',')} MB`;

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-linha py-2">
      <dt className="text-texto-2">{rotulo}</dt>
      <dd className="m-0 text-right font-semibold numeros">{valor}</dd>
    </div>
  );
}

export function Diagnostico() {
  const servidor = useQuery({ queryKey: ['diagnostico'], queryFn: () => rpc<DadosServidor>('diagnostico_basico'), staleTime: 0 });
  const fotos = useQuery({ queryKey: ['diagnostico-fotos'], queryFn: () => rpc<{ arquivos: number; bytes: number }>('diagnostico_fotos'), staleTime: 0 });
  const [latencia, setLatencia] = useState<Latencia | null>(null);
  const [medindo, setMedindo] = useState(false);
  const [erroMedicao, setErroMedicao] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  async function medir() {
    setMedindo(true);
    setErroMedicao(null);
    try { setLatencia(await medirLatencia()); }
    catch (e) { setErroMedicao(mensagemDeErro(codigoDoErro(e), 'ler')); }
    finally { setMedindo(false); }
  }

  const memoria = memoriaUsadaMb();
  const navegacoes = ultimasNavegacoes();
  const dados = servidor.data;

  function relatorio(): string {
    return JSON.stringify({
      quando: new Date().toISOString(),
      versao_app: ambiente.versao,
      versao_desktop: versaoDesktop(),
      navegador: navigator.userAgent,
      tela: `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}`,
      memoria_mb: memoria,
      latencia,
      navegacoes,
      servidor: dados ?? null,
      fotos: fotos.data ?? null,
    }, null, 2);
  }

  async function copiar() {
    try { await navigator.clipboard.writeText(relatorio()); setCopiado('Relatório copiado.'); }
    catch (e) { console.error(e); setCopiado('Não consegui copiar. Selecione o texto do relatório abaixo e copie.'); }
  }

  return (
    <Pagina titulo="Diagnóstico" voltar>
      <p className="m-0 text-texto-2">Medido neste aparelho. Nada é enviado automaticamente.</p>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Tempo até o banco</h2>
        {erroMedicao && <EstadoErro mensagem={erroMedicao} />}
        {latencia && (
          <dl className="m-0">
            <Linha rotulo="Mediana (10 chamadas)" valor={`${latencia.mediana} ms`} />
            <Linha rotulo="Pior" valor={`${latencia.pior} ms`} />
          </dl>
        )}
        <Botao variante="secundario" className="self-start" ocupado={medindo} textoOcupado="Medindo…" onClick={() => { void medir(); }}>Medir tempo até o banco</Botao>
      </section>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Este aparelho</h2>
        <dl className="m-0">
          <Linha rotulo="Versão do sistema" valor={ambiente.versao} />
          <Linha rotulo="Aplicativo do Windows" valor={versaoDesktop() ?? 'Não (navegador ou celular)'} />
          <Linha rotulo="Memória da página" valor={memoria === null ? 'Este navegador não informa' : `${memoria} MB`} />
          <Linha rotulo="Tela" valor={`${window.innerWidth} × ${window.innerHeight}`} />
        </dl>
        <h3 className="m-0 font-semibold">Últimas navegações</h3>
        {navegacoes.length === 0 ? <p className="m-0 text-texto-2">Nenhuma ainda.</p> : (
          <ul className="m-0 list-none p-0">{navegacoes.slice(0, 10).map((n, i) => <li key={i} className="numeros">{n.rota}: {n.ms} ms</li>)}</ul>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5">
        <h2 className="m-0 text-bloco font-semibold">Banco de dados</h2>
        {servidor.isPending && <Esqueleto linhas={4} altura="h-8" />}
        {servidor.isError && <EstadoErro mensagem={mensagemDeErro(codigoDoErro(servidor.error), 'ler')} aoTentarDeNovo={() => { void servidor.refetch(); }} />}
        {dados && (
          <>
            <div>{dados.integridade_total === 0
              ? <Situacao tom="sucesso" texto="Conferência geral: tudo certo" />
              : <Situacao tom="perigo" texto={`Conferência geral: ${dados.integridade_total} problema(s)`} />}</div>
            <dl className="m-0">
              <Linha rotulo="Versão do PostgreSQL" valor={dados.versao_banco} />
              <Linha rotulo="Hoje no servidor" valor={dados.hoje.split('-').reverse().join('/')} />
              <Linha rotulo="Tamanho da base" valor={mb(dados.tamanho_banco_bytes)} />
              {Object.entries(dados.contagens).map(([k, v]) => <Linha key={k} rotulo={NOMES[k] ?? k} valor={String(v)} />)}
              <Linha rotulo="Espaço de fotos" valor={fotos.data ? `${String(fotos.data.arquivos)} foto(s), ${mb(fotos.data.bytes)}` : fotos.isError ? 'Não foi possível ler' : 'Lendo…'} />
              <Linha rotulo="Última cópia de segurança conferida" valor={dados.ultimo_backup ? new Date(dados.ultimo_backup.concluido_em).toLocaleString('pt-BR') : 'Nenhuma ainda'} />
            </dl>
            {dados.integridade_problemas.length > 0 && (
              <ul className="m-0 list-none p-0">{dados.integridade_problemas.map((p, i) => <li key={i}>{p.regra}: {p.detalhe}</li>)}</ul>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <Botao variante="principal" className="self-start" onClick={() => { void copiar(); }}>Copiar relatório</Botao>
        {copiado && <p role="status" className="m-0">{copiado}</p>}
        <details>
          <summary className="min-h-12 cursor-pointer py-2 font-semibold">Ver o relatório</summary>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-canto bg-superficie p-4 text-apoio">{relatorio()}</pre>
        </details>
      </section>
    </Pagina>
  );
}
