import { createFileRoute } from '@tanstack/react-router'
import { AnnouncementScreen } from '../../components/announcement'
import { pageHead } from '../../components/page-title'
import { NoInbox, NothingFound } from '../../components/states'
import { alertsQuery } from '../../data/care'
import { ANNOUNCES, announcementsQuery, audienceQuery } from '../../data/control'
import { soon } from '../../data/soon'
import { isAppSlug } from '../../lib/apps'
import { readAnnouncementSearch } from '../../lib/control-search'

const reaches = (app: string | undefined) => app === undefined || app === ANNOUNCES

export const Route = createFileRoute('/_dasbor/pengumuman')({
  validateSearch: readAnnouncementSearch,
  loaderDeps: ({ search: { app, untuk, usaha } }) => ({ app, untuk, usaha }),
  loader: async ({ context: { queryClient }, deps: { app, untuk, usaha } }) => {
    await soon(
      reaches(app)
        ? [
            queryClient.prefetchQuery(audienceQuery(untuk, usaha)),
            // Also carries the number on the bell.
            queryClient.prefetchInfiniteQuery(announcementsQuery),
          ]
        : [queryClient.prefetchQuery(alertsQuery)],
    )
  },
  head: pageHead('Pengumuman'),
  component: Pengumuman,
})

function Pengumuman() {
  const { app, untuk, usaha } = Route.useSearch()
  if (app !== undefined && !isAppSlug(app)) {
    return <NothingFound asked={app} action="Lihat semua" />
  }
  if (app !== undefined && !reaches(app)) return <NoInbox app={app} />
  return <AnnouncementScreen key={usaha} untuk={untuk} usaha={usaha} />
}
