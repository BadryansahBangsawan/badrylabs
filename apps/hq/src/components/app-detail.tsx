import type { Overview, OverviewApp, OverviewDetail } from '@badrylabs/contract'
import {
  Bug,
  Camera,
  Check,
  Download,
  FileX,
  type LucideIcon,
  ServerCrash,
  Star,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { SOURCES } from '../lib/apps'
import { useServerNow } from '../lib/clock'
import {
  formatAgo,
  formatBytes,
  formatCount,
  formatDay,
  formatDecimal,
  formatPercent,
  formatRequests,
  formatShort,
  olderDay,
} from '../lib/format'
import { AppSections, type Details, SiteSection } from './app-sections'
import { BarRow, Row, Section } from './detail-parts'
import { Words } from './hero'

const noKey = ({ sourcesOff }: Overview, source: keyof typeof SOURCES) =>
  sourcesOff.includes(source) ? `Kunci ${SOURCES[source]} belum dipasang.` : undefined

/** Everything `satu-app` has below the line. A part without data says so in one sentence. */
export function AppDetail({
  overview,
  app,
  detail,
  details,
  receivedAt,
}: {
  overview: Overview
  app: OverviewApp
  detail: OverviewDetail
  /** The second read. */
  details: Details
  receivedAt: number
}) {
  const now = useServerNow(overview.generatedAt, receivedAt, 30_000)
  const { builds, topCrashes, quotas, reviews } = detail
  // An app outside Play has nothing to wait for, so the missing key is not its reason.
  const noStore = detail.inPlay === false ? 'Nggak ada di Play.' : noKey(overview, 'play')
  return (
    <>
      <Measures app={app} detail={detail} generatedAt={overview.generatedAt} />
      <AppSections app={app.slug} details={details} businesses={detail.organizationsTotal} />
      <div className="wide grid gap-x-16 gap-y-[22px] px-5 pt-[30px] md:grid-cols-2 md:gap-y-7 md:px-0 md:pt-14">
        <Builds overview={overview} builds={builds} now={now} />
        <Section
          title="Crash terbanyak"
          empty={topCrashes.length === 0 && (noStore ?? 'Belum ada crash.')}
        >
          <ul>
            {topCrashes.map((crash, i) => (
              <Row
                // biome-ignore lint/suspicious/noArrayIndexKey: two strangers can write the same, and rows hold no state
                key={`${i} ${crash.title}`}
                Icon={crashIcon(crash.title)}
                title={crash.title}
                note={[crash.androidVersion && `Android ${crash.androidVersion}`, crash.appVersion]
                  .filter(Boolean)
                  .join(' · ')}
                side={`${formatShort(crash.people)} orang`}
              />
            ))}
          </ul>
        </Section>
        <Section
          title="Kuota Cloudflare"
          empty={quotas.length === 0 && (noKey(overview, 'cloudflare') ?? 'Belum ada data kuota.')}
        >
          <ul>
            {quotas.map(({ key, used, limit }) => (
              <Quota key={key} kind={key} used={used} limit={limit} />
            ))}
          </ul>
        </Section>
        <Section
          title="Ulasan"
          side={reviews && `${formatDecimal(reviews.average)} dari ${formatCount(reviews.count)}`}
          empty={!reviews?.items.length && (noStore ?? 'Belum ada ulasan.')}
        >
          <ul>
            {reviews?.items.map((review, i) => (
              <Review
                // biome-ignore lint/suspicious/noArrayIndexKey: two strangers can write the same, and rows hold no state
                key={`${i} ${review.date}`}
                {...review}
              />
            ))}
          </ul>
        </Section>
        <SiteSection details={details.data} />
      </div>
    </>
  )
}

export function Builds({
  overview,
  builds,
  now,
}: {
  overview: Overview
  builds: OverviewDetail['builds']
  now: number
}) {
  return (
    <Section
      title="Build"
      empty={builds.length === 0 && (noKey(overview, 'github') ?? 'Belum ada build.')}
    >
      <ul>
        {builds.map((build) => (
          <Row
            key={`${build.name} ${build.at}`}
            Icon={build.ok ? Check : X}
            look={build.ok ? 'ok' : 'danger'}
            title={build.name}
            note={
              <>
                <span className="sr-only">{build.ok ? 'Berhasil' : 'Gagal'}, </span>
                {formatAgo(build.at, now)}
              </>
            }
            url={build.url}
          />
        ))}
      </ul>
    </Section>
  )
}

function Measures({
  app,
  detail,
  generatedAt,
}: {
  app: OverviewApp
  detail: OverviewDetail
  generatedAt: string
}) {
  const show = (value: number | null, format: (value: number) => string) =>
    value === null ? '–' : format(value)
  const until = (date: string | undefined) => {
    const day = olderDay(date, generatedAt)
    return day ? `sampai ${day}` : null
  }
  // ANR has no place of its own in the drawing, so it shares the one of the crashes. Both usually
  // run to the same day, which is then said once.
  const anr = detail.anrRate === undefined ? '' : ` · ANR ${formatPercent(detail.anrRate)}`
  const anrUntil = detail.anrDate === app.crashDate ? null : until(detail.anrDate)
  const measures: Measure[] =
    app.activeThisWeek === null
      ? [
          ['Bintang', Star, show(app.stars, formatShort)],
          ['Unduhan', Download, show(app.downloads, formatShort)],
        ]
      : [
          ['Aktif 7 hari', Users, formatShort(app.activeThisWeek)],
          ['Akun baru', UserPlus, show(detail.newAccounts, formatShort)],
          ['Respons', Zap, show(app.responseMs, (ms) => `${formatCount(ms)} ms`)],
          ['Error server', ServerCrash, show(detail.serverErrorRate, formatPercent)],
          [
            `Crash${anr}`,
            Bug,
            show(app.crashRate, formatPercent),
            [until(app.crashDate), anrUntil && `ANR ${anrUntil}`].filter(Boolean).join(', '),
          ],
          ['Install', Download, show(detail.installs, formatShort), until(detail.installsDate)],
        ]
  return <Tiles measures={measures} />
}

export type Measure = [
  name: string,
  Icon: LucideIcon,
  value: string,
  note?: string | null,
  /** Where a phone has no room for the name. */
  short?: string,
]

/** The numbers under the line. The first one is what the hero and the line show. */
export function Tiles({ measures }: { measures: Measure[] }) {
  // The first day: a row of dashes says nothing the headline does not say.
  if (measures.every(([, , value]) => value === '–')) return null
  return (
    <dl className="wide grid grid-cols-3 gap-1.5 px-4 pt-[18px] md:gap-2 md:px-0 md:pt-[22px] lg:grid-cols-6">
      {measures.map(([name, Icon, value, note, short], i) => (
        <div
          key={name}
          className={`flex flex-col-reverse justify-end rounded-field px-3.5 pt-3.5 pb-3.5 md:rounded-field-large md:p-4 ${i === 0 ? 'bg-soft' : ''}`}
        >
          <dt className="pt-1.5 text-ink-second text-xs leading-4 md:pt-2 md:text-[13px] md:leading-[17px]">
            {short ? <Words long={name} short={short} /> : name}
            {note && <span className="block">{note}</span>}
          </dt>
          <dd className="flex items-center gap-2 whitespace-nowrap font-semibold text-[19px] leading-[25px] md:text-[22px] md:leading-[29px]">
            <Icon
              aria-hidden="true"
              className={`hidden size-[17px] md:block ${i === 0 ? '' : 'text-ink-second'}`}
            />
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function crashIcon(title: string): LucideIcon {
  if (/kamera|foto/i.test(title)) return Camera
  return /pdf|slip|berkas|file/i.test(title) ? FileX : Bug
}

const QUOTAS = {
  requests: { name: 'Permintaan', format: formatRequests },
  photos: { name: 'Foto', format: formatBytes },
  database: { name: 'Database', format: formatBytes },
}

/** The owner gets an alert above this share, so the bar turns red at the same point. */
const NEARLY_FULL = 0.8

function Quota({ kind, used, limit }: { kind: keyof typeof QUOTAS; used: number; limit: number }) {
  const { name, format } = QUOTAS[kind]
  const share = limit > 0 ? Math.min(1, used / limit) : 1
  return (
    <BarRow
      name={name}
      value={`${format(used)} dari ${format(limit)}`}
      share={share}
      danger={share > NEARLY_FULL}
      small
    />
  )
}

function Review({
  stars,
  text,
  date,
  version,
}: {
  stars: number
  text: string
  date: string
  version: string
}) {
  return (
    <li className="flex gap-3.5 border-line py-3.5 not-first:border-t">
      <span className="flex size-11 shrink-0 items-center justify-center gap-[3px] rounded-logo bg-soft font-semibold text-body">
        {stars}
        <Star aria-label="bintang" role="img" className="size-[13px]" />
      </span>
      <div className="min-w-0">
        <p className="wrap-anywhere text-body leading-[19px]">{text}</p>
        <p className="pt-1 text-[13px] text-ink-second leading-[17px]">
          {[formatDay(date), version].filter(Boolean).join(' · ')}
        </p>
      </div>
    </li>
  )
}
