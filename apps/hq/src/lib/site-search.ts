import type { AppSlug } from '@badrylabs/contract'
import { isAppSlug } from './apps'

export type StoryFilter = 'new' | 'archived'

/** What is open on `situs`. It lives in the address, so Back closes it and a link opens it. */
export interface SiteSearch {
  edit?: AppSlug
  story?: string
  show?: StoryFilter
  page?: number
}

export function readSiteSearch(raw: Record<string, unknown>): SiteSearch {
  const page = Number(raw.page)
  return {
    // Every key by name: the router fills a missing one from the raw address.
    edit: typeof raw.edit === 'string' && isAppSlug(raw.edit) ? raw.edit : undefined,
    story: typeof raw.story === 'string' && raw.story !== '' ? raw.story : undefined,
    show: raw.show === 'new' || raw.show === 'archived' ? raw.show : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  }
}
