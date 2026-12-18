import { useQuery } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { rpc } from '../../servicos/supabase';

export interface Painel {
  hoje: string;
  vendido_hoje: { valor: number; quantidade: number };
  vendido_mes: { valor: number; quantidade: number; recebido: number };
  a_receber: { total: number; atrasado: number };
  totais: { clientes: number; produtos: number };
  receber_agora: { venda_id: string; cliente_id: string; cliente: string; vencimento: string; valor: number; numero: number }[];
  ultimas_vendas: { id: string; numero: number; data_venda: string; cliente: string | null; total: number; saldo: number; status: string }[];
  avisos: { acabando: number; acabou: number };
  mais_vendidos: { produto_id: string; descricao: string; quantidade: number }[];
  tem_vendas: boolean;
}

/** Uma única chamada traz tudo do Início (7.2, RF-04). */
export function usePainel() {
  return useQuery({ queryKey: ['painel-inicial'], queryFn: ({ signal }) => rpc<Painel>('painel_inicial', {}, signal) });
}

/** Base vazia: sem vendas, sem clientes e sem nada a receber mostra "Vamos começar". */
export function baseVazia(p: Painel): boolean {
  return !p.tem_vendas && p.totais.clientes === 0 && p.a_receber.total === 0;
}

const CHAVE = 'marilda.esconder-valores';
const ouvintes = new Set<() => void>();

function ler(): boolean {
  try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; }
}

/** "Esconder valores" (RF-05): a escolha fica guardada no aparelho. */
export function useEsconderValores(): [boolean, () => void] {
  const valor = useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, ler, () => false);
  const alternar = useCallback(() => {
    try { localStorage.setItem(CHAVE, ler() ? '0' : '1'); } catch (e) {
      console.warn('Não deu para guardar a escolha de esconder valores', e);
    }
    ouvintes.forEach((f) => { f(); });
  }, []);
  return [valor, alternar];
}

export interface Aniversariante { cliente_id: string; nome: string; whatsapp: string | null; dia: number; mes: number; faltam: number }

/** Aniversariantes da semana (RF-20). */
export function useAniversariantes() {
  return useQuery({ queryKey: ['aniversariantes-semana'], queryFn: ({ signal }) => rpc<Aniversariante[]>('aniversariantes_semana', {}, signal) });
}

/** Mensagem pronta de parabéns (RF-20). */
export function mensagemParabens(nome: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] ?? nome;
  return `Oi, ${primeiro}! Feliz aniversário! Que seu dia seja lindo. Um abraço da Marilda Joias.`;
}

export function quandoFaz(faltam: number): string {
  if (faltam === 0) return 'hoje';
  if (faltam === 1) return 'amanhã';
  return `em ${String(faltam)} dias`;
}
