import type { AppSlug, Site, SiteApp, SiteDraft } from '@badrylabs/contract'
import { useBlocker } from '@tanstack/react-router'
import { Link as LinkIcon } from 'lucide-react'
import { type ComponentProps, type ReactNode, useRef, useState } from 'react'
import awet from '../assets/situs/awet.webp'
import catatberkas from '../assets/situs/catatberkas.webp'
import catatkerja from '../assets/situs/catatkerja.webp'
import catatsaldo from '../assets/situs/catatsaldo.webp'
import pairdraw from '../assets/situs/pairdraw.webp'
import { APPS } from '../lib/apps'
import { pendingChanges, STATUS_NAMES } from '../lib/site-changes'
import { checkForm, formOf, type SiteErrors, type SiteField, withForm } from '../lib/site-form'
import { AppLogo } from './app-logo'
import { Field } from './field'
import { Marker, useMarkerMemory } from './marker'
import { Modal, pillClass, Question } from './modal'
import { PanelHead } from './panel-head'

/** The section of the site in the approved drawings. */
const PREVIEWS: Record<AppSlug, string> = { catatkerja, catatsaldo, catatberkas, pairdraw, awet }
const STATUSES = Object.keys(STATUS_NAMES) as SiteApp['status'][]
const FIELDS: SiteField[] = ['titleId', 'titleEn', 'buttonId', 'buttonEn', 'link']

/** Status, words and link of one app. Nothing is saved before Terbitkan is confirmed. */
export function AppEditor({
  site,
  app,
  onClose,
  onPublish,
}: {
  site: Site
  app: SiteApp
  onClose: () => void
  /** Opens the last question with the draft as this form has it. */
  onPublish: (draft: SiteDraft) => void
}) {
  const [form, setForm] = useState(() => formOf(app))
  const [checked, setChecked] = useState(false)
  const element = useRef<HTMLFormElement>(null)
  const { name } = APPS[app.slug]

  const draft = withForm(site.draft, app.slug, form)
  const errors: SiteErrors = checked ? checkForm(form) : {}
  const saved = formOf(app)
  const dirty = (Object.keys(saved) as (keyof typeof saved)[]).some(
    (field) => form[field] !== saved[field],
  )
  const nothing = !dirty && pendingChanges(draft, site.published, site.hasChanges).length === 0

  const leaving = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: () => dirty,
    withResolver: true,
  })

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (nothing) return
    setChecked(true)
    const found = checkForm(form)
    const first = FIELDS.find((field) => found[field])
    if (first) element.current?.querySelector<HTMLElement>(`#situs-${first}`)?.focus()
    else onPublish(draft)
  }

  const field = (key: SiteField): ComponentProps<typeof Field> => ({
    id: `situs-${key}`,
    value: form[key],
    error: errors[key],
    autoComplete: 'off',
    onChange: (event) => setForm({ ...form, [key]: event.target.value }),
  })
  const language = (code: string) => (
    <span aria-hidden="true" className="pointer-events-none pr-3 text-ink-second text-second">
      {code}
    </span>
  )

  return (
    <Modal shape="panel" label={`Ubah ${name} di situs`} onClose={onClose} className="h-full">
      <form
        ref={element}
        noValidate
        onSubmit={submit}
        className="flex min-h-full flex-col gap-[22px] px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-8 md:min-h-[calc(100dvh-48px)] md:p-7"
      >
        <PanelHead
          title={name}
          subject={
            <span className="flex min-w-0 items-center gap-3">
              <AppLogo app={app.slug} className="size-10 rounded-[11px]" />
              <h2 className="truncate font-semibold text-[22px] tracking-[-0.02em]">{name}</h2>
            </span>
          }
          onClose={onClose}
        />
        <img
          src={PREVIEWS[app.slug]}
          alt={`Bagian ${name} di situs`}
          width={848}
          height={530}
          className="h-auto w-full rounded-panel"
        />
        <Group label="Judul">
          <Field {...field('titleId')} aria-label="Judul, bahasa Indonesia" end={language('ID')} />
          <Field
            {...field('titleEn')}
            aria-label="Judul, bahasa Inggris"
            lang="en"
            end={language('EN')}
          />
        </Group>
        <StatusPicker status={form.status} onPick={(status) => setForm({ ...form, status })} />
        <Group label="Tombol">
          <Field
            {...field('buttonId')}
            aria-label="Tombol, bahasa Indonesia"
            end={language('ID')}
          />
          <Field
            {...field('buttonEn')}
            aria-label="Tombol, bahasa Inggris"
            lang="en"
            end={language('EN')}
          />
        </Group>
        <Group label="Tautan">
          <Field
            {...field('link')}
            aria-label="Tautan"
            type="url"
            inputMode="url"
            placeholder="Diisi waktu rilis"
            end={
              <LinkIcon
                aria-hidden="true"
                className="pointer-events-none mr-3 size-[18px] text-ink-second"
              />
            }
          />
        </Group>
        <div className="mt-auto flex gap-2.5">
          <button type="button" onClick={onClose} className={`${pillClass.quiet} max-md:hidden`}>
            Batal
          </button>
          <button type="submit" aria-disabled={nothing} className={`${pillClass.main} flex-1`}>
            {nothing ? 'Belum ada perubahan' : 'Terbitkan'}
          </button>
        </div>
      </form>
      {leaving.status === 'blocked' && (
        <Question
          danger
          title="Buang perubahanmu?"
          stay="Lanjut ubah"
          go="Buang perubahan"
          onStay={leaving.reset}
          onGo={leaving.proceed}
        >
          Yang kamu ubah di {name} belum diterbitkan.
        </Question>
      )}
    </Modal>
  )
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span aria-hidden="true" className="font-semibold text-second leading-[17px]">
        {label}
      </span>
      {children}
    </div>
  )
}

function StatusPicker({
  status,
  onPick,
}: {
  status: SiteApp['status']
  onPick: (status: SiteApp['status']) => void
}) {
  const last = useMarkerMemory()
  return (
    <fieldset className="min-w-0">
      <legend className="pb-2 font-semibold text-second leading-[17px]">Status</legend>
      <div className="relative isolate flex h-12 rounded-full bg-soft p-0.5">
        {STATUSES.map((value) => (
          <label
            key={value}
            className={`relative flex flex-1 cursor-pointer items-center justify-center rounded-full text-sm has-focus-visible:outline-2 has-focus-visible:outline-ink ${value === status ? 'font-semibold' : ''}`}
          >
            {value === status && <Marker last={last} className="rounded-full bg-selected" />}
            <input
              type="radio"
              name="status"
              value={value}
              checked={value === status}
              onChange={() => onPick(value)}
              className="sr-only"
            />
            {STATUS_NAMES[value]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
