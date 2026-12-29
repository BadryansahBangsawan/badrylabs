import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SEARCH_MAX } from '../lib/control-search'

const WAIT_MS = 300

/** Tells `onSearch` once the typing pauses, and follows the address when that changes by itself. */
export function SearchField({
  label,
  value,
  onSearch,
}: {
  label: string
  value: string
  onSearch: (text: string) => void
}) {
  const field = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState(value)
  /** What the address has, or will have in a moment. */
  const known = useRef(value)
  const search = useRef(onSearch)
  useEffect(() => {
    search.current = onSearch
  })

  useEffect(() => {
    if (value === known.current) return
    known.current = value
    setTyped(value)
  }, [value])

  useEffect(() => {
    const text = typed.trim()
    if (text === known.current) return
    const timer = setTimeout(() => {
      known.current = text
      search.current(text)
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [typed])

  function now(text: string) {
    setTyped(text)
    if (text.trim() === known.current) return
    known.current = text.trim()
    search.current(text.trim())
  }

  return (
    <search className="relative block w-full md:w-[300px]">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-[15px] left-[18px] size-[18px] text-ink-second"
      />
      <input
        ref={field}
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={SEARCH_MAX}
        aria-label={label}
        placeholder={label}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') now(typed)
          if (event.key === 'Escape' && typed) now('')
        }}
        className="h-12 w-full rounded-full border-2 border-transparent bg-soft pr-12 pl-[43px] text-body outline-none placeholder:text-ink-second placeholder:opacity-100 focus:border-ink pointer-coarse:text-base"
      />
      {typed && (
        <button
          type="button"
          aria-label="Hapus pencarian"
          title="Hapus pencarian"
          onClick={() => {
            now('')
            field.current?.focus()
          }}
          className="absolute top-0.5 right-0.5 grid size-11 place-items-center rounded-full text-ink-second"
        >
          <X aria-hidden="true" className="size-[18px]" />
        </button>
      )}
    </search>
  )
}
