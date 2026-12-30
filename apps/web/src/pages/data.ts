import type { AppSlug, Contacts, Locale, SiteApp } from '@badrylabs/contract'
import { notFound } from '@tanstack/react-router'
import entryCss from '../entry/entry.css?url'
import { words } from '../entry/words'
import { publishedSite } from '../published'
import bersama from '../styles/pages/bersama.css?url'
import { terbit } from './terbit'

export interface DataProduk {
  app: SiteApp
  /** The published products in their order, without the hidden ones. */
  apps: SiteApp[]
  contacts: Contacts
}

/** What a product page gets. */
export interface PropHalaman extends DataProduk {
  lang: Locale
}

/** The loader of a product page: 404 while the owner hides the product. */
export async function bukaProduk(slug: AppSlug): Promise<DataProduk> {
  const { apps: semua, contacts } = await publishedSite()
  const apps = terbit(semua)
  const app = apps.find((satu) => satu.slug === slug)
  if (!app) throw notFound()
  return { app, apps, contacts }
}

/**
 * The head of a product page: the shared styles, then its own. Title, description and the rest come
 * from `seo/pages.ts`. Without data it is the 404 page.
 */
export const kepala = (data: DataProduk | undefined, css: string, lang: Locale) =>
  data
    ? {
        links: [
          { rel: 'stylesheet', href: bersama },
          { rel: 'stylesheet', href: css },
          // The page change starts when the first screen is there to grow into.
          { rel: 'expect', href: '#layar-pertama', blocking: 'render' as const },
        ],
      }
    : {
        meta: [{ title: words[lang].lost.title }, { name: 'robots', content: 'noindex' }],
        links: [{ rel: 'stylesheet', href: entryCss }],
      }
