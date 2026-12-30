import type { OpsAppSlug } from '@badrylabs/contract'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import { Link, useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { rowsQuery } from '../data/control'
import { APPS } from '../lib/apps'
import { appSilence, useOnline, whyNothingCame } from '../lib/connection'
import { type ListInput, listsOf, ROWS_PER_APP, type RowsPage } from '../lib/control-rows'
import { type ControlSearch, FILTERS, type Kind, readRowName } from '../lib/control-search'
import { formatCount, lowerFirst } from '../lib/format'
import { AppLogo } from './app-logo'
import { Staleness } from './headline'
import { ListHero } from './hero'
import { Pager } from './pager'
import { RowPanel } from './row-panel'
import { Rows } from './rows'
import { SearchField } from './search-field'
import { Segments, segmentClass } from './segments'
import {
  BoneRows,
  LoadFailed,
  LoadingList,
  NobodyYet,
  NoRows,
  nothingCalled,
  statePill,
} from './states'
import { type Notice, Toast } from './toast'

interface List {
  app: OpsAppSlug
  result: UseQueryResult<RowsPage>
}

const WORDS = {
  pengguna: {
    one: 'pengguna',
    search: 'Cari nama atau email',
    empty: 'Belum ada pengguna',
    next: 'Yang daftar di app kamu muncul di sini.',
  },
  usaha: {
    one: 'usaha',
    search: 'Cari nama usaha',
    empty: 'Belum ada usaha',
    next: 'Usaha yang daftar di CatatKerja muncul di sini.',
  },
}

const NOTHING: ListInput = { app: 'catatsaldo', kind: 'pengguna' }

/** `pengguna`: the people and the businesses of the apps. One list per app, side by side. */
export function ControlScreen({
  app,
  search,
}: {
  app: OpsAppSlug | undefined
  search: ControlSearch
}) {
  const kind: Kind = search.lihat ?? 'pengguna'
  const { saring, cari, hal = 1, usaha, buka } = search
  const online = useOnline()
  const navigate = useNavigate({ from: '/pengguna' })
  const [notice, setNotice] = useState<Notice | null>(null)
  const closeNotice = useCallback(() => setNotice(null), [])

  const inputs = listsOf(app, kind, search)
  const [one = NOTHING, two] = inputs
  const first = useQuery(rowsQuery(one))
  // Not `useQueries`: that forgets the rows on screen while the next ones are on their way.
  const second = useQuery({ ...rowsQuery(two ?? NOTHING), enabled: two !== undefined })
  const lists: List[] = [
    { app: one.app, result: first },
    ...(two ? [{ app: two.app, result: second }] : []),
  ]

  const open = readRowName(buka)
  const openList = lists.find((list) => list.app === open?.app)
  const close = useClose(buka)

  const retry = () => {
    for (const { result } of lists) if (!result.data || result.error) result.refetch()
  }
  const loaded = lists.filter(({ result }) => result.data)
  const loading = lists.some(({ result }) => !result.data && (result.isFetching || !result.error))
  const narrowed = Boolean(cari || saring || usaha)

  const panel = open && openList && (
    <RowPanel
      key={buka}
      app={open.app}
      kind={kind}
      id={open.id}
      tab={search.tab}
      page={search.lembar}
      listed={openList.result.data?.items.find(({ id }) => id === open.id)}
      waiting={online && (openList.result.isPending || openList.result.isPlaceholderData)}
      now={openList.result.dataUpdatedAt || Date.now()}
      onClose={close}
      onDeleted={(text) => {
        close()
        setNotice({ text })
      }}
    />
  )
  const rest = (
    <>
      <Toast notice={notice} onClose={closeNotice} />
      {panel}
    </>
  )

  if (loaded.length === 0 && !narrowed) {
    const silences = online ? lists.map(({ result }) => appSilence(result.error)) : []
    // In the words of the apps, unless something else is wrong with one of them.
    const [silence, ...others] = silences.every(Boolean) ? silences : []
    return (
      <>
        {online && loading ? (
          <LoadingList />
        ) : (
          <LoadFailed
            title={silence ?? undefined}
            text={
              silence
                ? [...others, 'Daftarnya muncul di sini begitu tersambung.'].join('. ')
                : whyNothingCame(online, first.error ?? second.error)
            }
            onRetry={retry}
          />
        )}
        {rest}
      </>
    )
  }

  const sum = (pick: (page: RowsPage) => number) =>
    loaded.reduce((total, { result }) => total + (result.data ? pick(result.data) : 0), 0)
  const total = sum((page) => page.total)
  const words = WORDS[kind]
  if (loaded.length === lists.length && !narrowed && sum((page) => page.counts.all) === 0) {
    return (
      <>
        <ListHero value="0" label={words.one}>
          {app !== 'catatsaldo' && <KindSwitch kind={kind} />}
        </ListHero>
        <NobodyYet title={words.empty} text={words.next} />
        {rest}
      </>
    )
  }

  const filter = FILTERS[kind].find(({ name }) => name === saring)
  const business = loaded[0]?.result.data?.items[0]
  const businessName =
    usaha && business && 'organizationName' in business ? business.organizationName : null
  const label = cari
    ? `${words.one} cocok`
    : filter
      ? `${words.one} ${filter.counted}`
      : usaha
        ? `orang di ${businessName ?? 'usaha ini'}`
        : words.one
  const stale = online ? lists.find(({ result }) => result.data && result.error) : lists[0]
  const missing = lists.filter(({ result }) => !result.data)
  const oldest = Math.min(...loaded.map(({ result }) => result.dataUpdatedAt))
  const nothing = loaded.length === lists.length && total === 0

  const note =
    stale && loaded.length > 0 ? (
      <Staleness reason={online ? 'failed' : 'offline'} at={new Date(oldest).toISOString()} />
    ) : missing.length > 0 && loaded.length > 0 ? (
      `tanpa ${missing.map((list) => APPS[list.app].name).join(' dan ')}`
    ) : filter || cari ? null : (
      `${formatCount(sum((page) => page.counts.active ?? 0))} aktif minggu ini`
    )

  // The drawing keeps only the search when it finds nothing.
  const onlySearch = nothing && Boolean(cari)
  return (
    <>
      <ListHero value={loaded.length > 0 ? formatCount(total) : '–'} label={label} note={note}>
        {app !== 'catatsaldo' && !usaha && (
          <div className={onlySearch ? 'max-md:hidden' : ''}>
            <KindSwitch kind={kind} />
          </div>
        )}
      </ListHero>
      <div className="wide flex flex-col gap-3.5 px-5 pt-3.5 md:flex-row-reverse md:items-center md:justify-between md:px-0 md:pt-[30px]">
        <SearchField
          label={words.search}
          value={cari ?? ''}
          onSearch={(text) =>
            navigate({
              search: (prev) => ({ ...prev, cari: text || undefined, hal: undefined }),
              replace: true,
              resetScroll: false,
            })
          }
        />
        {!onlySearch && (
          <nav
            aria-label={`Saring ${words.one}`}
            className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0"
          >
            {usaha && (
              <Link
                to="/pengguna"
                search={(prev) => ({ ...prev, usaha: undefined, hal: undefined })}
                aria-label={`Semua pengguna, bukan cuma ${businessName ?? 'usaha ini'}`}
                className="press flex h-11 shrink-0 items-center gap-2 rounded-full bg-soft pr-3 pl-4 font-semibold text-sm"
              >
                <span className="max-w-[180px] truncate">{businessName ?? 'Satu usaha'}</span>
                <X aria-hidden="true" className="size-4" />
              </Link>
            )}
            {filter?.fromApp && (
              <Link
                to="/pengguna"
                search={(prev) => ({ ...prev, saring: undefined, hal: undefined })}
                resetScroll={false}
                aria-label={`Semua usaha, bukan cuma ${lowerFirst(filter.label)}`}
                className="press flex h-11 shrink-0 items-center gap-2 rounded-full bg-ink pr-3 pl-4 font-semibold text-page text-sm outline-offset-[-2px]"
              >
                {filter.label}
                <X aria-hidden="true" className="size-4" />
              </Link>
            )}
            <Chip here={!saring}>Semua</Chip>
            {FILTERS[kind].map((each) => {
              if (each.fromApp) return null
              const count = formatCount(sum((page) => page.counts[each.value] ?? 0))
              return (
                <Chip
                  key={each.name}
                  here={each.name === saring}
                  name={each.name}
                  // The drawing has no room for it on a phone: it is the one to scroll to.
                  last={each.name === 'belum'}
                >
                  {each.short ? (
                    <>
                      <span className="md:hidden">{each.short}</span>
                      <span className="max-md:hidden">{each.label}</span>
                    </>
                  ) : (
                    each.label
                  )}
                  {loaded.length > 0 && ` ${count}`}
                </Chip>
              )
            })}
          </nav>
        )}
      </div>
      {nothing ? (
        cari ? (
          <NoRows title={nothingCalled(cari)} text="Coba cek ejaannya.">
            <WayOut clear={{ cari: undefined, saring: undefined }}>Hapus pencarian</WayOut>
          </NoRows>
        ) : (
          <NoRows
            title={filter ? `Nggak ada ${label}` : 'Belum ada orang di usaha ini'}
            text="Coba lihat yang lain juga."
          >
            <WayOut clear={filter ? { saring: undefined } : { usaha: undefined }}>
              Lihat semua
            </WayOut>
          </NoRows>
        )
      ) : (
        <div className="wide flex flex-col gap-8 px-5 pt-3.5 md:px-0 md:pt-5">
          {lists.map((list) => (
            <ListOfApp key={list.app} list={list} alone={lists.length === 1} page={hal} />
          ))}
        </div>
      )}
      {rest}
    </>
  )
}

/** The rows of one app. What goes wrong with one app stays in its own part. */
function ListOfApp({
  list: { app, result },
  alone,
  page,
}: {
  list: List
  alone: boolean
  page: number
}) {
  const online = useOnline()
  const { data, error, isFetching, isPlaceholderData, dataUpdatedAt, refetch } = result
  const { name } = APPS[app]
  const top = useRef<HTMLDivElement>(null)
  /** The next page starts at its first row, for the eyes and for the keyboard. */
  const toTop = () => {
    const list = top.current
    if (!list) return
    if (list.getBoundingClientRect().top < 0) list.scrollIntoView()
    list.focus({ preventScroll: true })
  }
  // Another app may still have what is looked for.
  if (!alone && data?.total === 0) return null

  const body = data ? (
    <div
      ref={top}
      tabIndex={-1}
      // A last page of a few rows is still as high as the screen, so the list stays where it is.
      className={`scroll-mt-4 outline-none ${page > 1 ? 'min-h-dvh' : ''} ${isPlaceholderData ? 'opacity-60' : ''}`}
    >
      <Rows app={app} rows={data.items} now={dataUpdatedAt} />
      {alone && data.items.length === 0 && (
        <p className="py-4 text-body text-ink-second">Halaman ini kosong.</p>
      )}
      {alone && (data.total > data.pageSize || page > 1) && (
        <div className="pt-1.5">
          <Pager page={page} size={data.pageSize} total={data.total} param="hal" onTurn={toTop} />
        </div>
      )}
    </div>
  ) : online && (isFetching || !error) ? (
    <div role="status" aria-label={`Memuat ${name}`} className="pt-3">
      <BoneRows />
    </div>
  ) : (
    <div role="alert" className="flex min-h-18 items-center justify-between gap-3">
      <p className="text-body">{(online && appSilence(error)) || whyNothingCame(online, error)}</p>
      <button
        type="button"
        onClick={() => refetch()}
        className="press h-11 shrink-0 rounded-full bg-soft px-4 font-semibold text-sm"
      >
        Coba lagi
      </button>
    </div>
  )
  if (alone) return body

  return (
    <section aria-labelledby={`app-${app}`}>
      <div className="flex h-11 items-center gap-2.5">
        <AppLogo app={app} className="size-7 rounded-lg" />
        <h2 id={`app-${app}`} className="flex-1 font-semibold text-section tracking-[-0.3px]">
          {name}
        </h2>
        {data && data.total > ROWS_PER_APP && (
          <Link
            to="/pengguna"
            search={(prev) => ({ ...prev, app })}
            className="-mr-2 flex h-11 items-center rounded-full px-2 font-semibold text-sm"
          >
            Lihat semua {formatCount(data.total)}
          </Link>
        )}
      </div>
      {body}
    </section>
  )
}

function KindSwitch({ kind }: { kind: Kind }) {
  return (
    <Segments label="Usaha atau pengguna">
      {(marker) =>
        (['usaha', 'pengguna'] as const).map((each) => (
          <Link
            key={each}
            to="/pengguna"
            search={({ app, days }) => ({ app, days, lihat: each === 'usaha' ? each : undefined })}
            aria-current={each === kind ? 'page' : undefined}
            className={segmentClass(each === kind)}
          >
            {each === kind && marker}
            {each === 'usaha' ? 'Usaha' : 'Pengguna'}
          </Link>
        ))
      }
    </Segments>
  )
}

function Chip({
  here,
  name,
  last = false,
  children,
}: {
  here: boolean
  name?: string
  last?: boolean
  children: ReactNode
}) {
  return (
    <Link
      to="/pengguna"
      search={(prev) => ({ ...prev, saring: name, hal: undefined })}
      resetScroll={false}
      // Otherwise Semua counts as current under every filter.
      activeOptions={{ exact: true }}
      aria-current={here ? 'page' : undefined}
      className={`press flex h-11 shrink-0 items-center whitespace-pre rounded-full px-4 text-sm outline-offset-[-2px] ${here ? 'bg-ink font-semibold text-page' : 'bg-soft'} ${last ? 'max-md:order-last' : ''}`}
    >
      {children}
    </Link>
  )
}

const WayOut = ({
  clear,
  children,
}: {
  clear: Partial<Record<'cari' | 'saring' | 'usaha', undefined>>
  children: ReactNode
}) => (
  <Link
    to="/pengguna"
    search={(prev) => ({ ...prev, ...clear, hal: undefined })}
    className={statePill}
  >
    {children}
  </Link>
)

/**
 * Closing goes back to the list that opened the panel, so Back never opens it again. On a page
 * that began with the panel there is nothing to go back to. The focus returns to its row.
 */
function useClose(open: string | undefined) {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const navigate = useNavigate({ from: '/pengguna' })
  const closing = useRef(false)
  const last = useRef(open)
  useEffect(() => {
    closing.current = false
    const was = last.current
    last.current = open
    if (!was || open || document.activeElement !== document.body) return
    const row = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(was)}"]`)
    ;(row ?? document.querySelector<HTMLElement>('main input'))?.focus({ preventScroll: true })
  }, [open])

  return useCallback(() => {
    if (closing.current) return
    closing.current = true
    if (canGoBack) router.history.back()
    else {
      navigate({
        search: ({ buka: _buka, tab: _tab, lembar: _lembar, ...rest }) => rest,
        replace: true,
        resetScroll: false,
      })
    }
  }, [canGoBack, router, navigate])
}
