import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { EstadoErro } from '../../componentes/EstadoErro';
import { Esqueleto } from '../../componentes/Esqueleto';
import { Pagina } from '../../componentes/Pagina';
import { ErroApp, codigoDoErro, mensagemDeErro } from '../../servicos/mensagens-erro';
import { rpc, tokenAtual } from '../../servicos/supabase';

/** Intervalo padrão entre cópias automáticas (INTERVALO_BACKUP_DIAS, 14.9). */
export const INTERVALO_DIAS = 3;
const DIA = 86_400_000;

export interface ItemHistorico {
  id: string;
  iniciado_em: string;
  concluido_em: string | null;
  motivo: string;
  status: string;
  tamanho_bytes: number | null;
  imagens_total: number | null;
}

export interface SituacaoBackup {
  hoje: string;
  ultimo_verificado: { id: string; concluido_em: string; motivo: string } | null;
  em_andamento: boolean;
  historico: ItemHistorico[];
}

const hora = (d: Date) => `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
const diaMes = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "hoje, às 3h25" · "ontem, às 3h25" · "15/12, às 3h25" */
export function quandoFoi(iso: string, agora: Date): string {
  const d = new Date(iso);
  const dias = Math.round((inicioDoDia(agora) - inicioDoDia(d)) / DIA);
  const dia = dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : diaMes(d);
  return `${dia}, às ${hora(d)}`;
}

export function proximaCopia(iso: string): string {
  return diaMes(new Date(new Date(iso).getTime() + INTERVALO_DIAS * DIA));
}

/** Dias desde a última cópia conferida, ou null quando nunca houve uma. */
export function diasDesde(iso: string | null | undefined, agora: Date): number | null {
  if (!iso) return null;
  return Math.floor((agora.getTime() - new Date(iso).getTime()) / DIA);
}

/** Atraso (14.9): passou de intervalo + 1 dia, ou a tentativa mais recente falhou. */
export function estaAtrasado(s: SituacaoBackup, agora: Date): boolean {
  const dias = diasDesde(s.ultimo_verificado?.concluido_em, agora);
  const ultima = s.historico[0];
  return dias === null || dias > INTERVALO_DIAS + 1 || (!s.em_andamento && ultima?.status === 'falhou');
}

const ROTULO_STATUS: Record<string, string> = {
  verificado: 'Conferida',
  falhou: 'Não deu certo',
  em_andamento: 'Em andamento',
};
const ROTULO_MOTIVO: Record<string, string> = { manual: 'pedida por você', automatico: 'automática', ciclo: 'automática', atualizacao: 'antes de atualização' };

async function pedirCopia(): Promise<void> {
  const token = await tokenAtual();
  const r = await fetch('/api/backup', { method: 'POST', headers: { Authorization: `Bearer ${token ?? ''}` } });
  if (r.status === 202) return;
  const corpo = (await r.json().catch(() => null)) as { codigo?: string } | null;
  throw new ErroApp(corpo?.codigo ?? 'BACKUP_NAO_ACIONADO');
}

export function CopiaSeguranca() {
  const cliente = useQueryClient();
  const [verHistorico, setVerHistorico] = useState(false);
  const [pedindo, setPedindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pedido, setPedido] = useState(false);
  const consulta = useQuery({
    queryKey: ['situacao_backup'],
    queryFn: ({ signal }) => rpc<SituacaoBackup>('situacao_backup', {}, signal),
    // Atualiza a cada 15 s só enquanto há cópia em andamento e a tela está aberta.
    refetchInterval: (q) => (q.state.data?.em_andamento ? 15_000 : false),
  });

  async function fazerAgora() {
    setPedindo(true);
    setErro(null);
    try {
      await pedirCopia();
      setPedido(true);
      await cliente.invalidateQueries({ queryKey: ['situacao_backup'] });
    } catch (e) {
      setErro(mensagemDeErro(codigoDoErro(e)));
    } finally {
      setPedindo(false);
    }
  }

  const s = consulta.data;
  const agora = new Date();
  const andamento = !!s?.em_andamento || pedido;

  return (
    <Pagina titulo="Cópia de segurança" voltar>
      {consulta.isPending ? (
        <Esqueleto linhas={3} />
      ) : consulta.isError || !s ? (
        <EstadoErro mensagem={mensagemDeErro('LEITURA')} aoTentarDeNovo={() => void consulta.refetch()} />
      ) : (
        <>
          <section className="flex flex-col gap-3 rounded-canto border border-linha bg-superficie p-5" data-tour="copia-situacao" aria-live="polite">
            {andamento ? (
              <p className="m-0 text-bloco font-semibold">Fazendo a cópia. Leva alguns minutos</p>
            ) : estaAtrasado(s, agora) ? (
              <p className="m-0 text-corpo text-aviso">
                {s.ultimo_verificado
                  ? `A última cópia tem ${diasDesde(s.ultimo_verificado.concluido_em, agora)} dias. `
                  : 'Ainda não há uma cópia conferida. '}
                O suporte já foi avisado. Seus dados continuam no sistema normalmente
              </p>
            ) : (
              <>
                <p className="m-0 text-bloco font-semibold">Seus dados estão protegidos</p>
                {s.ultimo_verificado && (
                  <>
                    <p className="m-0">Última cópia conferida: {quandoFoi(s.ultimo_verificado.concluido_em, agora)}.</p>
                    <p className="m-0">A próxima será feita sozinha em {proximaCopia(s.ultimo_verificado.concluido_em)}. Você não precisa fazer nada.</p>
                  </>
                )}
              </>
            )}
            <div className="flex flex-wrap gap-3">
              <Botao variante="principal" ocupado={pedindo} textoOcupado="Pedindo…" disabled={andamento} onClick={() => void fazerAgora()} tour="copia-fazer-agora">
                Fazer uma cópia agora
              </Botao>
              <Botao onClick={() => { setVerHistorico((v) => !v); }} aria-expanded={verHistorico} tour="copia-ver-anteriores">
                {verHistorico ? 'Esconder cópias anteriores' : 'Ver cópias anteriores'}
              </Botao>
            </div>
          </section>
          {erro && <Aviso tom="perigo" aoFechar={() => { setErro(null); }}>{erro}</Aviso>}
          {verHistorico && (
            <section className="flex flex-col gap-2 rounded-canto border border-linha bg-superficie p-5" data-tour="copia-historico">
              <h2 className="m-0 text-bloco font-semibold">Cópias anteriores</h2>
              {s.historico.length === 0 ? (
                <p className="m-0">Nenhuma cópia feita ainda.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {s.historico.map((h) => (
                    <li key={h.id} className="flex flex-wrap justify-between gap-2 border-b border-linha pb-2">
                      <span>{quandoFoi(h.concluido_em ?? h.iniciado_em, agora)} · {ROTULO_MOTIVO[h.motivo] ?? h.motivo}</span>
                      <span className={h.status === 'falhou' ? 'text-perigo' : ''}>{ROTULO_STATUS[h.status] ?? h.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </Pagina>
  );
}
