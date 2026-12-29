import type { AppSlug, SiteApp, SiteDraft } from '@badrylabs/contract'

/** The limit of the contract; `test/site-form.test.ts` keeps both the same. */
export const TEXT_MAX = 120

export interface SiteForm {
  status: SiteApp['status']
  titleId: string
  titleEn: string
  buttonId: string
  buttonEn: string
  link: string
}
export type SiteField = Exclude<keyof SiteForm, 'status'>
export type SiteErrors = Partial<Record<SiteField, string>>

export const formOf = (app: SiteApp): SiteForm => ({
  status: app.status,
  titleId: app.title.id,
  titleEn: app.title.en,
  buttonId: app.button.id,
  buttonEn: app.button.en,
  link: app.link ?? '',
})

const TEXTS = {
  titleId: 'Judulnya',
  titleEn: 'Judul Inggrisnya',
  buttonId: 'Tulisan tombolnya',
  buttonEn: 'Tulisan tombol Inggrisnya',
}

export function checkForm(form: SiteForm): SiteErrors {
  const errors: SiteErrors = {}
  for (const [field, name] of Object.entries(TEXTS) as [keyof typeof TEXTS, string][]) {
    const { length } = form[field].trim()
    if (length === 0) errors[field] = `${name} belum diisi`
    if (length > TEXT_MAX) {
      errors[field] = `Paling panjang ${TEXT_MAX} huruf, ini ${length}`
    }
  }
  const link = form.link.trim()
  if (link && !link.startsWith('https://')) errors.link = 'Tautannya harus diawali https://'
  else if (link && !URL.canParse(link)) errors.link = 'Tautannya belum lengkap'
  return errors
}

/** The whole draft with one app as the form has it. */
export const withForm = (draft: SiteDraft, slug: AppSlug, form: SiteForm): SiteDraft => ({
  apps: draft.apps.map((app) =>
    app.slug === slug
      ? {
          ...app,
          status: form.status,
          title: { id: form.titleId.trim(), en: form.titleEn.trim() },
          button: { id: form.buttonId.trim(), en: form.buttonEn.trim() },
          link: form.link.trim() || null,
        }
      : app,
  ),
})
