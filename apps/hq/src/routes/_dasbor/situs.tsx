import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'

export const Route = createFileRoute('/_dasbor/situs')({
  head: pageHead('Situs'),
  component: () => <PageTitle>Situs</PageTitle>,
})
