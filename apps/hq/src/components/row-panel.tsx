import type {
  OpsAccount,
  OpsAppSlug,
  OpsOrganization,
  OpsOrganizationDetail,
} from '@badrylabs/contract'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CircleCheck, Megaphone, Users } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ApiFailure } from '../data/answer'
import { ANNOUNCES, businessQuery, oneRowQuery } from '../data/control'
import { useOnline, whyNothingCame } from '../lib/connection'
import { type ActionSpec, accountActions, businessActions } from '../lib/control-actions'
import { isBusiness, type Row } from '../lib/control-rows'
import type { Kind } from '../lib/control-search'
import { formatCount, formatDaysAgo, lowerFirst } from '../lib/format'
import { ActionDialog } from './action-dialog'
import { BusinessHistory, BusinessSummary, type BusinessTab, BusinessTabs } from './business-panel'
import { Facts } from './facts'
import { Problem } from './field'
import { LocalTime } from './local-time'
import { Dialog, DialogButton, DialogButtons, Modal, pillClass } from './modal'
import { PanelAction, PanelActionContent, PanelActionRow, panelActionClass } from './panel-action'
import { PanelHead } from './panel-head'
import { isStopped, ROLES, RowTile, titleOf } from './rows'

interface Props {
  app: OpsAppSlug
  kind: Kind
  id: string
  /** What a business shows, and the page of its history. */
  tab: BusinessTab
  page: number | undefined
  /** The row as the list has it. */
  listed: Row | undefined
  /** The list is still on its way, so it may hold the row in a moment. */
  waiting: boolean
  now: number
  onClose: () => void
  onDeleted: (notice: string) => void
}

/** One person or business, with everything that can be done. */
export function RowPanel({
  app,
  kind,
  id,
  tab,
  page = 1,
  listed,
  waiting,
  now,
  onClose,
  onDeleted,
}: Props) {
  const online = useOnline()
  // An action can move the row out of the list under it, into another filter.
  const [last, setLast] = useState(listed)
  if (listed && listed !== last) setLast(listed)
  const business = kind === 'usaha'
  const detail = useQuery({ ...businessQuery(app, id), enabled: business })
  const person = useQuery({
    ...oneRowQuery(app, kind, id, last && titleOf(last)),
    enabled: !business && !listed && !waiting,
  })
  const missing = detail.error instanceof ApiFailure && detail.error.code === 'not_found'
  const gone = business ? missing : person.data?.items.length === 0
  const found = business ? detail : person
  const row = gone
    ? undefined
    : (listed ?? (business ? detail.data : person.data?.items[0]) ?? last)
  const [spec, setSpec] = useState<ActionSpec | null>(null)
  const title = kind === 'usaha' ? 'Usaha' : 'Pengguna'

  return (
    <Modal
      shape={business ? 'widePanel' : 'panel'}
      label={row ? titleOf(row) : title}
      behind={spec !== null}
      onClose={onClose}
      className="flex min-h-full flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-8 md:p-7"
    >
      <PanelHead title={title} subject={row && <RowTile row={row} large />} onClose={onClose} />
      {row ? (
        <Content
          app={app}
          row={row}
          detail={detail}
          tab={tab}
          page={page}
          now={now}
          spec={spec}
          onAsk={setSpec}
          onDeleted={onDeleted}
        />
      ) : gone ? (
        <div className="py-6">
          <p className="text-body">
            {kind === 'usaha' ? 'Usaha ini' : 'Pengguna ini'} nggak ketemu. Mungkin sudah dihapus.
          </p>
          <button type="button" onClick={onClose} className={`${pillClass.quiet} mt-4 w-full`}>
            Balik ke daftar
          </button>
        </div>
      ) : found.error || !online ? (
        <div className="py-6">
          <Problem>{whyNothingCame(online, found.error)}</Problem>
          <button
            type="button"
            onClick={() => found.refetch()}
            className={`${pillClass.quiet} mt-4 w-full`}
          >
            Coba lagi
          </button>
        </div>
      ) : (
        <div role="status" aria-label="Memuat detail" className="pt-6">
          <span className="block h-7 w-[200px] rounded-full bg-soft" />
          <span className="mt-6 block h-24 rounded-field bg-soft" />
        </div>
      )}
    </Modal>
  )
}

