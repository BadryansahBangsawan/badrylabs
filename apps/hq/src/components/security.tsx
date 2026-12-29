import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  Copy,
  LifeBuoy,
  Lock,
  type LucideIcon,
  Monitor,
  MonitorSmartphone,
  Smartphone,
} from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { ApiFailure } from '../data/answer'
import {
  changePassword,
  confirmAuthenticator,
  createRecoveryCodes,
  devicesQuery,
  settingsQuery,
  signOutDevice,
  signOutEverywhere,
  startAuthenticator,
} from '../data/care'
import type { SettingsAnswer, SignedInDevice } from '../data/care-contract'
import { useServerNow } from '../lib/clock'
import { useOnline, whyNotDone, whyNothingCame } from '../lib/connection'
import { formatAgo, lowerFirst } from '../lib/format'
import { isPhone, keyOf, nameDevice } from '../lib/settings'
import { Dialog, DialogButton, DialogButtons } from './dialog'
import { CODE_LENGTH, CodeField, PasswordField, Problem } from './fields'
import { RowChevron, RowIcon, RowText, SETTINGS_ROW, SettingsSection } from './row'
import { BoneRows } from './states'

/** As the sign-in of the server asks for. */
const PASSWORD_MIN = 12

type Part = 'password' | 'authenticator' | 'codes' | 'devices'
type Status = NonNullable<SettingsAnswer['security']>

export function Security({ status }: { status?: Status }) {
  const cache = useQueryClient()
  const [open, setOpen] = useState<Part | null>(null)
  const [changed, setChanged] = useState(false)
  const close = () => setOpen(null)

  const update = (change: Partial<Status>) =>
    cache.setQueryData(
      settingsQuery.queryKey,
      (now) => now?.security && { ...now, security: { ...now.security, ...change } },
    )

  const rows: [part: Part, Icon: LucideIcon, title: string, note?: string][] = [
    ['password', Lock, 'Ganti kata sandi', changed ? 'Baru diganti' : undefined],
    [
      'authenticator',
      Smartphone,
      'Autentikator',
      status && (status.totpEnabled ? 'Aktif' : 'Belum aktif'),
    ],
    ['codes', LifeBuoy, 'Kode pemulihan', status && `Sisa ${status.recoveryCodesLeft}`],
    ['devices', MonitorSmartphone, 'Perangkat yang masuk', status && String(status.devices)],
  ]
  return (
    <SettingsSection title="Keamanan">
      <ul>
        {rows.map(([part, Icon, title, note]) => (
          <li key={part} className="border-line not-first:border-t">
            <button
              type="button"
              onClick={() => setOpen(part)}
              className={`${SETTINGS_ROW} rounded-logo outline-offset-[-2px]`}
            >
              <RowIcon Icon={Icon} />
              <RowText title={title} note={note} />
              <RowChevron />
            </button>
          </li>
        ))}
      </ul>
      {open === 'password' && (
        <PasswordDialog
          onClose={close}
          onDone={() => {
            setChanged(true)
            update({ devices: 1 })
            close()
          }}
        />
      )}
      {open === 'authenticator' && (
        <AuthenticatorDialog
          onClose={close}
          onDone={(codes) => update({ totpEnabled: true, recoveryCodesLeft: codes })}
        />
      )}
      {open === 'codes' && (
        <RecoveryDialog onClose={close} onDone={(codes) => update({ recoveryCodesLeft: codes })} />
      )}
      {open === 'devices' && (
        <DevicesDialog onClose={close} onCount={(devices) => update({ devices })} />
      )}
    </SettingsSection>
  )
}

/** The refusal of one field, or null when something else is wrong. */
const refusalOf = (error: unknown, field: string) =>
  error instanceof ApiFailure && error.field === field ? error.message : null

/** What is wrong with the attempt as a whole. */
const otherProblem = (error: unknown, ...fields: string[]) =>
  error && !fields.some((field) => refusalOf(error, field)) ? whyNotDone(error) : null

function PasswordDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [checked, setChecked] = useState(false)
  const save = useMutation({
    networkMode: 'always',
    mutationFn: changePassword,
    onSuccess: onDone,
  })
  const noCurrent = checked && !current ? 'Kata sandinya belum diisi' : null
  const tooShort = checked && next.length < PASSWORD_MIN ? `Minimal ${PASSWORD_MIN} karakter` : null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    setChecked(true)
    if (!current || next.length < PASSWORD_MIN) return
    save.mutate({ currentPassword: current, newPassword: next })
  }

  return (
    <Dialog
      title="Ganti kata sandi"
      text="Perangkat lain langsung keluar. Di sini kamu tetap masuk."
      locked={save.isPending}
      onClose={onClose}
    >
      <form method="post" onSubmit={submit} noValidate className="flex flex-col gap-6">
        <PasswordField
          label="Kata sandi sekarang"
          name="current-password"
          autoComplete="current-password"
          value={current}
          error={noCurrent ?? refusalOf(save.error, 'currentPassword')}
          onChange={(event) => {
            setCurrent(event.target.value)
            save.reset()
          }}
        />
        <PasswordField
          label={`Kata sandi baru, minimal ${PASSWORD_MIN} karakter`}
          name="new-password"
          autoComplete="new-password"
          value={next}
          error={tooShort ?? refusalOf(save.error, 'newPassword')}
          onChange={(event) => {
            setNext(event.target.value)
            save.reset()
          }}
        />
        <Problem>{otherProblem(save.error, 'currentPassword', 'newPassword')}</Problem>
        <DialogButtons>
          <DialogButton kind="quiet" onClick={onClose} busy={save.isPending}>
            Batal
          </DialogButton>
          <DialogButton kind="main" type="submit" busy={save.isPending}>
            {save.isPending ? 'Lagi diganti…' : 'Ganti kata sandi'}
          </DialogButton>
        </DialogButtons>
      </form>
    </Dialog>
  )
}

/** The password once more, before something that locks the old way in. */
function PasswordStep({
  action,
  busy,
  error,
  onSubmit,
  onEdit,
  onClose,
}: {
  action: string
  busy: boolean
  error: unknown
  onSubmit: (password: string) => void
  onEdit: () => void
  onClose: () => void
}) {
  const [password, setPassword] = useState('')
  const [empty, setEmpty] = useState(false)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setEmpty(!password)
    if (password) onSubmit(password)
  }
  return (
    <form method="post" onSubmit={submit} noValidate className="flex flex-col gap-6">
      <PasswordField
        label="Kata sandi"
        name="password"
        autoComplete="current-password"
        value={password}
        error={empty ? 'Kata sandinya belum diisi' : refusalOf(error, 'password')}
        onChange={(event) => {
          setPassword(event.target.value)
          setEmpty(false)
          onEdit()
        }}
      />
      <Problem>{otherProblem(error, 'password')}</Problem>
      <DialogButtons>
        <DialogButton kind="quiet" onClick={onClose} busy={busy}>
          Batal
        </DialogButton>
        <DialogButton kind="main" type="submit" busy={busy}>
          {busy ? 'Lagi dicek…' : action}
        </DialogButton>
      </DialogButtons>
    </form>
  )
}

function AuthenticatorDialog({
  onClose,
  onDone,
}: {
  onClose: () => void
  onDone: (codes: number) => void
}) {
  const [code, setCode] = useState('')
  const [short, setShort] = useState(false)
  const start = useMutation({ networkMode: 'always', mutationFn: startAuthenticator })
  const confirm = useMutation({
    networkMode: 'always',
    mutationFn: confirmAuthenticator,
    onSuccess: ({ recoveryCodes }) => onDone(recoveryCodes.length),
  })

  if (confirm.data) return <CodesDialog codes={confirm.data.recoveryCodes} onClose={onClose} />
  if (!start.data) {
    return (
      <Dialog
        title="Pasang ulang autentikator"
        text="Kode dari aplikasi lama berhenti jalan begitu kode baru kamu cocok. Kode pemulihan ikut diganti."
        locked={start.isPending}
        onClose={onClose}
      >
        <PasswordStep
          action="Lanjut"
          busy={start.isPending}
          error={start.error}
          onSubmit={(password) => start.mutate({ password })}
          onEdit={start.reset}
          onClose={onClose}
        />
      </Dialog>
    )
  }

  const { totpUri } = start.data
  function submit(event: FormEvent) {
    event.preventDefault()
    if (confirm.isPending) return
    setShort(code.length < CODE_LENGTH)
    if (code.length === CODE_LENGTH) confirm.mutate({ totp: code })
  }
  return (
    <Dialog
      title="Scan kode ini"
      text="Pakai aplikasi autentikator kamu, atau ketik kuncinya di sana."
      locked={confirm.isPending}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <QrCode text={totpUri} />
          <div className="min-w-0">
            <p className="wrap-anywhere pb-3 font-semibold text-body tabular-nums leading-[22px]">
              {keyOf(totpUri)
                .match(/.{1,4}/g)
                ?.join(' ')}
            </p>
            <CopyButton text={keyOf(totpUri)} name="Salin kunci" />
          </div>
        </div>
        <CodeField
          value={code}
          error={short ? `Kodenya harus ${CODE_LENGTH} angka` : refusalOf(confirm.error, 'totp')}
          onChange={(value) => {
            setCode(value)
            setShort(false)
            confirm.reset()
          }}
        />
        <Problem>{otherProblem(confirm.error, 'totp')}</Problem>
        <DialogButtons>
          <DialogButton kind="quiet" onClick={onClose} busy={confirm.isPending}>
            Batal
          </DialogButton>
          <DialogButton kind="main" type="submit" busy={confirm.isPending}>
            {confirm.isPending ? 'Lagi dicek…' : 'Pakai yang baru'}
          </DialogButton>
        </DialogButtons>
      </form>
    </Dialog>
  )
}

