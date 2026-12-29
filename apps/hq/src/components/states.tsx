import type { AppSlug } from '@badrylabs/contract'
import { Link } from '@tanstack/react-router'
import {
  CircleCheck,
  CloudOff,
  Folder,
  History,
  Megaphone,
  RefreshCw,
  SearchX,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { APPS } from '../lib/apps'
import { AppLogo } from './app-logo'

export const statePill =
  'press inline-flex h-[54px] items-center gap-2.5 rounded-full bg-ink px-[22px] font-semibold text-body text-page'

/** One tile, one sentence, one way on. Every state without content looks like this. */
function Message({
  icon,
  title,
  text,
  above = 'pt-[204px]',
  heading: Heading = 'h1',
  children,
}: {
  icon: ReactNode
  title: string
  text: string
  /** The room above; less when something stands over it or under it. */
  above?: string
  /** `h2` under a number that is the heading already. */
  heading?: 'h1' | 'h2'
  children?: ReactNode
}) {
  return (
    <div className={`mx-auto flex max-w-[350px] flex-col items-center px-5 text-center ${above}`}>
      {icon}
      <Heading className="wrap-anywhere pt-4 font-semibold text-section-large">{title}</Heading>
      <p className="pt-1.5 pb-4 text-body text-ink-second">{text}</p>
      {children}
    </div>
  )
}

const Tile = ({ children }: { children: ReactNode }) => (
  <span
    aria-hidden="true"
    className="grid size-[72px] place-items-center rounded-field-large bg-soft [&>svg]:size-8"
  >
    {children}
  </span>
)

export function LoadFailed({
  title = 'Data nggak bisa dimuat',
  text,
  onRetry,
}: {
  title?: string
  text: string
  onRetry: () => void
}) {
  return (
    <div role="alert">
      <Message
        icon={
          <Tile>
            <CloudOff />
          </Tile>
        }
        title={title}
        text={text}
      >
        <button type="button" onClick={onRetry} className={statePill}>
          <RefreshCw aria-hidden="true" className="size-[18px]" />
          Coba lagi
        </button>
      </Message>
    </div>
  )
}

export function NotReleased({ app }: { app: AppSlug }) {
  return (
    <Message
      icon={
        app === 'catatberkas' ? (
          <Tile>
            <Folder />
          </Tile>
        ) : (
          <AppLogo app={app} className="size-[72px] rounded-field-large" />
        )
      }
      title={`${APPS[app].name} belum rilis`}
      text="Angkanya muncul di sini begitu servernya jalan."
    />
  )
}

export const nothingCalled = (asked: string) =>
  `Nggak ada “${asked.length > 60 ? `${asked.slice(0, 60)}…` : asked}”`

export function NothingFound({ asked, action }: { asked: string; action: string }) {
  return (
    <Message
      icon={
        <Tile>
          <SearchX />
        </Tile>
      }
      title={nothingCalled(asked)}
      text="Coba cek ejaannya."
    >
      <Link to="/" className={statePill}>
        {action}
      </Link>
    </Message>
  )
}

/** Nothing open is good news, not an empty screen. */
export function AllCalm({ app, more }: { app?: AppSlug; more: boolean }) {
  return (
    <Message
      above={more ? 'pt-16' : undefined}
      icon={
        <Tile>
          <CircleCheck className="text-ok" />
        </Tile>
      }
      title={app ? `${APPS[app].name} aman` : 'Semua aman'}
      text="Nggak ada yang perlu dilihat."
    />
  )
}

export function NoHistory() {
  return (
    <Message
      icon={
        <Tile>
          <History />
        </Tile>
      }
      title="Belum ada perubahan"
      text="Yang kamu ubah dan yang terjadi sendiri muncul di sini."
    />
  )
}

/** An app without a sign-in has nobody to list. */
export function NoAccounts({ app }: { app: AppSlug }) {
  return (
    <Message
      icon={
        app === 'catatberkas' ? (
          <Tile>
            <Folder />
          </Tile>
        ) : (
          <AppLogo app={app} className="size-[72px] rounded-field-large" />
        )
      }
      title={`${APPS[app].name} nggak punya akun`}
      text="Jadi nggak ada pengguna yang bisa ditampilkan."
    />
  )
}

/** The app cannot show an announcement to anybody yet. */
export function NoInbox({ app }: { app: AppSlug }) {
  return (
    <Message
      icon={
        <Tile>
          <Megaphone />
        </Tile>
      }
      title={`${APPS[app].name} belum bisa menerima pengumuman`}
      text="Belum ada kotak masuk di app-nya."
    />
  )
}

export function NobodyYet({ title, text }: { title: string; text: string }) {
  return (
    <Message
      above="pt-12 md:pt-16"
      heading="h2"
      icon={
        <Tile>
          <Users />
        </Tile>
      }
      title={title}
      text={text}
    />
  )
}

/** The search, the filter or the page has no rows. `children` is the way back. */
export function NoRows({
  title,
  text,
  children,
}: {
  title: string
  text: string
  children: ReactNode
}) {
  return (
    <Message
      above="pt-12 md:pt-16"
      heading="h2"
      icon={
        <Tile>
          <SearchX />
        </Tile>
      }
      title={title}
      text={text}
    >
      {children}
    </Message>
  )
}

/** The filters leave nothing over. */
export function NothingLeft({ title }: { title: string }) {
  return (
    <Message
      above="pt-24"
      icon={
        <Tile>
          <SearchX />
        </Tile>
      }
      title={title}
      text="Coba lihat yang lain juga."
    >
      <Link to="/riwayat" className={statePill}>
        Lihat semua
      </Link>
    </Message>
  )
}

const Bone = ({ className }: { className: string }) => (
  <span className={`block bg-soft ${className}`} />
)

/** The shape of what is coming, at the same places. */
export function Loading() {
  return (
    <div role="status" aria-label="Memuat">
      <div className="wide px-5 pt-6 md:px-0 md:pt-8">
        <Bone className="h-[84px] w-[150px] rounded-panel md:h-[104px] md:w-[190px]" />
        <Bone className="mt-3 h-[18px] w-[180px] rounded-full" />
      </div>
      <span className="mt-[66px] block h-[142px] bg-chart-area md:mt-[70px] md:h-[212px]" />
      <div className="wide px-5 pt-[46px] md:px-0">
        <BoneRows />
      </div>
    </div>
  )
}

export const BoneRows = () =>
  ['a', 'b', 'c'].map((row) => (
    <div key={row} className="flex h-[84px] items-start gap-3.5">
      <Bone className="size-12 rounded-logo" />
      <span className="flex-1 pt-1.5">
        <Bone className="h-4 w-[120px] rounded-full" />
        <Bone className="mt-2 h-3 w-20 rounded-full" />
      </span>
      <Bone className="mt-3 h-6 w-10 rounded-[10px]" />
    </div>
  ))

export function LoadingList() {
  return (
    <div role="status" aria-label="Memuat">
      <div className="wide px-5 pt-4 md:px-0 md:pt-8">
        <Bone className="h-[75px] w-[120px] rounded-panel md:h-[90px] md:w-[150px]" />
        <div className="pt-12">
          <BoneRows />
        </div>
      </div>
    </div>
  )
}

/** Two columns on a laptop, like the settings themselves. */
export function LoadingSettings() {
  return (
    <div role="status" aria-label="Memuat" className="grid gap-x-16 gap-y-6 md:grid-cols-2">
      {['a', 'b'].map((column) => (
        <div key={column}>
          <Bone className="mt-3 mb-5 h-4 w-24 rounded-full" />
          <BoneRows />
        </div>
      ))}
    </div>
  )
}
