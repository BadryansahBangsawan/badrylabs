import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AtSign,
  CircleCheck,
  Clock,
  HardDrive,
  LogOut,
  type LucideIcon,
  MessageCircle,
  Moon,
  Phone,
  ServerCrash,
  Star,
  ZapOff,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { saveSettings, settingsQuery, signOut } from '../data/care'
import type { AppCheck, SettingsAnswer } from '../data/care-contract'
import { APPS } from '../lib/apps'
import { useServerNow } from '../lib/clock'
import { useOnline, whyNotDone, whyNothingCame } from '../lib/connection'
import { formatAgo, lowerFirst } from '../lib/format'
import {
  applyPatch,
  checkInstagram,
  checkWhatsapp,
  cleanInstagram,
  cleanWhatsapp,
  inputOf,
  type SettingsPatch,
  undoPatch,
} from '../lib/settings'
import { AppLogo } from './app-logo'
import { Dialog, DialogButton, DialogButtons } from './dialog'
import { Problem, TextField } from './fields'
import { Staleness } from './headline'
import { RowChevron, RowIcon, RowText, SETTINGS_ROW, SettingsSection } from './row'
import { Security } from './security'
import { LoadFailed, LoadingSettings } from './states'
import { ThemePicker } from './theme-picker'

/**
 * Shows a choice at once and sends it after the ones before it. When that fails it goes back, and
 * the place that made it says so.
 */
function useSave() {
  const cache = useQueryClient()
  return useMutation({
    mutationKey: ['settings'],
    // One at a time: each save sends all settings, so two at once could undo each other.
    scope: { id: 'settings' },
    // Without this a save made offline would wait silently.
    networkMode: 'always',
    mutationFn: (_patch: SettingsPatch) => {
      const now = cache.getQueryData(settingsQuery.queryKey)
      if (!now) throw new Error('No settings to save')
      return saveSettings(inputOf(now))
    },
    onMutate: async (patch) => {
      await cache.cancelQueries({ queryKey: settingsQuery.queryKey })
      const before = cache.getQueryData(settingsQuery.queryKey)
      if (before) cache.setQueryData(settingsQuery.queryKey, applyPatch(before, patch))
      return { before }
    },
    onError: (_error, patch, context) => {
      const before = context?.before
      if (!before) return
      cache.setQueryData(settingsQuery.queryKey, (now) => now && undoPatch(now, patch, before))
    },
  })
}

export function SettingsScreen() {
  const online = useOnline()
  const { data, dataUpdatedAt, error, isFetching, refetch } = useQuery(settingsQuery)

  if (!data) {
    if (online && (isFetching || !error)) {
      return (
        <div className="wide px-5 pt-5 md:px-0 md:pt-6">
          <LoadingSettings />
        </div>
      )
    }
    return (
      <>
        <LoadFailed text={whyNothingCame(online, error)} onRetry={() => refetch()} />
        {/* These two need no answer of the server to be shown. */}
        <div className="wide flex max-w-122 flex-col gap-6 px-5 pt-14 md:px-0">
          <ThemePicker />
          <Leave />
        </div>
      </>
    )
  }

  const stale = online ? (error ? 'failed' : null) : 'offline'
  const at = new Date(dataUpdatedAt).toISOString()
  return (
    <>
      {stale && (
        <div className="wide px-5 pt-5 text-body md:px-0 md:pt-2">
          <Staleness reason={stale} at={at} />
        </div>
      )}
      <div
        className={`wide grid items-start gap-x-16 gap-y-6 px-5 md:grid-cols-2 md:px-0 ${stale ? 'pt-2' : 'pt-5 md:pt-[22px]'}`}
      >
        <div className="flex min-w-0 flex-col gap-6 md:gap-7">
          <Telegram settings={data} />
          {data.apps && <Apps apps={data.apps} at={at} receivedAt={dataUpdatedAt} />}
        </div>
        <div className="flex min-w-0 flex-col gap-6 md:gap-7">
          <Security status={data.security} />
          <ContactLinks settings={data} />
          <ThemePicker />
          <Leave />
        </div>
      </div>
    </>
  )
}

const SWITCHES: [
  key: 'serverDown' | 'errorsUp' | 'quota' | 'lowReview' | 'newStory',
  title: string,
  Icon: LucideIcon,
  note?: string,
][] = [
  ['serverDown', 'Server mati', ZapOff, 'Cek tiap 5 menit'],
  ['errorsUp', 'Error naik', ServerCrash],
  ['quota', 'Kuota di atas 80%', HardDrive],
  ['lowReview', 'Ulasan bintang 1–3', Star],
  ['newStory', 'Cerita baru', MessageCircle],
]

