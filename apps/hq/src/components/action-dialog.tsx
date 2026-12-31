import {
  BUSINESS_LIMIT_MAX,
  type OpsAction,
  type OpsActionResult,
  type OpsAppSlug,
} from '@badrylabs/contract'
import { Check } from 'lucide-react'
import { type FormEvent, type ReactNode, useRef, useState } from 'react'
import { useAction } from '../data/control'
import { APPS } from '../lib/apps'
import { refusalOf, whyNotDone } from '../lib/connection'
import { type ActionSpec, isUnknown, type LimitsAction, whyRefused } from '../lib/control-actions'
import { formatCount } from '../lib/format'
import { CODE_LENGTH, CodeField, Field, Problem } from './field'
import { Dialog, DialogButton, DialogButtons } from './modal'

const LIMITS = [
  ['employeeLimit', 'Paling banyak karyawan'],
  ['branchLimit', 'Paling banyak cabang'],
] as const
type Limits = Record<(typeof LIMITS)[number][0], string>

const limitsOf = (action: OpsAction): Limits | null =>
  action.action === 'organization.setLimits'
    ? { employeeLimit: String(action.employeeLimit), branchLimit: String(action.branchLimit) }
    : null
const isLimit = (typed: string) => Number(typed) >= 1 && Number(typed) <= BUSINESS_LIMIT_MAX

const same = (typed: string, name: string) =>
  typed.normalize('NFC').trim() === name.normalize('NFC').trim()

/**
 * The one way to every action on an app: what will happen, the name when it is hard to undo, and a
 * code. All tries of the same request carry the same key, so the app does it once at most.
 */
