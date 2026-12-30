import { createFileRoute } from '@tanstack/react-router'
import { Activity } from '../../components/activity'
import { pageHead } from '../../components/page-title'
import { NothingFound } from '../../components/states'
import { detailsQuery, overviewQuery } from '../../data/overview'
import { APPS, isAppSlug } from '../../lib/apps'

export const Route = createFileRoute('/_dasbor/')({
  loaderDeps: ({ search: { app, days } }) => ({ app, days }),
  loader: async ({ context, deps: { app, days } }) => {
    if (app !== undefined && !isAppSlug(app)) return
    const ready = context.queryClient.prefetchQuery(overviewQuery({ app, days }))
    // On its way at the same time; what is not here yet follows the first HTML by itself.
    if (app) context.queryClient.prefetchQuery(detailsQuery(app))
    // The first HTML waits for the numbers; in the browser the skeleton shows at once.
    if (import.meta.env.SSR) await ready
  },
  head: ({ match }) => {
    const { app } = match.search
    return pageHead(app && isAppSlug(app) ? APPS[app].name : 'Aktivitas')()
  },
  component: Home,
})

function Home() {
  const { app, days } = Route.useSearch()
  if (app !== undefined && !isAppSlug(app)) {
    return <NothingFound asked={app} action="Lihat semua" />
  }
  return <Activity key={app} app={app} days={days} />
}
