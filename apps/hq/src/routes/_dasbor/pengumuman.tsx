import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'
import { alertsQuery } from '../../data/care'

export const Route = createFileRoute('/_dasbor/pengumuman')({
  // The page has nothing of its own yet; the bell still shows its number.
  loader: async ({ context }) => {
    const ready = context.queryClient.prefetchQuery(alertsQuery)
    if (import.meta.env.SSR) await ready
  },
  head: pageHead('Pengumuman'),
  component: () => <PageTitle>Pengumuman</PageTitle>,
})
