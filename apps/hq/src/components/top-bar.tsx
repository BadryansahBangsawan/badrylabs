import type { AppSlug } from '@badrylabs/contract'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowUpRight, Bell, ChevronDown } from 'lucide-react'
import {
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { APP_SLUGS, APPS } from '../lib/apps'
import { DEFAULT_PERIOD, PERIODS, readSearch } from '../lib/search'
import { AlertsPopover } from './alerts'
import { AppLogo, BrandMark } from './app-logo'
import { Marker, useMarkerMemory } from './marker'

export const SITE_URL = 'https://badrylabs.com'

export function TopBar({
  showsNumbers,
  opensSite,
}: {
  showsNumbers: boolean
  /** The way to the public site; the drawing has it on a laptop only. */
  opensSite: boolean
}) {
  return (
    <header className="flex items-center justify-between gap-2.5 px-4 pt-[max(1rem,env(safe-area-inset-top))] md:px-0 md:pt-7">
      <Switcher />
      <div className="flex shrink-0 items-center gap-2 md:gap-2.5">
        {showsNumbers && <PeriodPicker />}
        {opensSite && (
          <a
            href={SITE_URL}
            target="_blank"
            rel="noreferrer"
            className="press hidden h-11 items-center gap-2.5 rounded-full bg-soft px-[18px] font-semibold text-sm md:flex"
          >
            <ArrowUpRight aria-hidden="true" className="size-4" />
            Buka situs
          </a>
        )}
        <AlertsLink />
        <Link
          to="/pengaturan"
          search={readSearch}
          aria-label="Pengaturan"
          title="Pengaturan"
          className="press rounded-full"
        >
          <BrandMark className="size-11" />
        </Link>
      </div>
    </header>
  )
}

/** Without this Semua counts as the current choice under every app. */
const ONLY_THIS = { exact: true }

/** Another app has other rows: the page and the business of this one mean nothing there. */
const forApp = <T extends object>(search: T, app: AppSlug | undefined) => ({
  ...search,
  app,
  hal: undefined,
  usaha: undefined,
})

/** Filters every screen by app; the choice lives in the address. */
function Switcher() {
  const { app } = useSearch({ from: '/_dasbor' })
  const last = useMarkerMemory()
  const item =
    'relative flex h-11 shrink-0 items-center justify-center rounded-full outline-offset-[-2px]'
  const marker = <Marker last={last} className="rounded-full bg-selected" />
  return (
    <nav
      aria-label="Pilih aplikasi"
      className="no-scrollbar isolate relative flex min-w-0 gap-0.5 overflow-x-auto rounded-full bg-soft p-0.5 md:p-1"
    >
      <Link
        to="."
        search={(prev) => forApp(prev, undefined)}
        activeOptions={ONLY_THIS}
        className={`${item} px-3 text-[13px] md:px-[18px] md:text-sm ${app === undefined ? 'font-semibold' : ''}`}
      >
        {app === undefined && marker}
        Semua
      </Link>
      {APP_SLUGS.map((slug) => (
        <Link
          key={slug}
          to="."
          search={(prev) => forApp(prev, slug)}
          activeOptions={ONLY_THIS}
          aria-label={APPS[slug].name}
          title={APPS[slug].name}
          className={`${item} w-[34px] md:w-[52px]`}
        >
          {app === slug && marker}
          <AppLogo app={slug} className="size-6 rounded-[7px] md:size-[30px] md:rounded-lg" />
        </Link>
      ))}
    </nav>
  )
}

function PeriodPicker() {
  const { days = DEFAULT_PERIOD } = useSearch({ from: '/_dasbor' })
  const navigate = useNavigate()
  const select = useRef<HTMLSelectElement>(null)

  const choose = useCallback(
    (value: string) =>
      navigate({
        to: '.',
        search: (prev) => readSearch({ ...prev, days: value }),
        replace: true,
      }),
    [navigate],
  )

  // A choice made before React listens is in the browser only: take it over once.
  const shown = useRef(String(days))
  useEffect(() => {
    const early = select.current?.value
    if (early && early !== shown.current) choose(early)
  }, [choose])

  return (
    <div className="relative hidden md:block">
      <select
        ref={select}
        autoComplete="off"
        aria-label="Rentang waktu"
        value={days}
        onChange={(event) => choose(event.target.value)}
        className="h-11 cursor-pointer appearance-none rounded-full bg-soft pr-10 pl-4 font-semibold text-sm"
      >
        {PERIODS.map((period) => (
          <option key={period} value={period}>
            {period} hari
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-3.5 right-4 size-4"
      />
    </div>
  )
}

/** The answers that carry the number, each under the key of its query. */
const COUNTED = ['overview', 'site', 'history', 'settings', 'alerts']

function countIn(data: unknown): number | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const { openAlerts, open, pages } = data as {
    openAlerts?: number
    open?: unknown[]
    pages?: { openAlerts: number }[]
  }
  return openAlerts ?? open?.length ?? pages?.at(-1)?.openAlerts
}

/** What is open, by whichever answer is newest, so no screen asks a second time for a badge. */
function useOpenAlerts(): number {
  const cache = useQueryClient().getQueryCache()
  const count = () => {
    const [newest] = cache
      .getAll()
      .filter(({ queryKey, state }) => COUNTED.includes(String(queryKey[0])) && state.data)
      .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    return countIn(newest?.state.data) ?? 0
  }
  return useSyncExternalStore((changed) => cache.subscribe(changed), count, count)
}

/** Opens the screen on a phone and the open alerts right here on a laptop. */
function AlertsLink() {
  const count = useOpenAlerts()
  const { pathname, href } = useLocation()
  const link = useRef<HTMLAnchorElement>(null)
  // Belongs to the address it was opened on, so going somewhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === href
  const close = useCallback(() => setOpenOn(null), [])

  const click = (event: MouseEvent) => {
    const newTab = event.metaKey || event.ctrlKey || event.shiftKey
    if (newTab || pathname === '/peringatan' || !matchMedia('(min-width: 48rem)').matches) return
    event.preventDefault()
    setOpenOn(open ? null : href)
  }

  const shown = count > 99 ? '99+' : String(count)
  const name = count > 0 ? `Peringatan, ${shown} terbuka` : 'Peringatan'
  return (
    <div className="relative">
      <Link
        ref={link}
        to="/peringatan"
        search={readSearch}
        onClick={click}
        aria-label={name}
        aria-expanded={open}
        title="Peringatan"
        className="press relative grid size-11 place-items-center rounded-full bg-soft"
      >
        <Bell aria-hidden="true" className="size-[19px]" />
        {count > 0 && (
          <span className="absolute -top-[3px] -right-[3px] grid h-5 min-w-5 place-items-center rounded-full bg-danger-fill px-1 font-semibold text-white text-xs">
            {shown}
          </span>
        )}
      </Link>
      {open && <AlertsPopover bell={link} onClose={close} />}
    </div>
  )
}
