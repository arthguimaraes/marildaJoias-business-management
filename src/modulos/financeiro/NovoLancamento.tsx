import { useState, type SyntheticEvent } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Botao } from '../../componentes/Botao';
import { CampoData } from '../../componentes/CampoData';
import { CampoDinheiro } from '../../componentes/CampoDinheiro';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Escolha } from '../../componentes/Escolha';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { mesSeguinte } from '../../dominio/periodo';
import { useChaveOperacao } from '../../servicos/operacao';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { salvarLancamento, type LancamentoParaSalvar } from './api';

export const CATEGORIAS_LANCAMENTO = [
  { valor: 'mercadoria', rotulo: 'Mercadoria' },
  { valor: 'embalagem', rotulo: 'Embalagem' },
  { valor: 'transporte', rotulo: 'Transporte' },
  { valor: 'aluguel', rotulo: 'Aluguel' },
  { valor: 'contas', rotulo: 'Contas' },
  { valor: 'divulgacao', rotulo: 'Divulgação' },
  { valor: 'conserto', rotulo: 'Conserto' },
  { valor: 'impostos', rotulo: 'Impostos' },
  { valor: 'outros', rotulo: 'Outros' },
] as const;

export function rotuloCategoria(c: string): string {
  return CATEGORIAS_LANCAMENTO.find((x) => x.valor === c)?.rotulo ?? c;
}

/** 7.8: despesa ou outra receita, com "Já paguei" e "Repetir no próximo mês". */
export function NovoLancamento() {
  const hoje = hojeEmSaoPaulo();
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const operacao = useChaveOperacao();
  const operacaoRepetir = useChaveOperacao();
  const [tipo, setTipo] = useState<'despesa' | 'receita'>('despesa');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState<number | null>(null);
  const [categoria, setCategoria] = useState<string>('outros');
  const [vencimento, setVencimento] = useState(hoje);
  const [jaPaguei, setJaPaguei] = useState(true);
  const [pagoEm, setPagoEm] = useState(hoje);
  const [repetir, setRepetir] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const alterado = descricao !== '' || (valor ?? 0) > 0;

  function revisar(e: SyntheticEvent) {
    e.preventDefault();
    const novos: Record<string, string> = {};
    if (descricao.trim() === '') novos.descricao = 'Escreva o que foi, por exemplo "Conta de luz".';
    if (valor === null || valor <= 0) novos.valor = 'Escreva o valor.';
    if (!vencimento) novos.vencimento = 'Escolha a data de vencimento.';
    if (jaPaguei && (!pagoEm || pagoEm > hoje)) novos.pagoEm = 'Escolha quando pagou. Não pode ser depois de hoje.';
    setErros(novos);
    if (Object.keys(novos).length === 0) setConfirmar(true);
  }

  async function salvar() {
    setSalvando(true);
    setErro('');
    const dados: LancamentoParaSalvar = {
      tipo, categoria, descricao: descricao.trim(), valor: valor ?? 0, vencimento,
      pago_em: jaPaguei ? pagoEm : null, fornecedor_id: null, observacoes: null,
    };
    try {
      await salvarLancamento(operacao.chave(), dados);
      operacao.renovar();
      if (repetir) {
        await salvarLancamento(operacaoRepetir.chave(), { ...dados, vencimento: mesSeguinte(vencimento), pago_em: null });
        operacaoRepetir.renovar();
      }
      await Promise.all([
        cliente.invalidateQueries({ queryKey: ['lancamentos'] }),
        cliente.invalidateQueries({ queryKey: ['resumo-financeiro'] }),
      ]);
      const texto = tipo === 'despesa' ? 'Despesa anotada.' : 'Receita anotada.';
      void navegar('/financeiro', { replace: true, state: { aviso: repetir ? `${texto} A do próximo mês também.` : texto } });
    } catch (e) {
      setConfirmar(false);
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Pagina titulo="Anotar despesa ou receita" voltar alterado={alterado}
      rodape={<Botao variante="principal" type="submit" form="form-lancamento" tour="lancamento-salvar">Revisar e salvar</Botao>}>
      <form id="form-lancamento" noValidate onSubmit={revisar} className="flex flex-col gap-5">
        <Escolha rotulo="O que é?" valor={tipo} aoMudar={setTipo} tour="lancamento-tipo"
          opcoes={[{ valor: 'despesa', rotulo: 'Despesa (saiu dinheiro)', tour: 'lancamento-tipo-despesa' },
            { valor: 'receita', rotulo: 'Outra receita (entrou dinheiro)', tour: 'lancamento-tipo-receita' }]} />
        <CampoTexto rotulo="Descrição" value={descricao} maxLength={120} erro={erros.descricao}
          onChange={(e) => { setDescricao(e.target.value); }} tour="lancamento-descricao" />
        <CampoDinheiro rotulo="Valor" valor={valor} aoMudar={setValor} erro={erros.valor} tour="lancamento-valor" />
        <Escolha rotulo="Tipo" valor={categoria} aoMudar={setCategoria} tour="lancamento-categoria"
          opcoes={CATEGORIAS_LANCAMENTO.map((c) => ({ valor: c.valor, rotulo: c.rotulo, tour: `lancamento-categoria-${c.valor}` }))} />
        <CampoData rotulo="Data de vencimento" valor={vencimento} aoMudar={setVencimento} hoje={hoje} permitirFutura
          erro={erros.vencimento} tour="lancamento-vencimento" />
        <label className="flex min-h-12 items-center gap-3" data-tour="lancamento-ja-paguei">
          <input type="checkbox" className="size-6" checked={jaPaguei} onChange={(e) => { setJaPaguei(e.target.checked); }} />
          Já paguei
        </label>
        {jaPaguei && (
          <CampoData rotulo="Quando pagou" valor={pagoEm} aoMudar={setPagoEm} hoje={hoje} erro={erros.pagoEm} tour="lancamento-pago-em" />
        )}
        <label className="flex min-h-12 items-center gap-3" data-tour="lancamento-repetir">
          <input type="checkbox" className="size-6" checked={repetir} onChange={(e) => { setRepetir(e.target.checked); }} />
          Repetir no próximo mês
        </label>
        {erro && <EstadoErro mensagem={erro} />}
      </form>
      <Confirmacao aberta={confirmar} titulo={tipo === 'despesa' ? 'Anotar esta despesa?' : 'Anotar esta receita?'}
        textoConfirmar="Sim, anotar" textoVoltar="Voltar e corrigir" ocupado={salvando}
        aoConfirmar={() => { void salvar(); }} aoVoltar={() => { setConfirmar(false); }}>
        <p className="m-0">{descricao.trim()}: {formatarDinheiro(valor ?? 0)}, vence {dataPorExtenso(vencimento, hoje)}.</p>
        <p className="m-0">{jaPaguei ? `Pago ${dataPorExtenso(pagoEm, hoje)}.` : 'Ainda não foi pago.'}</p>
        {repetir && <p className="m-0">Também vou anotar a do próximo mês, vencendo {dataPorExtenso(mesSeguinte(vencimento), hoje)}.</p>}
      </Confirmacao>
    </Pagina>
  );
}
