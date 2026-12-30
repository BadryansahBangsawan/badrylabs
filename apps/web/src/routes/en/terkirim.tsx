import { createFileRoute } from '@tanstack/react-router'
import entryCss from '../../entry/entry.css?url'
import { readSentContact } from '../../entry/story'
import { Terkirim } from '../../entry/terkirim'
import { talkPath, words } from '../../entry/words'

export const Route = createFileRoute('/en/terkirim')({
  server: {
    handlers: {
      // Only after a story: the page says that one arrived.
      GET: ({ request, next }) => {
        const contact = readSentContact(request)
        if (contact) return next({ context: { contact } })
        return new Response(null, { status: 303, headers: { location: talkPath.en } })
      },
    },
  },
  loader: ({ serverContext }) => ({
    contact: (serverContext as { contact?: string } | undefined)?.contact ?? '',
  }),
  headers: () => ({ 'cache-control': 'private, no-store' }),
  head: () => ({
    meta: [{ title: words.en.sent.title }, { name: 'robots', content: 'noindex' }],
    links: [{ rel: 'stylesheet', href: entryCss }],
  }),
  component: () => <Terkirim locale="en" contact={Route.useLoaderData().contact} />,
})
