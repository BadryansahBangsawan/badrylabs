import type { AppSlug, HistoryItem } from '@badrylabs/contract'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CircleCheck,
  CircleQuestionMark,
  Hammer,
  History,
  KeyRound,
  LifeBuoy,
  Lock,
  LogOut,
  type LucideIcon,
  Megaphone,
  MessageCircle,
  Rocket,
  ServerCrash,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Star,
  Store,
  Trash2,
  User,
  UserX,
  ZapOff,
} from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { historyQuery } from '../data/care'
import { APPS } from '../lib/apps'
import { useHydrated } from '../lib/clock'
import { useOnline, whyNothingCame } from '../lib/connection'
import { formatCount, lowerFirst } from '../lib/format'
import {
  ACTORS,
  type ActorName,
  dayIn,
  groupByDay,
  isTrouble,
  nameDay,
  sentenceOf,
} from '../lib/history'
import { AppLogo } from './app-logo'
import { Staleness } from './headline'
import { ListHero } from './hero'
import { LocalTime } from './local-time'
import { RowIcon, RowText } from './row'
import { BoneRows, LoadFailed, LoadingList, NoHistory, NothingLeft } from './states'

const ICONS = new Map<string, LucideIcon>(
  Object.entries({
    'organization.freeze': Snowflake,
    'organization.activate': Store,
    'organization.delete': Trash2,
    'organization.setLimits': SlidersHorizontal,
    'account.signOut': LogOut,
    'account.sendPasswordReset': KeyRound,
    'account.disable': UserX,
    'account.enable': User,
    'account.delete': Trash2,
    'announcement.send': Megaphone,
    'settings.save': Settings2,
    'story.delete': MessageCircle,
    down: ZapOff,
    up: CircleCheck,
    release: Rocket,
    build_failed: Hammer,
    review: Star,
    new_story: MessageCircle,
    job_failed: ServerCrash,
    'security.password': Lock,
    'security.authenticator.start': Smartphone,
    'security.authenticator': Smartphone,
    'security.recoveryCodes': LifeBuoy,
    'security.reset': KeyRound,
  }),
)

const CHOICES: [name: string, value: ActorName | undefined][] = [
  ['Semua', undefined],
  ['Kamu', 'kamu'],
  ['Otomatis', 'otomatis'],
]

function ActorFilter({ actor }: { actor?: ActorName }) {
  return (
    <nav aria-label="Saring riwayat" className="flex gap-2">
      {CHOICES.map(([name, value]) => (
        <Link
          key={name}
          to="/riwayat"
          search={(prev) => ({ ...prev, oleh: value })}
          // Otherwise Semua counts as current under every filter.
          activeOptions={{ exact: true }}
          className={`press flex h-11 items-center rounded-full px-4 text-sm ${value === actor ? 'bg-ink font-semibold text-page' : 'bg-soft'}`}
        >
          {name}
        </Link>
      ))}
    </nav>
  )
}

