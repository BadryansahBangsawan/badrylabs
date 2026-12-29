import { createFileRoute, notFound } from '@tanstack/react-router'
import entryCss from '../../entry/entry.css?url'
import { Hilang } from '../../entry/hilang'
import { words } from '../../entry/words'

/** Every address without a page of its own; answers with status 404. */
export const Route = createFileRoute('/en/$')({
  loader: () => {
    throw notFound()
  },
  head: () => ({
    meta: [{ title: words.en.lost.title }, { name: 'robots', content: 'noindex' }],
    links: [{ rel: 'stylesheet', href: entryCss }],
  }),
  notFoundComponent: () => <Hilang locale="en" />,
})
