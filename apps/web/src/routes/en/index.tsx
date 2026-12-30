import { createFileRoute } from '@tanstack/react-router'
import { publishedSite } from '../../published'
import { Home } from '../../scenes/home'

export const Route = createFileRoute('/en/')({
  loader: () => publishedSite(),
  component: () => <Home snapshot={Route.useLoaderData()} lang="en" />,
})
