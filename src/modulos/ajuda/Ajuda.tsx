import { useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { Botao, CampoTexto, Pagina } from '../../componentes';
import { TUTORIAIS } from '../../tutoriais/roteiros';
import { useTutoriais } from '../../tutoriais/contexto';

export type Assunto = 'Vender' | 'Receber e cobrar' | 'Produtos e estoque' | 'Clientes' | 'Planilhas' | 'Dinheiro e relatórios' | 'Segurança';
export const ASSUNTOS: Assunto[] = ['Vender', 'Receber e cobrar', 'Produtos e estoque', 'Clientes', 'Planilhas', 'Dinheiro e relatórios', 'Segurança'];

export interface Pergunta {
  id: string;
  pergunta: string;
  assunto: Assunto;
  /** Até 4 passos curtos (15.1). */
  passos: string[];
  palavras: string;
  /** Tutorial do botão "Me mostre na tela". */
  tutorial?: string;
  /** Telas (início do caminho) a que a pergunta está ligada. */
  telas: string[];
}

export const PERGUNTAS: Pergunta[] = [
  { id: 'cadastrar-produto', pergunta: 'Como cadastro uma peça?', assunto: 'Produtos e estoque', tutorial: 'T-01', telas: ['/produtos'], palavras: 'produto peça novo cadastrar',
    passos: ['Toque em Produtos.', 'Toque em "Cadastrar produto".', 'Preencha nome, preço e quantidade.', 'Toque em "Salvar produto".'] },
  { id: 'cadastrar-cliente', pergunta: 'Como cadastro uma cliente?', assunto: 'Clientes', tutorial: 'T-04', telas: ['/clientes'], palavras: 'cliente nova cadastrar telefone',
    passos: ['Toque em Clientes.', 'Toque em "Cadastrar cliente".', 'Preencha o nome e o telefone.', 'Toque em "Salvar cliente".'] },
  { id: 'registrar-venda', pergunta: 'Como anoto uma venda?', assunto: 'Vender', tutorial: 'T-02', telas: ['/vendas', '/'], palavras: 'venda vender anotar registrar',
    passos: ['Toque em "Nova venda".', 'Escolha as peças.', 'Escolha a cliente e a forma de pagamento.', 'Toque em "Confirmar venda".'] },
  { id: 'consultar-estoque', pergunta: 'Como vejo quanto tenho de cada peça?', assunto: 'Produtos e estoque', tutorial: 'T-05', telas: ['/produtos'], palavras: 'estoque quantidade sobrou acabou',
    passos: ['Toque em Produtos.', 'Procure a peça pelo nome ou código.', 'A quantidade aparece ao lado do nome.'] },
  { id: 'alterar-informacoes', pergunta: 'Como mudo o preço ou o nome de algo?', assunto: 'Produtos e estoque', tutorial: 'T-05', telas: ['/produtos', '/clientes'], palavras: 'alterar mudar editar preço nome corrigir',
    passos: ['Abra a peça ou a cliente.', 'Toque em "Editar".', 'Mude o que precisar.', 'Toque em "Salvar".'] },
  { id: 'importar-produtos', pergunta: 'Como trago produtos de uma planilha?', assunto: 'Planilhas', tutorial: 'T-07', telas: ['/importar'], palavras: 'planilha excel importar trazer',
    passos: ['Em Produtos, toque em "Trazer de uma planilha".', 'Escolha o arquivo.', 'Confira as linhas com aviso.', 'Toque em "Trazer produtos".'] },
  { id: 'consultar-pagamentos', pergunta: 'Como vejo quem me deve?', assunto: 'Receber e cobrar', tutorial: 'T-03', telas: ['/a-receber', '/receber'], palavras: 'fiado deve dever receber pagamento cobrar',
    passos: ['Toque em "A receber".', 'Veja a lista de clientes com o valor de cada uma.', 'Toque numa cliente para ver as parcelas.'] },
  { id: 'usar-relatorios', pergunta: 'Como uso os relatórios?', assunto: 'Dinheiro e relatórios', tutorial: 'T-09', telas: ['/relatorios', '/financeiro'], palavras: 'relatório lucro vendeu mês dinheiro',
    passos: ['Vá em Mais e depois em Relatórios.', 'Escolha o período.', 'Toque num cartão para ver os detalhes.', 'Use "Baixar em Excel" ou "Imprimir" se quiser guardar.'] },
  { id: 'errei-venda', pergunta: 'Errei uma venda, e agora?', assunto: 'Vender', tutorial: 'T-08', telas: ['/vendas'], palavras: 'errei erro apaguei cancelar corrigir venda',
    passos: ['Abra a venda em Vendas.', 'Toque em "Corrigir venda" para mudar algo.', 'Ou em "Cancelar venda" se ela não aconteceu.', 'O estoque e o a receber se ajustam sozinhos.'] },
  { id: 'pagou-parte', pergunta: 'A cliente pagou só uma parte', assunto: 'Receber e cobrar', tutorial: 'T-03', telas: ['/a-receber', '/receber', '/clientes'], palavras: 'parte parcial pagou metade fiado',
    passos: ['Abra a cliente em "A receber".', 'Toque em "Receber pagamento".', 'Digite só o valor que ela pagou.', 'O restante continua anotado.'] },
  { id: 'trocar', pergunta: 'A cliente quer trocar', assunto: 'Vender', telas: ['/vendas'], palavras: 'trocar troca devolver devolução',
    passos: ['Abra a venda em Vendas.', 'Toque em "Devolver ou trocar".', 'Marque as peças que voltaram.', 'Escolha a peça nova, se for troca, e salve.'] },
  { id: 'divida-antiga', pergunta: 'Como anoto o que já me deviam?', assunto: 'Receber e cobrar', telas: ['/a-receber', '/clientes'], palavras: 'antiga caderno deviam fiado dívida',
    passos: ['Toque em "A receber".', 'Toque em "Anotar dívida antiga".', 'Escolha a cliente e digite o valor.', 'Toque em "Salvar".'] },
  { id: 'sem-cadastro', pergunta: 'Vendi algo que não está cadastrado', assunto: 'Vender', tutorial: 'T-02', telas: ['/vendas'], palavras: 'cadastrado avulso sem cadastro',
    passos: ['Na Nova venda, procure pelo nome.', 'Se não achar, toque em "Peça não cadastrada".', 'Preencha o básico e continue a venda.'] },
  { id: 'sem-internet', pergunta: 'Acabou a internet', assunto: 'Segurança', telas: [], palavras: 'internet offline conexão caiu',
    passos: ['O aviso "Sem internet" aparece no topo da tela.', 'Espere a internet voltar para salvar.', 'O que você já salvou não se perde.'] },
  { id: 'dados-seguros', pergunta: 'Meus dados estão seguros?', assunto: 'Segurança', telas: ['/ajustes'], palavras: 'seguro segurança cópia backup senha',
    passos: ['Só quem tem senha entra no sistema.', 'Uma cópia de segurança é feita todo dia.', 'Em Ajustes, "Cópia de segurança" mostra a última.'] },
];

const NOMES_TELA: [string, string][] = [
  ['/produtos', 'Produtos'], ['/clientes', 'Clientes'], ['/vendas', 'Vendas'], ['/a-receber', 'A receber'], ['/receber', 'Receber pagamento'],
  ['/importar', 'Trazer de uma planilha'], ['/financeiro', 'Financeiro'], ['/relatorios', 'Relatórios'], ['/ajustes', 'Ajustes'], ['/mais', 'Mais'],
];

export function nomeTela(caminho: string | undefined): string {
  if (!caminho || caminho === '/') return 'Início';
  return NOMES_TELA.find(([c]) => caminho.startsWith(c))?.[1] ?? 'Início';
}

function daTela(p: Pergunta, caminho: string): boolean {
  return p.telas.some((t) => (t === '/' ? caminho === '/' : caminho.startsWith(t)));
}

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function buscarPerguntas(termo: string): Pergunta[] {
  const partes = normalizar(termo).split(/\s+/).filter(Boolean);
  if (partes.length === 0) return [];
  return PERGUNTAS.filter((p) => {
    const texto = normalizar(`${p.pergunta} ${p.palavras} ${p.passos.join(' ')}`);
    return partes.every((t) => texto.includes(t));
  });
}

function CartaoPergunta({ p }: { p: Pergunta }) {
  const { iniciar } = useTutoriais();
  const tut = p.tutorial;
  return (
    <details className="rounded-canto border border-linha bg-superficie">
      <summary data-tour={`ajuda-pergunta-${p.id}`} className="min-h-12 cursor-pointer px-4 py-3 font-semibold">{p.pergunta}</summary>
      <div className="space-y-3 px-4 pb-4">
        <ol className="list-decimal space-y-1 pl-5">{p.passos.map((t) => <li key={t}>{t}</li>)}</ol>
        {tut && <Botao variante="secundario" tour={`ajuda-mostre-${p.id}`} onClick={() => { iniciar(tut); }}>Me mostre na tela</Botao>}
      </div>
    </details>
  );
}

function instalacao(): { titulo: string; passos: string[]; nota?: string } {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) {
    return {
      titulo: 'No iPhone',
      passos: ['Abra o sistema no Safari.', 'Toque no botão Compartilhar (quadrado com seta).', 'Toque em "Adicionar à Tela de Início".', 'Toque em "Adicionar".'],
      nota: 'No iPhone, o aplicativo instalado pede o login de novo: ele é separado do login no Safari.',
    };
  }
  if (/Android/.test(ua)) {
    return { titulo: 'No celular Android', passos: ['Abra o sistema no Chrome.', 'Toque nos três pontos no canto de cima.', 'Toque em "Instalar aplicativo".', 'Confirme em "Instalar".'] };
  }
  return { titulo: 'No computador', passos: ['Abra o sistema no Chrome, Edge ou Brave.', 'Clique no ícone de instalar, no fim da barra de endereço.', 'Clique em "Instalar".'] };
}

