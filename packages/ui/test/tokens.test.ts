import { readFileSync } from 'node:fs'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const tokens = read('../tokens.css').replaceAll('"', "'")

/** The custom properties of the first block that opens with `selector`. */
function block(selector: string): Record<string, string> {
  const start = tokens.indexOf(`${selector} {`)
  const body = tokens.slice(start, tokens.indexOf('}', start))
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]?.trim()]),
  )
}

/** Token names for each row of the table in `docs/design-system.md`. */
const names: Record<string, string[]> = {
  page: ['page'],
  ink: ['ink'],
  'ink second': ['ink-second'],
  'soft (buttons, fields)': ['soft'],
  selected: ['selected'],
  line: ['line'],
  'chart area': ['chart-area'],
  popover: ['popover'],
  ok: ['ok'],
  'danger text / fill': ['danger', 'danger-fill'],
  'danger soft': ['danger-soft'],
  'CatatKerja / CatatSaldo': ['catatkerja', 'catatsaldo'],
  'dock / its marker': ['dock', 'dock-marker'],
  'today (the ball)': ['today'],
  'new story': ['fresh'],
  'review pin': ['review'],
  neutral: ['neutral'],
}

const rows = read('../../../docs/design-system.md')
  .split('\n')
  .map((line) => line.split('|').map((cell) => cell.trim()))
  .filter((cells) => cells[1] !== undefined && cells[1] in names)

const hex = (cell: string) => [...cell.matchAll(/#[0-9A-F]{6}/g)].map((m) => m[0].toLowerCase())

describe('dashboard colours', () => {
  const light = block(':root')
  const dark = block(":root[data-theme='dark']")

  it('covers every row of the design system', () => {
    expect(rows.map((cells) => cells[1])).toEqual(Object.keys(names))
  })

  it.each(rows)('| %s %s', (_, name, lightCell, darkCell) => {
    const keys = names[name as string] as string[]
    expect(keys.map((key) => light[key])).toEqual(hex(lightCell as string))
    expect(keys.map((key) => dark[key])).toEqual(hex(darkCell as string))
  })

  it('is as dark when the system asks for it as when the owner picks it', () => {
    expect(block(":root:not([data-theme='light'])")).toEqual(dark)
  })
})

describe('Tailwind', () => {
  it('makes utilities from the tokens', async () => {
    const compiler = await compile(`${tokens}\n@tailwind utilities;`)
    const css = compiler.build([
      'bg-page',
      'text-ink-second',
      'bg-catatsaldo',
      'bg-ember',
      'font-heading',
      'text-hero',
      'rounded-panel',
      'h-button',
    ])
    expect(css).toContain('background-color: var(--page)')
    expect(css).toContain('color: var(--ink-second)')
    expect(css).toContain('background-color: var(--catatsaldo)')
    for (const name of ['bg-ember', 'font-heading', 'text-hero', 'rounded-panel', 'h-button']) {
      expect(css).toContain(`.${name}`)
    }
  })
})

describe('fonts', () => {
  const faces = read('../fonts.css').replaceAll('"', "'")
  const files = [...faces.matchAll(/url\('(\.\/fonts\/[^']+)'\)/g)].map((m) => m[1] as string)

  it('are Gabarito 800 and Geist 500 and 600, within 60 KB together', () => {
    expect(files).toEqual([
      './fonts/gabarito-latin-800-normal.woff2',
      './fonts/geist-latin-500-normal.woff2',
      './fonts/geist-latin-600-normal.woff2',
    ])
    const bytes = files.map((file) => readFileSync(new URL(`../${file}`, import.meta.url)))
    for (const font of bytes) expect(font.subarray(0, 4).toString()).toBe('wOF2')
    expect(bytes.reduce((sum, font) => sum + font.length, 0)).toBeLessThanOrEqual(60 * 1024)
  })
})

describe('brand and site', () => {
  const doc = read('../../../docs/design-system.md')

  it('holds every colour the design system names', () => {
    const named = new Set([...doc.matchAll(/#[0-9A-F]{6}/g)].map((m) => m[0].toLowerCase()))
    expect([...named].filter((colour) => !tokens.includes(colour))).toEqual([])
  })

  it('holds no colour of its own', () => {
    const used = new Set([...tokens.matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]))
    expect([...used].filter((colour) => !doc.toLowerCase().includes(colour))).toEqual([])
  })
})
