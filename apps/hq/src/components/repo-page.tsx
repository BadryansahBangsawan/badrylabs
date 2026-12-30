import type { AppDetails, Overview, OverviewApp, OverviewDetail } from '@badrylabs/contract'
import {
  CircleDot,
  Copy,
  Download,
  Eye,
  GitPullRequest,
  Globe,
  MessageCircle,
  Star,
} from 'lucide-react'
import { useMemo } from 'react'
import { useServerNow } from '../lib/clock'
import { useOnline, whyNothingCame } from '../lib/connection'
import { formatCount, formatShort, wibDay } from '../lib/format'
import { AppDetail, Builds, Tiles } from './app-detail'
import { DetailGrid, type Details, SiteSection } from './app-sections'
import { BarRow, BoneSection, PartFailed, Section, ValueRow } from './detail-parts'
import { AppSide, Change, Headline, type Stale, Staleness } from './headline'
import { Hero, Words } from './hero'
import { BoneLine } from './states'
import { Timeline } from './timeline'

interface Props {
  overview: Overview
  app: OverviewApp
  detail: OverviewDetail
  details: Details
  receivedAt: number
  stale: Stale
}

/** An app that lives on GitHub: its downloads are what people are for the others. */
export function RepoPage(props: Props) {
  const { overview, app, detail, details, receivedAt, stale } = props
  const { data, error, isFetching, refetch } = details
  const online = useOnline()
  const now = useServerNow(overview.generatedAt, receivedAt, 30_000)

  if (!data && online && (isFetching || !error)) {
    return (
      <div role="status" aria-label="Memuat rincian">
        <h1 className="sr-only">{app.name}</h1>
        <BoneLine />
        <div className="wide px-4 pt-[46px] md:px-0 md:pt-[54px]">
          <span className="block h-[156px] rounded-field-large bg-chart-area md:h-[180px] lg:h-[86px]" />
        </div>
        <DetailGrid>
          <BoneSection bars={4} />
          <BoneSection bars={3} />
          <BoneSection bars={3} />
          <BoneSection bars={3} />
          <BoneSection rows={3} />
          <BoneSection rows={2} />
        </DetailGrid>
      </div>
    )
  }
  if (!data?.repo) {
    // Without GitHub's own numbers the page is what the first read knows.
    return (
      <>
        <Headline overview={overview} receivedAt={receivedAt} stale={stale} />
        <div className="wide px-5 pt-[34px] md:px-0">
          <PartFailed
            text={data ? 'Rincian dari GitHub belum ada.' : whyNothingCame(online, error)}
            busy={isFetching}
            onRetry={() => refetch()}
          />
        </div>
        <AppDetail
          overview={overview}
          app={app}
          detail={detail}
          details={details}
          receivedAt={receivedAt}
        />
      </>
    )
  }
  return <Released {...props} repo={data.repo} site={data} now={now} />
}

function Released({
  overview,
  detail,
  repo,
  site,
  stale,
  now,
}: Props & { repo: NonNullable<AppDetails['repo']>; site: AppDetails; now: number }) {
  const { downloadsThisWeek: week, downloadsDelta, downloadsTotal, downloadsPerDay } = repo
  // The line has a place for days with a number only; GitHub's first days have none.
  const line = useMemo(
    () =>
      downloadsPerDay
        .slice(-overview.days)
        .flatMap(({ date, value }) => (value === null ? [] : [{ date, value }])),
    [downloadsPerDay, overview.days],
  )
  const show = (value: number | null) => (value === null ? '–' : formatShort(value))
  return (
    <>
      <Hero
        value={formatCount(week ?? downloadsTotal)}
        label={
          week === null ? 'unduhan sejak awal' : <Words long="unduhan minggu ini" short="unduhan" />
        }
        side={<AppSide overview={overview} repo={repo.url} />}
      >
        {stale ? (
          <Staleness reason={stale} at={overview.generatedAt} />
        ) : week === null ? (
          'Angka mingguan muncul setelah seminggu'
        ) : downloadsDelta === null ? (
          `${formatCount(downloadsTotal)} sejak awal`
        ) : (
          <Change delta={downloadsDelta} />
        )}
      </Hero>
      {/* The first day has nothing to compare: no line then. */}
      {line.length > 1 && (
        <Timeline
          line={line}
          events={overview.events}
          quiet={stale !== null}
          label="Unduhan per hari"
          unit="unduhan"
          now={wibDay(Date.parse(site.generatedAt))}
        />
      )}
      <Tiles
        measures={[
          ['Unduhan', Download, show(week ?? downloadsTotal)],
          ['Bintang', Star, show(repo.stars)],
          ['Kunjungan repo', Eye, show(repo.views), null, 'Kunjungan'],
          ['Clone', Copy, show(repo.clones)],
          ['Issue terbuka', CircleDot, show(repo.issues.open), null, 'Issue'],
          ['Buka di situs', Globe, show(site.site.opened), null, 'Di situs'],
        ]}
      />
      <DetailGrid>
        <Shares
          title="Unduhan per versi"
          empty="Belum ada unduhan."
          rows={repo.versions.map(({ version, downloads }) => [version, downloads])}
          whole="most"
        />
        <Shares
          title="Per file"
          side={repo.versions[0] && `versi ${repo.versions[0].version}`}
          empty="Belum ada file."
          rows={repo.files.map(({ name, count }) => [name, count])}
          whole="sum"
        />
        <Shares
          title="Datang dari"
          side="14 hari"
          empty="Belum ada kunjungan."
          rows={repo.referrers.map(({ name, count }) => [name, count])}
          whole="sum"
        />
        <SiteSection details={site} />
        <Section title="Issue dan PR">
          <ul className="pt-2">
            <ValueRow
              Icon={MessageCircle}
              look={repo.issues.unanswered > 0 ? 'danger' : 'plain'}
              title="Belum dibalas"
              {...leadsTo(
                repo.issues.unanswered,
                `${repo.url}/issues?q=${encodeURIComponent('is:issue is:open comments:0')}`,
              )}
            />
            <ValueRow
              Icon={CircleDot}
              title="Issue terbuka"
              {...leadsTo(repo.issues.open, `${repo.url}/issues`)}
            />
            <ValueRow
              Icon={GitPullRequest}
              title="PR terbuka"
              {...leadsTo(repo.issues.pulls, `${repo.url}/pulls`)}
            />
          </ul>
        </Section>
        <Builds overview={overview} builds={detail.builds} now={now} />
      </DetailGrid>
    </>
  )
}

/** Nothing there is calm and leads nowhere. */
const leadsTo = (count: number, url: string) => ({
  value: formatShort(count),
  calm: count === 0,
  url: count > 0 ? url : undefined,
})

/** Bars next to each other: out of all of them together, or against the longest. */
function Shares({
  title,
  side,
  empty,
  rows,
  whole,
}: {
  title: string
  side?: string | undefined
  empty: string
  rows: [name: string, count: number][]
  whole: 'sum' | 'most'
}) {
  const counts = rows.map(([, count]) => count)
  const all = whole === 'sum' ? counts.reduce((sum, count) => sum + count, 0) : Math.max(...counts)
  return (
    <Section title={title} side={side} empty={rows.length === 0 && empty}>
      <ul>
        {rows.map(([name, count]) => (
          <BarRow
            key={name}
            name={name}
            value={formatShort(count)}
            share={count / Math.max(1, all)}
          />
        ))}
      </ul>
    </Section>
  )
}
