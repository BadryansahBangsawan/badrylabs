import type { Alert, AppSlug } from '@badrylabs/contract'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CircleCheck,
  Hammer,
  HardDrive,
  type LucideIcon,
  Moon,
  ServerCrash,
  Settings2,
  Star,
  ZapOff,
} from 'lucide-react'
import { type RefObject, useEffect, useRef } from 'react'
import { alertsQuery } from '../data/care'
import { APPS } from '../lib/apps'
import { useServerNow } from '../lib/clock'
import { useOnline, whyNothingCame } from '../lib/connection'
import { formatAgo, formatCount, formatDay, lowerFirst, wibDay } from '../lib/format'
import { readSearch } from '../lib/search'
import { Staleness } from './headline'
import { ListHero } from './hero'
import { RowChevron, RowIcon, RowText } from './row'
import { AllCalm, BoneRows, LoadFailed, LoadingList } from './states'

const ICONS: Record<Alert['kind'], LucideIcon> = {
  server_down: ZapOff,
  errors_up: ServerCrash,
  quota: HardDrive,
  build_failed: Hammer,
  job_failed: ServerCrash,
  quiet_organizations: Moon,
  low_review: Star,
}

function noteOf(alert: Alert, now: number): string {
  const app = alert.app && APPS[alert.app].name
  let fact: string | null = alert.detail || null
  if (alert.closedAt) {
    const day = formatDay(wibDay(Date.parse(alert.closedAt)))
    fact = alert.detail ? `${day}, ${lowerFirst(alert.detail)}` : day
  } else if (!fact && alert.kind !== 'quiet_organizations') {
    fact = formatAgo(alert.openedAt, now)
  }
  return [app, fact].filter(Boolean).join(' · ')
}

function AlertRow({ alert, now }: { alert: Alert; now: number }) {
  const box = 'flex h-18 items-center gap-3.5'
  const text = <RowText title={alert.title} note={noteOf(alert, now)} />
  if (alert.closedAt) {
    return (
      <li className={`${box} border-line not-first:border-t`}>
        <RowIcon Icon={CircleCheck} look="ok" />
        {text}
      </li>
    )
  }
  return (
    <li className="border-line not-first:border-t">
      <Link
        to={alert.kind === 'quiet_organizations' ? '/pengguna' : '/'}
        search={alert.app ? { app: alert.app } : {}}
        className={`${box} rounded-logo outline-offset-[-2px]`}
      >
        <RowIcon Icon={ICONS[alert.kind]} look={alert.level === 'danger' ? 'danger' : 'plain'} />
        {text}
        <RowChevron />
      </Link>
    </li>
  )
}

/** `peringatan`: what is open now, then what is over. */
export function AlertsScreen({ app }: { app?: AppSlug }) {
  const online = useOnline()
  const { data, dataUpdatedAt, error, isFetching, refetch } = useQuery(alertsQuery)
  const now = useServerNow(new Date(dataUpdatedAt).toISOString(), dataUpdatedAt, 30_000)

  if (!data) {
    if (online && (isFetching || !error)) return <LoadingList />
    return <LoadFailed text={whyNothingCame(online, error)} onRetry={() => refetch()} />
  }

  const ofApp = (alert: Alert) => !app || alert.app === app
  const open = data.open.filter(ofApp)
  const closed = data.closed.filter(ofApp)
  const stale = online ? (error ? 'failed' : null) : 'offline'
  const staleness = stale && <Staleness reason={stale} at={new Date(dataUpdatedAt).toISOString()} />
  return (
    <>
      {open.length > 0 ? (
        <>
          <ListHero
            value={formatCount(open.length)}
            label="perlu dilihat"
            note={staleness || (app && APPS[app].name)}
          />
          <ul className="wide px-5 pt-[18px] md:px-0 md:pt-8">
            {open.map((alert) => (
              <AlertRow key={alert.id} alert={alert} now={now} />
            ))}
          </ul>
        </>
      ) : (
        <>
          {staleness && <div className="wide px-5 pt-5 text-body md:px-0">{staleness}</div>}
          <AllCalm app={app} more={closed.length > 0} />
        </>
      )}
      {closed.length > 0 && (
        <section
          aria-labelledby="sudah-beres"
          className={`wide px-5 md:px-0 ${open.length > 0 ? 'pt-[18px]' : 'pt-14'}`}
        >
          <h2
            id="sudah-beres"
            className="flex h-9 items-center font-semibold text-ink-second text-sm"
          >
            Sudah beres
          </h2>
          <ul>
            {closed.map((alert) => (
              <AlertRow key={alert.id} alert={alert} now={now} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** The same open alerts under the bell, on a laptop. The title leads to the whole screen. */
export function AlertsPopover({
  bell,
  onClose,
}: {
  bell: RefObject<HTMLAnchorElement | null>
  onClose: () => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  const { data, dataUpdatedAt, isFetching, refetch } = useQuery(alertsQuery)
  const now = useServerNow(new Date(dataUpdatedAt).toISOString(), dataUpdatedAt, 30_000)

  useEffect(() => {
    panel.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      onClose()
      bell.current?.focus()
    }
    const inside = (target: EventTarget | null) =>
      target instanceof Node &&
      (panel.current?.contains(target) || bell.current?.contains(target)) === true
    const onLeave = (event: Event) => {
      if (!inside(event.target)) onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onLeave)
    document.addEventListener('focusin', onLeave)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onLeave)
      document.removeEventListener('focusin', onLeave)
    }
  }, [bell, onClose])

  const count = data?.open.length ?? 0
  const title = !data
    ? 'Peringatan'
    : count > 0
      ? `${formatCount(count)} perlu dilihat`
      : 'Semua aman'
  return (
    <div
      ref={panel}
      role="dialog"
      aria-label="Peringatan"
      tabIndex={-1}
      className="absolute top-15 right-[-74px] z-20 flex max-h-[calc(100dvh-7.5rem)] w-100 flex-col gap-1 rounded-[28px] border border-line bg-popover p-[19px] outline-none"
    >
      <div className="flex h-9 shrink-0 items-center justify-between">
        <h2 className="font-semibold text-section">
          <Link
            to="/peringatan"
            search={readSearch}
            onClick={onClose}
            title="Lihat semua peringatan"
            className="hover:underline"
          >
            {title}
          </Link>
        </h2>
        <Link
          to="/pengaturan"
          search={readSearch}
          onClick={onClose}
          aria-label="Atur peringatan"
          title="Atur peringatan"
          className="-mr-3.5 grid size-11 place-items-center rounded-full text-ink-second"
        >
          <Settings2 aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {data ? (
        <ul className="min-h-0 overflow-y-auto">
          {data.open.map((alert) => (
            <AlertRow key={alert.id} alert={alert} now={now} />
          ))}
          {count === 0 && (
            <li className="flex h-18 items-center gap-3.5">
              <RowIcon Icon={CircleCheck} look="ok" />
              <RowText title="Nggak ada yang perlu dilihat." />
            </li>
          )}
        </ul>
      ) : isFetching ? (
        <div role="status" aria-label="Memuat" className="pt-3">
          <BoneRows />
        </div>
      ) : (
        <div role="alert" className="flex h-18 items-center justify-between gap-3">
          <p className="text-body">Data nggak bisa dimuat</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="press h-11 shrink-0 rounded-full bg-soft px-4 font-semibold text-sm"
          >
            Coba lagi
          </button>
        </div>
      )}
    </div>
  )
}
