import type { AppSlug, SiteSnapshot } from '@badrylabs/contract'
import type { ReactNode } from 'react'
import { Ball } from '../shell/ball'
import { TopBar } from '../shell/top-bar'
import { Awet } from './awet'
import { type Bahasa, LembarIkon, type PropProduk } from './bagian'
import { Beranda } from './beranda'
import { Berkas } from './berkas'
import { Garis } from './garis'
import { Kerja } from './kerja'
import { Lain } from './lain'
import { Pairdraw } from './pairdraw'
import { Sakelar } from './sakelar'
import { Saldo } from './saldo'
import { Tutup } from './tutup'

const produk: Record<AppSlug, (props: PropProduk) => ReactNode> = {
  catatkerja: Kerja,
  catatsaldo: Saldo,
  catatberkas: Berkas,
  pairdraw: Pairdraw,
  awet: Awet,
}

/**
 * The home page as the owner published it. The products stand in the order of the snapshot, without
 * the hidden ones. The opening before them and the four scenes after them are the frame of the
 * story and keep their place.
 */
export function Home({ snapshot, lang }: { snapshot: SiteSnapshot; lang: Bahasa }) {
  const apps = snapshot.apps
    .filter(({ status }) => status !== 'hidden')
    .sort((a, b) => a.order - b.order)
  return (
    <>
      <TopBar apps={apps.map(({ slug }) => slug)} lang={lang} />
      <LembarIkon />
      <main>
        <Ball lang={lang} />
        <Beranda lang={lang} />
        {apps.map((app) => {
          const Produk = produk[app.slug]
          return <Produk key={app.slug} app={app} lang={lang} />
        })}
        <Lain lang={lang} />
        <Garis changes={snapshot.changes} lang={lang} />
        <Sakelar lang={lang} />
        <Tutup contacts={snapshot.contacts} lang={lang} />
      </main>
    </>
  )
}
