import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Botao } from '../../componentes/Botao';
import { classeEntrada } from '../../componentes/Campo';
import { CampoTexto } from '../../componentes/CampoTexto';
import { codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { useChaveOperacao } from '../../servicos/operacao';
import { rpc } from '../../servicos/supabase';
import { useFornecedores } from './api';

/** Fornecedor: escolher ou criar na hora (7.3). */
export function EscolhaFornecedor({ valor, aoMudar }: { valor: string | null; aoMudar: (id: string | null) => void }) {
  const id = useId();
  const consultas = useQueryClient();
  const fornecedores = useFornecedores();
  const operacao = useChaveOperacao();
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | undefined>();

  async function criar() {
    if (nome.trim() === '') { setErro('Falta o nome do fornecedor.'); return; }
    setSalvando(true);
    setErro(undefined);
    try {
      const r = await rpc<{ id: string }>('salvar_fornecedor', { p_chave: operacao.chave(), p_dados: { nome: nome.trim() } });
      operacao.renovar();
      await consultas.invalidateQueries({ queryKey: ['fornecedores'] });
      aoMudar(r.id);
      setCriando(false);
      setNome('');
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setSalvando(false);
    }
  }

  const ativos = (fornecedores.data ?? []).filter((f) => f.ativo || f.id === valor);
  return (
    <div className="flex flex-col gap-2" data-tour="produto-fornecedor">
      <label htmlFor={id} className="font-semibold">Fornecedor <span className="font-normal text-texto-2">(opcional)</span></label>
      <select id={id} className={classeEntrada} value={valor ?? ''} onChange={(e) => { aoMudar(e.target.value || null); }}
        disabled={fornecedores.isPending}>
        <option value="">{fornecedores.isError ? 'Não consegui carregar a lista' : 'Nenhum'}</option>
        {ativos.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
      </select>
      {criando ? (
        <div className="flex flex-col gap-3 rounded-canto border border-linha p-4">
          <CampoTexto rotulo="Nome do novo fornecedor" value={nome} onChange={(e) => { setNome(e.target.value); }} erro={erro} maxLength={80} autoFocus
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void criar(); } }} />
          <div className="flex flex-wrap gap-3">
            <Botao variante="secundario" ocupado={salvando} onClick={() => { void criar(); }}>Salvar fornecedor</Botao>
            <Botao variante="discreto" onClick={() => { setCriando(false); setErro(undefined); }}>Desistir do novo fornecedor</Botao>
          </div>
        </div>
      ) : (
        <Botao variante="discreto" className="self-start" onClick={() => { setCriando(true); }}>Cadastrar novo fornecedor</Botao>
      )}
    </div>
  );
}
