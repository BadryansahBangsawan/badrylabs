import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'
import { SettingsScreen } from '../../components/settings'
import { settingsQuery } from '../../data/care'

export const Route = createFileRoute('/_dasbor/pengaturan')({
  loader: async ({ context }) => {
    const ready = context.queryClient.prefetchQuery(settingsQuery)
    if (import.meta.env.SSR) await ready
  },
  head: pageHead('Pengaturan'),
  component: () => (
    <>
      <div className="max-md:sr-only">
        <PageTitle>Pengaturan</PageTitle>
      </div>
      <SettingsScreen />
    </>
  ),
})
