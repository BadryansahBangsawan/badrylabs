import { getRouteApi, useRouter } from '@tanstack/react-router'
import { storeTheme, THEMES, type Theme } from '../lib/theme'
import { Marker, useMarkerMemory } from './marker'

const LABELS: Record<Theme, string> = { auto: 'Otomatis', light: 'Terang', dark: 'Gelap' }
const root = getRouteApi('__root__')

export function ThemePicker() {
  const { theme: chosen } = root.useLoaderData()
  const router = useRouter()
  const last = useMarkerMemory()
  return (
    <fieldset className="max-w-[488px]">
      <legend className="pb-3 font-semibold text-section">Tampilan</legend>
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
              value={theme}
              checked={theme === chosen}
              onChange={() => {
                storeTheme(theme)
                router.invalidate({ filter: (match) => match.routeId === '__root__' })
              }}
              className="sr-only"
            />
            {LABELS[theme]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
