import { describe, expect, it } from 'vitest'
import { checkBackup, restoreStatements } from '../src/restore'

const createdAt = '2026-12-30T00:00:00.000Z'
const good = { createdAt, tables: [{ name: 'user', rows: [{ id: 'u' }] }] }

describe('checkBackup', () => {
  it('passes a whole export on', () => {
    expect(checkBackup(good)).toEqual(good)
  })

  it('restores a review with its text as it was', () => {
    const rows = [{ app: 'catatkerja', review_id: 'gp:1', stars: 1, text: "Bu 'Ani'", at: 0 }]
    const backup = checkBackup({ createdAt, tables: [{ name: 'play_reviews', rows }] })
    expect(restoreStatements(backup)).toEqual([
      `INSERT INTO "play_reviews" ("app", "review_id", "stars", "text", "at") VALUES ('catatkerja', 'gp:1', 1, 'Bu ''Ani''', 0)`,
    ])
  })

  it.each([
    ['nothing', null],
    ['not an export', { tables: 'x' }],
    ['without tables', { createdAt, tables: [] }],
    ['without rows', { createdAt, tables: [{ name: 'user', rows: [] }] }],
    ['with a table that is no table', { createdAt, tables: [{ name: 'user' }] }],
  ])('refuses %s', (_, value) => {
    expect(() => checkBackup(value)).toThrow('Backup refused')
  })
})
