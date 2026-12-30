import { Link, useCanGoBack, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import { readSearch } from '../lib/search'

export const pageHead = (title: string) => () => ({ meta: [{ title: `${title} · badry.labs hq` }] })

export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <div className="wide px-5 md:px-0">
      <h1 className="pt-8 font-semibold text-title tracking-[-0.03em]">{children}</h1>
    </div>
  )
}

/** The bar of a screen that is not in the dock, on a phone only: back, its name, one way on. */
export function PhoneBar({ title, children }: { title: string; children?: ReactNode }) {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const back = (event: MouseEvent) => {
    if (!canGoBack) return
    event.preventDefault()
    router.history.back()
  }
  return (
    <header className="grid h-[calc(3rem+max(1rem,env(safe-area-inset-top)))] grid-cols-[44px_1fr_44px] content-end items-center px-4 pb-0.5 md:hidden">
      <Link
        to="/"
        search={readSearch}
        onClick={back}
        aria-label="Kembali"
        title="Kembali"
        className="press grid size-11 place-items-center rounded-full bg-soft"
      >
        <ArrowLeft aria-hidden="true" className="size-[19px]" />
      </Link>
      <p aria-hidden="true" className="text-center font-semibold text-base">
        {title}
      </p>
      {children}
    </header>
  )
}