function Content({
  app,
  row,
  detail,
  tab,
  page,
  now,
  spec,
  onAsk,
  onDeleted,
}: {
  app: OpsAppSlug
  row: Row
  /** Of a business only. */
  detail: UseQueryResult<OpsOrganizationDetail>
  tab: BusinessTab
  page: number
  now: number
  spec: ActionSpec | null
  onAsk: (spec: ActionSpec | null) => void
  onDeleted: (notice: string) => void
}) {
  const [notice, setNotice] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const specs = isBusiness(row)
    ? businessActions(row, detail.data?.limits)
    : accountActions(app, row)

  // The panel is hidden behind the dialog on a laptop, so the browser cannot give the focus back.
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current && !spec) {
      const target = opener.current?.isConnected ? opener.current : heading.current
      target?.focus()
    }
    asked.current = spec !== null
  }, [spec])

  function ask(next: ActionSpec) {
    opener.current = document.activeElement as HTMLElement | null
    setNotice(null)
    onAsk(next)
  }

  const freeze = specs.find(({ action }) => action.action === 'organization.freeze')
  return (
    <>
      <h3
        ref={heading}
        tabIndex={-1}
        className="wrap-anywhere pt-6 font-semibold text-name leading-[33px] tracking-[-0.02em] outline-none"
      >
        {titleOf(row)}
      </h3>
      <p className="wrap-anywhere pt-1 text-ink-second text-sm">
        <Summary row={row} now={now} />
      </p>
      <p role="status" className="empty:hidden">
        {notice && (
          <span className="flex items-center gap-1.5 pt-3 font-semibold text-sm">
            <CircleCheck aria-hidden="true" className="size-[17px] shrink-0 text-ok" />
            {notice}
          </span>
        )}
      </p>
      {isBusiness(row) && <BusinessTabs tab={tab} />}
      {tab ? (
        <BusinessHistory app={app} id={row.id} page={page} />
      ) : isBusiness(row) ? (
        <BusinessSummary app={app} row={row} detail={detail} now={now} />
      ) : (
        <PersonFacts row={row} now={now} />
      )}
      {!tab && (
        <ul className="pt-6">
          {isBusiness(row) && <BusinessLinks row={row} />}
          {specs.map((each) => (
            <PanelAction
              // Freezing becomes activating at the same place.
              key={each.action.action}
              Icon={each.Icon}
              label={each.label}
              danger={each.danger}
              onClick={() => ask(each)}
            />
          ))}
        </ul>
      )}
      {spec &&
        (spec.action.action === 'organization.delete' && freeze ? (
          <Dialog
            alert
            title={`Bekukan ${titleOf(row)} dulu`}
            text="Usaha yang masih aktif nggak bisa dihapus."
            onClose={() => onAsk(null)}
          >
            <DialogButtons>
              <DialogButton kind="quiet" data-first onClick={() => onAsk(null)}>
                Batal
              </DialogButton>
              <DialogButton kind="danger" onClick={() => onAsk(freeze)}>
                Bekukan usaha
              </DialogButton>
            </DialogButtons>
          </Dialog>
        ) : (
          <ActionDialog
            key={spec.action.action}
            app={app}
            spec={spec}
            onClose={() => onAsk(null)}
            onDone={() => {
              if (/\.delete$/.test(spec.action.action)) return onDeleted(spec.done)
              // Its button becomes the opposite one, a moment after this.
              if (/\.(freeze|activate|disable|enable)$/.test(spec.action.action))
                opener.current = null
              setNotice(spec.done)
              onAsk(null)
            }}
          />
        ))}
    </>
  )
}

function Summary({ row, now }: { row: Row; now: number }) {
  if (isStopped(row)) {
    return (
      <span className="font-semibold text-danger">
        {row.status === 'frozen' ? 'Dibekukan' : 'Nonaktif'}
        {!isBusiness(row) && row.email && (
          <span className="font-medium text-ink-second"> · {row.email}</span>
        )}
      </span>
    )
  }
  if (!isBusiness(row)) return row.email ?? 'Tanpa email'
  if (!row.lastActiveAt) return 'Belum pernah aktif'
  return `Terakhir aktif ${lowerFirst(formatDaysAgo(row.lastActiveAt, now))}`
}

function PersonFacts({ row, now }: { row: OpsAccount; now: number }) {
  return (
    <Facts
      facts={[
        // Everybody is a plain user where there are no businesses.
        ...(row.role === 'user' ? [] : [['Peran', ROLES[row.role]] as [string, ReactNode]]),
        ...(row.organizationName ? [['Usaha', row.organizationName] as [string, ReactNode]] : []),
        [
          'Masuk terakhir',
          row.lastSignInAt ? (
            <>
              {formatDaysAgo(row.lastSignInAt, now)} <LocalTime at={row.lastSignInAt} />
            </>
          ) : (
            'Belum pernah'
          ),
        ],
        ['Perangkat', formatCount(row.devices)],
      ]}
    />
  )
}

function BusinessLinks({ row }: { row: OpsOrganization }) {
  return (
    <>
      {row.employees > 0 && (
        <PanelActionRow>
          <Link
            to="/pengguna"
            search={({ app, days }) => ({ app, days, usaha: row.id })}
            className={panelActionClass}
          >
            <PanelActionContent
              Icon={Users}
              label={`Lihat ${formatCount(row.employees)} karyawan`}
            />
          </Link>
        </PanelActionRow>
      )}
      {/* Nobody can read it while the business is frozen. */}
      {row.status === 'active' && (
        <PanelActionRow>
          <Link
            to="/pengumuman"
            search={({ days }) => ({ app: ANNOUNCES, days, usaha: row.id })}
            className={panelActionClass}
          >
            <PanelActionContent Icon={Megaphone} label="Kirim pengumuman" />
          </Link>
        </PanelActionRow>
      )}
    </>
  )
}
