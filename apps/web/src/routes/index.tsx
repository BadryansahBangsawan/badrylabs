import { createFileRoute } from '@tanstack/react-router'
import { getSnapshot } from '../snapshot-fn'

export const Route = createFileRoute('/')({
  loader: () => getSnapshot(),
  component: Home,
})

// Plain, unstyled: the UI sessions draw this page from the same snapshot.
function Home() {
  const snapshot = Route.useLoaderData()
  return (
    <main>
      <h1>badry.labs</h1>
      <ul>
        {snapshot?.apps
          .filter((app) => app.status !== 'hidden')
          .map((app) => (
            <li key={app.slug}>
              {app.link ? <a href={app.link}>{app.title.id}</a> : app.title.id}
            </li>
          ))}
      </ul>
    </main>
  )
}
