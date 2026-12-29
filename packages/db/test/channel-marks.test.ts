import { applyD1Migrations, env } from 'cloudflare:test'
import { expect, it } from 'vitest'
import { createDb, schema } from '../src'

const bindings = env as unknown as {
  DB: D1Database
  MIGRATIONS: Parameters<typeof applyD1Migrations>[1]
}

it('adds a mark per channel to a database with alerts, without sending old news', async () => {
  const before = bindings.MIGRATIONS.findIndex((m) => m.name.startsWith('0002'))
  await applyD1Migrations(bindings.DB, bindings.MIGRATIONS.slice(0, before))
  const insert = (id: string, closed: number | null, sent: number | null, over: number | null) =>
    bindings.DB.prepare(
      `insert into alerts (id, key, kind, title, detail, opened_at, closed_at, sent_at, closed_sent_at)
       values (?, ?, 'server_down', 't', 'd', 1000, ?, ?, ?)`,
    ).bind(id, id, closed, sent, over)
  await bindings.DB.batch([
    insert('told', 2000, 1100, 2100),
    insert('open', null, 1100, null),
    insert('waiting', null, null, null),
  ])

  await applyD1Migrations(bindings.DB, bindings.MIGRATIONS)

  const rows = await createDb(bindings.DB).select().from(schema.alerts)
  const marks = Object.fromEntries(
    rows.map((row) => [
      row.id,
      [row.pushSentAt, row.pushClosedSentAt, row.alertedAt].map((at) => at?.getTime() ?? null),
    ]),
  )
  expect(marks).toEqual({
    told: [1100, 2100, 1100],
    open: [1100, null, 1100],
    waiting: [null, null, null],
  })
  // The previous version still writes its rows on the new schema.
  await insert('old-code', null, null, null).run()
})
