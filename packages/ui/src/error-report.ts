/** Telling the owner about an error in a browser, without what anybody typed. No dependencies. */

const SECRETS = [
  // Email addresses.
  /[^\s/"'<>]+(@|%40)[^\s/"'<>]+\.[a-z]{2,}/gi,
  // Phone numbers.
  /(\+|\b)\d[\d\s.-]{7,}\d\b/g,
  // Tokens, hashes and keys.
  /[A-Za-z0-9_+=%.-]{24,}/g,
]

export const redact = (text: string) =>
  SECRETS.reduce((clean, pattern) => clean.replace(pattern, '[redacted]'), text)

/** `rest` starts at a quote. With an odd number of them one is still open: all of it goes. */
function hideQuoted(rest: string): string {
  const quote = rest[0] as string
  if (rest.split(quote).length % 2 === 0) return '"…'
  return `"…"${rest.slice(rest.lastIndexOf(quote) + 1)}`
}

/** A message can quote what it choked on, so quoted text goes unless it reads like a name. */
export function cleanText(text: string): string {
  const plain = text
    .replace(/\s+/g, ' ')
    // Also keeps a stranger's link out of the owner's chat.
    .replace(/\b(https?:\/\/|www\.)[^\s"'`)]+/gi, '[link]')
    // From the first quote to the last: quotes inside quoted text are not escaped.
    .replace(/["`][\s\S]*/, hideQuoted)
    .replace(/'([^']*)'/g, (all, inner) => (/^[\w$.#-]{1,40}$/.test(inner) ? all : "'…'"))
  return redact(plain).slice(0, 200)
}

const PER_VIEW = 5
/** A frame of a stack in any engine: `scheme://…:line:column`. */
const FRAME = /([a-z-]+:\/\/[^\s()@]+?):(\d+):\d+/

type Page = EventTarget & { location: { origin: string; pathname: string } }

const beacon = (body: string) => {
  navigator.sendBeacon('/api/errors', new Blob([body], { type: 'application/json' }))
}

/**
 * Listens for errors nothing caught and sends each kind once, a few per page view. Returns the
 * reporter for errors that something else caught, such as a screen's error boundary.
 */
export function watchErrors(version: string, page: Page = window, send = beacon) {
  const seen = new Set<string>()

  function report(error: unknown, filename?: string, line?: number) {
    try {
      const known = error instanceof Error
      const frame = known ? FRAME.exec(error.stack ?? '') : null
      const file = filename || frame?.[1]
      const at = filename ? line : Number(frame?.[2])
      // Without a place it is the browser's own notice, or another origin's "Script error.".
      if (!file || (!known && !at)) return
      const url = new URL(file)
      // Extensions and other people's scripts.
      if (url.origin !== page.location.origin) return
      // A thrown value that is no error may be anything a visitor typed: only its type is sent.
      const message = cleanText(
        known ? `${error.name}: ${error.message}` : `Thrown ${typeof error}`,
      )
      const kind = `${message}|${url.pathname}|${at}`
      if (seen.size >= PER_VIEW || seen.has(kind)) return
      seen.add(kind)
      const { pathname: path } = page.location
      send(JSON.stringify({ message, script: url.pathname, line: at || 0, path, version }))
    } catch {
      // The reporter must never be the next error.
    }
  }

  page.addEventListener('error', (event) => {
    const { error, filename, lineno } = event as ErrorEvent
    report(error, filename, lineno)
  })
  page.addEventListener('unhandledrejection', (event) => {
    report((event as PromiseRejectionEvent).reason)
  })
  return (error: unknown) => report(error)
}