function Telegram({ settings }: { settings: SettingsAnswer }) {
  return (
    <SettingsSection
      title="Telegram"
      side={settings.telegramConnected ? 'Tersambung' : 'Belum tersambung'}
    >
      <ul>
        {SWITCHES.map(([key, title, Icon, note]) => (
          <SwitchRow
            key={key}
            title={title}
            note={note}
            Icon={Icon}
            on={settings.notifications[key]}
            patch={(on) => ({ notifications: { [key]: on } })}
          />
        ))}
        <QuietHours hours={settings.notifications.quietHours} />
      </ul>
    </SettingsSection>
  )
}

function SwitchRow({
  title,
  note,
  Icon,
  on,
  patch,
  children,
}: {
  title: string
  note?: string
  Icon: LucideIcon
  on: boolean
  patch: (on: boolean) => SettingsPatch
  children?: ReactNode
}) {
  const save = useSave()
  const id = useId()
  return (
    <li className="border-line not-first:border-t">
      <div className={SETTINGS_ROW}>
        <RowIcon Icon={Icon} />
        <span className="min-w-0 flex-1">
          <RowText title={title} note={save.isError ? undefined : note} />
          <span
            role="alert"
            id={id}
            className="block font-semibold text-[13px] text-danger leading-[17px]"
          >
            {save.isError && `Nggak kesimpan. ${whyNotDone(save.error)}`}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={title}
          aria-describedby={id}
          onClick={() => save.mutate(patch(!on))}
          className={`relative h-8 w-13 shrink-0 rounded-full transition-colors duration-150 before:absolute before:-inset-x-1 before:-inset-y-1.5 motion-reduce:transition-none ${on ? 'bg-ink' : 'bg-neutral'}`}
        >
          <span
            className={`absolute top-[3px] left-[3px] size-[26px] rounded-full transition-transform duration-150 motion-reduce:transition-none ${on ? 'translate-x-5 bg-page' : 'bg-white'}`}
          />
        </button>
      </div>
      {children}
    </li>
  )
}

type Hours = NonNullable<SettingsAnswer['notifications']['quietHours']>
const USUAL: Hours = { from: '22:00', to: '06:00' }

const spoken = (clock: string) => clock.replace(':', '.')

function QuietHours({ hours }: { hours: Hours | null }) {
  return (
    <SwitchRow
      title="Jam tenang"
      note={hours ? `${spoken(hours.from)} sampai ${spoken(hours.to)} WIB` : undefined}
      Icon={Moon}
      on={hours !== null}
      patch={(on) => ({ notifications: { quietHours: on ? USUAL : null } })}
    >
      {hours && <Times key={`${hours.from} ${hours.to}`} hours={hours} />}
    </SwitchRow>
  )
}

/** Saves when a field is left, not on every key: half a time is no time. */
function Times({ hours }: { hours: Hours }) {
  const save = useSave()
  const [typed, setTyped] = useState(hours)
  const same = typed.from === typed.to
  const problem =
    !typed.from || !typed.to
      ? 'Jamnya belum lengkap'
      : same
        ? 'Jam mulai dan selesainya sama'
        : null

  function leave() {
    if (problem || (typed.from === hours.from && typed.to === hours.to)) return
    save.mutate({ notifications: { quietHours: typed } })
  }

  const field = (key: keyof Hours, label: string) => (
    <TextField
      label={label}
      type="time"
      value={typed[key]}
      onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
      onBlur={leave}
    />
  )
  return (
    <div className="pt-2 pb-4">
      <div className="flex gap-2.5">
        {field('from', 'Mulai')}
        {field('to', 'Selesai')}
      </div>
      <Problem>{problem ?? (save.isError && `Nggak kesimpan. ${whyNotDone(save.error)}`)}</Problem>
    </div>
  )
}

const CHECKS = {
  up: { Icon: CircleCheck, color: 'text-ok', name: 'Jalan' },
  down: { Icon: ZapOff, color: 'text-danger', name: 'Mati' },
  unknown: { Icon: Clock, color: 'text-ink-second', name: 'Belum dicek' },
  unreleased: { Icon: Clock, color: 'text-ink-second', name: 'Belum rilis' },
}

function Apps({ apps, at, receivedAt }: { apps: AppCheck[]; at: string; receivedAt: number }) {
  const now = useServerNow(at, receivedAt, 30_000)
  return (
    <SettingsSection title="Aplikasi">
      <ul>
        {apps.map(({ slug, status, checkedAt }) => {
          const { Icon, color, name } = CHECKS[status]
          return (
            <li key={slug} className={`${SETTINGS_ROW} border-line not-first:border-t`}>
              <AppLogo app={slug} className="size-11 rounded-xl" />
              <RowText title={APPS[slug].name} note={checkNote(slug, status, checkedAt, now)} />
              <Icon aria-label={name} role="img" className={`size-5 shrink-0 ${color}`} />
            </li>
          )
        })}
      </ul>
    </SettingsSection>
  )
}

