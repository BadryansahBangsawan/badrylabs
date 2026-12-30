import type { Overview, OverviewApp } from '@badrylabs/contract'
import { Link } from '@tanstack/react-router'
import {
  CircleCheck,
  Clock,
  Minus,
  Store,
  TrendingDown,
  TrendingUp,
  Users,
  WifiOff,
  ZapOff,
} from 'lucide-react'
import { CHECK_INTERVAL_MS } from '../data/overview'
import { isRepoApp } from '../lib/apps'
import { useServerNow } from '../lib/clock'
import { hasAccounts } from '../lib/control-search'
import { formatCount, formatDecimal, formatDuration } from '../lib/format'
import { downSince } from '../lib/timeline'
import { GithubIcon } from './github-icon'
import { Hero, Words } from './hero'
import { LocalTime } from './local-time'

/** Why the numbers on screen are not the newest ones. */
export type Stale = 'offline' | 'failed' | null

interface Props {
  overview: Overview
  receivedAt: number
  stale: Stale
}

export function Headline({ overview, receivedAt, stale }: Props) {
  const { activeThisWeek, accountsTotal } = overview.headline
  const side = <AppSide overview={overview} />
  const freshness = stale && <Staleness reason={stale} at={overview.generatedAt} />

  // Old data cannot say that something is down now.
  const longestDown = overview.apps
    .filter((app) => app.status === 'down' && (!overview.app || overview.app === app.slug))
    .map((app) => ({ app, since: downSince(overview, app.slug) }))
    .sort((a, b) => a.since.localeCompare(b.since))[0]
  if (longestDown && !stale) {
    return <Outage {...longestDown} overview={overview} receivedAt={receivedAt} />
  }

  const row = overview.apps.find((app) => app.slug === overview.app)
  if (row && activeThisWeek === null) {
    const [first, ...rest] = storeFacts(row)
    if (!first) {
      return (
        <div className="wide flex items-end justify-between gap-6 px-5 pt-8 md:px-0">
          <div>
            <h1 className="font-semibold text-title tracking-[-0.03em]">Belum ada angka</h1>
            <div className="flex items-center gap-1.5 pt-2 text-body text-ink-second">
              {freshness || 'Cek pertama jalan tiap 5 menit'}
            </div>
          </div>
          {side && <div className="hidden shrink-0 items-center gap-5 lg:flex">{side}</div>}
        </div>
      )
    }
    return (
      <Hero value={first.value} label={first.label} side={side}>
        {freshness || rest.map(({ value, label }) => `${value} ${label}`).join(' · ')}
      </Hero>
    )
  }

  return (
    <Hero
      value={formatCount(activeThisWeek ?? 0)}
      label={
        overview.app && accountsTotal !== null ? (
          <Words
            long={`dari ${formatCount(accountsTotal)} orang aktif minggu ini`}
            short={`dari ${formatCount(accountsTotal)} orang`}
          />
        ) : (
          <Words long="orang pakai app kamu minggu ini" short="orang minggu ini" />
        )
      }
      side={side}
    >
      {freshness || <Change delta={overview.headline.deltaFromLastWeek} />}
    </Hero>
  )
}

/** What is known about an app without accounts, the most telling first. */
function storeFacts(app: OverviewApp): { value: string; label: string }[] {
  return [
    ...(app.stars === null ? [] : [{ value: formatCount(app.stars), label: 'bintang di GitHub' }]),
    ...(app.downloads === null ? [] : [{ value: formatCount(app.downloads), label: 'unduhan' }]),
    ...(app.rating === null ? [] : [{ value: formatDecimal(app.rating), label: 'dari 5 di Play' }]),
  ]
}

export function Change({ delta }: { delta: number | null }) {
  // Nothing to compare with: the first days.
  if (delta === null) return 'Cek pertama jalan tiap 5 menit'
  if (delta === 0) {
    return (
      <>
        <Minus aria-hidden="true" className="size-[17px]" />
        <Words long="Sama seperti minggu lalu" short="Sama" />
      </>
    )
  }
  const text = `${delta > 0 ? 'Naik' : 'Turun'} ${formatCount(Math.abs(delta))}`
  const Icon = delta > 0 ? TrendingUp : TrendingDown
  return (
    <>
      <Icon aria-hidden="true" className={`size-[17px] ${delta > 0 ? 'text-ok' : 'text-danger'}`} />
      <Words long={`${text} dari minggu lalu`} short={text} />
    </>
  )
}

