/**
 * The download button of Pairdraw. The page is the same for everybody, so it holds a button per
 * system; `before-paint.ts` names the visitor's one on `<html>` and `styles/app.css` shows it.
 * Without script, on a phone and on a Mac that is the one for the Mac.
 */
import type { Locale, SiteApp } from '@badrylabs/contract'
import type { ReactNode } from 'react'

export const unduh = (sistem: 'mac' | 'mac-intel' | 'windows' | 'linux') =>
  `/unduh/pairdraw/${sistem}`

const kata = {
  id: { windows: 'Unduh untuk Windows', linux: 'Unduh untuk Linux' },
  en: { windows: 'Download for Windows', linux: 'Download for Linux' },
}

/** Only while the link of the app is its releases: another one set in hq is meant for everybody. */
export const langsungUnduh = ({ slug, status, link }: SiteApp) =>
  slug === 'pairdraw' && status === 'shown' && !!link?.endsWith('/pairdraw/releases/latest')

export function TombolUnduh({
  app,
  lang,
  kelas,
  ikon,
}: {
  app: SiteApp
  lang: Locale
  kelas: string
  ikon: ReactNode
}) {
  return (['mac', 'windows', 'linux'] as const).map((sistem) => (
    <a
      key={sistem}
      className={`${kelas} untuk-${sistem}`}
      href={unduh(sistem)}
      rel="nofollow"
      data-app={app.slug}
    >
      {ikon}
      <span>{sistem === 'mac' ? app.button[lang] : kata[lang][sistem]}</span>
    </a>
  ))
}
