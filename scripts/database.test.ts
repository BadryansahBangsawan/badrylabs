import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { DATABASE } from '../packages/db/src/database.ts'

it('hq binds the database that the migration script fills', () => {
  const config = readFileSync(new URL('../apps/hq/cloudflare.config.ts', import.meta.url), 'utf8')
  expect(config).toContain(`id: '${DATABASE.id}', name: '${DATABASE.name}'`)
})
