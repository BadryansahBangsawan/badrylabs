import { createFileRoute, Link, Outlet, useLocation } from '@tanstack/react-router'
import { Settings2 } from 'lucide-react'
import { Dock } from '../components/dock'
import { PhoneBar } from '../components/page-title'
import { LoadFailed } from '../components/states'
import { TopBar } from '../components/top-bar'
import { requireSession } from '../data/gate'
import { readSearch } from '../lib/search'

/** The frame of every screen behind the sign-in. The filters in the address belong to all of them. */
export const Route = createFileRoute('/_dasbor')({
  validateSearch: readSearch,
  beforeLoad: requireSession,
  errorComponent: Broken,
  component: Frame,
})

/** The session could not even be asked for. */
function Broken() {
  return (
    <main>
      <LoadFailed
        text="Server badry.labs belum menjawab."
        onRetry={() => window.location.reload()}
      />
    </main>
  )
}

function Frame() {
  const path = useLocation({ select: (location) => location.pathname })
  // Not in the dock: on a phone these two have a way back instead of the whole frame.
  const aside = path === '/peringatan' || path === '/pengaturan'
  return (
    <>
      {path === '/peringatan' && (
        <PhoneBar title="Peringatan">
          <Link
            to="/pengaturan"
            search={readSearch}
            aria-label="Atur peringatan"
            title="Atur peringatan"
            className="press grid size-11 place-items-center rounded-full bg-soft"
          >
            <Settings2 aria-hidden="true" className="size-[19px]" />
          </Link>
        </PhoneBar>
      )}
      {path === '/pengaturan' && <PhoneBar title="Pengaturan" />}
      <div className={`wide ${aside ? 'max-md:hidden' : ''}`}>
        <TopBar showsNumbers={path === '/'} opensSite={path === '/situs'} />
      </div>
      <main className={aside ? 'pb-10 md:pb-32' : 'pb-32'}>
        <Outlet />
      </main>
      <Dock onPhone={!aside} />
    </>
  )
}
