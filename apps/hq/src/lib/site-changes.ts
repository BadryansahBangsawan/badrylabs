import type { AppSlug, SiteApp, SiteDraft, SiteSnapshot } from '@badrylabs/contract'
import { APPS } from './apps'

export const STATUS_NAMES: Record<SiteApp['status'], string> = {
  shown: 'Tampil',
  soon: 'Segera',
  building: 'Dibangun',
  hidden: 'Sembunyi',
}

export interface SiteChange {
  /** `null`: the change is about the list, not about one app. */
  app: AppSlug | null
  what: string
  to: string
}

export const inOrder = (apps: SiteApp[]) => [...apps].sort((a, b) => a.order - b.order)

/** What visitors will see differently after publishing, in words. */
export function changesOf(draft: SiteDraft, published: SiteSnapshot | null): SiteChange[] {
  const before = new Map(published?.apps.map((app) => [app.slug, app]))
  const now = inOrder(draft.apps)
  const names = (apps: SiteApp[]) => apps.map((app) => APPS[app.slug].name).join(', ')
  if (!published) return now.length > 0 ? [{ app: null, what: 'Aplikasi', to: names(now) }] : []

  const changes = now.flatMap((app): SiteChange[] => {
    const old = before.get(app.slug)
    const change = (what: string, to: string) => ({ app: app.slug, what, to })
    if (!old) return [change('Aplikasi baru', STATUS_NAMES[app.status])]
    return [
      ...(app.status === old.status
        ? []
        : [change('Status', `${STATUS_NAMES[old.status]} jadi ${STATUS_NAMES[app.status]}`)]),
      ...(app.title.id === old.title.id ? [] : [change('Judul', app.title.id)]),
      ...(app.title.en === old.title.en ? [] : [change('Judul Inggris', app.title.en)]),
      ...(app.button.id === old.button.id ? [] : [change('Tombol', app.button.id)]),
      ...(app.button.en === old.button.en ? [] : [change('Tombol Inggris', app.button.en)]),
      ...(app.link === old.link ? [] : [change('Tautan', app.link ?? 'Dihapus')]),
    ]
  })
  const order = (apps: SiteApp[]) => apps.map((app) => app.slug).join()
  if (order(now) !== order(inOrder(published.apps))) {
    changes.push({ app: null, what: 'Urutan', to: names(now) })
  }
  return changes
}

/** The contacts of Pengaturan are published too, but only the server can compare them. */
export function pendingChanges(
  draft: SiteDraft,
  published: SiteSnapshot | null,
  hasChanges: boolean,
): SiteChange[] {
  const changes = changesOf(draft, published)
  if (changes.length > 0 || !hasChanges) return changes
  return [{ app: null, what: 'Kontak', to: 'Seperti di Pengaturan' }]
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
