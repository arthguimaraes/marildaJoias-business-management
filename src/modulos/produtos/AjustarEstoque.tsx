import { useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Botao } from '../../componentes/Botao';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoQuantidade } from '../../componentes/CampoQuantidade';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Escolha } from '../../componentes/Escolha';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { deParaContagem, exigeConfirmacao } from '../../dominio/estoque';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { rpc } from '../../servicos/supabase';
import { ajustarEstoque, quantidadeEmPalavras, useProduto, type ProdutoDetalhe, type TipoAjuste } from './api';

const pecas = (n: number) => (n === 0 ? 'nenhuma peça' : n === 1 ? '1 peça' : `${String(n)} peças`);

const TIPOS = [
  { valor: 'entrada', rotulo: 'Chegou mais', tour: 'ajuste-entrada' },
  { valor: 'perda', rotulo: 'Perdi ou quebrou', tour: 'ajuste-perda' },
  { valor: 'contagem', rotulo: 'Contei e está diferente', tour: 'ajuste-contagem' },
] as const satisfies readonly { valor: TipoAjuste; rotulo: string; tour: string }[];

/** Ajustar estoque (7.3, RF-13). A quantidade nunca é gravada direto: vira um movimento (RN-01). */
export function AjustarEstoque() {
  const { id } = useParams();
  const produto = useProduto(id);
  if (produto.isPending) return <Pagina titulo="Ajustar estoque" voltar><Esqueleto /></Pagina>;
  if (produto.isError) {
    return <Pagina titulo="Ajustar estoque" voltar><EstadoErro mensagem={mensagemDeErro(codigoDoErro(produto.error), 'ler')} aoTentarDeNovo={() => { void produto.refetch(); }} /></Pagina>;
  }
  return <Formulario p={produto.data} />;
}

function Formulario({ p }: { p: ProdutoDetalhe }) {
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  // A quantidade que a tela mostra fica fixa: se mudar no banco antes de salvar, o banco recusa (CA-06).
  const [vista, setVista] = useState(p.quantidade);
  const [tipo, setTipo] = useState<TipoAjuste | null>(null);
  const [quantidade, setQuantidade] = useState(1);
  const [contado, setContado] = useState(p.quantidade);
  const [custo, setCusto] = useState<number | null>(null);
  const [motivo, setMotivo] = useState('');
  const [erroMotivo, setErroMotivo] = useState<string | undefined>();
  const [confirmar, setConfirmar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<{ texto: string; mudou: boolean } | null>(null);

  const novo = tipo === 'entrada' ? vista + quantidade : tipo === 'perda' ? vista - quantidade : contado;
  const diferenca = novo - vista;
  const alterado = tipo !== null;

  function revisar(e: SyntheticEvent) {
    e.preventDefault();
    setErro(null);
    if (tipo === 'perda' && motivo.trim() === '') { setErroMotivo('Conte o que aconteceu. Exemplo: quebrou, perdi, veio com defeito.'); return; }
    if (tipo === 'contagem' && diferenca === 0) { setErro({ texto: mensagemDeErro('NADA_MUDOU'), mudou: false }); return; }
    // Mexe no estoque: sempre mostra "De 3 para 5" antes de gravar (7.3). Diferença de 10 ou mais: RN-27.
    setConfirmar(true);
  }

  async function salvar() {
    if (!tipo) return;
    setSalvando(true);
    try {
      await ajustarEstoque(operacao.chave(), {
        produto: p.id, tipo, quantidade: tipo === 'contagem' ? contado : quantidade, vista,
        custo: tipo === 'entrada' ? custo : null, motivo: motivo.trim() || null, confirmado: exigeConfirmacao(diferenca),
      });
      operacao.renovar();
      await Promise.all([consultas.invalidateQueries({ queryKey: ['produto', p.id] }), consultas.invalidateQueries({ queryKey: ['produtos'] })]);
      void navegar(`/produtos/${p.id}`, { replace: true, state: { aviso: `Estoque salvo: ${quantidadeEmPalavras(novo)}` } });
    } catch (e) {
      const codigo = codigoDoErro(e);
      setConfirmar(false);
      if (codigo === 'ESTOQUE_MUDOU') {
        // Busca a quantidade nova e pede nova conferência.
        operacao.renovar();
        const atual = await rpc<ProdutoDetalhe>('detalhe_produto', { p_id: p.id }).catch((falha: unknown) => { console.error(falha); return null; });
        void consultas.invalidateQueries({ queryKey: ['produto', p.id] });
        if (atual) { setVista(atual.quantidade); setContado(atual.quantidade); }
        setErro({ texto: `${mensagemDeErro(codigo)}${atual ? ` Agora: ${pecas(atual.quantidade)}.` : ''}`, mudou: true });
      } else {
        setErro({ texto: mensagemDeErro(codigo), mudou: false });
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Pagina titulo="Ajustar estoque" voltar alterado={alterado}
      rodape={tipo ? <Botao variante="principal" type="submit" form="form-ajuste" tour="ajuste-salvar">Salvar ajuste</Botao> : undefined}>
      <p className="m-0 text-bloco"><span className="font-semibold">{p.nome}</span> · <span className="numeros">{quantidadeEmPalavras(vista)}</span></p>
      <form id="form-ajuste" noValidate onSubmit={revisar} className="flex max-w-2xl flex-col gap-6">
        <Escolha rotulo="O que aconteceu?" opcoes={TIPOS} valor={tipo} aoMudar={(t) => { setTipo(t); setErro(null); }} tour="ajuste-tipo" />
        {tipo === 'entrada' && (
          <>
            <CampoQuantidade rotulo="Quantas chegaram?" valor={quantidade} minimo={1} aoMudar={setQuantidade} />
            <CampoDinheiro rotulo="Preço de custo de cada uma" opcional valor={custo} aoMudar={setCusto} ajuda="Só você vê. Serve para calcular seu lucro." />
          </>
        )}
        {tipo === 'perda' && (
          <>
            <CampoQuantidade rotulo="Quantas?" valor={quantidade} minimo={1} maximo={Math.max(1, vista)} aoMudar={setQuantidade} />
            <CampoTexto rotulo="O que aconteceu com ela?" value={motivo} erro={erroMotivo} maxLength={200}
              onChange={(e) => { setMotivo(e.target.value); setErroMotivo(undefined); }} ajuda="Exemplo: quebrou, perdi, veio com defeito." />
          </>
        )}
        {tipo === 'contagem' && (
          <CampoQuantidade rotulo="Quantas você contou?" valor={contado} aoMudar={setContado} ajuda="Escreva o total que está na sua mão. O sistema calcula a diferença." />
        )}
        {tipo && <p className="m-0 text-bloco font-semibold numeros" aria-live="polite">{deParaContagem(vista, novo)}</p>}
        {tipo === 'perda' && vista === 0 && <p className="m-0 font-semibold text-perigo">Não há peças em estoque para tirar.</p>}
        {erro && <EstadoErro mensagem={erro.texto} />}
      </form>

      <Confirmacao aberta={confirmar} titulo={`${deParaContagem(vista, novo)}?`} ocupado={salvando}
        textoConfirmar="Salvar ajuste" textoVoltar="Não, voltar e corrigir"
        aoConfirmar={() => { void salvar(); }} aoVoltar={() => { setConfirmar(false); }}>
        <p className="m-0">{p.nome} vai ficar com {pecas(novo)}.</p>
        {exigeConfirmacao(diferenca) && <p className="font-semibold">É uma diferença grande: {String(Math.abs(diferenca))} peças. Confira antes de salvar.</p>}
      </Confirmacao>
    </Pagina>
  );
}
