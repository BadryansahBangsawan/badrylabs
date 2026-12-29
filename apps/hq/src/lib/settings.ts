import type { SettingsInput } from '@badrylabs/contract'
import type { SettingsAnswer } from '../data/care-contract'

/** Some of the settings; a save changes only what it names. */
export interface SettingsPatch {
  notifications?: Partial<SettingsInput['notifications']>
  contacts?: Partial<SettingsInput['contacts']>
}

export const applyPatch = (settings: SettingsAnswer, patch: SettingsPatch): SettingsAnswer => ({
  ...settings,
  notifications: { ...settings.notifications, ...patch.notifications },
  contacts: { ...settings.contacts, ...patch.contacts },
})

type Part = Record<string, unknown>

/**
 * Takes a failed save back, value by value: something else that was changed meanwhile stays, and
 * so does a newer choice for the same value.
 */
export function undoPatch(
  now: SettingsAnswer,
  patch: SettingsPatch,
  before: SettingsAnswer,
): SettingsAnswer {
  const undo = (current: Part, sent: Part = {}, old: Part) => {
    const back = Object.keys(sent).filter((key) => current[key] === sent[key])
    return Object.fromEntries(back.map((key) => [key, old[key]]))
  }
  return applyPatch(now, {
    notifications: undo({ ...now.notifications }, patch.notifications, { ...before.notifications }),
    contacts: undo({ ...now.contacts }, patch.contacts, { ...before.contacts }),
  })
}

/** Only what the API takes. */
export const inputOf = ({ notifications, contacts }: SettingsAnswer): SettingsInput => ({
  notifications,
  contacts,
})

/** `@badry.labs` or a pasted profile address becomes `badry.labs`. */
export const cleanInstagram = (typed: string) =>
  typed
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[/?].*$/, '')

/** `0852-4430` and `+62 852 4430` both become `628524430`. */
export const cleanWhatsapp = (typed: string) => typed.replace(/\D/g, '').replace(/^0+/, '62')

/** The limits of the contract, said in words. `null` is fine. */
export const checkInstagram = (value: string) => {
  if (!value) return 'Nama akunnya belum diisi'
  return /^[A-Za-z0-9._]{1,30}$/.test(value)
    ? null
    : 'Cuma huruf, angka, titik dan garis bawah, paling banyak 30'
}

export const checkWhatsapp = (value: string) => {
  if (!value) return 'Nomornya belum diisi'
  return /^[1-9][0-9]{7,14}$/.test(value) ? null : 'Nomornya harus 8 sampai 15 angka'
}

/** What a browser calls itself, in words: `Chrome di Mac`. */
export function nameDevice(userAgent: string | null): string {
  if (!userAgent) return 'Perangkat nggak dikenal'
  if (userAgent.startsWith('badrylabs-hq/')) return 'Aplikasi Android'
  const browser = /Edg/.test(userAgent)
    ? 'Edge'
    : /Firefox|FxiOS/.test(userAgent)
      ? 'Firefox'
      : /Chrome|CriOS/.test(userAgent)
        ? 'Chrome'
        : /Safari/.test(userAgent)
          ? 'Safari'
          : null
  const system = /iPhone/.test(userAgent)
    ? 'iPhone'
    : /iPad/.test(userAgent)
      ? 'iPad'
      : /Android/.test(userAgent)
        ? 'Android'
        : /Mac OS X/.test(userAgent)
          ? 'Mac'
          : /Windows/.test(userAgent)
            ? 'Windows'
            : /Linux/.test(userAgent)
              ? 'Linux'
              : null
  if (!browser) return system ?? userAgent
  return system ? `${browser} di ${system}` : browser
}

export const isPhone = (userAgent: string | null) =>
  /iPhone|Android|badrylabs-hq/.test(userAgent ?? '')

/** The key of an `otpauth:` address, for typing it over. */
export const keyOf = (totpUri: string) => new URL(totpUri).searchParams.get('secret') ?? ''
