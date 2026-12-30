import { createFileRoute } from '@tanstack/react-router'
import { Hilang } from '../../entry/hilang'
import { HalamanCatatberkas } from '../../pages/catatberkas'
import { bukaProduk, kepala } from '../../pages/data'
import css from '../../styles/pages/catatberkas.css?url'

export const Route = createFileRoute('/en/catatberkas')({
  loader: () => bukaProduk('catatberkas'),
  head: ({ loaderData }) => kepala(loaderData, css, 'en'),
  component: () => <HalamanCatatberkas {...Route.useLoaderData()} lang="en" />,
  notFoundComponent: () => <Hilang locale="en" />,
})
