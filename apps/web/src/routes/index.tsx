import { createFileRoute } from '@tanstack/react-router'
import { publishedSite } from '../published'
import { Beranda } from '../scenes/beranda'
import { Kerja } from '../scenes/kerja'
import { Rest } from '../scenes/rest'
import { Ball } from '../shell/ball'
import { TopBar } from '../shell/top-bar'

export const Route = createFileRoute('/')({
  loader: () => publishedSite(),
  component: Home,
})

function Home() {
  const snapshot = Route.useLoaderData()
  return (
    <>
      <TopBar />
      <main>
        <Ball />
        <Beranda />
        <Kerja />
        <Rest snapshot={snapshot} lang="id" />
      </main>
    </>
  )
}
