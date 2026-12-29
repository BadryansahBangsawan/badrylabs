import { createFileRoute } from '@tanstack/react-router'
import entryCss from '../../entry/entry.css?url'
import { Privasi } from '../../entry/privasi'
import { privacyWords } from '../../entry/privasi-words'
import { publishedSite } from '../../published'

export const Route = createFileRoute('/en/privacy')({
  loader: async () => ({ contacts: (await publishedSite()).contacts }),
  head: () => ({
    meta: [{ title: privacyWords.en.title }],
    links: [{ rel: 'stylesheet', href: entryCss }],
  }),
  component: () => <Privasi locale="en" contacts={Route.useLoaderData().contacts} />,
})
