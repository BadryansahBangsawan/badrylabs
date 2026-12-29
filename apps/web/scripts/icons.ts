/**
 * Draws the icons of the site and of the dashboard into their `public` folders:
 * `bun scripts/icons.ts`. The B is the small cut of the final logo, `switchb-symbol-small.svg` and
 * `icon.svg` of the portfolio project, unchanged; only its colours differ between the two apps.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

const INK = '#0a0a0b'
const PAPER = '#f4f4f5'
const EMBER = '#ff5a1f'

const LETTER =
  'M50 38 H146 A42 42 0 0 1 146 122 H100 V138 H162 A38 38 0 0 1 162 214 H50 Z M146 59 A21 21 0 1 0 146 101 A21 21 0 1 0 146 59 Z M162 157 A19 19 0 1 0 162 195 A19 19 0 1 0 162 157 Z'
const letter = (attributes: string) => `<path ${attributes} fill-rule="evenodd" d="${LETTER}"/>`
const dots = (attributes: string) =>
  `<circle ${attributes} cx="146" cy="80" r="21"/><circle ${attributes} cx="162" cy="176" r="19"/>`

/** The B on a tile: `radius` of its corners and `scale` of the B, on a canvas of 256. */
const tile = (ground: string, mark: string, radius: number, scale: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>badry.labs</title><rect width="256" height="256" rx="${radius}" fill="${ground}"/><g transform="translate(128 128) scale(${scale}) translate(-127 -126)">${mark}</g></svg>\n`

/** On ember the B is ink and its holes stay open, so the two apps differ at any size. */
const apps = {
  web: {
    ground: INK,
    mark: letter(`fill="${PAPER}"`) + dots(`fill="${EMBER}"`),
    // Without a tile the B has the whole tab icon; its ink follows the light or dark tab.
    favicon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="24 24 208 208"><title>badry.labs</title><style>.ink{fill:#111113}.dot{fill:#f04a0e}@media (prefers-color-scheme:dark){.ink{fill:${PAPER}}.dot{fill:${EMBER}}}</style>${letter('class="ink"')}${dots('class="dot"')}</svg>\n`,
    manifest: { name: 'badry.labs', short_name: 'badry.labs', lang: 'id', color: INK },
  },
  hq: {
    ground: EMBER,
    mark: letter(`fill="${INK}"`),
    favicon: tile(EMBER, letter(`fill="${INK}"`), 56, 1.05),
    manifest: { name: 'badry.labs hq', short_name: 'hq', lang: 'id', color: '#ffffff' },
  },
}

const png = (svg: string, size: number) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()

/** An .ico file is a header of 22 bytes before one PNG. */
function ico(image: Buffer, size: number): Buffer {
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt8(size, 6)
  header.writeUInt8(size, 7)
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(image.length, 14)
  header.writeUInt32LE(header.length, 18)
  return Buffer.concat([header, image])
}

for (const [app, { ground, mark, favicon, manifest }] of Object.entries(apps)) {
  const folder = join(import.meta.dirname, '../..', app, 'public')
  const { color, ...names } = manifest
  const files: Record<string, string | Buffer> = {
    'favicon.svg': favicon,
    'favicon.ico': ico(png(tile(ground, mark, 56, 1.05), 32), 32),
    // iOS and Android cut these two to their own shape, so the ground runs to the edges.
    'apple-touch-icon.png': png(tile(ground, mark, 0, 0.8), 180),
    'icon-maskable-512.png': png(tile(ground, mark, 0, 0.68), 512),
    'icon-192.png': png(tile(ground, mark, 56, 0.8), 192),
    'icon-512.png': png(tile(ground, mark, 56, 0.8), 512),
    'site.webmanifest': `${JSON.stringify(
      {
        ...names,
        start_url: '/',
        display: 'browser',
        background_color: color,
        theme_color: color,
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      null,
      2,
    )}\n`,
  }
  await mkdir(folder, { recursive: true })
  await Promise.all(
    Object.entries(files).map(([name, body]) => writeFile(join(folder, name), body)),
  )
  console.log(`${Object.keys(files).length} files written to apps/${app}/public`)
}
