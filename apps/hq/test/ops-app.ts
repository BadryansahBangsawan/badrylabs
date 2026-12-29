/** A stand-in for the ops API of an app: it acts once per key, and can misbehave. */
import { OpsAction } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'

export type Mode = 'ok' | 'hang' | 'dieAfterEffect' | 'garbage' | 'missing' | 'down' | 'limited'

export function opsApp() {
  const done = new Map<string, unknown>()
  const app = {
    mode: 'ok' as Mode,
    effects: [] as OpsAction[],
    requests: [] as Request[],
    sent: () => app.requests.filter((request) => request.method === 'POST'),
    async fetch(input: RequestInfo, init?: RequestInit): Promise<Response> {
      const request = new Request(input, init)
      app.requests.push(request)
      if (app.mode === 'down') return new Response('boom', { status: 500 })
      const url = new URL(request.url)
      if (url.pathname.endsWith('/accounts')) return Response.json(samples.listAccounts.normal)
      if (url.pathname.endsWith('/organizations')) {
        return Response.json(samples.listOrganizations.normal)
      }
      const action = OpsAction.parse(await request.clone().json())
      const key = request.headers.get('idempotency-key') ?? ''
      if (app.mode === 'missing') {
        const error = { code: 'not_found', message: 'Rina Lestari tidak ada.' }
        return Response.json({ error }, { status: 404 })
      }
      if (app.mode === 'limited') return new Response('', { status: 429 })
      if (app.mode === 'hang') return new Promise(() => {})
      // A little slow, so two requests of the owner overlap.
      await new Promise((resolve) => setTimeout(resolve, 20))
      if (!done.has(key)) {
        app.effects.push(action)
        const recipients = action.action === 'announcement.send' ? 59 : null
        done.set(key, { ok: true, recipients })
      }
      if (app.mode === 'dieAfterEffect') return new Response('boom', { status: 502 })
      if (app.mode === 'garbage') return Response.json({ ok: 'yes' })
      return Response.json(done.get(key))
    },
  }
  return app
}
