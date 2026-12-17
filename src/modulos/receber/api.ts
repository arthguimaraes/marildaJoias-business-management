import { useQuery } from '@tanstack/react-query';
import { rpc } from '../../servicos/supabase';

export interface ItemAReceber {
  venda_id: string; numero: number; tipo: 'venda' | 'saldo_anterior'; cliente_id: string; cliente: string;
  telefone: string | null; numero_parcela: number; vencimento: string; pendente: number;
}

export interface Distribuicao { venda_id: string; numero: number; valor: number }
export interface RecebimentoRegistrado { grupo_id: string; distribuicao: Distribuicao[]; saldo_restante: number }

export function useAReceber() {
  return useQuery({ queryKey: ['a-receber'], queryFn: ({ signal }) => rpc<ItemAReceber[]>('a_receber', {}, signal) });
}

export type Grupo = 'atrasados' | 'hoje' | 'semana' | 'depois';
export const ROTULO_GRUPO: Record<Grupo, string> = { atrasados: 'Atrasados', hoje: 'Vencem hoje', semana: 'Próximos 7 dias', depois: 'Depois' };

/** Separa pelo vencimento em relação a hoje (7.7). Datas em ISO comparam como texto. */
export function grupoDoVencimento(vencimento: string, hoje: string): Grupo {
  if (vencimento < hoje) return 'atrasados';
  if (vencimento === hoje) return 'hoje';
  const limite = new Date(`${hoje}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + 7);
  return vencimento <= limite.toISOString().slice(0, 10) ? 'semana' : 'depois';
}

export interface ParcelaAberta { venda_id: string; numero: number; vencimento: string; pendente: number }

/**
 * Prévia da distribuição, igual à do banco: quita da venda com vencimento mais antigo para a mais nova.
 * O banco é quem decide; isto só mostra como vai ficar antes de confirmar.
 */
export function preverDistribuicao(parcelas: ParcelaAberta[], valor: number): Distribuicao[] {
  const porVenda = new Map<string, { numero: number; vencimento: string; pendente: number }>();
  for (const p of parcelas) {
    if (p.pendente <= 0) continue;
    const v = porVenda.get(p.venda_id);
    if (v) { v.pendente += p.pendente; if (p.vencimento < v.vencimento) v.vencimento = p.vencimento; }
    else porVenda.set(p.venda_id, { numero: p.numero, vencimento: p.vencimento, pendente: p.pendente });
  }
  const ordem = [...porVenda.entries()].sort((a, b) => a[1].vencimento.localeCompare(b[1].vencimento) || a[1].numero - b[1].numero);
  const saida: Distribuicao[] = [];
  let resta = valor;
  for (const [venda_id, v] of ordem) {
    if (resta <= 0) break;
    const parte = Math.min(resta, v.pendente);
    saida.push({ venda_id, numero: v.numero, valor: parte });
    resta -= parte;
  }
  return saida;
}

export function textoCobranca(modelo: string, nome: string, valor: string, data: string): string {
  return modelo.replaceAll('{nome}', nome.split(' ')[0] ?? nome).replaceAll('{valor}', valor).replaceAll('{data}', data);
}

export function registrarRecebimento(chave: string, d: { cliente: string; venda: string | null; valor: number; forma: string; data: string; parcelasCartao: number | null }) {
  return rpc<RecebimentoRegistrado>('registrar_recebimento', {
    p_chave: chave, p_cliente: d.cliente, p_venda: d.venda, p_valor: d.valor, p_forma: d.forma, p_data: d.data, p_parcelas_cartao: d.parcelasCartao,
  });
}

export function registrarSaldoAnterior(chave: string, d: { cliente: string; valor: number; data: string; parcelas: { vencimento: string; valor: number }[]; observacoes: string | null }) {
  return rpc<{ id: string; numero: number }>('registrar_saldo_anterior', {
    p_chave: chave, p_cliente: d.cliente, p_valor: d.valor, p_data: d.data, p_parcelas: d.parcelas, p_observacoes: d.observacoes,
  });
}
