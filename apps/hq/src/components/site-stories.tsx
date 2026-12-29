import type { Story } from '@badrylabs/contract'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Archive, ChevronLeft, ChevronRight, MessageCircle, Reply } from 'lucide-react'
import { STORIES_PER_PAGE, storiesQuery } from '../data/site'
import { formatAgo, formatCount, wibDay } from '../lib/format'
import type { StoryFilter } from '../lib/site-search'
import { LocalTime } from './local-time'

const EMPTY: Record<StoryFilter | 'all', string> = {
  all: 'Belum ada cerita. Yang dikirim lewat situs muncul di sini.',
  new: 'Semua cerita sudah kamu buka.',
  archived: 'Arsipnya masih kosong.',
}

/** Today a clock time, then the day. */
export function StoryTime({ at, now }: { at: string; now: number }) {
  if (wibDay(Date.parse(at)) === wibDay(now)) return <LocalTime at={at} />
  return <time dateTime={at}>{formatAgo(at, now)}</time>
}

/** What people wrote on the site, the newest first. */
export function SiteStories({ show, page = 1 }: { show?: StoryFilter; page?: number }) {
  const { data, dataUpdatedAt, isPlaceholderData, isError, refetch } = useQuery(
    storiesQuery({ show, page }),
  )
  const fresh = data?.newCount ?? 0
  const filters: { value: StoryFilter | undefined; label: string }[] = [
    { value: undefined, label: 'Semua' },
    { value: 'new', label: fresh > 0 ? `${formatCount(fresh)} baru` : 'Baru' },
    { value: 'archived', label: 'Arsip' },
  ]
  const last = data ? Math.max(1, Math.ceil(data.total / STORIES_PER_PAGE)) : 1

  return (
    <section
      aria-labelledby="situs-stories"
      className="min-w-0 max-lg:order-first lg:w-[416px] lg:shrink-0"
    >
      <div className="flex h-11 items-center justify-between gap-3">
        <h2
          id="situs-stories"
          tabIndex={-1}
          className="whitespace-nowrap font-semibold text-section outline-none"
        >
          Cerita masuk
        </h2>
        <nav aria-label="Saring cerita" className="-mr-2 flex text-sm">
          {filters.map(({ value, label }) => (
            <Link
              key={label}
              to="/situs"
              search={(prev) => ({ ...prev, show: value, page: undefined })}
              resetScroll={false}
              replace
              aria-current={show === value ? 'true' : undefined}
              className={`flex h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-full px-2 outline-offset-[-2px] ${show === value ? 'font-semibold' : 'text-ink-second'}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {data ? (
        <div className={isPlaceholderData ? 'opacity-60' : ''}>
          {data.items.length > 0 ? (
            <ul>
              {data.items.map((story) => (
                <Row key={story.id} story={story} now={dataUpdatedAt} />
              ))}
            </ul>
          ) : (
            <p className="py-4 text-body text-ink-second">
              {page > 1 ? 'Halaman ini kosong.' : EMPTY[show ?? 'all']}
            </p>
          )}
          {(last > 1 || page > 1) && <Pager page={page} last={last} total={data.total} />}
        </div>
      ) : isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 py-2 text-body">
          <span className="text-ink-second">Ceritanya nggak bisa dimuat.</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="press h-11 shrink-0 rounded-full bg-soft px-[18px] font-semibold text-sm"
          >
            Coba lagi
          </button>
        </div>
      ) : (
        <div role="status" aria-label="Memuat cerita">
          {['a', 'b', 'c'].map((row) => (
            <div key={row} className="flex h-[70px] items-center gap-3.5 md:h-[74px]">
              <span className="size-11 rounded-logo bg-soft" />
              <span className="h-4 w-[180px] rounded-full bg-soft" />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

const LOOKS: Record<Story['state'], { name: string; Icon: typeof Reply }> = {
  new: { name: 'Baru', Icon: MessageCircle },
  read: { name: 'Sudah dibaca', Icon: MessageCircle },
  answered: { name: 'Sudah dijawab', Icon: Reply },
  archived: { name: 'Diarsipkan', Icon: Archive },
}

function Row({ story, now }: { story: Story; now: number }) {
  const { name, Icon } = LOOKS[story.state]
  return (
    <li className="border-line not-first:border-t">
      <Link
        to="/situs"
        search={(prev) => ({ ...prev, story: story.id })}
        resetScroll={false}
        // The story is in the list already.
        preload={false}
        className="flex h-[69px] items-center gap-3.5 rounded-logo outline-offset-[-2px] md:h-[73px]"
      >
        <span
          title={name}
          className={`grid size-11 shrink-0 place-items-center rounded-logo ${story.state === 'new' ? 'bg-fresh text-white' : 'bg-soft'}`}
        >
          <Icon aria-hidden="true" className="size-[19px]" />
          <span className="sr-only">{name}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-body leading-[19px]">
            {story.name}
          </span>
          <span className="block truncate pt-[3px] text-ink-second text-second leading-[17px]">
            {story.text}
          </span>
        </span>
        <span className="shrink-0 text-ink-second text-sm">
          <StoryTime at={story.createdAt} now={now} />
        </span>
      </Link>
    </li>
  )
}

function Pager({ page, last, total }: { page: number; last: number; total: number }) {
  const from = (page - 1) * STORIES_PER_PAGE + 1
  const to = Math.min(total, page * STORIES_PER_PAGE)
  const steps = [
    { to: page - 1, label: 'Halaman sebelumnya', Icon: ChevronLeft },
    { to: page + 1, label: 'Halaman berikutnya', Icon: ChevronRight },
  ]
  return (
    <div className="flex items-center justify-between pt-3 text-ink-second text-sm">
      <span>
        {from <= to && `${formatCount(from)}–${formatCount(to)} dari `}
        {from <= to ? formatCount(total) : ''}
      </span>
      <span className="flex gap-2">
        {steps.map(({ to: next, label, Icon }) => {
          const off = next < 1 || next > Math.max(last, page - 1)
          const look = 'press grid size-11 place-items-center rounded-full bg-soft'
          return off ? (
            <span key={label} aria-hidden="true" className={`${look} opacity-50`}>
              <Icon className="size-[18px]" />
            </span>
          ) : (
            <Link
              key={label}
              to="/situs"
              search={(prev) => ({ ...prev, page: next > 1 ? next : undefined })}
              resetScroll={false}
              replace
              aria-label={label}
              title={label}
              className={`${look} text-ink`}
            >
              <Icon aria-hidden="true" className="size-[18px]" />
            </Link>
          )
        })}
      </span>
    </div>
  )
}
