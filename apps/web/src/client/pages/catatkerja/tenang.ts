/** /catatkerja without motion: the ball of two scenes is a button, and what changed fades in. */
import { inggris } from './alat'
import { tiket } from './kasbon'
import { kartuAbsen } from './masuk'

const fade = (selector: string) =>
  document.querySelector(selector)?.animate({ opacity: [0, 1] }, { duration: 120 })

function tombol(adegan: string, nama: string, tekan: () => void) {
  const station = document.querySelector(`[data-adegan="${adegan}"] [data-stasiun]`)
  if (!station) return
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.stasiun = ''
  button.setAttribute('aria-label', nama)
  button.addEventListener('click', tekan)
  station.replaceWith(button)
}

export function mulai() {
  const card = kartuAbsen()
  card.balik(true, false)
  tombol('masuk', inggris ? 'Clock in' : 'Absen masuk', () => {
    card.balik(!card.hadir(), false)
    fade('.masuk .kartu')
  })

  const ticket = tiket()
  ticket.sobek()
  tombol('kasbon', inggris ? 'Knock an advance off the balance' : 'Potong satu kasbon', () => {
    if (ticket.berikut) ticket.ambil()
    else ticket.penuh()
    ticket.sobek()
    fade('.kasbon .tiket')
  })
}
