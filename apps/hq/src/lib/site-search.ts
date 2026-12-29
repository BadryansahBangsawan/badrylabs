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
    ...(typeof raw.edit === 'string' && isAppSlug(raw.edit) && { edit: raw.edit }),
    ...(typeof raw.story === 'string' && raw.story !== '' && { story: raw.story }),
    ...((raw.show === 'new' || raw.show === 'archived') && { show: raw.show }),
    ...(Number.isInteger(page) && page > 1 && { page }),
  }
}
