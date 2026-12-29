import { createFileRoute } from '@tanstack/react-router'
import entryCss from '../../entry/entry.css?url'
import { Ngobrol } from '../../entry/ngobrol'
import { readContacts, sendStory } from '../../entry/source'
import { type Attempt, receiveStory } from '../../entry/story'
import { words } from '../../entry/words'

// Until the site loads `client/main.ts` instead of React; then it is imported there.
if (!import.meta.env.SSR) import('../../client/ngobrol')

export const Route = createFileRoute('/en/ngobrol')({
  server: {
    handlers: {
      POST: ({ request, next }) =>
        receiveStory(request, 'en', sendStory, (attempt) => next({ context: { attempt } })),
    },
  },
  loader: ({ serverContext }) => ({
    contacts: readContacts(),
    attempt: (serverContext as { attempt?: Attempt } | undefined)?.attempt ?? null,
  }),
  head: () => ({
    meta: [{ title: words.en.talk.title }],
    links: [{ rel: 'stylesheet', href: entryCss }],
  }),
  component: () => {
    const { contacts, attempt } = Route.useLoaderData()
    return <Ngobrol locale="en" contacts={contacts} attempt={attempt} />
  },
})
