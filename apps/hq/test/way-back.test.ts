import { describe, expect, it } from 'vitest'
import { readEntrySearch, readWayBack } from '../src/lib/way-back'

describe('the way back after signing in', () => {
  it.each(['/situs', '/riwayat?app=catatkerja&days=90', '/situs?story=sty_1', '/?days=90'])(
    'leads to %s',
    (path) => expect(readWayBack(path)).toBe(path),
  )

  it.each([
    'https://evil.example',
    '//evil.example',
    '///evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/.//evil.example',
    '/situs/..//evil.example',
    '/%2e%2e//evil.example',
    'javascript:alert(1)',
    ' //evil.example',
    'situs',
    '',
    '/',
    '/masuk',
    '/masuk?ke=/masuk',
    '/kode-masuk',
    '/api/v1/settings',
    '/health',
    7,
    null,
    undefined,
    ['/situs'],
  ])('drops %j', (raw) => expect(readWayBack(raw)).toBeUndefined())

  it('is all that is read from the address', () => {
    expect(readEntrySearch({ ke: '/situs', alasan: 'habis', lain: 'x' })).toEqual({
      ke: '/situs',
      alasan: 'habis',
    })
    // Named without a value: a missing key would come back raw from the router.
    expect(readEntrySearch({ ke: '//evil', alasan: '<b>' })).toStrictEqual({
      ke: undefined,
      alasan: undefined,
    })
  })
})
