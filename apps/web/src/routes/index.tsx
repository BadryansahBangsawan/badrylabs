import { createFileRoute } from '@tanstack/react-router'
import { Beranda } from '../scenes/beranda'
import { Kerja } from '../scenes/kerja'
import { Placeholders } from '../scenes/placeholders'
import { Ball } from '../shell/ball'
import { TopBar } from '../shell/top-bar'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <>
      <TopBar />
      <main>
        <Ball />
        <Beranda />
        <Kerja />
        <Placeholders />
      </main>
    </>
  )
}
