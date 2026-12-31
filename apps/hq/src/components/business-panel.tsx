import type { OpsAppSlug, OpsOrganization, OpsOrganizationDetail } from '@badrylabs/contract'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CircleCheck, CircleDashed } from 'lucide-react'
import { useRef } from 'react'
import { eventsQuery } from '../data/control'
import { APPS } from '../lib/apps'
import { useHydrated } from '../lib/clock'
import { appSilence, useOnline, whyNothingCame } from '../lib/connection'
import { businessNumbers, eventIcon } from '../lib/details'
import { formatBytes, formatCount, formatFullDay, wibDay } from '../lib/format'
import { dayIn, groupByDay, nameDayShort } from '../lib/history'
import { PartFailed } from './detail-parts'
import { Facts } from './facts'
import { LocalTime } from './local-time'
import { Pager } from './pager'
import { PickNumbers } from './pick-numbers'
import { RowIcon, RowText } from './row'
import { ActivityBars } from './rows'
import { Segments, segmentClass } from './segments'

export type BusinessTab = 'riwayat' | undefined

const TABS: [name: string, value: BusinessTab][] = [
  ['Ringkas', undefined],
  ['Riwayat', 'riwayat'],
]

/** In the address without a step of its own, so Back still closes the panel. */
export const BusinessTabs = ({ tab }: { tab: BusinessTab }) => (
  <div className="pt-[18px] md:pt-5">
    <Segments label="Isi usaha ini" wide>
      {(marker) =>
        TABS.map(([name, value]) => (
          <Link
            key={name}
            to="/pengguna"
            search={(prev) => ({ ...prev, tab: value, lembar: undefined })}
            replace
            resetScroll={false}
            activeOptions={{ exact: true }}
            aria-current={value === tab ? 'page' : undefined}
            className={segmentClass(value === tab, true)}
          >
            {value === tab && marker}
            {name}
          </Link>
        ))
      }
    </Segments>
  </div>
)

const ofLimit = (used: number, limit: number | undefined) =>
  limit === undefined ? formatCount(used) : `${formatCount(used)} dari ${formatCount(limit)}`

/** What a business does and is. The list knows some of it, the rest comes with the second read. */
export function BusinessSummary({
  app,
  row,
  detail: { data, error, isFetching, refetch },
  now,
}: {
  app: OpsAppSlug
  row: OpsOrganization
  detail: UseQueryResult<OpsOrganizationDetail>
  now: number
}) {
  const online = useOnline()
  const coming = !data && online && (isFetching || !error)
  const storage = coming ? (
    <span className="block h-4 w-14 rounded-full bg-soft" />
  ) : data && data.storageBytes !== null ? (
    formatBytes(data.storageBytes)
  ) : (
    '–'
  )
  const numbers = businessNumbers(data?.sections ?? [])
  return (
    <>
      {data ? (
        <div className="pt-7">
          {numbers.length > 0 ? (
            <PickNumbers
              name="Angka usaha ini"
              items={numbers}
              color={APPS[app].color}
              now={wibDay(now)}
              inPanel
            />
          ) : (
            <p className="text-body text-ink-second">Belum ada angka dari usaha ini.</p>
          )}
          {data.setup.length > 0 && <Setup steps={data.setup} />}
        </div>
      ) : coming ? (
        <div role="status" aria-label="Memuat rincian" className="pt-7">
          <span className="block h-14 rounded-field bg-soft" />
          <span className="mt-7 block h-[156px] rounded-field bg-soft" />
          <span className="mt-[18px] block h-[152px] rounded-field bg-soft" />
        </div>
      ) : (
        <div className="pt-7">
          <ActivityBars days={row.activity} count={30} className="h-14 gap-1" />
          <div className="pt-3">
            <PartFailed
              text={(online && appSilence(error)) || whyNothingCame(online, error)}
              busy={isFetching}
              onRetry={() => refetch()}
            />
          </div>
        </div>
      )}
      <div className="-mt-[11px]">
        <Facts
          facts={[
            ['Pemilik', row.ownerName || 'Belum ada'],
            ['Karyawan', ofLimit(row.employees, data?.limits?.employees)],
            ['Cabang', ofLimit(row.branches, data?.limits?.branches)],
            ['Penyimpanan', storage],
            ['Sejak', formatFullDay(wibDay(Date.parse(row.createdAt)))],
          ]}
        />
      </div>
      {data && data.notes.length > 0 && <Notes notes={data.notes} />}
    </>
  )
}

