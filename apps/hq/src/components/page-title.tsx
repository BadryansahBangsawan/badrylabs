import type { ReactNode } from 'react'

export const pageHead = (title: string) => () => ({ meta: [{ title: `${title} · badry.labs hq` }] })

export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <div className="wide px-5 md:px-0">
      <h1 className="pt-8 font-semibold text-title tracking-[-0.03em]">{children}</h1>
    </div>
  )
}
