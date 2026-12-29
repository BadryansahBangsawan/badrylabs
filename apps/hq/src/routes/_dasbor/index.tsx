import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'

export const Route = createFileRoute('/_dasbor/')({
  head: pageHead('Aktivitas'),
  component: () => <PageTitle>Aktivitas</PageTitle>,
})
