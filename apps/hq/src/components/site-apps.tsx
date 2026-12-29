import type { AppSlug, Site, SiteApp } from '@badrylabs/contract'
import { Link } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Eye,
  EyeOff,
  GripVertical,
  Hammer,
  type LucideIcon,
} from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { useSaveDraft } from '../data/site'
import { APPS } from '../lib/apps'
import { useDragRows } from '../lib/drag-rows'
import { formatShort } from '../lib/format'
import { inOrder, moved, STATUS_NAMES } from '../lib/site-changes'
import { AppLogo } from './app-logo'
import type { Notice } from './toast'

const STATUS_ICONS: Record<SiteApp['status'], LucideIcon> = {
  shown: Eye,
  soon: Clock,
  building: Hammer,
  hidden: EyeOff,
}

/** The apps in the order visitors see them. A row opens its words, the handle moves it. */
export function SiteApps({
  site,
  only,
  action,
  onNotice,
}: {
  site: Site
  /** The app chosen in the switcher; a single row has no order. */
  only: AppSlug | undefined
  action: ReactNode
  onNotice: (notice: Notice) => void
}) {
  const save = useSaveDraft()
  // The order on screen while it is on its way to the server.
  const [order, setOrder] = useState<AppSlug[] | null>(null)
  const latest = useRef(0)
  const [said, setSaid] = useState('')
  const [picked, setPicked] = useState<AppSlug | null>(null)

  const saved = inOrder(site.draft.apps)
  const apps = order ? order.flatMap((slug) => saved.find((app) => app.slug === slug) ?? []) : saved
  const clicks = new Map(site.visits.clicks.map(({ app, count }) => [app, count]))

  async function move(from: number, to: number) {
    const app = apps[from]
    if (!app || to === from || to < 0 || to >= apps.length) return
    const next = moved(apps, from, to)
    const turn = ++latest.current
    setOrder(next.map(({ slug }) => slug))
    setSaid(`${APPS[app.slug].name} pindah ke tempat ${to + 1} dari ${apps.length}`)
    try {
      await save.mutateAsync({ apps: next.map((row, place) => ({ ...row, order: place })) })
    } catch {
      onNotice({ failed: true, text: 'Urutannya nggak kesimpan. Coba geser lagi.' })
    }
    if (turn === latest.current) setOrder(null)
  }
  const drag = useDragRows(apps.length, move)

  return (
    <section aria-labelledby="situs-apps" className="min-w-0 lg:w-[560px]">
      <div className="flex h-11 items-center justify-between gap-3">
        <h2 id="situs-apps" className="whitespace-nowrap font-semibold text-section">
          Aplikasi di situs
        </h2>
        {action}
      </div>
      <p id="situs-move" hidden>
        Panah atas atau bawah buat mindahin.
      </p>
      <p aria-live="assertive" className="sr-only">
        {said}
      </p>
      <ul>
        {apps.map((app, place) => {
          if (only && app.slug !== only) return null
          const { name } = APPS[app.slug]
          const Icon = STATUS_ICONS[app.status]
          const open = picked === app.slug && !only
          return (
            <li
              key={app.slug}
              className={`relative flex h-16 items-center border-line not-first:border-t md:h-[66px] ${drag.rowClass(place)}`}
              style={drag.rowStyle(place)}
            >
              <Link
                to="/situs"
                search={(prev) => ({ ...prev, edit: app.slug })}
                resetScroll={false}
                className="flex h-full min-w-0 flex-1 items-center gap-3.5 rounded-logo outline-offset-[-2px]"
              >
                <AppLogo app={app.slug} className="size-11 rounded-xl" />
                <span className="min-w-0 flex-1 truncate font-semibold text-body">{name}</span>
                {!open && (
                  <>
                    <span className="flex items-center gap-[7px] text-ink-second text-sm md:w-[110px]">
                      <Icon
                        aria-hidden="true"
                        className={`size-[17px] shrink-0 ${app.status === 'shown' ? 'text-ok' : ''}`}
                      />
                      {STATUS_NAMES[app.status]}
                    </span>
                    <span className="ml-2 hidden min-w-16 whitespace-nowrap text-right font-semibold text-body md:block">
                      {formatShort(clicks.get(app.slug) ?? 0)} klik
                    </span>
                  </>
                )}
              </Link>
              {open &&
                [
                  { by: -1, label: `Naikkan ${name}`, Arrow: ArrowUp },
                  { by: 1, label: `Turunkan ${name}`, Arrow: ArrowDown },
                ].map(({ by, label, Arrow }) => (
                  <button
                    key={by}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-disabled={!apps[place + by]}
                    onClick={() => move(place, place + by)}
                    className="press grid size-11 shrink-0 place-items-center rounded-full aria-disabled:opacity-40"
                  >
                    <Arrow aria-hidden="true" className="size-[18px]" />
                  </button>
                ))}
              {!only && (
                <button
                  type="button"
                  aria-label={`Pindahkan ${name}, tempat ${place + 1} dari ${apps.length}`}
                  aria-describedby="situs-move"
                  aria-expanded={open}
                  title="Geser buat ngatur urutan"
                  {...drag.handle(place)}
                  onClick={() => {
                    if (!drag.wasDragged()) setPicked(open ? null : app.slug)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      drag.cancel()
                      setPicked(null)
                    }
                    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key]
                    if (by === undefined) return
                    event.preventDefault()
                    move(place, place + by)
                  }}
                  className="-mr-[13px] grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-full text-ink-second active:cursor-grabbing md:ml-[9px]"
                >
                  <GripVertical aria-hidden="true" className="size-[18px]" />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
