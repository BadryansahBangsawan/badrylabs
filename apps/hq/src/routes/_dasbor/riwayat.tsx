import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'

export const Route = createFileRoute('/_dasbor/riwayat')({
  head: pageHead('Riwayat'),
  component: () => <PageTitle>Riwayat</PageTitle>,
})
