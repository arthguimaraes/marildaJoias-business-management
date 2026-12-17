import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Confirmacao } from '../../componentes/Confirmacao';
import { Esqueleto } from '../../componentes/Esqueleto';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Pagina } from '../../componentes/Pagina';
import { dataPorExtenso, hojeEmSaoPaulo } from '../../dominio/datas';
import { formatarDinheiro } from '../../dominio/dinheiro';
import { saudacaoComprovante, textoComprovante } from '../../dominio/venda';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { desfazerVenda, linkWhatsApp, useConfiguracoes, useVenda } from './api';

export function VendaSalva() {
  const { id } = useParams();
  const venda = useVenda(id);
  const config = useConfiguracoes();
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const operacao = useChaveOperacao();
  const [perguntando, setPerguntando] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (venda.isPending || config.isPending) return <Pagina titulo="Venda salva"><Esqueleto /></Pagina>;
  if (venda.isError || config.isError) {
    return (
      <Pagina titulo="Venda salva">
        <EstadoErro mensagem={mensagemDeErro(codigoDoErro(venda.error ?? config.error), 'ler')} aoTentarDeNovo={() => { void venda.refetch(); void config.refetch(); }} />
      </Pagina>
    );
  }
  const v = venda.data;
  const parcelasFuturas = v.parcelas.filter((p) => p.numero > 0);
  const desconto = v.itens.reduce((s, i) => s + i.desconto, 0);
  const texto = textoComprovante({
    loja: config.data.nome_negocio,
    saudacao: saudacaoComprovante(config.data.mensagem_comprovante, v.cliente),
    numero: v.numero,
    data: v.data_venda,
    itens: v.itens.map((i) => ({ descricao: i.descricao, quantidade: i.quantidade, total: i.quantidade * i.preco_unitario })),
    desconto,
    total: v.total,
    pago: v.pago,
    parcelas: parcelasFuturas,
  });

  async function desfazer() {
    if (!id) return;
    setDesfazendo(true);
    setErro(null);
    try {
      await desfazerVenda(operacao.chave(), id);
      operacao.renovar();
      void consultas.invalidateQueries();
      void navegar('/vendas/nova', { replace: true, state: { aviso: `Venda nº ${String(v.numero)} desfeita` } });
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
      setPerguntando(false);
      setDesfazendo(false);
    }
  }

  return (
    <Pagina titulo="Venda salva">
      <div className="mx-auto max-w-xl space-y-6">
        <Aviso>Venda nº {v.numero} salva</Aviso>
        {erro && <Aviso tom="perigo">{erro}</Aviso>}

        <section aria-labelledby="resumo-venda" className="rounded-lg border border-borda bg-superficie p-4" data-tour="venda-salva-resumo">
          <h2 id="resumo-venda" className="text-lg font-semibold">Venda nº {v.numero}</h2>
          <p className="text-texto-suave">{dataPorExtenso(v.data_venda, hojeEmSaoPaulo())}{v.cliente ? ` · ${v.cliente}` : ' · Venda sem cliente'}</p>
          <ul className="mt-3 space-y-1">
            {v.itens.map((i) => (
              <li key={i.id} className="flex justify-between gap-4">
                <span>{i.quantidade > 1 ? `${String(i.quantidade)} × ` : ''}{i.descricao}</span>
                <span className="tabular-nums">{formatarDinheiro(i.quantidade * i.preco_unitario)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-borda pt-3">
            {desconto > 0 && <div className="flex justify-between"><dt>Desconto</dt><dd className="tabular-nums">{formatarDinheiro(desconto)}</dd></div>}
            <div className="flex justify-between font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatarDinheiro(v.total)}</dd></div>
            <div className="flex justify-between"><dt>Pagou</dt><dd className="tabular-nums">{formatarDinheiro(v.pago)}</dd></div>
            {v.saldo > 0 && <div className="flex justify-between"><dt>Falta pagar</dt><dd className="tabular-nums">{formatarDinheiro(v.saldo)}</dd></div>}
          </dl>
          {parcelasFuturas.length > 0 && (
            <ol className="mt-3 space-y-1">
              {parcelasFuturas.map((p) => (
                <li key={p.numero}>{p.numero}ª parcela: {formatarDinheiro(p.valor)} em {p.vencimento.split('-').reverse().join('/')}</li>
              ))}
            </ol>
          )}
        </section>

        <div className="flex flex-col gap-3">
          <a
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-primaria px-4 font-semibold text-primaria-texto"
            href={linkWhatsApp(v.cliente_telefone, texto)}
            target="_blank"
            rel="noreferrer"
            data-tour="venda-salva-whatsapp"
          >
            Enviar comprovante no WhatsApp
          </a>
          <Botao variante="secundario" tour="venda-salva-nova" onClick={() => { void navegar('/vendas/nova'); }}>Nova venda</Botao>
          <Link className="text-center underline" to="/">Voltar ao Início</Link>
          {v.pode_desfazer && (
            <Botao variante="discreto" tour="venda-salva-desfazer" onClick={() => { setPerguntando(true); }}>Desfazer venda</Botao>
          )}
        </div>
      </div>

      <Confirmacao
        aberta={perguntando}
        titulo={`Desfazer a venda nº ${String(v.numero)}?`}
        textoConfirmar="Desfazer venda"
        textoVoltar="Voltar"
        perigo
        ocupado={desfazendo}
        aoConfirmar={() => { void desfazer(); }}
        aoVoltar={() => { setPerguntando(false); }}
      >
        <p>As peças voltam para o estoque e o que foi pago deixa de contar. A venda some da lista.</p>
      </Confirmacao>
    </Pagina>
  );
}