function Setup({ steps }: { steps: OpsOrganizationDetail['setup'] }) {
  return (
    <section aria-label="Setup" className="pt-[18px]">
      <div className="flex h-11 items-center justify-between gap-3">
        <h4 className="font-semibold text-section">Setup</h4>
        <p className="text-ink-second text-sm">
          {steps.filter(({ done }) => done).length} dari {steps.length}
        </p>
      </div>
      <ul>
        {steps.map(({ key, label, done }) => (
          <li key={key} className="flex min-h-9 items-center gap-3 text-body">
            {done ? (
              <CircleCheck role="img" aria-label="Sudah" className="size-5 shrink-0 text-ok" />
            ) : (
              <CircleDashed
                role="img"
                aria-label="Belum"
                className="size-5 shrink-0 text-ink-second"
              />
            )}
            <span className={`wrap-anywhere min-w-0 ${done ? '' : 'text-ink-second'}`}>
              {label}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

const Notes = ({ notes }: { notes: OpsOrganizationDetail['notes'] }) => (
  <section aria-label="Catatan" className="pt-[30px]">
    <h4 className="flex h-11 items-center font-semibold text-section">Catatan</h4>
    <ul>
      {notes.map(({ id, text, createdAt }) => (
        <li key={id} className="border-line py-3 not-first:border-t">
          <p className="wrap-anywhere whitespace-pre-line text-body leading-[21px]">{text}</p>
          <p className="pt-1 text-ink-second text-second">
            {formatFullDay(wibDay(Date.parse(createdAt)))}
          </p>
        </li>
      ))}
    </ul>
  </section>
)

/** What happened in a business, a page of it at a time. */
export function BusinessHistory({ app, id, page }: { app: OpsAppSlug; id: string; page: number }) {
  const online = useOnline()
  const { data, dataUpdatedAt, error, isFetching, isPlaceholderData, refetch } = useQuery(
    eventsQuery(app, id, page),
  )
  const top = useRef<HTMLDivElement>(null)
  // The days of the viewer, as the times beside them. The first HTML does not know their zone.
  const timeZone = useHydrated() ? undefined : 'Asia/Jakarta'
  if (!data) {
    return online && (isFetching || !error) ? (
      <div role="status" aria-label="Memuat riwayat" className="pt-7">
        {['a', 'b', 'c', 'd', 'e'].map((row) => (
          <span key={row} className="flex h-[76px] items-center gap-3.5">
            <span className="size-11 rounded-logo bg-soft" />
            <span className="h-4 w-40 rounded-full bg-soft" />
          </span>
        ))}
      </div>
    ) : (
      <div className="pt-5">
        <PartFailed
          text={(online && appSilence(error)) || whyNothingCame(online, error)}
          busy={isFetching}
          onRetry={() => refetch()}
        />
      </div>
    )
  }

  const today = dayIn(dataUpdatedAt, timeZone)
  const days = groupByDay(data.items, timeZone)
  return (
    <div
      ref={top}
      tabIndex={-1}
      className={`flex flex-col gap-[27px] pt-5 outline-none ${isPlaceholderData ? 'opacity-60' : ''}`}
    >
      {(!online || error) && (
        <p role="status" className="font-semibold text-body text-danger">
          {online ? 'Gagal dimuat' : 'Offline'}, data{' '}
          <LocalTime at={new Date(dataUpdatedAt).toISOString()} />
        </p>
      )}
      {days.length === 0 && (
        <p className="py-3 text-body text-ink-second">
          {page > 1 ? 'Halaman ini kosong.' : 'Belum ada yang tercatat di usaha ini.'}
        </p>
      )}
      {days.map(({ day, rows }) => (
        <section key={day} aria-labelledby={`kejadian-${day}`}>
          <h4
            id={`kejadian-${day}`}
            className="-mb-[7px] flex h-9 items-center font-semibold text-ink-second text-sm"
          >
            {nameDayShort(day, today)}
          </h4>
          <ul>
            {rows.map(({ id: event, at, actorName, label }) => (
              <li
                key={event}
                className="flex h-[76px] items-center gap-3.5 border-line not-first:border-t"
              >
                <RowIcon Icon={eventIcon(label)} />
                <RowText title={label} note={actorName || 'Tanpa nama'} large />
                <span className="shrink-0 font-semibold text-body">
                  <LocalTime at={at} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {(data.total > data.pageSize || page > 1) && (
        <Pager
          page={page}
          size={data.pageSize}
          total={data.total}
          param="lembar"
          onTurn={() => {
            top.current?.closest('dialog')?.scrollTo({ top: 0 })
            top.current?.focus({ preventScroll: true })
          }}
        />
      )}
    </div>
  )
}