/** `riwayat`: everything that changed, newest first, with more on scrolling. */
export function HistoryScreen({ app, actor }: { app?: AppSlug; actor?: ActorName }) {
  const online = useOnline()
  const {
    data,
    dataUpdatedAt,
    error,
    isFetching,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useInfiniteQuery(historyQuery({ app, actor: actor && ACTORS[actor] }))
  // The server does not know the viewer's zone and starts from WIB, like the times do.
  const timeZone = useHydrated() ? undefined : 'Asia/Jakarta'
  const days = useMemo(
    () => groupByDay(data?.pages.flatMap((page) => page.items) ?? [], timeZone),
    [data, timeZone],
  )

  if (!data) {
    if (online && (isFetching || !error)) return <LoadingList />
    return <LoadFailed text={whyNothingCame(online, error)} onRetry={() => refetch()} />
  }

  const [first] = data.pages
  const last = first?.items[0]
  const today = dayIn(dataUpdatedAt, timeZone)
  const filtered = app !== undefined || actor !== undefined
  const stale = online ? (error && !isFetchNextPageError ? 'failed' : null) : 'offline'
  const staleness = stale && <Staleness reason={stale} at={new Date(dataUpdatedAt).toISOString()} />
  if (!last && !filtered) {
    return (
      <>
        {staleness && <div className="wide px-5 pt-5 text-body md:px-0">{staleness}</div>}
        <NoHistory />
      </>
    )
  }

  const { thisMonth = 0 } = first ?? {}
  return (
    <>
      <ListHero
        value={formatCount(thisMonth)}
        label="perubahan bulan ini"
        note={
          staleness ||
          (last && (
            <span className="hidden md:inline">
              Terakhir <LastTime at={last.at} today={today} timeZone={timeZone} />
            </span>
          ))
        }
      >
        <ActorFilter actor={actor} />
      </ListHero>
      {days.length === 0 && <NothingLeft title={nothingTitle(app, actor)} />}
      <div className="wide flex flex-col gap-3.5 px-5 pt-3.5 md:px-0 md:pt-8">
        {days.map(({ day, rows }) => (
          <section key={day} aria-labelledby={`hari-${day}`}>
            <h2
              id={`hari-${day}`}
              className="flex h-9 items-center font-semibold text-ink-second text-sm"
            >
              {nameDay(day, today)}
            </h2>
            <ul>
              {rows.map((item) => (
                <HistoryRow key={item.id} item={item} />
              ))}
            </ul>
          </section>
        ))}
        {isFetchNextPageError ? (
          <div role="alert" className="flex h-18 items-center justify-between gap-3">
            <p className="text-body">Lanjutannya nggak bisa dimuat</p>
            <button
              type="button"
              onClick={() => fetchNextPage()}
              className="press h-11 shrink-0 rounded-full bg-soft px-4 font-semibold text-sm"
            >
              Coba lagi
            </button>
          </div>
        ) : (
          hasNextPage && <More busy={isFetchingNextPage} onReached={fetchNextPage} />
        )}
      </div>
    </>
  )
}

function nothingTitle(app?: AppSlug, actor?: ActorName): string {
  const by = actor === 'kamu' ? ' dari kamu' : actor === 'otomatis' ? ' otomatis' : ''
  return `Belum ada perubahan${by}${app ? ` di ${APPS[app].name}` : ''}`
}

function LastTime({ at, today, timeZone }: { at: string; today: string; timeZone?: string }) {
  const day = dayIn(at, timeZone)
  if (day !== today) return lowerFirst(nameDay(day, today))
  return (
    <>
      jam <LocalTime at={at} />
    </>
  )
}

function HistoryRow({ item }: { item: HistoryItem }) {
  const facts = [item.actor === 'owner' ? 'Kamu' : 'Otomatis', item.app && APPS[item.app].name]
  return (
    <li className="flex h-[66px] items-center gap-3.5 border-line not-first:border-t md:h-18">
      <RowIcon
        Icon={item.result === 'pending' ? CircleQuestionMark : (ICONS.get(item.action) ?? History)}
        look={item.result === 'pending' ? 'unsure' : isTrouble(item) ? 'danger' : 'plain'}
      />
      <RowText title={sentenceOf(item)} note={facts.filter(Boolean).join(' · ')} />
      {item.app && <AppLogo app={item.app} className="size-7 rounded-lg max-md:hidden" />}
      <span className="shrink-0 text-ink-second text-sm">
        <LocalTime at={item.at} />
      </span>
    </li>
  )
}

/** Stands at the end of the list and asks for the next page a little before it is seen. */
function More({ busy, onReached }: { busy: boolean; onReached: () => void }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!end.current || busy) return
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onReached()
      },
      { rootMargin: '600px' },
    )
    watcher.observe(end.current)
    return () => watcher.disconnect()
  }, [busy, onReached])
  return (
    <div ref={end} role="status" aria-label="Memuat lanjutannya" className="pt-3">
      <BoneRows />
    </div>
  )
}