/** Drawn here, so the key never leaves this page. Dark on white in both themes, for the camera. */
function QrCode({ text }: { text: string }) {
  const [svg, setSvg] = useState<string>()
  useEffect(() => {
    let shown = true
    import('uqr').then(({ encode }) => {
      if (!shown) return
      const { data } = encode(text, { border: 2 })
      const path = data.flatMap((row, y) =>
        row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')),
      )
      setSvg(`0 0 ${data.length} ${data.length}|${path.join('')}`)
    })
    return () => {
      shown = false
    }
  }, [text])
  const [viewBox, path] = svg?.split('|') ?? []
  return (
    <span className="size-40 shrink-0 overflow-hidden rounded-field bg-white max-md:size-36">
      {path && (
        <svg viewBox={viewBox} role="img" aria-label="Kode QR autentikator" className="size-full">
          <path d={path} fill="#0c0d0e" shapeRendering="crispEdges" />
        </svg>
      )}
    </span>
  )
}

function RecoveryDialog({
  onClose,
  onDone,
}: {
  onClose: () => void
  onDone: (codes: number) => void
}) {
  const create = useMutation({
    networkMode: 'always',
    mutationFn: createRecoveryCodes,
    onSuccess: ({ recoveryCodes }) => onDone(recoveryCodes.length),
  })
  if (create.data) return <CodesDialog codes={create.data.recoveryCodes} onClose={onClose} />
  return (
    <Dialog
      title="Buat kode pemulihan baru"
      text="Kode yang lama langsung nggak berlaku. Yang baru cuma muncul sekali."
      locked={create.isPending}
      onClose={onClose}
    >
      <PasswordStep
        action="Buat kode baru"
        busy={create.isPending}
        error={create.error}
        onSubmit={(password) => create.mutate({ password })}
        onEdit={create.reset}
        onClose={onClose}
      />
    </Dialog>
  )
}

/** Locked: once it is closed the codes are gone, so only the button that says so closes it. */
function CodesDialog({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  // Closing the tab by accident would lose them too.
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [])
  return (
    <Dialog
      title="Simpan kode pemulihan"
      text="Cuma muncul sekali ini. Satu kode buat sekali masuk kalau HP kamu hilang."
      locked
      onClose={onClose}
    >
      <ul className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-field bg-soft p-5 text-center font-semibold text-body tabular-nums">
        {codes.map((code) => (
          <li key={code} className="wrap-anywhere">
            {code}
          </li>
        ))}
      </ul>
      <CopyButton text={codes.join('\n')} name="Salin semua kode" />
      <DialogButtons>
        <DialogButton kind="main" onClick={onClose}>
          Sudah saya simpan
        </DialogButton>
      </DialogButtons>
    </Dialog>
  )
}

function CopyButton({ text, name }: { text: string; name: string }) {
  const [state, setState] = useState<'copied' | 'failed' | null>(null)
  const Icon = state === 'copied' ? Check : Copy
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
  }
  const outcome = state === 'copied' ? 'Tersalin' : state === 'failed' ? 'Gagal, salin manual' : ''
  return (
    <div className="self-center">
      <button
        type="button"
        onClick={copy}
        className="press flex h-11 items-center gap-2 rounded-full bg-soft px-[18px] font-semibold text-sm"
      >
        <Icon aria-hidden="true" className="size-4" />
        {outcome || name}
      </button>
      <span role="status" className="sr-only">
        {outcome}
      </span>
    </div>
  )
}

