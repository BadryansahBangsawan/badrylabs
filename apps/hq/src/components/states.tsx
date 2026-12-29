import type { AppSlug } from '@badrylabs/contract'
import { Link } from '@tanstack/react-router'
import { CloudOff, Folder, RefreshCw, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'
import { APPS } from '../lib/apps'
import { AppLogo } from './app-logo'

const pill =
  'press inline-flex h-[54px] items-center gap-2.5 rounded-full bg-ink px-[22px] font-semibold text-body text-page'

/** One tile, one sentence, one way on. Every state without content looks like this. */
function Message({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode
  title: string
  text: string
  children?: ReactNode
}) {
  return (
    <div className="mx-auto flex max-w-[350px] flex-col items-center px-5 pt-[204px] text-center">
      {icon}
      <h1 className="wrap-anywhere pt-4 font-semibold text-section-large">{title}</h1>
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

export function LoadFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <Message
        icon={
          <Tile>
            <CloudOff />
          </Tile>
        }
        title="Data nggak bisa dimuat"
        text={text}
      >
        <button type="button" onClick={onRetry} className={pill}>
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

export function NothingFound({ asked, action }: { asked: string; action: string }) {
  return (
    <Message
      icon={
        <Tile>
          <SearchX />
        </Tile>
      }
      title={`Nggak ada “${asked.length > 60 ? `${asked.slice(0, 60)}…` : asked}”`}
      text="Coba cek ejaannya."
    >
      <Link to="/" className={pill}>
        {action}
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
        {['a', 'b', 'c'].map((row) => (
          <div key={row} className="flex h-[84px] items-start gap-3.5">
            <Bone className="size-12 rounded-logo" />
            <span className="flex-1 pt-1.5">
              <Bone className="h-4 w-[120px] rounded-full" />
              <Bone className="mt-2 h-3 w-20 rounded-full" />
            </span>
            <Bone className="mt-3 h-6 w-10 rounded-[10px]" />
          </div>
        ))}
      </div>
    </div>
  )
}
