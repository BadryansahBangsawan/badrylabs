import { getRouteApi, useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useRef } from 'react'
import { readTheme, storeTheme, THEMES, type Theme } from '../lib/theme'
import { Marker, useMarkerMemory } from './marker'

const LABELS: Record<Theme, string> = { auto: 'Otomatis', light: 'Terang', dark: 'Gelap' }
const root = getRouteApi('__root__')

export function ThemePicker() {
  const { theme: chosen } = root.useLoaderData()
  const router = useRouter()
  const last = useMarkerMemory()
  const field = useRef<HTMLFieldSetElement>(null)

  const choose = useCallback(
    (theme: Theme) => {
      storeTheme(theme)
      router.invalidate({ filter: (match) => match.routeId === '__root__' })
    },
    [router],
  )

  // A tap on a slow phone can come before React listens: the browser has it, so take it over.
  useEffect(() => {
    const early = field.current?.querySelector<HTMLInputElement>('input:checked')?.value
    const theme = THEMES.find((candidate) => candidate === early)
    if (theme && theme !== readTheme()) choose(theme)
  }, [choose])

  return (
    <fieldset ref={field} className="max-w-[488px]">
      <legend className="flex h-11 items-center font-semibold text-section tracking-[-0.3px]">
        Tampilan
      </legend>
      <div className="relative isolate flex h-12 rounded-full bg-soft p-0.5">
        {THEMES.map((theme) => (
          <label
            key={theme}
            className={`relative flex flex-1 cursor-pointer items-center justify-center rounded-full text-sm has-focus-visible:outline-2 has-focus-visible:outline-ink ${theme === chosen ? 'font-semibold' : ''}`}
          >
            {theme === chosen && <Marker last={last} className="rounded-full bg-selected" />}
            <input
              type="radio"
              name="theme"
              autoComplete="off"
              value={theme}
              checked={theme === chosen}
              onChange={() => choose(theme)}
              className="sr-only"
            />
            {LABELS[theme]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
