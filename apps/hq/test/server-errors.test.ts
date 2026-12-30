import { env } from 'cloudflare:workers'
import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reportServerError } from '../src/server/errors/report'
import { onError, withRequestLog } from '../src/server/log'
import { freshDatabase } from './monitor-env'

const lines: string[] = []
for (const level of ['log', 'warn', 'error'] as const) {
  vi.spyOn(console, level).mockImplementation((...args) => {
    lines.push(args.map(String).join(' '))
  })
}

const rows = () => createDb(env.DB).select().from(schema.appErrors)
const get = (app: () => Response) =>
  withRequestLog(app)(new Request('https://hq.test/situs?q=rahasia'))

beforeEach(async () => {
  await freshDatabase()
  lines.length = 0
})

describe('errors on the server', () => {
  it('that nothing caught reach the owner without their message', async () => {
    await get(() => {
      throw new TypeError('rahasia')
    })
    await vi.waitFor(async () => expect(await rows()).toHaveLength(1))
    const [row] = await rows()
    expect(row).toMatchObject({ app: 'hq', side: 'server', message: 'TypeError', path: '/situs' })
    expect(row?.line).toBeGreaterThan(0)
    expect(JSON.stringify(row)).not.toContain('rahasia')
    expect(await createDb(env.DB).select().from(schema.alerts)).toHaveLength(1)
  })

  it('of an API route reach the owner once', async () => {
    onError(new RangeError('x'), {
      env,
      req: { path: '/api/v1/overview', header: () => undefined },
    })
    await vi.waitFor(async () =>
      expect(await rows()).toMatchObject([
        { message: 'RangeError', path: '/api/v1/overview', count: 1 },
      ]),
    )
  })

  it('that only show as a page answering 500 are told too', async () => {
    await get(() => new Response('<p>', { status: 500, headers: { 'content-type': 'text/html' } }))
    await vi.waitFor(async () =>
      expect(await rows()).toMatchObject([{ message: 'HTTP 500', path: '/situs' }]),
    )
  })

  it('do not loop when the database is what fails', async () => {
    let asked = 0
    const down = () => {
      asked += 1
      throw new Error('D1 is down')
    }
    const broken = { ...env, DB: { prepare: down, batch: down } as unknown as D1Database }
    await expect(reportServerError(new Error('x'), '/', broken)).resolves.toBeUndefined()
    expect(asked).toBe(1)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('error_not_recorded')
  })
})
