import { describe, expect, it, vi } from 'vitest'
import { acionarWorkflow, pedirBackup, type Ambiente } from './backup'

const amb: Ambiente = { GITHUB_TOKEN: 't', GITHUB_REPO: 'dono/repo', SUPABASE_URL: 'https://sb', SUPABASE_CHAVE_PUBLICA: 'pub' }

function falso(rotas: Record<string, Response>) {
  return vi.fn((url: string | URL | Request) => {
    const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
    const chave = Object.keys(rotas).find((k) => u.includes(k))
    return Promise.resolve(chave ? rotas[chave]!.clone() : new Response('', { status: 404 }))
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>
}
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status })
const pedido = (auth?: string, method = 'POST') =>
  new Request('https://loja/api/backup', { method, headers: auth ? { Authorization: auth } : {} })

describe('pedirBackup', () => {
  it('recusa sem sessão', async () => {
    const f = falso({})
    const r = await pedirBackup(pedido(), amb, 0, f)
    expect(r.status).toBe(401)
    expect(f).not.toHaveBeenCalled()
  })
  it('recusa sessão que o Supabase não reconhece', async () => {
    const f = falso({ '/auth/v1/user': json({}, 401) })
    expect((await pedirBackup(pedido('Bearer x'), amb, 0, f)).status).toBe(401)
  })
  it('recusa método diferente de POST', async () => {
    expect((await pedirBackup(pedido('Bearer x', 'GET'), amb, 0, falso({}))).status).toBe(405)
  })
  it('limita a um pedido por hora', async () => {
    const f = falso({ '/auth/v1/user': json({ id: 'u' }), '/runs?': json({ total_count: 1 }) })
    const r = await pedirBackup(pedido('Bearer x'), amb, Date.UTC(2026, 11, 17, 12), f)
    expect(r.status).toBe(429)
    expect(await r.json()).toEqual({ codigo: 'BACKUP_PEDIDO_RECENTE' })
    const consulta = String(f.mock.calls[1]![0])
    expect(consulta).toContain(encodeURIComponent('2026-12-17T11:00:00.000Z'))
    expect(f.mock.calls.some((c) => String(c[0]).includes('/dispatches'))).toBe(false)
  })
  it('aciona com motivo manual', async () => {
    const f = falso({
      '/auth/v1/user': json({ id: 'u' }),
      '/runs?': json({ total_count: 0 }),
      '/enable': new Response(null, { status: 204 }),
      '/dispatches': new Response(null, { status: 204 }),
    })
    const r = await pedirBackup(pedido('Bearer x'), amb, 0, f)
    expect(r.status).toBe(202)
    const disparo = f.mock.calls.find((c) => String(c[0]).includes('/dispatches'))!
    expect(JSON.parse((disparo[1] as RequestInit).body as string)).toEqual({ ref: 'main', inputs: { motivo: 'manual' } })
  })
  it('avisa quando o GitHub falha', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = falso({ '/auth/v1/user': json({ id: 'u' }), '/runs?': json({}, 500) })
    expect((await pedirBackup(pedido('Bearer x'), amb, 0, f)).status).toBe(502)
  })
})

describe('acionarWorkflow', () => {
  it('reativa antes de disparar e falha se a reativação falhar', async () => {
    const f = falso({ '/enable': new Response(null, { status: 403 }) })
    await expect(acionarWorkflow(amb, 'automatico', f)).rejects.toThrow('GITHUB_ATIVAR_403')
  })
})
