import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { DATABASE } from '../packages/db/src/database.ts'

it('hq binds the database that the migration script fills', () => {
  const config = readFileSync(new URL('../apps/hq/cloudflare.config.ts', import.meta.url), 'utf8')
  expect(config).toContain(`id: '${DATABASE.id}', name: '${DATABASE.name}'`)
})

it('web reads the KV namespace that hq publishes to', () => {
  const namespace = (app: string) =>
    readFileSync(new URL(`../apps/${app}/cloudflare.config.ts`, import.meta.url), 'utf8').match(
      /SNAPSHOT: bindings\.kv\(\{ id: '([^']+)' \}\)/,
    )?.[1]
  expect(namespace('web')).toBeDefined()
  expect(namespace('web')).toBe(namespace('hq'))
})
