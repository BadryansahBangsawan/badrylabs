/** What the sign-in screens keep in the address: where the owner wanted to go, and why they are here. */
export interface EntrySearch {
  ke?: string | undefined
  alasan?: 'habis' | undefined
}

/** Resolves nothing on the network; only there to read an address the way a browser does. */
const HERE = 'https://hq.invalid'

/**
 * A screen of hq, or nothing. Anything that a browser would read as another site is dropped, also
 * `//evil`, `/\evil` and what only becomes one after dots and tabs are taken out.
 */
export function readWayBack(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.startsWith('/') || !URL.canParse(raw, HERE)) return undefined
  const { origin, pathname, search } = new URL(raw, HERE)
  if (origin !== HERE || pathname.startsWith('//')) return undefined
  // Not a screen behind the sign-in: these would lead in a circle or to bare data.
  if (/^\/(masuk|kode-masuk|api|health)(\/|$)/.test(pathname)) return undefined
  return pathname === '/' && !search ? undefined : pathname + search
}

/** Names every key, also without a value: the router fills a missing one from the raw address. */
export const readEntrySearch = (raw: Record<string, unknown>): EntrySearch => ({
  ke: readWayBack(raw.ke),
  alasan: raw.alasan === 'habis' ? 'habis' : undefined,
})

let leaving = false

/** The session ended while this tab was open: to the sign-in, and back here afterwards. */
export function leaveForSignIn() {
  if (leaving) return
  leaving = true
  const ke = readWayBack(window.location.pathname + window.location.search)
  window.location.assign(`/masuk?${new URLSearchParams({ alasan: 'habis', ...(ke && { ke }) })}`)
}
