import { CircleAlert } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

/** One input of a form. `name` is its full name for screen readers when the label is shared. */
export function Field({
  id,
  name,
  error,
  end,
  ...input
}: Omit<ComponentProps<'input'>, 'name'> & {
  id: string
  name?: string
  error?: string | undefined
  end?: ReactNode
}) {
  return (
    <div>
      <div className="flex h-14 items-center gap-3 rounded-field bg-soft px-[18px] outline-offset-[-2px] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-ink has-[input[aria-invalid]]:outline-2 has-[input[aria-invalid]]:outline-danger">
        <input
          {...input}
          id={id}
          aria-label={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-second placeholder:opacity-100 md:text-body"
        />
        {end}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          className="flex items-center gap-1.5 pt-1.5 font-semibold text-danger text-second"
        >
          <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  )
}
