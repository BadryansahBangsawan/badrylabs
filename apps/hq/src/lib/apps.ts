import type { AppSlug } from '@badrylabs/contract'

/** Name, line colour and place in the switcher of every app. */
export const APPS: Record<AppSlug, { name: string; color: string }> = {
  catatkerja: { name: 'CatatKerja', color: 'var(--catatkerja)' },
  catatsaldo: { name: 'CatatSaldo', color: 'var(--catatsaldo)' },
  catatberkas: { name: 'CatatBerkas', color: 'var(--ink)' },
  pairdraw: { name: 'Pairdraw', color: 'var(--ink)' },
  awet: { name: 'Awet', color: 'var(--ink)' },
}

export const APP_SLUGS = Object.keys(APPS) as AppSlug[]

export const isAppSlug = (value: string): value is AppSlug => Object.hasOwn(APPS, value)
