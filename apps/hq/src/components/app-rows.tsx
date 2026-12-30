import type { Overview, OverviewApp } from '@badrylabs/contract'
import { Link } from '@tanstack/react-router'
import { Bug, CircleCheck, Clock, type LucideIcon, Star, Zap, ZapOff } from 'lucide-react'
import { APPS, SOURCES } from '../lib/apps'
import { useServerNow } from '../lib/clock'
import {
  formatCount,
  formatDecimal,
  formatDuration,
  formatPercent,
  formatShort,
  olderDay,
  wibDay,
} from '../lib/format'
import { downSince, outageDays } from '../lib/timeline'
import { AppLogo } from './app-logo'

const LIST = new Intl.ListFormat('id-ID')

/** Every app with its state, its month and its number. A row opens the app. */
export function AppRows({ overview, receivedAt }: { overview: Overview; receivedAt: number }) {
  const now = useServerNow(overview.generatedAt, receivedAt, 30_000)
  return (
    <>
      <ul className="wide grid grid-cols-[46px_minmax(72px,1fr)_109px_minmax(35px,auto)] gap-x-3.5 px-5 pt-[22px] md:grid-cols-[52px_minmax(0,1fr)_386px_minmax(56px,auto)] md:gap-x-5 md:px-0 lg:grid-cols-[52px_190px_386px_minmax(0,1fr)]">
        {overview.apps.map((app) => (
          <li key={app.slug} className="contents">
            <Link
              to="/"
              search={(prev) => ({ ...prev, app: app.slug })}
              className="col-span-full grid h-[74px] grid-cols-subgrid items-center rounded-logo outline-offset-[-2px] md:h-[84px]"
            >
              <AppLogo
                app={app.slug}
                className="size-[46px] rounded-[13px] md:size-13 md:rounded-[15px]"
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-base leading-[21px] md:text-[19px] md:leading-[25px]">
                  {app.name}
                </span>
                <Status app={app} overview={overview} now={now} />
              </span>
              <Bars app={app} overview={overview} />
              <span className="flex min-w-0 items-center justify-end gap-[26px]">
                <Facts app={app} generatedAt={overview.generatedAt} />
                <ActivePeople count={app.activeThisWeek} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {overview.sourcesOff.length > 0 && (
        <p className="wide px-5 pt-5 text-ink-second text-sm md:px-0">
          Kunci {LIST.format(overview.sourcesOff.map((source) => SOURCES[source]))} belum dipasang,
          jadi angkanya masih kosong.
        </p>
      )}
    </>
  )
}

function ActivePeople({ count }: { count: number | null }) {
  const size = 'font-semibold text-2xl tracking-[-0.03em] md:text-3xl'
  if (count === null) {
    return (
      <span className={`${size} text-ink-second`}>
        <span aria-hidden="true">–</span>
        <span className="sr-only">Belum ada angka pengguna</span>
      </span>
    )
  }
  return (
    <span className={size}>
      {formatShort(count)}
      <span className="sr-only"> orang aktif minggu ini</span>
    </span>
  )
}

function Status({ app, overview, now }: { app: OverviewApp; overview: Overview; now: number }) {
  const line = 'flex items-center gap-1.5 pt-[3px] text-[13px] leading-[17px] md:pt-1 md:text-sm'
  if (app.status === 'down') {
    const { value, unit } = formatDuration(now - Date.parse(downSince(overview, app.slug)))
    return (
      <span className={`${line} font-semibold text-danger`}>
        <ZapOff aria-hidden="true" className="hidden size-[15px] md:block" />
        Mati {value} {unit}
      </span>
    )
  }
  const up = app.status === 'up'
  const Icon = up ? CircleCheck : Clock
  return (
    <span className={`${line} text-ink-second`}>
      <Icon aria-hidden="true" className={`hidden size-[15px] md:block ${up ? 'text-ok' : ''}`} />
      {statusText(app)}
    </span>
  )
}

function statusText({ status, activeThisWeek, version }: OverviewApp): string {
  if (status === 'unreleased') return 'Belum rilis'
  if (status !== 'up') return 'Belum dicek'
  // An app without a server is not "running": the released version is the fact.
  return activeThisWeek === null && version ? version : 'Jalan'
}

function Facts({ app, generatedAt }: { app: OverviewApp; generatedAt: string }) {
  // A server that is down has no answer time, and that is worth showing.
  const response =
    app.responseMs !== null
      ? `${formatCount(app.responseMs)} ms`
      : app.status === 'down'
        ? '–'
        : null
  return (
    <span className="hidden items-center gap-[26px] lg:flex">
      {app.crashRate !== null && (
        <Fact
          Icon={Bug}
          name="Crash"
          value={formatPercent(app.crashRate)}
          until={olderDay(app.crashDate, generatedAt)}
        />
      )}
      {response && <Fact Icon={Zap} name="Respons" value={response} />}
      {app.rating !== null && (
        <Fact
          Icon={Star}
          name="Nilai di Play"
          value={formatDecimal(app.rating)}
          until={olderDay(app.ratingDate, generatedAt)}
        />
      )}
      {app.stars !== null && (
        <Fact Icon={Star} name="Bintang di GitHub" value={formatShort(app.stars)} />
      )}
    </span>
  )
}

/** `until` is the day an old number runs to; it sits under the value so no column grows. */
function Fact({
  Icon,
  name,
  value,
  until,
}: {
  Icon: LucideIcon
  name: string
  value: string
  until?: string | null
}) {
  return (
    <span
      title={until ? `${name}, sampai ${until}` : name}
      className="relative flex items-center gap-[7px] whitespace-nowrap text-body"
    >
      <Icon aria-hidden="true" className="size-4 text-ink-second" />
      <span className="sr-only">{name} </span>
      {value}
      {until && (
        <span className="absolute top-full right-0 text-[11px] text-ink-second leading-[15px]">
          <span className="sr-only">sampai </span>
          {until}
        </span>
      )}
    </span>
  )
}

/** A bar per day, a dot for a day without people, red for a day the server was down. */
function Bars({ app, overview }: { app: OverviewApp; overview: Overview }) {
  const outages = outageDays(overview.events, app.slug)
  const today = Date.parse(wibDay(Date.parse(overview.generatedAt)))
  // Two is the least a full bar stands for, so one person does not look like a crowd.
  const max = Math.max(2, ...app.bars.map((value) => value ?? 0))

  const chart = (count: number, bar: number, height: number, className: string) => {
    const pitch = bar + (bar < 6 ? 3 : 4)
    return (
      <svg
        aria-hidden="true"
        width={count * pitch - (pitch - bar)}
        height={height}
        className={className}
      >
        {Array.from({ length: count }, (_, i) => {
          const ago = count - 1 - i
          // A short period says nothing about the days before it.
          if (app.bars.length > 0 && ago >= app.bars.length) return null
          const value = app.bars[app.bars.length - 1 - ago] ?? 0
          const date = new Date(today - ago * 86_400_000).toISOString().slice(0, 10)
          const color = outages.has(date) ? 'var(--danger-fill)' : APPS[app.slug].color
          const size = value > 0 ? Math.max(bar, (value / max) * height) : 5
          return (
            <rect
              key={date}
              x={i * pitch}
              y={height - size}
              width={bar}
              height={size}
              rx={2.5}
              fill={value > 0 ? color : 'var(--neutral)'}
            />
          )
        })}
      </svg>
    )
  }
  return (
    <>
      {chart(14, 5, 32, 'md:hidden')}
      {chart(30, 9, 40, 'hidden md:block')}
    </>
  )
}