function DevicesDialog({
  onClose,
  onCount,
}: {
  onClose: () => void
  onCount: (devices: number) => void
}) {
  const cache = useQueryClient()
  const online = useOnline()
  const { data, dataUpdatedAt, error, isFetching, refetch } = useQuery(devicesQuery)
  const now = useServerNow(new Date(dataUpdatedAt).toISOString(), dataUpdatedAt, 30_000)
  /** The device that is about to be signed out, or all of them. */
  const [asked, setAsked] = useState<SignedInDevice | 'all' | null>(null)

  const end = useMutation({
    networkMode: 'always',
    mutationFn: (target: SignedInDevice | 'all') =>
      target === 'all' ? signOutEverywhere() : signOutDevice(target.id),
    onSuccess: (_answer, target) => {
      if (target === 'all') return window.location.assign('/masuk')
      const items = (data?.items ?? []).filter((device) => device.id !== target.id)
      cache.setQueryData(devicesQuery.queryKey, { items })
      onCount(items.length)
      setAsked(null)
    },
  })
  const back = () => {
    end.reset()
    setAsked(null)
  }

  if (asked) {
    const all = asked === 'all'
    const busy = end.isPending || end.isSuccess
    return (
      <Dialog
        title={all ? 'Keluarkan semua perangkat?' : `Keluarkan ${nameOf(asked)}?`}
        text={
          all
            ? 'Semua langsung keluar, termasuk perangkat ini. Kamu harus masuk lagi.'
            : 'Perangkat itu harus masuk lagi pakai kata sandi dan kode.'
        }
        locked={busy}
        onClose={back}
      >
        <Problem>{end.error && whyNotDone(end.error)}</Problem>
        <DialogButtons>
          <DialogButton kind="quiet" onClick={back} busy={busy}>
            Batal
          </DialogButton>
          <DialogButton kind="danger" onClick={() => end.mutate(asked)} busy={busy}>
            {busy ? 'Lagi dikeluarkan…' : all ? 'Keluarkan semua' : 'Keluarkan perangkat'}
          </DialogButton>
        </DialogButtons>
      </Dialog>
    )
  }

  return (
    <Dialog
      title="Perangkat yang masuk"
      text="Ada yang nggak kamu kenal? Keluarkan, lalu ganti kata sandi."
      onClose={onClose}
    >
      {data ? (
        <ul className="-my-2 max-h-[50dvh] overflow-y-auto">
          {data.items.map((device) => (
            <li
              key={device.id}
              className="flex h-17 items-center gap-3.5 border-line not-first:border-t"
            >
              <RowIcon Icon={isPhone(device.userAgent) ? Smartphone : Monitor} />
              <RowText
                title={nameOf(device)}
                note={
                  device.current
                    ? 'Perangkat ini'
                    : `Terakhir aktif ${lowerFirst(formatAgo(device.lastSeenAt, now))}`
                }
              />
              {!device.current && (
                <button
                  type="button"
                  onClick={() => setAsked(device)}
                  aria-label={`Keluarkan ${nameOf(device)}`}
                  className="press mr-1 h-11 shrink-0 rounded-full bg-soft px-4 font-semibold text-sm"
                >
                  Keluarkan
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : online && (isFetching || !error) ? (
        <div role="status" aria-label="Memuat">
          <BoneRows />
        </div>
      ) : (
        <Problem>{whyNothingCame(online, error)}</Problem>
      )}
      <DialogButtons>
        <DialogButton kind="quiet" onClick={onClose}>
          Tutup
        </DialogButton>
        {data ? (
          <DialogButton kind="danger" onClick={() => setAsked('all')}>
            Keluarkan semua
          </DialogButton>
        ) : (
          <DialogButton kind="main" onClick={() => refetch()} busy={online && isFetching}>
            Coba lagi
          </DialogButton>
        )}
      </DialogButtons>
    </Dialog>
  )
}

function nameOf(device: SignedInDevice): string {
  const name = nameDevice(device.userAgent)
  return name.length > 60 ? `${name.slice(0, 60)}…` : name
}