/** Says that what is on screen is old, and from when. */
export function Staleness({ reason, at }: { reason: 'offline' | 'failed'; at: string }) {
  return (
    <span role="status" className="flex items-center gap-1.5 font-semibold text-danger">
      <WifiOff aria-hidden="true" className="size-[17px]" />
      <span>
        {reason === 'offline' ? 'Offline' : 'Gagal dimuat'}, data <LocalTime at={at} />
      </span>
    </span>
  )
}

function Outage({
  app,
  since,
  overview,
  receivedAt,
}: {
  app: OverviewApp
  since: string
  overview: Overview
  receivedAt: number
}) {
  const now = useServerNow(overview.generatedAt, receivedAt, 1000)
  const { value, unit } = formatDuration(now - Date.parse(since))
  const next = app.checkedAt ? Date.parse(app.checkedAt) + CHECK_INTERVAL_MS - now : 0
  const wait =
    next < 60_000 ? `${Math.ceil(next / 1000)} detik` : `${Math.ceil(next / 60_000)} menit`
  return (
    <Hero
      danger
      value={formatCount(value)}
      label={<Words long={`${unit} ${app.name} mati`} short={`${unit} mati`} />}
      side={<AppSide overview={overview} />}
    >
      <span className="md:hidden">
        {app.name}, sejak <LocalTime at={since} />
      </span>
      <span className="hidden md:inline">
        {app.alertedAt ? (
          <>
            Telegram terkirim <LocalTime at={app.alertedAt} />
          </>
        ) : (
          <>
            Sejak <LocalTime at={since} />
          </>
        )}{' '}
        · {next > 0 ? `dicek lagi ${wait} lagi` : 'lagi dicek'}
      </span>
    </Hero>
  )
}

const STATES = {
  up: { text: 'Jalan', Icon: CircleCheck, color: 'text-ok' },
  down: { text: 'Mati', Icon: ZapOff, color: 'text-danger' },
  unknown: { text: 'Belum dicek', Icon: Clock, color: '' },
  unreleased: { text: 'Belum rilis', Icon: Clock, color: '' },
}

/** State, version and the way to the businesses of the app; only on `satu-app`. */
export function AppSide({ overview, repo }: { overview: Overview; repo?: string }) {
  const row = overview.apps.find((app) => app.slug === overview.app)
  if (!row) return null
  const { text: state, Icon, color } = STATES[row.status]
  // An app without a server does not run anywhere.
  const text = isRepoApp(row.slug) && row.status === 'up' ? 'Rilis' : state
  const button =
    'press flex h-12 items-center gap-[9px] rounded-full bg-ink px-[22px] font-semibold text-body text-page'
  const accounts = overview.headline.accountsTotal
  const businesses = overview.detail?.organizationsTotal ?? null
  return (
    <>
      <span className="flex items-center gap-[7px] text-body text-ink-second">
        <Icon aria-hidden="true" className={`size-[17px] ${color}`} />
        {row.version ? `${text} · ${row.version}` : text}
      </span>
      {businesses !== null && (
        <Link
          to="/pengguna"
          search={(prev) => ({ ...prev, lihat: 'usaha' as const })}
          className={button}
        >
          <Store aria-hidden="true" className="size-[18px]" />
          {formatCount(businesses)} usaha
        </Link>
      )}
      {businesses === null && hasAccounts(row.slug) && accounts !== null && (
        <Link to="/pengguna" search={(prev) => prev} className={button}>
          <Users aria-hidden="true" className="size-[18px]" />
          {formatCount(accounts)} pengguna
        </Link>
      )}
      {repo && (
        <a href={repo} target="_blank" rel="noreferrer" className={button}>
          <GithubIcon className="size-[18px]" />
          GitHub
        </a>
      )}
    </>
  )
}
