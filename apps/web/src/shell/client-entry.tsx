import { useRouter } from '@tanstack/react-router'

/**
 * The only script of the site. Start would load React and the data to hydrate with; its manifest
 * is read here just for the address of our own entry, `client/main.ts` (see `vite.config.ts`).
 */
export function ClientEntry() {
  const scripts = useRouter().ssr?.manifest?.routes.__root__?.scripts ?? []
  return scripts.map(({ attrs }) => <script key={attrs?.src} type="module" src={attrs?.src} />)
}
