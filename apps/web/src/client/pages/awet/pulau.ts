/** The panel in the notch: how far it is out, and how full its five vessels are. */
import { permukaan, UKURAN } from '../../../pages/awet/isi'
import { bahasa, batasi, cari, kata } from './alat'

/** The notch it comes out of, as a share of the panel. */
const NOTCH = { samping: 0.4, bawah: 0.9 }

export function pulau() {
  const panel = cari('[data-panel]')
  const news = cari('.awet-dalam [data-kabar]')
  const vessels = [...panel.querySelectorAll<SVGSVGElement>('[data-bejana]')].map((svg) => ({
    tinggi: Number(svg.dataset.bejana),
    isi: svg.querySelector('[data-isi]') as SVGPathElement,
    basah: svg.querySelector('[data-basah]') as SVGRectElement,
  }))
  let radius = 20
  let said: boolean | undefined

  return {
    ukur() {
      radius = panel.offsetHeight * 0.134
    },
    /** 0 is only the notch, 1 the whole panel; a little more stretches it. */
    buka(open: number) {
      const shut = 1 - batasi(open, 0, 1)
      const [side, low] = [shut ** 1.4 * NOTCH.samping, shut * NOTCH.bawah]
      panel.style.clipPath =
        shut === 0
          ? ''
          : `inset(0 ${(side * 100).toFixed(2)}% ${(low * 100).toFixed(2)}% round 0 0 ${radius.toFixed(1)}px ${radius.toFixed(1)}px)`
      panel.style.transform = open > 1 ? `scaleY(${open.toFixed(4)})` : ''
    },
    /** Each vessel at a share of its own level, with its water pushed aside by `miring`. */
    isi(share: number[], miring: number) {
      vessels.forEach(({ tinggi, isi, basah }, i) => {
        const y = permukaan(tinggi * (share[i] ?? 1)).toFixed(2)
        isi.setAttribute('transform', `translate(${batasi(miring, -48, 48).toFixed(2)} ${y})`)
        basah.setAttribute('y', y)
      })
    },
    kabari(open: boolean) {
      if (open === said) return
      const first = said === undefined
      said = open
      if (first) return
      news.textContent = open
        ? UKURAN.map(({ nama, nilai }) => `${nama[bahasa]} ${nilai[bahasa]}`).join(', ')
        : kata('Panel masuk lagi ke notch', 'The panel is back in the notch')
    },
  }
}
