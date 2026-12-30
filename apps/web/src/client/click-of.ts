import type { AppSlug } from '@badrylabs/contract'

/** The repositories the site links to, by their name on GitHub. */
const REPOS: Record<string, AppSlug> = { pairdraw: 'pairdraw', Awet: 'awet' }

/**
 * What a pressed link counts as, `null` for one that belongs to no app. `app` is its `data-app`
 * mark. A link to the code is counted apart; a download that sits on GitHub is a main link.
 */
export function clickOf(href: string, app: string | undefined) {
  const url = new URL(href)
  if (url.hostname !== 'github.com' || url.pathname.includes('/releases')) {
    return app ? { app } : null
  }
  const [, owner, repo] = url.pathname.split('/')
  const named = app ?? (owner === 'BadryansahBangsawan' ? REPOS[repo ?? ''] : undefined)
  return named ? { app: named, target: 'repo' as const } : null
}