export function ActionDialog({
  app,
  spec,
  note,
  earlierKey,
  onUnknown,
  onDone,
  onClose,
}: {
  app: OpsAppSlug
  spec: Omit<ActionSpec, 'Icon' | 'done'>
  note?: ReactNode
  /** The key of the same request, when nobody knows how that one ended. */
  earlierKey?: string | undefined
  onUnknown?: (key: string) => void
  onDone: (result: OpsActionResult) => void
  onClose: () => void
}) {
  const [key, setKey] = useState(() => earlierKey ?? crypto.randomUUID())
  // What was asked, also when the row behind the dialog changes meanwhile.
  const [{ action, title, text, label, busy, danger = false, typed }] = useState(spec)
  const [name, setName] = useState('')
  const [limits, setLimits] = useState(() => limitsOf(action))
  const [code, setCode] = useState('')
  const [checked, setChecked] = useState(false)
  const [offline, setOffline] = useState(false)
  /** The last try ended without an answer. */
  const [unknown, setUnknown] = useState(false)
  const act = useAction(app)
  const { error, isPending } = act
  // `isPending` arrives a moment after the press; a double tap is faster.
  const running = useRef(false)
  const appName = APPS[app].name

  async function send() {
    if (running.current) return
    // Known not to have left, so it is not "unknown".
    setOffline(!navigator.onLine)
    if (!navigator.onLine) return
    running.current = true
    const asked = limits
      ? {
          ...(action as LimitsAction),
          employeeLimit: Number(limits.employeeLimit),
          branchLimit: Number(limits.branchLimit),
        }
      : action
    try {
      onDone(
        await act.mutateAsync({
          ...{ key, action: asked, totp: code },
          ...(typed && { confirmName: name }),
        }),
      )
    } catch (failure) {
      setUnknown(isUnknown(failure))
      if (isUnknown(failure)) onUnknown?.(key)
      // A code works once, right or wrong.
      if (refusalOf(failure, 'totp')) setCode('')
    } finally {
      running.current = false
    }
  }

  const refused = error && whyRefused(error, app, action.action)
  if (unknown) {
    return (
      <Unknown
        appName={appName}
        busy={isPending}
        offline={offline}
        onRetry={send}
        onClose={onClose}
      />
    )
  }
  if (refused) {
    return (
      <Dialog alert title="Nggak bisa dijalankan" text={refused} onClose={onClose}>
        <DialogButtons>
          <DialogButton kind="main" data-first onClick={onClose}>
            Tutup
          </DialogButton>
        </DialogButtons>
      </Dialog>
    )
  }

  const wrongName = checked && typed && !same(name, typed.name) ? 'Belum sama dengan namanya' : null
  const noCode = checked && code.length < CODE_LENGTH ? `Kodenya harus ${CODE_LENGTH} angka` : null
  const codeRefused = refusalOf(error, 'totp')
  const nameRefused = refusalOf(error, 'confirmName')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (isPending) return
    setChecked(true)
    if (typed && !same(name, typed.name)) return
    if (limits && !Object.values(limits).every(isLimit)) return
    if (code.length < CODE_LENGTH) return
    send()
  }

  const edit = () => {
    if (error) act.reset()
    setOffline(false)
    setChecked(false)
  }
  return (
    <Dialog title={title} text={text} locked={isPending} onClose={onClose}>
      <form method="post" onSubmit={submit} noValidate className="flex flex-col gap-6">
        {note}
        {typed && (
          <Field
            label={typed.label}
            name="confirm-name"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={isPending}
            value={name}
            error={wrongName ?? (nameRefused && `Namanya di ${appName} sekarang beda. Cek lagi.`)}
            onChange={(event) => {
              setName(event.target.value)
              edit()
            }}
            end={
              same(name, typed.name) && (
                <Check aria-hidden="true" className="mr-3 size-[18px] text-ink-second" />
              )
            }
          />
        )}
        {limits && (
          <div className="flex flex-col gap-6 md:flex-row md:gap-4">
            {LIMITS.map(([field, label]) => (
              <Field
                key={field}
                label={label}
                name={field}
                inputMode="numeric"
                autoComplete="off"
                readOnly={isPending}
                value={limits[field]}
                error={
                  checked && !isLimit(limits[field])
                    ? `Isi angka 1 sampai ${formatCount(BUSINESS_LIMIT_MAX)}`
                    : null
                }
                onChange={(event) => {
                  setLimits({
                    ...limits,
                    [field]: event.target.value.replace(/\D/g, '').slice(0, 6),
                  })
                  // Other numbers are another request; they replace one that may still be carried out.
                  setKey(crypto.randomUUID())
                  edit()
                }}
              />
            ))}
          </div>
        )}
        <CodeField
          value={code}
          error={
            codeRefused
              ? 'Kodenya salah atau sudah dipakai. Tunggu kode berikutnya, lalu ketik yang baru.'
              : noCode
          }
          onChange={(value) => {
            if (isPending) return
            setCode(value)
            edit()
          }}
        />
        <Problem>
          {offline
            ? 'Kamu lagi offline. Sambungin internet, lalu coba lagi.'
            : error && !codeRefused && !nameRefused && whyNotDone(error)}
        </Problem>
        <DialogButtons>
          <DialogButton kind="quiet" busy={isPending} onClick={onClose}>
            Batal
          </DialogButton>
          <DialogButton kind={danger ? 'danger' : 'main'} type="submit" busy={isPending}>
            {isPending ? `${busy}…` : label}
          </DialogButton>
        </DialogButtons>
      </form>
    </Dialog>
  )
}

/** Neither done nor failed: the honest answer when the app stays silent. */
function Unknown({
  appName,
  busy,
  offline,
  onRetry,
  onClose,
}: {
  appName: string
  busy: boolean
  offline: boolean
  onRetry: () => void
  onClose: () => void
}) {
  return (
    <Dialog
      alert
      locked={busy}
      title="Hasilnya belum diketahui"
      text={`${appName} nggak menjawab, jadi bisa sudah jalan, bisa juga belum. Aman dicoba lagi: nggak akan jalan dua kali.`}
      onClose={onClose}
    >
      <Problem>{offline && 'Kamu lagi offline. Sambungin internet, lalu coba lagi.'}</Problem>
      <DialogButtons>
        <DialogButton kind="quiet" busy={busy} onClick={onClose}>
          Tutup
        </DialogButton>
        <DialogButton kind="main" data-first busy={busy} onClick={onRetry}>
          {busy ? 'Lagi dicoba…' : 'Coba lagi'}
        </DialogButton>
      </DialogButtons>
    </Dialog>
  )
}
