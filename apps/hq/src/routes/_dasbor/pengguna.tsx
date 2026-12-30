import { createFileRoute } from '@tanstack/react-router'
import { ControlScreen } from '../../components/control'
import { pageHead } from '../../components/page-title'
import { NoAccounts, NothingFound } from '../../components/states'
import { alertsQuery } from '../../data/care'
import { rowsQuery } from '../../data/control'
import { soon } from '../../data/soon'
import { isAppSlug } from '../../lib/apps'
import { listsOf } from '../../lib/control-rows'
import { hasAccounts, possible, readControlSearch } from '../../lib/control-search'

export const Route = createFileRoute('/_dasbor/pengguna')({
  validateSearch: readControlSearch,
  // Not `buka`: opening a row asks for nothing.
  loaderDeps: ({ search: { app, lihat, saring, cari, hal, usaha } }) => ({
    ...{ app, lihat, saring, cari, hal, usaha },
  }),
  loader: async ({ context: { queryClient }, deps }) => {
    const { app, ...asked } = deps
    const known = app === undefined || hasAccounts(app)
    const search = known ? possible(app, asked) : asked
    const lists = known ? listsOf(app, search.lihat ?? 'pengguna', search) : []
    await soon([
      // For the number on the bell.
      queryClient.prefetchQuery(alertsQuery),
      ...lists.map((list) => queryClient.prefetchQuery(rowsQuery(list))),
    ])
  },
  head: ({ match }) => pageHead(match.search.lihat ? 'Usaha' : 'Pengguna')(),
  component: Pengguna,
})

function Pengguna() {
  const { app, days: _days, ...search } = Route.useSearch()
  if (app !== undefined && !isAppSlug(app)) {
    return <NothingFound asked={app} action="Lihat semua" />
  }
  if (app !== undefined && !hasAccounts(app)) return <NoAccounts app={app} />
  const shown = possible(app, search)
  return <ControlScreen key={`${app} ${shown.lihat} ${shown.usaha}`} app={app} search={shown} />
}
