import { acionarWorkflow, pedirBackup, type Ambiente } from './backup'

interface Env extends Ambiente {
  ASSETS: { fetch: (req: Request) => Promise<Response> }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === '/api/backup') return pedirBackup(req, env)
    return env.ASSETS.fetch(req)
  },
  scheduled(_evento: unknown, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }): Promise<void> {
    ctx.waitUntil(acionarWorkflow(env, 'automatico'))
    return Promise.resolve()
  },
}
