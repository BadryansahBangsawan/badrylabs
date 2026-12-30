import type { AppDetails, AppSlug, OpsAppSlug } from '@badrylabs/contract'
import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { APPS } from '../lib/apps'
import { useOnline, whyNothingCame } from '../lib/connection'
import { hasAccounts } from '../lib/control-search'
import { formatMetric, type Group, groupsOf, ofBusinesses, withUnit, wordsOf } from '../lib/details'
import { formatDecimal, formatShort, wibDay } from '../lib/format'
import { BarRow, BoneSection, PartFailed, Section, ValueRow } from './detail-parts'
import { PickNumbers } from './pick-numbers'

/** What a part needs of the second read. */
export type Details = Pick<UseQueryResult<AppDetails>, 'data' | 'error' | 'isFetching' | 'refetch'>

export const DetailGrid = ({ children }: { children: ReactNode }) => (
  <div className="wide grid gap-x-16 gap-y-[30px] px-5 pt-[34px] md:grid-cols-2 md:gap-y-[42px] md:px-0 md:pt-[42px]">
    {children}
  </div>
)

/** What the app itself tells: its groups of numbers and the businesses that need a look. */
export function AppSections({
  app,
  details: { data, error, isFetching, refetch },
  businesses,
}: {
  app: AppSlug
  details: Details
  /** All businesses of the app. */
  businesses: number | null
}) {
  const online = useOnline()
  if (!hasAccounts(app)) return null
  if (!data && online && (isFetching || !error)) return <Coming app={app} />
  if (!data?.sections) {
    const { name } = APPS[app]
    const why = !data
      ? whyNothingCame(online, error)
      : data.silent
        ? `${name} belum menjawab.`
        : `${name} belum tersambung.`
    return (
      <div className="wide px-5 pt-[34px] md:px-0 md:pt-[42px]">
        <PartFailed text={why} busy={isFetching} onRetry={() => refetch()} />
      </div>
    )
  }

  const { looks, groups } = groupsOf(app, data.sections)
  const now = wibDay(Date.parse(data.generatedAt))
  const draw = (group: Group) => (
    <GroupSection key={group.key} app={app} group={group} businesses={businesses} now={now} />
  )
  const first = groups.filter(({ shape }) => shape === 'pick')
  if (looks.length === 0 && groups.length === 0) return null
  return (
    <DetailGrid>
      {first.map(draw)}
      {looks.length > 0 && (
        <Section title="Perlu dilihat" side={ofBusinesses(businesses)}>
          <ul className="pt-2">
            {looks.map(({ section, metric }) => {
              const { label, Icon, filter, danger } = wordsOf(section, metric)
              const some = metric.value !== null && metric.value > 0
              return (
                <ValueRow
                  key={`${section}.${metric.key}`}
                  Icon={Icon}
                  look={danger && some ? 'danger' : 'plain'}
                  title={label}
                  value={formatMetric(metric)}
                  calm={!some}
                  to={
                    filter && some
                      ? {
                          to: '/pengguna',
                          search: ({ days }) => ({ app, days, lihat: 'usaha', saring: filter }),
                        }
                      : undefined
                  }
                />
              )
            })}
          </ul>
        </Section>
      )}
      {groups.filter((group) => !first.includes(group)).map(draw)}
    </DetailGrid>
  )
}

