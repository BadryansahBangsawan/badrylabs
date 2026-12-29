import { createFileRoute } from '@tanstack/react-router'
import { AlertsScreen } from '../../components/alerts'
import { pageHead } from '../../components/page-title'
import { NothingFound } from '../../components/states'
import { alertsQuery } from '../../data/care'
import { isAppSlug } from '../../lib/apps'

export const Route = createFileRoute('/_dasbor/peringatan')({
  loader: async ({ context }) => {
    const ready = context.queryClient.prefetchQuery(alertsQuery)
    if (import.meta.env.SSR) await ready
  },
  head: pageHead('Peringatan'),
  component: Peringatan,
})

function Peringatan() {
  const { app } = Route.useSearch()
  if (app !== undefined && !isAppSlug(app)) {
    return <NothingFound asked={app} action="Lihat semua" />
  }
  return <AlertsScreen app={app} />
}