/** Central de ajuda (15.1). */
export function Ajuda() {
  const local = useLocation();
  const de = (local.state as { de?: string } | null)?.de;
  const { progresso, iniciar } = useTutoriais();
  const [termo, setTermo] = useState('');
  const achadas = useMemo(() => buscarPerguntas(termo), [termo]);
  const tela = nomeTela(de);
  const daqui = de ? PERGUNTAS.filter((p) => daTela(p, de)) : [];
  const tutorialDaqui = daqui.find((p) => p.tutorial)?.tutorial;
  const desktop = typeof window !== 'undefined' && Boolean((window as { __APP_DESKTOP__?: boolean }).__APP_DESKTOP__);
  const inst = instalacao();
  const textoSuporte = encodeURIComponent(`Olá! Preciso de ajuda na tela ${tela} do sistema.`);

  return (
    <Pagina titulo="Ajuda" voltar>
      <div className="max-w-3xl space-y-8">
        {de && (
          <section aria-labelledby="ajuda-tela" className="space-y-3">
            <h2 id="ajuda-tela" className="text-bloco font-semibold">Ajuda desta tela: {tela}</h2>
            {tutorialDaqui && (
              <Botao tour="ajuda-tutorial-tela" onClick={() => { iniciar(tutorialDaqui, true); }}>
                Fazer o tutorial: {TUTORIAIS.find((t) => t.id === tutorialDaqui)?.nome}
              </Botao>
            )}
            {daqui.length > 0 ? daqui.map((p) => <CartaoPergunta key={p.id} p={p} />) : <p className="text-apoio">Esta tela não tem perguntas próprias. Use a busca ou os assuntos abaixo.</p>}
          </section>
        )}

        <section aria-labelledby="ajuda-busca" className="space-y-3">
          <h2 id="ajuda-busca" className="text-bloco font-semibold">Procurar</h2>
          <CampoTexto rotulo="O que você quer saber?" ajuda='Por exemplo: "devolver", "fiado", "apaguei".' tour="ajuda-busca" type="search" value={termo} onChange={(e) => { setTermo(e.target.value); }} />
          {termo.trim() !== '' && (
            <div aria-live="polite" className="space-y-3">
              {achadas.length > 0 ? achadas.map((p) => <CartaoPergunta key={p.id} p={p} />) : <p>Não achei nada com essas palavras. Tente outra palavra ou fale com o suporte.</p>}
            </div>
          )}
        </section>

        <section aria-labelledby="ajuda-assuntos" className="space-y-4">
          <h2 id="ajuda-assuntos" className="text-bloco font-semibold">Assuntos</h2>
          {ASSUNTOS.map((a) => (
            <div key={a} className="space-y-2">
              <h3 className="font-semibold">{a}</h3>
              {PERGUNTAS.filter((p) => p.assunto === a).map((p) => <CartaoPergunta key={p.id} p={p} />)}
            </div>
          ))}
        </section>

        <section aria-labelledby="ajuda-tutoriais" className="space-y-3">
          <h2 id="ajuda-tutoriais" className="text-bloco font-semibold">Tutoriais</h2>
          <ul className="space-y-2">
            {TUTORIAIS.map((t) => {
              const p = progresso.find((x) => x.tutorial === t.id);
              const parado = p?.status === 'em_andamento' && p.versao === t.versao && p.passo > 0;
              const feito = p?.status === 'concluido' && p.versao === t.versao;
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-canto border border-linha bg-superficie p-3">
                  <div className="min-w-48 flex-1">
                    <p className="font-semibold">{t.nome}</p>
                    <p className="text-apoio">Cerca de {t.minutos} min{feito ? ' · Já feito' : parado ? ` · Parou no passo ${p.passo + 1}` : ''}</p>
                    {t.requisito && <p className="text-apoio">{t.requisito}</p>}
                  </div>
                  {parado && <Botao tour={`ajuda-continuar-${t.id}`} onClick={() => { iniciar(t.id, true); }}>Continuar de onde parou</Botao>}
                  <Botao variante={parado ? 'secundario' : 'principal'} tour={`ajuda-comecar-${t.id}`} onClick={() => { iniciar(t.id); }}>
                    {p ? 'Começar de novo' : 'Começar'}
                  </Botao>
                </li>
              );
            })}
          </ul>
        </section>

        {!desktop && (
          <section aria-labelledby="ajuda-instalar" className="space-y-2">
            <h2 id="ajuda-instalar" className="text-bloco font-semibold">Instalar o aplicativo — {inst.titulo}</h2>
            <ol className="list-decimal space-y-1 pl-5">{inst.passos.map((t) => <li key={t}>{t}</li>)}</ol>
            {inst.nota && <p className="rounded-canto bg-info-fundo p-3">{inst.nota}</p>}
          </section>
        )}

        <section aria-labelledby="ajuda-suporte" className="space-y-2">
          <h2 id="ajuda-suporte" className="text-bloco font-semibold">Falar com o suporte</h2>
          <p>Abre uma conversa no WhatsApp já dizendo em qual tela você está.</p>
          <a href={`https://wa.me/5548999330538?text=${textoSuporte}`} target="_blank" rel="noopener noreferrer" data-tour="ajuda-suporte"
            className="inline-flex min-h-12 items-center rounded-canto bg-marca px-4 font-semibold text-white no-underline hover:bg-marca-forte">
            Falar com o suporte no WhatsApp
          </a>
        </section>
      </div>
    </Pagina>
  );
}
