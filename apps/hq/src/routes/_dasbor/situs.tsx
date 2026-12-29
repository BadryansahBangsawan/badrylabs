import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '../../components/page-title'
import { SiteScreen } from '../../components/site-screen'
import { NothingFound } from '../../components/states'
import { siteQuery, storiesQuery } from '../../data/site'
import { isAppSlug } from '../../lib/apps'
import { readSiteSearch } from '../../lib/site-search'

export const Route = createFileRoute('/_dasbor/situs')({
  validateSearch: readSiteSearch,
  loaderDeps: ({ search: { show, page } }) => ({ show, page }),
  loader: async ({ context: { queryClient }, deps }) => {
    const ready = Promise.all([
      queryClient.prefetchQuery(siteQuery),
      queryClient.prefetchQuery(storiesQuery(deps)),
    ])
    // The first HTML waits for the numbers; in the browser the skeleton shows at once.
    if (import.meta.env.SSR) await ready
  },
  head: pageHead('Situs'),
  component: SitePage,
})

function SitePage() {
  const { app, ...search } = Route.useSearch()
  if (app !== undefined && !isAppSlug(app)) {
    return <NothingFound asked={app} action="Lihat semua" />
  }
  return <SiteScreen app={app} {...search} />
}
