import { Adegan, type Bahasa, Gambar, Ikon, Stasiun } from './bagian'
import avif from './gambar/monitorsuhu.avif'
import webp from './gambar/monitorsuhu.webp'

const proyek = [
  {
    nama: 'Peti',
    id: 'Repo GitHub jadi folder biasa',
    en: 'GitHub repos as plain folders',
  },
  {
    nama: 'MonitorSuhu',
    id: 'Suhu laptop selalu kelihatan',
    en: 'Laptop temperatures in sight',
  },
  {
    nama: 'OpenHE',
    id: 'Atur keyboard AULA, open source',
    en: 'AULA keyboard tool, open source',
  },
  {
    nama: 'BoldByte',
    id: 'Toko produk digital, bayar QRIS',
    en: 'Digital goods, paid with QRIS',
  },
  { nama: 'Tamplateku', id: 'Jasa pembuatan website', en: 'Websites made to order' },
]

const teks = {
  id: {
    judul: 'Yang lain',
    jalan: 'Jalan di macOS, Windows dan Linux',
    gambar:
      'MonitorSuhu di atas layar hitam: suhu CPU 68°C, GPU 57°C, SSD 41°C dan papan 38°C, pemakaian RAM 61% dan putaran kipas 1840.',
  },
  en: {
    judul: 'Other projects',
    jalan: 'Runs on macOS, Windows and Linux',
    gambar:
      'MonitorSuhu on a black screen: CPU 68°C, GPU 57°C, SSD 41°C and board 38°C, 61% RAM in use and the fan at 1840.',
  },
}

/** Radio buttons: choosing a row works by tap, arrow keys and without JavaScript. */
export function Lain({ lang }: { lang: Bahasa }) {
  const t = teks[lang]
  return (
    <Adegan nama="lain" id="lain">
      <h2 className="hanya-suara">{t.judul}</h2>
      <div className="daftar" data-daftar>
        <ul>
          {proyek.map((satu) => (
            <li key={satu.nama} data-baris={satu.nama}>
              <h3>
                <label>
                  <input
                    type="radio"
                    name="proyek"
                    value={satu.nama}
                    defaultChecked={satu.nama === 'MonitorSuhu'}
                  />
                  <span className="nama">{satu.nama}</span>
                </label>
              </h3>
              {satu.nama === 'MonitorSuhu' ? (
                <div className="bukti" data-bukti>
                  <div className="gambar" data-gambar>
                    <Gambar avif={avif} webp={webp} width={1056} height={660} alt={t.gambar} />
                  </div>
                  <p className="keterangan" data-keterangan>
                    {satu[lang]}
                    <span className="sistem" role="img" aria-label={t.jalan}>
                      <Ikon nama="apple-merek" />
                      <Ikon nama="windows11" />
                      <Ikon nama="linux" />
                    </span>
                  </p>
                </div>
              ) : (
                <p className="isi-proyek">{satu[lang]}</p>
              )}
            </li>
          ))}
        </ul>
        <Stasiun nama="lain" />
      </div>
    </Adegan>
  )
}
