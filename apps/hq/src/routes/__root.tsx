import medium from '@badrylabs/ui/fonts/geist-latin-500-normal.woff2?url'
import semibold from '@badrylabs/ui/fonts/geist-latin-600-normal.woff2?url'
import type { QueryClient } from '@tanstack/react-query'
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
} from '@tanstack/react-router'
import { NothingFound } from '../components/states'
import { readTheme } from '../lib/theme'
import styles from '../styles.css?url'

const font = (href: string) => ({
  rel: 'preload',
  as: 'font',
  type: 'font/woff2',
  crossOrigin: 'anonymous' as const,
  href,
})

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: () => ({ theme: readTheme() }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'robots', content: 'noindex' },
      { title: 'badry.labs hq' },
    ],
    links: [font(medium), font(semibold), { rel: 'stylesheet', href: styles }],
  }),
  notFoundComponent: UnknownPage,
  component: Root,
})

function Root() {
  const { theme } = Route.useLoaderData()
  return (
    <html lang="id" data-theme={theme === 'auto' ? undefined : theme}>
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  )
}

function UnknownPage() {
  const path = useLocation({ select: (location) => location.pathname })
  return (
    <main className="px-5 pt-24">
      <NothingFound asked={path} action="Ke Aktivitas" />
    </main>
  )
}
