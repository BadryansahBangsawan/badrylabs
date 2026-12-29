import type { Site, SiteDraft, SiteSnapshot } from '@badrylabs/contract'
import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { usePublish, useRevert } from '../data/site'
import { APPS } from '../lib/apps'
import { useOnline, whyNothingCame } from '../lib/connection'
import { formatDay, wibDay } from '../lib/format'
import { pendingChanges, type SiteChange } from '../lib/site-changes'
import { LocalTime } from './local-time'
import { Modal, pillClass, Question } from './modal'
import { SITE_URL } from './top-bar'

/** The last look before visitors see it, the way back, and the word that it is live. */
export function PublishDialog({
  site,
  draft,
  onPublished,
  onClose,
}: {
  site: Site
  /** Words of the editor that the server does not have yet. */
  draft: SiteDraft | null
  onPublished: () => void
  onClose: () => void
}) {
  const online = useOnline()
  const publish = usePublish()
  const revert = useRevert()
  const { published, previousVersion } = site
  const changes = pendingChanges(draft ?? site.draft, published, site.hasChanges)
  /** The version to go back to: kept, because `site` changes under the text while it runs. */
  const [target, setTarget] = useState<number | null>(null)
  const [live, setLive] = useState<SiteSnapshot | null>(null)

  async function run(action: () => Promise<SiteSnapshot>) {
    try {
      setLive(await action())
      onPublished()
    } catch {
      // The dialog stays and says why.
    }
  }

  if (live) {
    return (
      <Modal shape="dialog" label={`Versi ${live.version} sudah tayang`} onClose={onClose}>
        <Body title={`Versi ${live.version} sudah tayang`}>
          <p role="status">
            Terbit <LocalTime at={live.publishedAt} />. Pengunjung melihatnya dalam satu menit.
          </p>
          <div className="flex gap-2.5 pt-6">
            <button type="button" data-first onClick={onClose} className={pillClass.quiet}>
              Tutup
            </button>
            <a
              href={SITE_URL}
              target="_blank"
              rel="noreferrer"
              className={`${pillClass.main} flex-1`}
            >
              <ArrowUpRight aria-hidden="true" className="size-[18px]" />
              Buka situs
            </a>
          </div>
        </Body>
      </Modal>
    )
  }

  if (target !== null) {
    return (
      <Question
        key="revert"
        title={`Balik ke versi ${target}?`}
        go={`Balik ke versi ${target}`}
        busy={revert.isPending && 'Lagi dibalikin'}
        error={revert.error ? whyNothingCame(online, revert.error) : undefined}
        onStay={onClose}
        onGo={() => run(() => revert.mutateAsync())}
      >
        Situs menampilkan isi versi {target} lagi. Isi yang sekarang tetap ada di sini dan bisa kamu
        terbitkan lagi.
      </Question>
    )
  }

  const back = previousVersion !== null && !publish.isPending && (
    <button
      type="button"
      onClick={() => setTarget(previousVersion)}
      className={`${pillClass.quiet} w-full`}
    >
      Balik ke versi {previousVersion}
    </button>
  )

  if (changes.length === 0) {
    return (
      <Modal shape="dialog" label="Versi di situs" onClose={onClose}>
        <Body title={published ? `Versi ${published.version} lagi tayang` : 'Belum pernah terbit'}>
          <p>
            {published && (
              <>
                Terbit {formatDay(wibDay(Date.parse(published.publishedAt)))},{' '}
                <LocalTime at={published.publishedAt} />.{' '}
              </>
            )}
            Belum ada perubahan.
          </p>
          <div className="flex gap-2.5 pt-6">
            <button type="button" data-first onClick={onClose} className={pillClass.quiet}>
              Tutup
            </button>
            {back}
          </div>
        </Body>
      </Modal>
    )
  }

  return (
    <Question
      key="look"
      title={
        published ? `Terbitkan ${changes.length} perubahan?` : 'Terbitkan situs untuk pertama kali?'
      }
      go="Terbitkan"
      busy={publish.isPending && 'Lagi diterbitkan'}
      error={publish.error ? whyNothingCame(online, publish.error) : undefined}
      onStay={onClose}
      onGo={() => run(() => publish.mutateAsync(draft))}
    >
      <ul className="max-h-[40dvh] overflow-y-auto">
        {changes.map((change) => (
          <Change key={`${change.app}-${change.what}`} {...change} />
        ))}
      </ul>
      {!draft && back && <div className="pt-4">{back}</div>}
    </Question>
  )
}

function Change({ app, what, to }: SiteChange) {
  return (
    <li className="border-line py-3 not-first:border-t">
      <span className="block font-semibold text-ink">
        {app ? `${APPS[app].name}, ${what}` : what}
      </span>
      <span className="wrap-anywhere block pt-[3px]">{to}</span>
    </li>
  )
}

function Body({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="p-5 pt-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-8">
      <h2 className="font-semibold text-2xl leading-[31px] tracking-[-0.02em]">{title}</h2>
      <div className="pt-2 text-body text-ink-second leading-[19px]">{children}</div>
    </div>
  )
}
