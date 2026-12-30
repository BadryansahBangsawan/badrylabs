import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'
import { readCookie } from './cookie'

export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

const COOKIE = 'theme'
const YEAR_S = 365 * 86_400

const stored = createIsomorphicFn()
  .server(() => getCookie(COOKIE))
  .client(() => readCookie(document.cookie, COOKIE))

/** A cookie, not local storage: the first HTML already has the right colours. */
export function readTheme(): Theme {
  const value = stored()
  return THEMES.find((theme) => theme === value) ?? 'auto'
}

export function storeTheme(theme: Theme) {
  // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is missing in older Safari.
  document.cookie = `${COOKIE}=${theme}; path=/; max-age=${YEAR_S}; samesite=lax`
}
