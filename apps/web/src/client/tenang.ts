/**
 * Scenes 3 to 6 for a visitor who asked for less motion: the same controls, but each shows its end
 * state at once and what changed fades in. No ball, no physics, no loop.
 */
import { arti, denganTombol, Gambar } from './adegan/pairdraw-gambar'
import { UJUNG } from './adegan/pairdraw-kurva'
import { bolaBaru, cari, isiToples, KELUAR, kabari, penulis } from './adegan/saldo-isi'
import { bunyi } from './bunyi'

/** docs/motion.md: a change is a fade of 120 ms. */
const fade = (...elements: (Element | null)[]) => {
  for (const element of elements) element?.animate({ opacity: [0, 1] }, { duration: 120 })
}

function saldo(section: HTMLElement) {
  const write = penulis()
  const added: { x: number; y: number; r: number }[] = []
  const add = cari<HTMLButtonElement>('[data-tambah]')
  let sum = KELUAR
  add.addEventListener('click', ({ clientX, detail }) => {
    const { offsetWidth: lebar, offsetHeight: tinggi } = section.firstElementChild as HTMLElement
    const own = cari<HTMLElement>('[data-stasiun]')
    const half = own.offsetWidth / 2
    const ember = { x: own.offsetLeft + half, y: own.offsetTop + half, r: half }
    const { element, r, jumlah } = bolaBaru(half)
    const x = detail === 0 ? lebar * 0.4 : clientX
    // It lies on the first ball it would meet on its way down.
    let y = tinggi - r
    for (const ball of [...isiToples(lebar, tinggi), ember, ...added]) {
      const reach = r + ball.r
      const off = ball.x - x
      if (Math.abs(off) < reach) y = Math.min(y, ball.y - Math.sqrt(reach * reach - off * off))
    }
    added.push({ x, y, r })
    bunyi('koin')
    element.style.transform = `translate(${x - lebar / 2}px, ${y - tinggi}px)`
    sum += jumlah
    write(sum)
    kabari(sum)
    fade(element, ...section.querySelectorAll('[data-keluar]'))
  })
}

function berkas(section: HTMLElement) {
  const pdf = section.querySelector('[data-pdf]')
  section.querySelector('[data-rana]')?.addEventListener('click', () => {
    section.classList.add('jadi')
    bunyi('rana')
    fade(pdf, section.querySelector('[data-kertas]'))
    const news = section.querySelector('[data-kabar]')
    if (news) news.textContent = pdf?.textContent ?? ''
  })
}

function pairdraw() {
  const gambar = new Gambar()
  const board = gambar.find<HTMLElement>('[data-bidang]')
  const end = gambar.find<HTMLButtonElement>('[data-ujung]')
  const agent = gambar.find<HTMLElement>('[data-kursor="agen"]')
  let value = 0
  let from: { x: number; y: number } | undefined

  function put(at: { x: number; y: number }, bent = true) {
    gambar.skala = board.offsetWidth / 624
    gambar.tarik(bent)
    gambar.ujung(at)
    const move = `translate(${(at.x - UJUNG.x) * gambar.skala}px, ${(at.y - UJUNG.y) * gambar.skala}px)`
    end.style.transform = move
    agent.style.transform = move
    end.setAttribute('aria-valuetext', arti(at))
  }
  function home() {
    if (!from && value === 0) return
    from = undefined
    choose(0)
    fade(board, agent)
  }
  function choose(to: number) {
    value = Math.min(Math.max(Math.round(to * 10) / 10, 0), 1)
    end.setAttribute('aria-valuenow', String(value * 100))
    put(denganTombol(value), value > 0)
  }

  end.setAttribute('role', 'slider')
  end.setAttribute('aria-valuemin', '0')
  end.setAttribute('aria-valuemax', '100')
  choose(0)
  end.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    end.setPointerCapture(event.pointerId)
    from = { x: event.clientX, y: event.clientY }
  })
  end.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (!from) return
    const { skala } = gambar
    put({ x: UJUNG.x + (clientX - from.x) / skala, y: UJUNG.y + (clientY - from.y) / skala })
  })
  end.addEventListener('pointerup', home)
  end.addEventListener('pointercancel', home)
  end.addEventListener('blur', home)
  end.addEventListener('keydown', (event) => {
    const to = {
      ArrowUp: value + 0.1,
      ArrowRight: value + 0.1,
      ArrowDown: value - 0.1,
      ArrowLeft: value - 0.1,
      Home: 0,
      End: 1,
    }[event.key]
    if (to === undefined) return
    event.preventDefault()
    choose(to)
  })
}

function awet(section: HTMLElement) {
  const range = section.querySelector<HTMLInputElement>('[data-batas]')
  range?.addEventListener('input', () => {
    const { value } = range
    bunyi('takik')
    section.style.setProperty('--batas', value)
    section.toggleAttribute('data-penuh', value === range.max)
    range.setAttribute('aria-valuetext', `${value}%`)
    for (const digits of section.querySelectorAll('[data-angka]')) digits.textContent = value
    fade(section.querySelector('[data-air]'))
  })
}

export function mulai() {
  const scenes = { saldo, berkas, pairdraw, awet }
  for (const [id, start] of Object.entries(scenes)) {
    const section = document.querySelector<HTMLElement>(`[data-adegan="${id}"]`)
    if (section) start(section)
  }
}
