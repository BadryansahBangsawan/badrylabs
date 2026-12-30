import type { OpsAccount, OpsAppSlug, OpsOrganization } from '@badrylabs/contract'
import { Link } from '@tanstack/react-router'
import { MapPin, Snowflake, Store, Users } from 'lucide-react'
import { isBusiness, type Row } from '../lib/control-rows'
import { rowName } from '../lib/control-search'
import { formatCount, formatDaysAgo } from '../lib/format'
import { RowChevron } from './row'

export const ROLES: Record<OpsAccount['role'], string> = {
  owner: 'Pemilik',
  admin: 'Admin',
  employee: 'Karyawan',
  user: 'Pengguna',
}

/** What to call a row: an account can be without a name. */
export const titleOf = (row: Row) =>
  row.name.trim() || (!isBusiness(row) && row.email) || 'Tanpa nama'

export const isStopped = (row: Row) => row.status === 'frozen' || row.status === 'disabled'

/** `role · business`, or the address for an app without businesses. */
const placeOf = (row: OpsAccount) =>
  row.organizationName ? `${ROLES[row.role]} · ${row.organizationName}` : (row.email ?? '')

export function RowTile({ row, large = false }: { row: Row; large?: boolean }) {
  const size = large ? 'size-14 text-section-large' : 'size-11 text-base'
  const look = isStopped(row) ? 'bg-danger-soft text-danger' : 'bg-soft'
  const Icon = row.status === 'frozen' ? Snowflake : Store
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center font-semibold ${size} ${look} ${isBusiness(row) ? 'rounded-logo' : 'rounded-full'}`}
    >
      {isBusiness(row) ? (
        <Icon className={large ? 'size-6' : 'size-5'} />
      ) : (
        ([...titleOf(row)][0]?.toUpperCase() ?? '')
      )}
    </span>
  )
}

/** When it was last used, or that it is stopped. */
function Last({ row, now }: { row: Row; now: number }) {
  if (isStopped(row)) {
    return (
      <span className="font-semibold text-danger">
        {row.status === 'frozen' ? 'Dibekukan' : 'Nonaktif'}
      </span>
    )
  }
  const at = isBusiness(row) ? row.lastActiveAt : row.lastSignInAt
  if (at) return <time dateTime={at}>{formatDaysAgo(at, now)}</time>
  return isBusiness(row) ? 'Belum aktif' : 'Belum masuk'
}

/** One bar per day, a grey dot for a day without anything. */
export function ActivityBars({
  days,
  count,
  className,
}: {
  days: number[]
  count: number
  className: string
}) {
  const shown = Array.from({ length: count }, (_, i) => days[days.length - count + i] ?? 0)
  const max = Math.max(1, ...shown)
  return (
    <span aria-hidden="true" className={`flex items-end ${className}`}>
      {shown.map((value, day) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: the place is the day.
          key={day}
          className={`min-h-[5px] flex-1 rounded-[3px] ${value > 0 ? 'bg-catatkerja' : 'bg-neutral'}`}
          style={{ height: `${(value / max) * 100}%` }}
        />
      ))}
    </span>
  )
}

const GRID = {
  people: 'md:grid-cols-[44px_minmax(0,360fr)_minmax(0,570fr)_18px]',
  businesses:
    'md:grid-cols-[44px_minmax(0,1fr)_64px_56px_110px_18px] lg:grid-cols-[44px_minmax(0,1fr)_150px_129px_80px_182px_18px]',
}

export function Rows({ app, rows, now }: { app: OpsAppSlug; rows: Row[]; now: number }) {
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.id} className="border-line not-first:border-t">
          <Link
            to="/pengguna"
            search={(prev) => ({ ...prev, buka: rowName(app, row.id) })}
            resetScroll={false}
            // The row is in the list already.
            preload={false}
            data-row={rowName(app, row.id)}
            className={`grid h-[67px] grid-cols-[44px_minmax(0,1fr)_18px] items-center gap-x-3.5 rounded-logo outline-offset-[-2px] md:h-[73px] md:gap-x-4 ${GRID[isBusiness(row) ? 'businesses' : 'people']}`}
          >
            <RowTile row={row} />
            <span className="min-w-0">
              <span
                className="block truncate font-semibold text-body leading-5 md:text-base"
                title={titleOf(row)}
              >
                {titleOf(row)}
              </span>
              <span className="block truncate pt-0.5 text-ink-second text-second leading-[17px] md:hidden">
                {isBusiness(row) ? (
                  <>
                    {formatCount(row.employees)} karyawan · <Last row={row} now={now} />
                  </>
                ) : (
                  <>
                    {isStopped(row) && (
                      <>
                        <Last row={row} now={now} /> ·{' '}
                      </>
                    )}
                    {placeOf(row) || <Last row={row} now={now} />}
                  </>
                )}
              </span>
            </span>
            {isBusiness(row) ? (
              <BusinessFacts row={row} now={now} />
            ) : (
              <span className="hidden min-w-0 items-center justify-between gap-4 text-ink-second text-sm md:flex">
                <span className="truncate" title={placeOf(row)}>
                  {placeOf(row)}
                </span>
                <span className="shrink-0">
                  <Last row={row} now={now} />
                </span>
              </span>
            )}
            <RowChevron />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function BusinessFacts({ row, now }: { row: OpsOrganization; now: number }) {
  const facts = [
    { Icon: Users, name: 'karyawan', value: row.employees },
    { Icon: MapPin, name: 'cabang', value: row.branches },
  ]
  return (
    <>
      <ActivityBars days={row.activity} count={14} className="h-7 gap-1 max-lg:hidden" />
      {facts.map(({ Icon, name, value }) => (
        <span
          key={name}
          title={`${formatCount(value)} ${name}`}
          className="hidden items-center justify-end gap-2 font-semibold text-base md:flex"
        >
          <Icon aria-hidden="true" className="size-4 text-ink-second" />
          {formatCount(value)}
          <span className="sr-only"> {name}</span>
        </span>
      ))}
      <span className="hidden text-right text-ink-second text-sm md:block">
        <Last row={row} now={now} />
      </span>
    </>
  )
}
