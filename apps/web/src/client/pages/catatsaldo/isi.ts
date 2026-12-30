/** What the scenes of /catatsaldo know without motion; `tenang.ts` uses it too. */
import { type Bacaan, baca, KATEGORI, rupiah } from '../../../pages/catatsaldo/baca'
import { berikutnya, type Kategori, type Notifikasi, terkini } from '../../../pages/catatsaldo/data'

export const lang = document.documentElement.lang === 'en' ? 'en' : 'id'

export const adeganDi = (nama: string) =>
  document.querySelector<HTMLElement>(`[data-adegan="catatsaldo-${nama}"]`) as HTMLElement

export const cari = <T extends Element = HTMLElement>(di: Element, query: string) =>
  di.querySelector<T>(query) as T

/** Says it to a screen reader. */
export const kabari = (di: HTMLElement, kata: string) => {
  cari(di, '[data-kabar]').textContent = kata
}

const svg = (nama: Kategori) =>
  `<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><use href="#k-${nama}"/></svg>`

/** A transaction as a ball, bigger for more money. Its middle is the corner `left`/`top` of the stage. */
export function butirBaru(nama: Kategori, r: number): HTMLElement {
  const butir = document.createElement('span')
  const nada = {
    utensils: 1,
    car: 4,
    'shopping-bag': 3,
    zap: 1,
    clapperboard: 5,
    coffee: 5,
    masuk: 2,
    lain: 3,
  }
  butir.className = `butir nada-${nada[nama]}`
  Object.assign(butir.style, { width: `${2 * r}px`, height: `${2 * r}px` })
  butir.innerHTML = svg(nama)
  return butir
}

export const besar = (jumlah: number) => 0.46 + Math.min(Math.sqrt(jumlah / 200_000), 1.5) * 0.4

/** One line of the chat field: the field, its drawn words and the result under it. */
export function kolom() {
  const section = adeganDi('ketik')
  const tulis = cari<HTMLInputElement>(section, '[data-tulis]')
  const cermin = cari(section, '[data-cermin]')
  const kirim = cari<HTMLButtonElement>(section, '[data-kirim]')
  const jumlah = cari(section, '[data-jumlah]')
  const rincian = cari(section, '[data-rincian]')

  /** Draws the words; each letter by itself if the ball types them. */
  function gambar(satuan = false) {
    const line = tulis.value
    const found = baca(line)
    const parts = found
      ? [line.slice(0, found.dari), line.slice(found.dari, found.sampai), line.slice(found.sampai)]
      : [line]
    const words = parts.map((part, i) => {
      const span = document.createElement('span')
      if (i === 1) span.className = 'nominal'
      if (satuan)
        for (const letter of part) {
          const one = document.createElement('span')
          one.textContent = letter
          span.appendChild(one)
        }
      else span.textContent = part
      return span
    })
    const caret = document.createElement('i')
    caret.className = 'karet'
    cermin.replaceChildren(...words, caret)
    geser()
    kirim.setAttribute('aria-disabled', String(!found))
    return found
  }
  const geser = () => {
    cermin.style.transform = tulis.scrollLeft ? `translateX(${-tulis.scrollLeft}px)` : ''
  }
  tulis.addEventListener('input', () => gambar())
  tulis.addEventListener('scroll', geser)
  tulis.addEventListener('blur', geser)
  // A browser that brings back what was typed before does it without an event.
  if (tulis.value !== tulis.defaultValue) gambar()

  /** Writes the result and tells it. */
  function hasil(found: Bacaan) {
    const { id, en } = KATEGORI[found.kategori]
    jumlah.textContent = rupiah(found.jumlah, found.masuk)
    const kapan = lang === 'en' ? 'just now' : 'barusan'
    const dompet = lang === 'en' && found.dompet === 'Tunai' ? 'Cash' : found.dompet
    rincian.textContent = `${lang === 'en' ? en : id} · ${dompet} · ${kapan}`
    kabari(section, `${jumlah.textContent}, ${rincian.textContent.replaceAll(' ·', ',')}`)
  }

  /** Enter in the field and the check beside it; without an amount nothing is saved, as in the app. */
  function saatKirim(run: (found: Bacaan) => void) {
    const send = () => {
      const found = baca(tulis.value)
      if (found) return run(found)
      kabari(section, lang === 'en' ? 'Add an amount first' : 'Tulis nominalnya dulu')
      tulis.focus()
    }
    kirim.addEventListener('click', send)
    tulis.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) send()
    })
  }

  return {
    section,
    tulis,
    cermin,
    kirim,
    gambar,
    hasil,
    saatKirim,
    teks: cari(section, '[data-hasil]'),
  }
}

/** Lines the ball types when it is pushed. */
export const contoh = [
  'gojek 18rb',
  'token listrik 100rb pakai dana',
  'gaji 4jt',
  'nonton 50rb pakai gopay',
  'nasi goreng 45rb',
]

const semua: readonly Notifikasi[] = [...berikutnya, ...terkini]

/** The pile of notifications. */
export function pesanan() {
  const section = adeganDi('sendiri')
  const list = cari(section, '[data-pesanan]')
  const contoh = { bank: cetak('bank'), dompet: cetak('dompet') }
  let next = 0

  function cetak(jenis: Notifikasi['jenis']) {
    return cari(list, `[data-jenis="${jenis}"]`).cloneNode(true) as HTMLElement
  }

  /** The next one on top of the pile. Whoever asks takes the oldest away. */
  function tambah() {
    const isi = semua[next++ % semua.length] as Notifikasi
    const baru = contoh[isi.jenis].cloneNode(true) as HTMLElement
    baru.dataset.pesan = isi.ikon
    baru.dataset.jumlah = String(isi.jumlah)
    cari(baru, '.pesan-ikon').style.background = isi.warna
    cari(baru, '[data-dari]').textContent = isi.dari
    cari(baru, '[data-teks]').textContent = isi[lang]
    cari(baru, '[data-jam]').textContent = lang === 'en' ? 'now' : 'baru'
    list.insertBefore(baru, list.firstChild)
    return baru
  }

  /** Says who wrote and what. */
  function bacakan(pesan: HTMLElement) {
    const kata = ['[data-dari]', '[data-teks]'].map((query) => cari(pesan, query).textContent)
    kabari(section, kata.join(': '))
  }
  return { section, list, tambah, bacakan }
}
