import { firstSite, type SiteSnapshot } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Home } from '../src/scenes/home'

const contoh = samples.publishSite.normal
const adegan = [
  'beranda',
  'kerja',
  'saldo',
  'berkas',
  'pairdraw',
  'awet',
  'lain',
  'garis',
  'sakelar',
  'tutup',
]

const render = (lang: 'id' | 'en', snapshot: SiteSnapshot = contoh) =>
  renderToStaticMarkup(createElement(Home, { snapshot, lang }))

const semua = (html: string, nama: string) =>
  [...html.matchAll(new RegExp(` ${nama}="([^"]*)"`, 'g'))].map((satu) => satu[1])

describe.each(['id', 'en'] as const)('the home page in %s', (lang) => {
  const html = render(lang)

  it('stand in order, each with a resting place for the ball', () => {
    expect(semua(html, 'data-adegan')).toEqual(adegan)
    expect(semua(html, 'data-stasiun')).toHaveLength(adegan.length)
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

  it('stays in its language', () => {
    const other = lang === 'id' ? /^\/en(\/|$)/ : /^\/(?!en(\/|$))/
    const away = semua(html, 'href').filter((href) => other.test(href ?? ''))
    // Only the switch leads to the other one.
    expect(away).toEqual([lang === 'id' ? '/en' : '/'])
  })
})

describe('what the snapshot decides', () => {
  const ubah = (slug: string, isi: object): SiteSnapshot => ({
    ...contoh,
    apps: contoh.apps.map((app) => (app.slug === slug ? { ...app, ...isi } : app)),
  })
  const bar = (html: string) =>
    semua(html.slice(html.indexOf('<nav'), html.indexOf('</nav>')), 'href')

  it('leaves a hidden app out of the page and the bar', () => {
    for (const [slug, scene] of [
      ['awet', 'awet'],
      ['catatkerja', 'kerja'],
    ] as const) {
      const html = render('id', ubah(slug, { status: 'hidden' }))
      expect(semua(html, 'data-adegan')).toEqual(adegan.filter((satu) => satu !== scene))
      expect(bar(html)).toHaveLength(4)
      expect(bar(html)).not.toContain(`#${slug}`)
    }
  })

  it('puts the products in its order, in the page and in the bar', () => {
    const html = render('id', ubah('awet', { order: -1 }))
    expect(semua(html, 'data-adegan').slice(0, 3)).toEqual(['beranda', 'awet', 'kerja'])
    expect(bar(html).slice(0, 2)).toEqual(['#awet', '#catatkerja'])
  })

  it('writes the words of scene 2 and drops the link of an app that is not out', () => {
    const kerja = {
      link: 'https://catatkerja.com',
      title: { id: 'Judul baru', en: 'New title' },
      button: { id: 'Buka', en: 'Go' },
    }
    const html = render('id', ubah('catatkerja', kerja))
    expect(html).toContain('>Judul baru</h2>')
    expect(html).toMatch(/<a [^>]*data-app="catatkerja"[^>]*>Buka/)
    expect(render('id', ubah('catatkerja', { ...kerja, status: 'soon' }))).toMatch(/<p [^>]*>Buka/)
  })

  it('gives a complete page before the first Terbitkan: no line without days', () => {
    for (const lang of ['id', 'en'] as const) {
      const html = render(lang, firstSite)
      expect(semua(html, 'data-adegan')).toEqual(adegan.filter((satu) => satu !== 'garis'))
      for (const app of firstSite.apps) expect(html).toContain(app.title[lang])
      expect(bar(html)).toHaveLength(5)
    }
  })
})
