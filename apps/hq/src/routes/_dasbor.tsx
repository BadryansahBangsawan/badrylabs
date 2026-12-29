import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router'
import { Dock } from '../components/dock'
import { TopBar } from '../components/top-bar'
import { readSearch } from '../lib/search'

/** The frame of every screen behind the sign-in. The filters in the address belong to all of them. */
export const Route = createFileRoute('/_dasbor')({
  validateSearch: readSearch,
  component: Frame,
})

function Frame() {
  const path = useLocation({ select: (location) => location.pathname })
  return (
    <>
      <div className="wide">
        <TopBar showsNumbers={path === '/'} opensSite={path === '/situs'} />
      </div>
      <main className="pb-32">
        <Outlet />
      </main>
      <Dock />
    </>
  )
}
