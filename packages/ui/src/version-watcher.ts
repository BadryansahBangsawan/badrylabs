export interface Build {
  version: string
  commit: string
}

/** True when `/health` answered with another build than the one this tab runs. */
export function isNewBuild(running: Build, served: unknown): boolean {
  if (typeof served !== 'object' || served === null) return false
  const { version, commit } = served as Partial<Build>
  if (typeof version !== 'string' || typeof commit !== 'string') return false
  return version !== running.version || commit !== running.commit
}

export interface VersionWatch {
  running: Build
  /** Calls `listener` when the user moves to another page; returns the unsubscribe. */
  onNavigate: (listener: (href: string) => void) => () => void
  /** Loads `href` from the server instead of rendering it with the old code. */
  reload: (href: string) => void
  page?: EventTarget
  fetchHealth?: () => Promise<unknown>
  intervalMs?: number
}

async function fetchServed(): Promise<unknown> {
  const response = await fetch('/health', { cache: 'no-store' })
  return response.ok ? response.json() : null
}

/**
 * Looks for a newer deploy on focus and every 10 minutes. An open tab is never reloaded under
 * the user's hands: it waits for the next navigation.
 */
export function watchVersion({
  running,
  onNavigate,
  reload,
  page = window,
  fetchHealth = fetchServed,
  intervalMs = 10 * 60 * 1000,
}: VersionWatch): () => void {
  let outdated = false

  async function check() {
    if (outdated) return
    try {
      outdated = isNewBuild(running, await fetchHealth())
    } catch {
      // Offline or a failed deploy: keep the running tab and ask again later.
    }
  }

  page.addEventListener('focus', check)
  const timer = setInterval(check, intervalMs)
  const unsubscribe = onNavigate((href) => {
    if (outdated) reload(href)
  })

  return () => {
    page.removeEventListener('focus', check)
    clearInterval(timer)
    unsubscribe()
  }
}
