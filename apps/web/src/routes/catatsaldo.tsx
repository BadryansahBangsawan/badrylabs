import { createFileRoute } from '@tanstack/react-router'
import { Hilang } from '../entry/hilang'
import { HalamanCatatsaldo } from '../pages/catatsaldo'
import { bukaProduk, kepala } from '../pages/data'
import css from '../styles/pages/catatsaldo.css?url'

export const Route = createFileRoute('/catatsaldo')({
  loader: () => bukaProduk('catatsaldo'),
  head: ({ loaderData }) => kepala(loaderData, css, 'id'),
  component: () => <HalamanCatatsaldo {...Route.useLoaderData()} lang="id" />,
  notFoundComponent: () => <Hilang locale="id" />,
})
