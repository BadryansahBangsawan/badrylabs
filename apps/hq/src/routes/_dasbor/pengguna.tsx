import { createFileRoute } from '@tanstack/react-router'
import { PageTitle, pageHead } from '../../components/page-title'

export const Route = createFileRoute('/_dasbor/pengguna')({
  head: pageHead('Pengguna'),
  component: () => <PageTitle>Pengguna</PageTitle>,
})
