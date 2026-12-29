import type { SiteSnapshot } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Rest } from '../src/scenes/rest'

const contoh = samples.publishSite.normal
const adegan = ['saldo', 'berkas', 'pairdraw', 'awet', 'lain', 'garis', 'sakelar', 'tutup']

const render = (lang: 'id' | 'en', snapshot: SiteSnapshot = contoh) =>
  renderToStaticMarkup(createElement(Rest, { snapshot, lang }))

const semua = (html: string, nama: string) =>
  [...html.matchAll(new RegExp(` ${nama}="([^"]*)"`, 'g'))].map((satu) => satu[1])

describe.each(['id', 'en'] as const)('scenes 3 to 10 in %s', (lang) => {
  const html = render(lang)

  it('stand in order, each with a resting place for the ball', () => {
    expect(semua(html, 'data-adegan')).toEqual(adegan)
    expect([...new Set(semua(html, 'data-stasiun'))]).toEqual(adegan)
  })

  it('send no script and keep every control a real element with a name', () => {
    expect(html).not.toContain('<script')
    for (const [slider] of html.matchAll(/<input[^>]*type="range"[^>]*>/g)) {
      expect(slider).toMatch(/aria-label="[^"]+"/)
      expect(slider).toMatch(/aria-valuetext="[^"]+"/)
    }
    expect(html.match(/type="range"/g)).toHaveLength(2)
    expect(html.match(/type="radio"/g)).toHaveLength(8)
  })

  it('load pictures late, with a fixed size and a description', () => {
    const gambar = [...html.matchAll(/<img[^>]*>/g)].map(([satu]) => satu)
    expect(gambar.length).toBeGreaterThan(0)
    for (const satu of gambar) {
      expect(satu).toContain('loading="lazy"')
      expect(satu).toMatch(/ width="\d+"/)
      expect(satu).toMatch(/ height="\d+"/)
      expect(satu).toMatch(/ alt="[^"]/)
    }
  })

  it('take the contacts and the number of changes from the snapshot', () => {
    expect(html).toContain(`https://wa.me/${contoh.contacts.whatsapp}`)
    expect(html).toContain(`https://www.instagram.com/${contoh.contacts.instagram}/`)
    const jumlah = contoh.changes.reduce((sum, satu) => sum + satu.value, 0)
    expect(semua(html, 'data-jumlah')).toEqual([String(jumlah)])
  })
})

describe('what the snapshot decides', () => {
  const ubah = (slug: string, isi: object): SiteSnapshot => ({
    ...contoh,
    apps: contoh.apps.map((app) => (app.slug === slug ? { ...app, ...isi } : app)),
  })

  it('leaves a hidden app out', () => {
    const html = render('id', ubah('awet', { status: 'hidden' }))
    expect(semua(html, 'data-adegan')).toEqual(adegan.filter((satu) => satu !== 'awet'))
  })

  it('leaves the line out when there are no days', () => {
    expect(semua(render('id', { ...contoh, changes: [] }), 'data-adegan')).not.toContain('garis')
  })
})
