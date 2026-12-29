import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'

export const Route = createFileRoute('/_dasbor/peringatan')({
  head: pageHead('Peringatan'),
  component: () => <PageTitle>Peringatan</PageTitle>,
})
