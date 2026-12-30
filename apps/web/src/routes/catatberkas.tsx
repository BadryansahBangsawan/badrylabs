import { createFileRoute } from '@tanstack/react-router'
import { Hilang } from '../entry/hilang'
import { HalamanCatatberkas } from '../pages/catatberkas'
import { bukaProduk, kepala } from '../pages/data'
import css from '../styles/pages/catatberkas.css?url'

export const Route = createFileRoute('/catatberkas')({
  loader: () => bukaProduk('catatberkas'),
  head: ({ loaderData }) => kepala(loaderData, css, 'id'),
  component: () => <HalamanCatatberkas {...Route.useLoaderData()} lang="id" />,
  notFoundComponent: () => <Hilang locale="id" />,
})
