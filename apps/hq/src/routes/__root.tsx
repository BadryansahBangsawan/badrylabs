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
import { readTheme, type Theme } from '../lib/theme'
import styles from '../styles.css?url'

const font = (href: string) => ({
  rel: 'preload',
  as: 'font',
  type: 'font/woff2',
  crossOrigin: 'anonymous' as const,
  href,
})

/** The colour of the browser around the page: `--page` of the theme. */
const PAGE = { light: '#ffffff', dark: '#0c0d0e' }

/** Not in `head` of the route: the router keeps only the last `meta` of a name. */
const ThemeColor = ({ theme }: { theme: Theme }) =>
  theme === 'auto' ? (
    <>
      <meta name="theme-color" content={PAGE.light} media="(prefers-color-scheme: light)" />
      <meta name="theme-color" content={PAGE.dark} media="(prefers-color-scheme: dark)" />
    </>
  ) : (
    <meta name="theme-color" content={PAGE[theme]} />
  )

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: () => ({ theme: readTheme() }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'robots', content: 'noindex' },
      { title: 'badry.labs hq' },
    ],
    links: [
      font(medium),
      font(semibold),
      { rel: 'stylesheet', href: styles },
      // The .ico first: a browser that can draw the .svg takes the later one.
      { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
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
        <ThemeColor theme={theme} />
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
