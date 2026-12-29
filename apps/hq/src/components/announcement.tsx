import type { HistoryItem, OpsAction } from '@badrylabs/contract'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, CircleQuestionMark, Send, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { ANNOUNCES, announcementsQuery, audienceQuery, oneRowQuery } from '../data/control'
import { APPS } from '../lib/apps'
import { useHydrated } from '../lib/clock'
import { appSilence, useOnline, whyNothingCame } from '../lib/connection'
import { type AnnouncementSearch, AUDIENCES } from '../lib/control-search'
import { type Draft, EMPTY, keepDraft, readDraft } from '../lib/draft'
import { formatCount, formatDay, wibDay } from '../lib/format'
import { ActionDialog } from './action-dialog'
import { AppLogo } from './app-logo'
import { Field, TextField } from './field'
import { Staleness } from './headline'
import { ListHero } from './hero'
import { LocalTime } from './local-time'
import { pillClass } from './modal'
import { RowIcon, RowText } from './row'
import { Segments, segmentClass } from './segments'
import { type Notice, Toast } from './toast'

const TITLE_MAX = 80
const BODY_MAX = 500

const CHOICES = [
  ['Semua', undefined],
  ['Pemilik', 'pemilik'],
  ['Admin', 'admin'],
] as const

/** Nothing is cut off while typing or pasting: what is too long is said instead. */
const tooLong = (text: string, max: number) => {
  const over = text.trim().length - max
  return over > 0 ? `Kepanjangan ${formatCount(over)} huruf, maksimal ${max}` : null
}

/** `pengumuman`: who gets it, the words, how it looks, and what was sent before. */
export function AnnouncementScreen({ untuk, usaha }: AnnouncementSearch) {
  const online = useOnline()
  const app = APPS[ANNOUNCES].name
  const audience = untuk ? AUDIENCES[untuk] : 'all'
  const reach = useQuery(audienceQuery(untuk, usaha))
  const business = useQuery({
    ...oneRowQuery(ANNOUNCES, 'usaha', usaha ?? ''),
    enabled: usaha !== undefined,
  })
  const businessName = business.data?.items[0]?.name ?? 'satu usaha'

  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [checked, setChecked] = useState(false)
  const [sending, setSending] = useState<OpsAction | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const closeNotice = useCallback(() => setNotice(null), [])

  // After the first paint: the server does not know what this tab holds.
  useEffect(() => setDraft(readDraft(usaha)), [usaha])

  function change(next: Draft) {
    setDraft(next)
    keepDraft(usaha, next)
  }

  const people = reach.data?.recipients
  const title = draft.title.trim()
  const body = draft.body.trim()
  const titleError =
    tooLong(title, TITLE_MAX) ?? (checked && !title ? 'Judulnya belum diisi' : null)
  const bodyError = tooLong(body, BODY_MAX) ?? (checked && !body ? 'Isinya belum diisi' : null)

  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (!people || !title || !body || titleError || bodyError) return
    setNotice(null)
    setSending({
      action: 'announcement.send',
      title,
      body,
      audience,
      ...(usaha && { organizationId: usaha }),
    })
  }

  const trouble = reach.error || (!online && !reach.data)
  const place = usaha ? `kotak masuk ${businessName} di ${app}` : `kotak masuk ${app}`
  return (
    <>
      <ListHero
        value={people === undefined ? '–' : formatCount(people)}
        label="orang akan menerima"
        note={
          reach.data && (trouble || !online) ? (
            <Staleness
              reason={online ? 'failed' : 'offline'}
              at={new Date(reach.dataUpdatedAt).toISOString()}
            />
          ) : trouble ? (
            <span role="alert" className="flex flex-wrap items-center gap-x-2">
              {(online && appSilence(reach.error)) || whyNothingCame(online, reach.error)}
              <button
                type="button"
                onClick={() => reach.refetch()}
                className="-my-3 h-11 rounded-full px-2 font-semibold text-ink"
              >
                Coba lagi
              </button>
            </span>
          ) : (
            `Lewat ${place}`
          )
        }
      />
      <div className="wide grid gap-x-16 gap-y-7 px-5 pt-[18px] md:px-0 md:pt-[42px] lg:grid-cols-[minmax(0,600px)_320px] lg:justify-between">
        <form
          method="post"
          onSubmit={submit}
          noValidate
          className="flex min-w-0 flex-col gap-[18px] lg:self-start"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <Segments label="Penerima">
              {(marker) =>
                CHOICES.map(([name, value]) => (
                  <Link
                    key={name}
                    to="/pengumuman"
                    search={(prev) => ({ ...prev, untuk: value })}
                    replace
                    resetScroll={false}
                    activeOptions={{ exact: true }}
                    aria-current={value === untuk ? 'page' : undefined}
                    className={segmentClass(value === untuk)}
                  >
                    {value === untuk && marker}
                    {name}
                  </Link>
                ))
              }
            </Segments>
            {usaha && (
              <Link
                to="/pengumuman"
                search={(prev) => ({ ...prev, usaha: undefined })}
                aria-label={`Kirim ke semua usaha, bukan cuma ${businessName}`}
                className="press flex h-11 min-w-0 max-w-full items-center gap-2 rounded-full bg-soft pr-3 pl-4 font-semibold text-sm"
              >
                <span className="truncate">Cuma {businessName}</span>
                <X aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            )}
          </div>
          <Field
            label="Judul"
            name="title"
            autoComplete="off"
            value={draft.title}
            error={titleError}
            // Other words are another announcement, with a key of its own.
            onChange={(event) => change({ title: event.target.value, body: draft.body })}
          />
          <TextField
            label="Isi"
            name="body"
            rows={5}
            value={draft.body}
            error={bodyError}
            onChange={(event) => change({ title: draft.title, body: event.target.value })}
          />
          <button type="submit" aria-disabled={!people} className={pillClass.main}>
            <Send aria-hidden="true" className="size-[18px]" />
            {people === undefined
              ? 'Kirim'
              : people === 0
                ? 'Belum ada penerima'
                : `Kirim ke ${formatCount(people)} orang`}
          </button>
        </form>
        <div className="min-w-0">
          <Preview title={title} body={body} />
          <Earlier />
        </div>
      </div>
      <Toast notice={notice} onClose={closeNotice} />
      {sending && people !== undefined && (
        <ActionDialog
          app={ANNOUNCES}
          spec={{
            action: sending,
            title: `Kirim ke ${formatCount(people)} orang?`,
            text: `“${title}” masuk ke ${place} dan nggak bisa ditarik lagi.`,
            label: `Kirim ke ${formatCount(people)} orang`,
            busy: 'Lagi dikirim',
          }}
          note={
            draft.sent?.audience === audience && (
              <p className="-mt-2 text-body text-ink-second leading-[19px]">
                Kiriman sebelumnya belum ada jawabannya. Yang ini nyambung ke situ, jadi nggak
                terkirim dua kali.
              </p>
            )
          }
          earlierKey={draft.sent?.audience === audience ? draft.sent.key : undefined}
          onUnknown={(key) => change({ ...draft, sent: { key, audience } })}
          onClose={() => setSending(null)}
          onDone={({ recipients }) => {
            change(EMPTY)
            setChecked(false)
            setSending(null)
            setNotice({ text: `Pengumuman terkirim ke ${formatCount(recipients ?? people)} orang` })
          }}
        />
      )}
    </>
  )
}

