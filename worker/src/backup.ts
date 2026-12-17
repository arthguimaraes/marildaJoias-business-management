// Acionamento do backup (14.1 e 14.9). Sem regra de negócio: só confere a sessão,
// limita a um pedido por hora e aciona o workflow do GitHub.

export interface Ambiente {
  GITHUB_TOKEN: string
  GITHUB_REPO: string
  SUPABASE_URL: string
  SUPABASE_CHAVE_PUBLICA: string
}

const WORKFLOW = 'backup.yml'
const UMA_HORA_MS = 60 * 60 * 1000

function cabecalhosGithub(amb: Ambiente): Record<string, string> {
  return {
    Authorization: `Bearer ${amb.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'loja-backup',
  }
}

function urlWorkflow(amb: Ambiente, sufixo: string): string {
  return `https://api.github.com/repos/${amb.GITHUB_REPO}/actions/workflows/${WORKFLOW}${sufixo}`
}

export async function acionarWorkflow(amb: Ambiente, motivo: 'automatico' | 'manual', f = fetch): Promise<void> {
  // Reativa o agendamento, que o GitHub desliga após 60 dias sem atividade no repositório.
  const ativar = await f(urlWorkflow(amb, '/enable'), { method: 'PUT', headers: cabecalhosGithub(amb) })
  if (!ativar.ok) throw new Error(`GITHUB_ATIVAR_${ativar.status}`)
  const disparo = await f(urlWorkflow(amb, '/dispatches'), {
    method: 'POST',
    headers: { ...cabecalhosGithub(amb), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs: { motivo } }),
  })
  if (!disparo.ok) throw new Error(`GITHUB_DISPARO_${disparo.status}`)
}

async function sessaoValida(amb: Ambiente, autorizacao: string | null, f: typeof fetch): Promise<boolean> {
  if (!autorizacao?.startsWith('Bearer ')) return false
  const r = await f(`${amb.SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: autorizacao, apikey: amb.SUPABASE_CHAVE_PUBLICA },
  })
  return r.ok
}

async function pedidoRecente(amb: Ambiente, agora: number, f: typeof fetch): Promise<boolean> {
  const desde = new Date(agora - UMA_HORA_MS).toISOString()
  const r = await f(urlWorkflow(amb, `/runs?event=workflow_dispatch&created=%3E%3D${encodeURIComponent(desde)}&per_page=1`), {
    headers: cabecalhosGithub(amb),
  })
  if (!r.ok) throw new Error(`GITHUB_CONSULTA_${r.status}`)
  const corpo = (await r.json()) as { total_count?: number }
  return (corpo.total_count ?? 0) > 0
}

function resposta(status: number, codigo: string): Response {
  return new Response(JSON.stringify({ codigo }), { status, headers: { 'Content-Type': 'application/json' } })
}

export async function pedirBackup(req: Request, amb: Ambiente, agora = Date.now(), f = fetch): Promise<Response> {
  if (req.method !== 'POST') return resposta(405, 'METODO_INVALIDO')
  if (!(await sessaoValida(amb, req.headers.get('Authorization'), f))) return resposta(401, 'SESSAO_INVALIDA')
  try {
    if (await pedidoRecente(amb, agora, f)) return resposta(429, 'BACKUP_PEDIDO_RECENTE')
    await acionarWorkflow(amb, 'manual', f)
  } catch (erro) {
    console.error('Falha ao acionar o backup', erro instanceof Error ? erro.message : 'desconhecido')
    return resposta(502, 'BACKUP_NAO_ACIONADO')
  }
  return resposta(202, 'BACKUP_ACIONADO')
}