function checkNote(
  slug: AppCheck['slug'],
  status: AppCheck['status'],
  checkedAt: string | null,
  now: number,
): string {
  if (status === 'unreleased') return 'Belum rilis'
  if (!checkedAt) return 'Belum dicek'
  const checked = `dicek ${lowerFirst(formatAgo(checkedAt, now))}`
  if (status === 'down') return `Mati, ${checked}`
  // Pairdraw has no server: what is looked at is its releases.
  if (slug === 'pairdraw') return `Rilis GitHub, ${checked}`
  return checked.charAt(0).toUpperCase() + checked.slice(1)
}

const CONTACTS = {
  instagram: {
    title: 'Instagram',
    Icon: AtSign,
    show: (value: string) => `@${value}`,
    clean: cleanInstagram,
    check: checkInstagram,
    label: 'Nama akun',
    input: { autoComplete: 'off', autoCapitalize: 'none', spellCheck: false },
  },
  whatsapp: {
    title: 'WhatsApp',
    Icon: Phone,
    show: (value: string) => `+${value}`,
    clean: cleanWhatsapp,
    check: checkWhatsapp,
    label: 'Nomor dengan kode negara',
    input: { type: 'tel', autoComplete: 'tel' },
  },
} as const

type Contact = keyof typeof CONTACTS

function ContactLinks({ settings }: { settings: SettingsAnswer }) {
  const [editing, setEditing] = useState<Contact | null>(null)
  return (
    <SettingsSection title="Kontak di situs">
      <ul>
        {(['instagram', 'whatsapp'] as const).map((key) => (
          <li key={key} className="border-line not-first:border-t">
            <button
              type="button"
              onClick={() => setEditing(key)}
              className={`${SETTINGS_ROW} rounded-logo outline-offset-[-2px]`}
            >
              <RowIcon Icon={CONTACTS[key].Icon} />
              <RowText
                title={CONTACTS[key].title}
                note={CONTACTS[key].show(settings.contacts[key])}
              />
              <RowChevron />
            </button>
          </li>
        ))}
      </ul>
      {editing && (
        <ContactDialog
          contact={editing}
          value={settings.contacts[editing]}
          onClose={() => setEditing(null)}
        />
      )}
    </SettingsSection>
  )
}

function ContactDialog({
  contact,
  value,
  onClose,
}: {
  contact: Contact
  value: string
  onClose: () => void
}) {
  const { title, label, show, clean, check, input } = CONTACTS[contact]
  const save = useSave()
  const [typed, setTyped] = useState(show(value))
  const [problem, setProblem] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    const next = clean(typed)
    const wrong = check(next)
    setProblem(wrong)
    if (wrong) return
    if (next === value) return onClose()
    save.mutate({ contacts: { [contact]: next } }, { onSuccess: onClose })
  }

  return (
    <Dialog
      title={title}
      text="Tombol kontak di situs mengarah ke sini."
      locked={save.isPending}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <TextField
          {...input}
          label={label}
          value={typed}
          error={problem ?? (save.isError ? whyNotDone(save.error) : null)}
          onChange={(event) => {
            setTyped(event.target.value)
            setProblem(null)
            save.reset()
          }}
        />
        <DialogButtons>
          <DialogButton kind="quiet" onClick={onClose} busy={save.isPending}>
            Batal
          </DialogButton>
          <DialogButton kind="main" type="submit" busy={save.isPending}>
            {save.isPending ? 'Lagi disimpan…' : 'Simpan kontak'}
          </DialogButton>
        </DialogButtons>
      </form>
    </Dialog>
  )
}

function Leave() {
  // Leaving in the middle of a save would lose it.
  const saving = useIsMutating({ mutationKey: ['settings'] }) > 0
  const leave = useMutation({
    networkMode: 'always',
    mutationFn: signOut,
    // A whole new page, so nothing of the owner stays in memory.
    onSuccess: () => window.location.assign('/masuk'),
  })
  const busy = saving || leave.isPending || leave.isSuccess
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-ink-second text-sm">Versi {__APP_VERSION__}</p>
        <button
          type="button"
          aria-disabled={busy}
          onClick={() => {
            if (!busy) leave.mutate()
          }}
          className="press flex h-11 items-center gap-2 rounded-full bg-soft px-[18px] font-semibold text-danger text-sm"
        >
          <LogOut aria-hidden="true" className="size-4" />
          {leave.isPending || leave.isSuccess ? 'Lagi keluar…' : 'Keluar'}
        </button>
      </div>
      <Problem>{leave.isError && whyNotDone(leave.error)}</Problem>
    </div>
  )
}
