import { createFileRoute } from '@tanstack/react-router'
import entryCss from '../../entry/entry.css?url'
import { Ngobrol } from '../../entry/ngobrol'
import { storyFrom } from '../../entry/source'
import { type Attempt, receiveStory } from '../../entry/story'
import { words } from '../../entry/words'
import { publishedSite, turnstileSiteKey } from '../../published'

export const Route = createFileRoute('/en/ngobrol')({
  server: {
    handlers: {
      POST: ({ request, next }) =>
        receiveStory(request, 'en', storyFrom(request), (attempt) =>
          next({ context: { attempt } }),
        ),
    },
  },
  loader: async ({ serverContext }) => ({
    contacts: (await publishedSite()).contacts,
    siteKey: turnstileSiteKey(),
    attempt: (serverContext as { attempt?: Attempt } | undefined)?.attempt ?? null,
  }),
  head: () => ({
    meta: [{ title: words.en.talk.title }],
    links: [{ rel: 'stylesheet', href: entryCss }],
  }),
  component: () => {
    const { contacts, siteKey, attempt } = Route.useLoaderData()
    return <Ngobrol locale="en" contacts={contacts} siteKey={siteKey} attempt={attempt} />
  },
})
