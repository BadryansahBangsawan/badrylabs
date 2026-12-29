import type { AppSlug } from '@badrylabs/contract'
import { ProductLogo, SmallB } from './logos'

const PRODUCTS: { slug: AppSlug; name: string }[] = [
  { slug: 'catatkerja', name: 'CatatKerja' },
  { slug: 'catatsaldo', name: 'CatatSaldo' },
  { slug: 'catatberkas', name: 'CatatBerkas' },
  { slug: 'pairdraw', name: 'Pairdraw' },
  { slug: 'awet', name: 'Awet' },
]

/** `client/top-bar.ts` sets `data-bar` to the world under the bar and moves the marker. */
export function TopBar() {
  return (
    <header className="bar" data-bar="gelap">
      <a className="bar-merek" href="/" aria-label="badry.labs, ke atas">
        <SmallB />
        <span>badry.labs</span>
      </a>
      <nav className="bar-aplikasi" aria-label="Aplikasi">
        <span className="bar-penanda" data-penanda="" />
        {PRODUCTS.map(({ slug, name }) => (
          <a key={slug} href={`#${slug}`} aria-label={name} title={name}>
            <ProductLogo slug={slug} />
          </a>
        ))}
      </nav>
      <a className="bar-ngobrol" href="/ngobrol">
        Ngobrol
      </a>
    </header>
  )
}