function GroupSection({
  app,
  group: { key, title, side, shape, metrics },
  businesses,
  now,
}: {
  app: OpsAppSlug
  group: Group
  businesses: number | null
  now: string
}) {
  const { color } = APPS[app]
  const items = metrics.map((metric) => ({ metric, words: wordsOf(key, metric) }))
  if (shape === 'pick') {
    return (
      <Section title={title} side={side} wide>
        <div className="pt-[7px]">
          <PickNumbers name={title} items={items} color={color} now={now} low={key === 'family'} />
        </div>
      </Section>
    )
  }

  const versions = metrics.filter((metric) => metric.key.startsWith('appVersion_'))
  if (shape === 'versions' && versions.length > 0) {
    const all = versions.reduce((sum, { value }) => sum + (value ?? 0), 0)
    const average = metrics.find((metric) => metric.key === 'perAccount')?.value ?? null
    const drawn = ['perAccount', 'signedIn', ...versions.map((metric) => metric.key)]
    const fresh = items.filter(({ metric }) => !drawn.includes(metric.key))
    return (
      <Section
        title={title}
        side={average === null ? undefined : `${formatDecimal(average)} per akun`}
        wide
      >
        <ul>
          {versions.map((metric) => (
            <BarRow
              key={metric.key}
              name={wordsOf(key, metric).label}
              value={formatMetric(metric)}
              share={metric.value === null ? null : metric.value / Math.max(1, all)}
              color={color}
            />
          ))}
          {fresh.map(({ metric, words }) => (
            <ValueRow key={metric.key} title={words.label} value={formatMetric(metric)} />
          ))}
        </ul>
      </Section>
    )
  }

  // Without the number of all businesses the longest bar is the most used one.
  const whole =
    shape === 'percent' ? 100 : (businesses ?? Math.max(...metrics.map(({ value }) => value ?? 0)))
  return (
    <Section title={title} side={side}>
      <ul className={shape === 'rows' ? 'pt-2' : ''}>
        {items.map(({ metric, words }) => {
          const value = withUnit(formatMetric(metric), words.unit)
          return shape === 'percent' || shape === 'share' ? (
            <BarRow
              key={metric.key}
              name={words.label}
              value={value}
              share={metric.value === null ? null : metric.value / Math.max(1, whole)}
              color={color}
            />
          ) : (
            <ValueRow key={metric.key} Icon={words.Icon} title={words.label} value={value} />
          )
        })}
      </ul>
    </Section>
  )
}

/** The parts of today's drawing, so nothing below them moves when the numbers come. */
function Coming({ app }: { app: OpsAppSlug }) {
  return (
    <div role="status" aria-label="Memuat rincian">
      <DetailGrid>
        <div className="md:col-span-2">
          <div className="flex h-11 items-center">
            <span className="block h-4 w-28 rounded-full bg-soft" />
          </div>
          <span className="mt-[7px] block h-[156px] rounded-field-large bg-chart-area md:h-[180px] lg:h-[86px]" />
          <span
            className={`mt-[18px] mb-7 block rounded-field bg-chart-area ${app === 'catatkerja' ? 'h-[90px] md:h-[120px]' : 'h-20 md:h-[100px]'}`}
          />
        </div>
        {app === 'catatkerja' ? (
          <>
            <BoneSection rows={4} />
            <BoneSection bars={5} />
          </>
        ) : (
          <>
            <BoneSection bars={3} />
            <BoneSection rows={2} />
            <div className="md:col-span-2">
              <BoneSection bars={2} />
            </div>
          </>
        )}
      </DetailGrid>
    </div>
  )
}

/** What badrylabs.com brought. An app nobody opened there has no such part. */
export function SiteSection({ details }: { details: AppDetails | undefined }) {
  if (!details || details.site.opened === 0) return null
  const { opened, pressed, pressedRepo } = details.site
  const rows: [name: string, count: number][] = [
    [`Buka halaman ${APPS[details.slug].name}`, opened],
    [details.slug === 'pairdraw' ? 'Pencet Unduh untuk Mac' : 'Pencet tautannya', pressed],
    ...(details.repo ? [['Pencet GitHub', pressedRepo] as [string, number]] : []),
  ]
  const most = Math.max(...rows.map(([, count]) => count))
  return (
    <Section title="Dari badrylabs.com" side="30 hari">
      <ul>
        {rows.map(([name, count]) => (
          <BarRow
            key={name}
            name={name}
            value={formatShort(count)}
            share={count / most}
            color={APPS[details.slug].color}
          />
        ))}
      </ul>
    </Section>
  )
}
