import type { ReactNode } from 'react'

/** What is known about a person or a business, a line each. */
export function Facts({ facts }: { facts: [name: string, value: ReactNode][] }) {
  return (
    <dl className="pt-[31px]">
      {facts.map(([name, value]) => (
        <div
          key={name}
          className="flex min-h-[50px] items-center justify-between gap-6 border-line py-2 not-first:border-t"
        >
          <dt className="shrink-0 text-body text-ink-second">{name}</dt>
          <dd className="wrap-anywhere text-right font-semibold text-body">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
