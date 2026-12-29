import { describe, expect, it } from 'vitest'
import { checkBackup } from '../src/restore'

const createdAt = '2026-12-30T00:00:00.000Z'
const good = { createdAt, tables: [{ name: 'user', rows: [{ id: 'u' }] }] }

describe('checkBackup', () => {
  it('passes a whole export on', () => {
    expect(checkBackup(good)).toEqual(good)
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
