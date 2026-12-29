import { SiteApp, type SiteSnapshot } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { describe, expect, it } from 'vitest'
import { changesOf, moved, pendingChanges } from '../src/lib/site-changes'
import { checkForm, formOf, type SiteForm, TEXT_MAX, withForm } from '../src/lib/site-form'

const site = samples.getSite.normal
const app = site.draft.apps[1] as SiteApp
const published = site.published as SiteSnapshot
const form = formOf(app)

/** What the contract says about the same input. */
const accepts = (changed: SiteForm) =>
  SiteApp.safeParse(withForm({ apps: [app] }, app.slug, changed).apps[0]).success

describe('the form of an app', () => {
  it.each([
    ['as it is', {}],
    ['the longest title', { titleId: 'a'.repeat(TEXT_MAX) }],
    ['one letter too many', { titleId: 'a'.repeat(TEXT_MAX + 1) }],
    ['no English title', { titleEn: '' }],
    ['only spaces on the button', { buttonId: '   ' }],
    ['a long English button', { buttonEn: 'b'.repeat(200) }],
    ['a link', { link: 'https://contoh.id/app?a=1' }],
    ['http', { link: 'http://contoh.id' }],
    ['a script as link', { link: 'javascript:alert(1)' }],
    ['no address', { link: 'https://' }],
    ['spaces in the host', { link: 'https://con toh' }],
  ])('has the same limits as the contract: %s', (_name, change) => {
    const changed = { ...form, ...change }
    expect(Object.keys(checkForm(changed)).length === 0).toBe(accepts(changed))
  })

  it('turns an empty link into none', () => {
    const draft = withForm(site.draft, app.slug, { ...form, link: '  ' })
    expect(draft.apps[1]?.link).toBeNull()
  })
})

describe('what publishing changes', () => {
  it('is nothing for the same content', () => {
    expect(changesOf(site.draft, published)).toEqual([])
    expect(pendingChanges(site.draft, published, false)).toEqual([])
  })

  it('names each changed word and status', () => {
    const draft = withForm(site.draft, 'catatsaldo', {
      ...form,
      status: 'shown',
      titleEn: 'One ball',
      link: 'https://contoh.id/',
    })
    expect(changesOf(draft, published)).toEqual([
      { app: 'catatsaldo', what: 'Status', to: 'Segera jadi Tampil' },
      { app: 'catatsaldo', what: 'Judul Inggris', to: 'One ball' },
      { app: 'catatsaldo', what: 'Tautan', to: 'https://contoh.id/' },
    ])
  })

  it('names a new order once', () => {
    const apps = moved(site.draft.apps, 0, 1).map((row, order) => ({ ...row, order }))
    expect(changesOf({ apps }, published)).toEqual([
      { app: null, what: 'Urutan', to: 'CatatSaldo, CatatKerja, CatatBerkas, Pairdraw, Awet' },
    ])
  })

  it('says it when only the contacts differ', () => {
    expect(pendingChanges(site.draft, published, true)).toMatchObject([{ what: 'Kontak' }])
  })

  it('names all apps before the first publication', () => {
    expect(changesOf(site.draft, null)).toHaveLength(1)
  })
})
