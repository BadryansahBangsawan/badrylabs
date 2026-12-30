import { createFileRoute } from '@tanstack/react-router'
import { Hilang } from '../entry/hilang'
import { HalamanAwet } from '../pages/awet'
import { bukaProduk, kepala } from '../pages/data'
import css from '../styles/pages/awet.css?url'

export const Route = createFileRoute('/awet')({
  loader: () => bukaProduk('awet'),
  head: ({ loaderData }) => kepala(loaderData, css, 'id'),
  component: () => <HalamanAwet {...Route.useLoaderData()} lang="id" />,
  notFoundComponent: () => <Hilang locale="id" />,
})