/** How the words look in the app. Only on a laptop, as drawn. */
function Preview({ title, body }: { title: string; body: string }) {
  const hydrated = useHydrated()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [])
  const day = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(now)
  return (
    <section
      aria-label="Pratinjau"
      className="h-[440px] rounded-[40px] bg-soft px-3.5 pt-11 text-center max-lg:hidden"
    >
      {/* The server's clock and zone are not the viewer's. */}
      <div className="h-[126px]">
        {hydrated && (
          <>
            <p className="text-ink-second text-sm leading-[19px]">{day}</p>
            <p className="pt-2.5 font-semibold text-[64px] leading-[66px] tracking-[-0.04em]">
              <LocalTime at={new Date(now).toISOString()} />
            </p>
          </>
        )}
      </div>
      <div className="rounded-panel bg-selected p-4 text-left">
        <p className="flex items-center gap-2 text-second leading-6">
          <AppLogo app={ANNOUNCES} className="size-6 rounded-[7px]" />
          <span className="font-semibold">{APPS[ANNOUNCES].name}</span> sekarang
        </p>
        <p className="wrap-anywhere line-clamp-2 pt-2 font-semibold text-body leading-5">
          {title || 'Judul'}
        </p>
        <p className="wrap-anywhere line-clamp-3 whitespace-pre-line pt-1.5 text-sm leading-[18px]">
          {body || 'Isi pengumuman'}
        </p>
      </div>
    </section>
  )
}

/** The announcements that were sent or tried, the newest first. */
function Earlier() {
  const { data, error, isFetching, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery(announcementsQuery)
  const online = useOnline()
  const items = data?.pages.flatMap((page) => page.items) ?? []
  // A new one on top moves the others to the next page.
  const once = [...new Map(items.map((item) => [item.id, item])).values()]
  return (
    <section aria-label="Pengumuman sebelumnya" className="lg:pt-[22px]">
      {!data ? (
        isFetching || !error ? (
          <p role="status" className="py-4 text-body text-ink-second">
            Memuat yang sebelumnya…
          </p>
        ) : (
          <div role="alert" className="flex items-center justify-between gap-3 py-2 text-body">
            <span className="text-ink-second">{whyNothingCame(online, error)}</span>
            <button
              type="button"
              onClick={() => refetch()}
              className="press h-11 shrink-0 rounded-full bg-soft px-4 font-semibold text-sm"
            >
              Coba lagi
            </button>
          </div>
        )
      ) : once.length === 0 ? (
        <p className="py-4 text-body text-ink-second">Belum pernah kirim pengumuman.</p>
      ) : (
        <ul>
          {once.map((item) => (
            <EarlierRow key={item.id} item={item} />
          ))}
        </ul>
      )}
      {hasNextPage && (
        <button
          type="button"
          aria-disabled={isFetchingNextPage}
          onClick={() => !isFetchingNextPage && fetchNextPage()}
          className="press mt-2 h-11 w-full rounded-full bg-soft font-semibold text-sm"
        >
          {isFetchingNextPage ? 'Memuat…' : 'Lihat yang lebih lama'}
        </button>
      )}
    </section>
  )
}

function EarlierRow({ item: { at, result, announcement } }: { item: HistoryItem }) {
  const recipients = announcement?.recipients
  const outcome =
    result === 'pending'
      ? 'hasilnya belum diketahui'
      : result === 'failed'
        ? 'nggak terkirim'
        : recipients == null
          ? 'terkirim'
          : `${formatCount(recipients)} orang`
  return (
    <li className="flex h-[67px] items-center gap-3.5 border-line not-first:border-t">
      {result === 'pending' ? (
        <RowIcon Icon={CircleQuestionMark} look="unsure" />
      ) : result === 'failed' ? (
        <RowIcon Icon={X} look="danger" />
      ) : (
        <RowIcon Icon={Check} look="ok" />
      )}
      <RowText
        title={announcement?.title ?? 'Pengumuman'}
        note={`${formatDay(wibDay(Date.parse(at)))} · ${outcome}`}
      />
    </li>
  )
}
