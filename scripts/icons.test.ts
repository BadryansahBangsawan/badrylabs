import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const apps = join(import.meta.dirname, '../apps')
const read = (app: string, file: string) => readFileSync(join(apps, app, 'public', file))
const pngSize = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

describe.each(['web', 'hq'])('icons of %s', (app) => {
  it('names only pictures that exist in the size it says', () => {
    const { icons } = JSON.parse(read(app, 'site.webmanifest').toString()) as {
      icons: { src: string; sizes: string; purpose?: string }[]
    }
    expect(icons.map((icon) => icon.purpose ?? 'any')).toEqual(['any', 'any', 'maskable'])
    for (const { src, sizes } of icons) {
      expect(pngSize(read(app, src)).join('x')).toBe(sizes)
    }
    expect(pngSize(read(app, 'apple-touch-icon.png'))).toEqual([180, 180])
  })

  it('has a favicon.ico with one picture of 32 pixels', () => {
    const ico = read(app, 'favicon.ico')
    expect(ico.readUInt16LE(4)).toBe(1)
    const start = ico.readUInt32LE(18)
    expect(pngSize(ico.subarray(start))).toEqual([32, 32])
    expect(start + ico.readUInt32LE(14)).toBe(ico.length)
  })
})

it('tells the site and the dashboard apart', () => {
  for (const file of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png']) {
    expect(read('web', file).equals(read('hq', file))).toBe(false)
  }
})
