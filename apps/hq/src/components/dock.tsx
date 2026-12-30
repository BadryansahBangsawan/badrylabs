import { Link, useLocation } from '@tanstack/react-router'
import { Activity, Globe, History, Megaphone, Users } from 'lucide-react'
import { readSearch } from '../lib/search'
import { Marker, useMarkerMemory } from './marker'

const PLACES = [
  { to: '/', label: 'Aktivitas', Icon: Activity },
  { to: '/pengguna', label: 'Pengguna', Icon: Users },
  { to: '/pengumuman', label: 'Pengumuman', Icon: Megaphone },
  { to: '/riwayat', label: 'Riwayat', Icon: History },
  { to: '/situs', label: 'Situs', Icon: Globe },
] as const

export function Dock({ onPhone }: { onPhone: boolean }) {
  const path = useLocation({ select: (location) => location.pathname })
  const last = useMarkerMemory()
  const none = !PLACES.some((place) => place.to === path)
  return (
    <nav
      aria-label="Menu utama"
      className={`pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-10 flex justify-center px-4 md:bottom-4 ${onPhone ? '' : 'max-md:hidden'}`}
    >
      <ul
        className={`pointer-events-auto relative isolate flex rounded-full bg-dock p-[9px] text-white ${none ? 'w-[300px] justify-between' : 'gap-[4.5px]'}`}
      >
        {PLACES.map(({ to, label, Icon }) => {
          const here = to === path
          return (
            <li key={to}>
              <Link
                to={to}
                search={readSearch}
                aria-current={here ? 'page' : undefined}
                aria-label={label}
                title={here ? undefined : label}
                className={`relative flex h-11 items-center justify-center rounded-full outline-white outline-offset-[-3px] ${here ? 'gap-2 px-3.5 font-semibold text-[#0c0d0e] text-[13px] outline-offset-2' : 'w-11'}`}
              >
                {here && <Marker last={last} className="rounded-full bg-dock-marker" />}
                <Icon aria-hidden="true" className={here ? 'size-[18px]' : 'size-5'} />
                {here && label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
