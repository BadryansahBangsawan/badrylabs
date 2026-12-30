/** /awet without motion: the same controls, each with its result at once and a short fade. */
import { BATAS } from '../../../pages/awet/isi'
import { bunyi } from '../../bunyi'
import { batasAir } from './air'
import { cari, kata } from './alat'
import { gelembung } from './gelembung'
import { pulau } from './pulau'

const fade = (selector: string) => cari(selector).animate({ opacity: [0, 1] }, { duration: 120 })

/** The resting ball of a scene becomes a button, with the icon it has. */
function tombol(section: string, nama: () => string, tekan: () => void) {
  const station = cari(`${section} [data-stasiun]`)
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.stasiun = ''
  for (const icon of [...station.childNodes]) button.appendChild(icon)
  const name = () => button.setAttribute('aria-label', nama())
  button.addEventListener('click', () => {
    tekan()
    name()
  })
  name()
  station.replaceWith(button)
  return { button, name }
}

function permukaan() {
  const limit = batasAir()
  const range = document.createElement('input')
  Object.assign(range, {
    type: 'range',
    min: String(BATAS.rendah),
    max: String(BATAS.tinggi),
    step: String(BATAS.langkah),
    value: String(BATAS.awal),
  })
  range.setAttribute('aria-label', kata('Tarik batas ngecas', 'Pull the charge limit'))
  range.setAttribute('aria-valuetext', `${BATAS.awal}%`)
  range.addEventListener('input', () => {
    limit.pilih(Number(range.value))
    range.setAttribute('aria-valuetext', `${limit.nilai}%`)
    bunyi('takik')
    fade('.awet-air')
  })
  const place = cari('[data-batas]')
  place.insertBefore(range, place.firstChild)
}

function sampah() {
  const junk = gelembung()
  const { name } = tombol(
    '.awet-dangkal',
    () => {
      const next = junk.berikut
      if (!next) return kata('Munculin lagi sampahnya', 'Let the junk float up again')
      return next.dilihat
        ? kata(`Buang ${next.nama}`, `Throw away ${next.nama}`)
        : kata(`Lihat ${next.nama}`, `Look into ${next.nama}`)
    },
    () => {
      if (junk.berikut) junk.kena(junk.berikut)
      else junk.penuh()
    },
  )
  // A tap on a bubble itself changes what the ball does next.
  cari('.awet-dangkal ul').addEventListener('click', name)
}

function notch() {
  const panel = pulau()
  let open = true
  panel.ukur()
  panel.kabari(true)
  const { button } = tombol(
    '.awet-dalam',
    () => kata('Lirik panel di notch', 'Peek at the panel in the notch'),
    () => {
      open = !open
      panel.buka(open ? 1 : 0)
      panel.kabari(open)
      button.setAttribute('aria-expanded', String(open))
      fade('[data-panel]')
    },
  )
  button.setAttribute('aria-expanded', 'true')
}

export function mulai() {
  permukaan()
  sampah()
  notch()
  tombol(
    '.awet-dasar',
    () => kata('Balik ke permukaan', 'Back to the surface'),
    () => window.scrollTo({ top: 0, behavior: 'instant' }),
  )
}
