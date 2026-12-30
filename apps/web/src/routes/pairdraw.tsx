import { createFileRoute } from '@tanstack/react-router'
import { Hilang } from '../entry/hilang'
import { bukaProduk, kepala } from '../pages/data'
import { HalamanPairdraw } from '../pages/pairdraw'
import css from '../styles/pages/pairdraw.css?url'

export const Route = createFileRoute('/pairdraw')({
  loader: () => bukaProduk('pairdraw'),
  head: ({ loaderData }) => kepala(loaderData, css, 'id'),
  component: () => <HalamanPairdraw {...Route.useLoaderData()} lang="id" />,
  notFoundComponent: () => <Hilang locale="id" />,
})
