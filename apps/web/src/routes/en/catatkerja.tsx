import { createFileRoute } from '@tanstack/react-router'
import { Hilang } from '../../entry/hilang'
import { HalamanCatatkerja } from '../../pages/catatkerja'
import { bukaProduk, kepala } from '../../pages/data'
import css from '../../styles/pages/catatkerja.css?url'

export const Route = createFileRoute('/en/catatkerja')({
  loader: () => bukaProduk('catatkerja'),
  head: ({ loaderData }) => kepala(loaderData, css, 'en'),
  component: () => <HalamanCatatkerja {...Route.useLoaderData()} lang="en" />,
  notFoundComponent: () => <Hilang locale="en" />,
})
