import { createFileRoute } from '@tanstack/react-router'
import { HistoryScreen } from '../../components/history'
import { pageHead } from '../../components/page-title'
import { NothingFound } from '../../components/states'
import { historyQuery } from '../../data/care'
import { isAppSlug } from '../../lib/apps'
import { ACTORS, type ActorName, readActor } from '../../lib/history'

export const Route = createFileRoute('/_dasbor/riwayat')({
  validateSearch: (raw: Record<string, unknown>): { oleh?: ActorName } => ({
    oleh: readActor(raw.oleh),
  }),
  loaderDeps: ({ search: { app, oleh } }) => ({ app, oleh }),
  loader: async ({ context, deps: { app, oleh } }) => {
    if (app !== undefined && !isAppSlug(app)) return
    const actor = oleh && ACTORS[oleh]
    const ready = context.queryClient.prefetchInfiniteQuery(historyQuery({ app, actor }))
    if (import.meta.env.SSR) await ready
  },
  head: pageHead('Riwayat'),
  component: Riwayat,
})

function Riwayat() {
  const { app, oleh } = Route.useSearch()
  if (app !== undefined && !isAppSlug(app)) {
    return <NothingFound asked={app} action="Lihat semua" />
  }
  return <HistoryScreen key={`${app} ${oleh}`} app={app} actor={oleh} />
}
