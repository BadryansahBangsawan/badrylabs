/**
 * Draws the Open Graph picture of every page in both languages into public/og. Run it after a
 * title changes: `bun scripts/og.ts`. The layout is plain; the colours and fonts are the tokens of
 * packages/ui, the B is the one of design/situs.fig.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
// @ts-expect-error wawoff2 ships no types
import { decompress } from 'wawoff2'
import { PAGES } from '../src/seo/pages'

const INK = '#0a0a0b'
const PAPER = '#f4f4f5'
const EMBER = '#ff5a1f'

const B = `<path fill="${PAPER}" d="M10.55 8.02L31.22 8.02C36.11 8.02 40.08 11.98 40.08 16.88C40.08 21.77 36.11 25.73 31.22 25.73L22.36 25.73L22.36 27.42L34.59 27.42C39.49 27.42 43.45 31.39 43.45 36.28C43.45 41.17 39.49 45.14 34.59 45.14L10.55 45.14ZM31.22 11.81C28.42 11.81 26.16 14.08 26.16 16.88C26.16 19.67 28.42 21.94 31.22 21.94C34.01 21.94 36.28 19.67 36.28 16.88C36.28 14.08 34.01 11.81 31.22 11.81ZM34.59 31.22C31.8 31.22 29.53 33.49 29.53 36.28C29.53 39.08 31.8 41.34 34.59 41.34C37.39 41.34 39.66 39.08 39.66 36.28C39.66 33.49 37.39 31.22 34.59 31.22Z"/><circle fill="${EMBER}" cx="31.22" cy="16.88" r="5.07"/><circle fill="${EMBER}" cx="34.59" cy="36.28" r="5.07"/>`

const fonts = await mkdtemp(join(tmpdir(), 'og-fonts-'))
const fontFiles: string[] = []
// One after the other: wawoff2 answers from one buffer that the next call overwrites.
for (const name of ['gabarito-latin-800-normal', 'geist-latin-500-normal']) {
  const woff2 = await readFile(
    join(import.meta.dirname, `../../../packages/ui/fonts/${name}.woff2`),
  )
  const file = join(fonts, `${name}.ttf`)
  await writeFile(file, Buffer.from(await decompress(woff2)))
  fontFiles.push(file)
}
const font = { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Geist' }

const escapeXml = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)
const line = (text: string, family: string, weight: number, size: number, rest = '') =>
  `<text font-family="${family}" font-weight="${weight}" font-size="${size}" ${rest}>${escapeXml(text)}</text>`

/** Words onto as many lines as `width` needs, measured with the real font. */
function wrap(text: string, family: string, weight: number, size: number, width: number) {
  const fits = (candidate: string) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="400">${line(candidate, family, weight, size, 'y="200"')}</svg>`
    return (new Resvg(svg, { font }).getBBox()?.width ?? 0) <= width
  }
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`
    if (lines.length > 0 && fits(longer)) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

for (const page of PAGES) {
  for (const locale of ['id', 'en'] as const) {
    const { title, description } = page.text[locale]
    const colon = title.indexOf(': ')
    const [label, heading] =
      colon > 0 ? [title.slice(0, colon), title.slice(colon + 2)] : ['badry.labs', title]
    const head = wrap(heading, 'Gabarito', 800, 92, 1040)
    const body = wrap(description, 'Geist', 500, 32, 900)
    const top = 630 - 80 - body.length * 44 - 40 - head.length * 90
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="${INK}"/>
<g transform="translate(80 72) scale(2) translate(-10.55 -8.02)">${B}</g>
${line(label, 'Geist', 500, 36, `x="168" y="122" fill="${PAPER}"`)}
${head.map((text, i) => line(text, 'Gabarito', 800, 92, `x="80" y="${top + 68 + i * 90}" fill="${PAPER}" letter-spacing="-2.5"`)).join('')}
${body.map((text, i) => line(text, 'Geist', 500, 32, `x="80" y="${630 - 80 - (body.length - 1 - i) * 44}" fill="${PAPER}" fill-opacity="0.65"`)).join('')}
</svg>`
    const name = `${page.path.slice(1) || 'home'}-${locale}.png`
    await writeFile(
      join(import.meta.dirname, '../public/og', name),
      new Resvg(svg, { font }).render().asPng(),
    )
  }
}
await rm(fonts, { recursive: true })
console.log(`${PAGES.length * 2} pictures written to public/og`)
