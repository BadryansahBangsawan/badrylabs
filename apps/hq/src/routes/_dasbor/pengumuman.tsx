import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'

export const Route = createFileRoute('/_dasbor/pengumuman')({
  head: pageHead('Pengumuman'),
  component: () => <PageTitle>Pengumuman</PageTitle>,
})
