import { applyD1Migrations, reset } from 'cloudflare:test'
import { env } from 'cloudflare:workers'

export const NOW = new Date('2026-12-29T03:00:00Z')
export const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000)

export async function freshDatabase() {
  await reset()
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
}

export type Reply = () => Response | Promise<Response>

/** A stand-in for a service binding; `reply` can be swapped between ticks. */
export function stubApp(reply: Reply) {
  const app = {
    reply,
    requests: [] as Request[],
    fetch: (input: RequestInfo, init?: RequestInit) => {
      app.requests.push(new Request(input, init))
      return Promise.resolve(app.reply())
    },
  }
  return app
}

export const healthy: Reply = () =>
  Response.json({ status: 'ok', version: '0.3.0', time: NOW.toISOString() })
export const broken: Reply = () => new Response('boom', { status: 500 })

export function monitorEnv(catatkerja = stubApp(healthy), extra: Partial<Env> = {}): Env {
  return {
    ...env,
    CATATKERJA: catatkerja as unknown as Env['CATATKERJA'],
    CATATKERJA_OPS_SECRET: 'test-ops-secret',
    CATATSALDO_OPS_SECRET: undefined,
    ...extra,
  }
}
