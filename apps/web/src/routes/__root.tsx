import gabarito from '@badrylabs/ui/fonts/gabarito-latin-800-normal.woff2?url'
import geistMedium from '@badrylabs/ui/fonts/geist-latin-500-normal.woff2?url'
import geistSemibold from '@badrylabs/ui/fonts/geist-latin-600-normal.woff2?url'
import { createRootRoute, HeadContent, Outlet, useLocation } from '@tanstack/react-router'
import { ClientEntry } from '../shell/client-entry'
import stylesheet from '../styles/app.css?url'

/**
 * Runs before the first paint: allows motion and sets the opening pose, once per visit. The classes
 * are described in `styles/app.css`.
 */
const beforePaint = `(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const page = document.documentElement.classList
  page.add('gerak', 'siaga')
  try {
    if (location.pathname !== '/' || location.hash || sessionStorage.getItem('buka')) return
    sessionStorage.setItem('buka', '1')
    page.add('buka')
  } catch {}
})()`

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#0a0a0b' },
      { title: 'badry.labs' },
      {
        name: 'description',
        content: 'Website dan aplikasi buat usaha, dikerjain langsung engineer-nya.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: stylesheet },
      // The .ico first: a browser that can draw the .svg takes the later one.
      { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' },
      ...[gabarito, geistMedium, geistSemibold].map((href) => ({
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        href,
        crossOrigin: 'anonymous' as const,
      })),
    ],
  }),
  notFoundComponent: () => <p>Halaman ini tidak ada.</p>,
  component: Root,
})

function Root() {
  const english = /^\/en(\/|$)/.test(useLocation().pathname)
  return (
    <html lang={english ? 'en' : 'id'}>
      <head>
        <HeadContent />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant of this file */}
        <script dangerouslySetInnerHTML={{ __html: beforePaint }} />
      </head>
      <body>
        <Outlet />
        <ClientEntry />
      </body>
    </html>
  )
}
