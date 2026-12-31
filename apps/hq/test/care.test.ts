import { Alerts, Contacts, SettingsInput } from '@badrylabs/contract'
import { describe, expect, it } from 'vitest'
import { sampleAlerts, sampleHistory, sampleSettings } from '../src/data/care-samples'
import { SAMPLE_NAMES } from '../src/data/samples'
import { dayIn, groupByDay, nameDay, sentenceOf } from '../src/lib/history'
import {
  applyPatch,
  checkInstagram,
  checkWhatsapp,
  cleanInstagram,
  cleanWhatsapp,
  inputOf,
  keyOf,
  nameDevice,
  undoPatch,
} from '../src/lib/settings'

const now = Date.parse('2026-12-29T12:45:00Z')
const query = (search: string) => new URLSearchParams(search)

describe('samples', () => {
  it.each([undefined, ...SAMPLE_NAMES])('%s follows the contract', (name) => {
    const alerts = sampleAlerts(name, now)
    expect(Alerts.parse(alerts)).toEqual(alerts)
    const input = inputOf(sampleSettings(name, now))
    expect(SettingsInput.parse(input)).toEqual(input)
  })

  it('gives every row of the history once over all pages', () => {
    const pages = [1, 2, 3].map((page) => sampleHistory(query(`page=${page}`), undefined, now))
    const ids = pages.flatMap((page) => page.items.map((item) => item.id))
    expect(new Set(ids).size).toBe(pages[0]?.total)
    expect(ids).toHaveLength(pages[0]?.total as number)
  })
})

describe('history', () => {
  const item = {
    id: 'a',
    source: 'audit',
    at: '2026-12-08T20:12:00Z',
    actor: 'owner',
    action: 'organization.freeze',
    app: 'catatkerja',
    target: 'Laundry Kilat',
    result: 'ok',
    label: null,
  } as const

  it('says what happened', () => {
    expect(sentenceOf(item)).toBe('Laundry Kilat dibekukan')
    expect(sentenceOf({ ...item, target: null })).toBe('Usaha dibekukan')
    expect(sentenceOf({ ...item, result: 'failed' })).toBe('Laundry Kilat gagal dibekukan')
    expect(sentenceOf({ ...item, action: 'account.sendPasswordReset', target: 'Yohanes' })).toBe(
      'Tautan ganti sandi dikirim ke Yohanes',
    )
    const limits = { ...item, action: 'organization.setLimits' }
    expect(sentenceOf(limits)).toBe('Batas Laundry Kilat diubah')
    expect(sentenceOf({ ...limits, target: null, result: 'failed' })).toBe(
      'Batas usaha gagal diubah',
    )
    expect(sentenceOf({ ...limits, result: 'pending' })).toBe(
      'Mengubah batas usaha: hasil belum diketahui',
    )
    expect(sentenceOf({ ...item, action: 'site.publish', target: null })).toBe('site.publish')
    expect(sentenceOf({ ...item, label: 'Server mati' })).toBe('Server mati')
  })

  it('names days in the zone they are shown in', () => {
    // 03.12 on the 9th in Jakarta, still the 8th in UTC.
    expect(dayIn(item.at, 'Asia/Jakarta')).toBe('2026-12-09')
    expect(dayIn(item.at, 'UTC')).toBe('2026-12-08')
    expect(nameDay('2026-12-29', '2026-12-29')).toBe('Hari ini')
    expect(nameDay('2026-12-31', '2027-01-01')).toBe('Kemarin')
    expect(nameDay('2026-12-09', '2026-12-29')).toBe('9 Desember')
    expect(nameDay('2025-12-09', '2026-12-29')).toBe('9 Desember 2025')
  })

  it('shows a row that came twice once', () => {
    const next = { ...item, id: 'b', at: '2026-12-08T10:00:00Z' }
    expect(groupByDay([item, item, next], 'Asia/Jakarta')).toEqual([
      { day: '2026-12-09', rows: [item] },
      { day: '2026-12-08', rows: [next] },
    ])
  })
})

describe('settings', () => {
  const before = sampleSettings(undefined, now)

  it('takes back only what failed', () => {
    const first = { notifications: { quota: false } }
    const both = applyPatch(applyPatch(before, first), { notifications: { errorsUp: false } })
    expect(undoPatch(both, first, before).notifications).toMatchObject({
      quota: true,
      errorsUp: false,
    })
    // Switched again since: the newer choice stays.
    const again = applyPatch(both, { notifications: { quota: true } })
    expect(undoPatch(again, first, before)).toEqual(again)
  })

  it.each(['badry.labs', 'a_b', '', 'spasi di sini', 'x'.repeat(31)])(
    'judges the Instagram name “%s” like the contract',
    (value) =>
      expect(checkInstagram(value) === null).toBe(
        Contacts.shape.instagram.safeParse(value).success,
      ),
  )

  it.each(['6285244304050', '1234567', '', '9'.repeat(16), '085244304050'])(
    'judges the WhatsApp number “%s” like the contract',
    (value) =>
      expect(checkWhatsapp(value) === null).toBe(Contacts.shape.whatsapp.safeParse(value).success),
  )

  it('reads what people type or paste', () => {
    expect(cleanInstagram(' @badry.labs ')).toBe('badry.labs')
    expect(cleanInstagram('https://www.instagram.com/badry.labs/?hl=id')).toBe('badry.labs')
    expect(cleanWhatsapp('0852-4430-4050')).toBe('6285244304050')
    expect(cleanWhatsapp('+62 852 4430 4050')).toBe('6285244304050')
  })

  it('names devices', () => {
    expect(nameDevice(null)).toBe('Perangkat nggak dikenal')
    expect(nameDevice('badrylabs-hq/1.0')).toBe('Aplikasi Android')
    expect(
      nameDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143.0 Safari/537.36'),
    ).toBe('Chrome di Mac')
    expect(nameDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1')).toBe(
      'Safari di iPhone',
    )
  })

  it('finds the key in the address of the authenticator', () =>
    expect(keyOf('otpauth://totp/a:b?secret=ABC234&issuer=a')).toBe('ABC234'))
})
