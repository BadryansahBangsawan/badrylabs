/**
 * An open tab learns of a new deploy from a header on answers it gets anyway, and loads it at the
 * next navigation. It never reloads over unsaved words or a running request.
 */
export const BUILD_HEADER = 'x-build'

/** Remembers for which build a missing file already caused a reload. */
const RELOADED = 'reloaded-for'

interface Field {
  value?: string
  type?: string
  isConnected: boolean
}

export interface VersionWatch {
  /** Commit of the code this tab runs. */
  running: string
  /** Calls `listener` when the user moves to another page; returns the unsubscribe. */
  onNavigate: (listener: (href: string) => void) => () => void
  /** Loads `href` from the server instead of rendering it with the old code. */
  reload: (href: string) => void
  /** A save is on its way. */
  writing: () => boolean
  /** A read is on its way. */
  reading: () => boolean
  page?: EventTarget & { location: { href: string } }
  storage?: Pick<Storage, 'getItem' | 'setItem'>
}

export function watchVersion({
  running,
  onNavigate,
  reload,
  writing,
  reading,
  page = window,
  storage,
}: VersionWatch) {
  let outdated = false
  let heading: string | undefined
  const touched = new Set<Field>()

  const unsaved = () =>
    [...touched].some(
      (field) =>
        field.isConnected && (field.type === 'checkbox' || (field.value ?? '').trim() !== ''),
    )

  const typed = (event: Event) => {
    if (event.target) touched.add(event.target as unknown as Field)
  }

  /** Vite's event for a later script that could not be loaded. */
  const gone = () => {
    outdated = true
    if (unsaved() || writing()) return
    try {
      // Looked up here: reading `sessionStorage` itself throws where storage is blocked.
      const kept = storage ?? sessionStorage
      if (kept.getItem(RELOADED) === running) return
      kept.setItem(RELOADED, running)
    } catch {
      // Without memory a reload could repeat forever.
      return
    }
    reload(heading ?? page.location.href)
  }

  page.addEventListener('input', typed, true)
  page.addEventListener('vite:preloadError', gone)
  const unsubscribe = onNavigate((href) => {
    heading = href
    if (outdated && !unsaved() && !writing() && !reading()) reload(href)
  })

  return {
    /** Reads the build an answer of the server names, and hands the answer on. */
    read(response: Response): Response {
      const served = response.headers.get(BUILD_HEADER)
      if (served && served !== running) outdated = true
      return response
    },
    stop() {
      page.removeEventListener('input', typed, true)
      page.removeEventListener('vite:preloadError', gone)
      unsubscribe()
    },
  }
}
