import {
  type Bahasa,
  cariApp,
  Ikon,
  Judul,
  Merek,
  type PropAdegan,
  Stasiun,
  TombolApp,
} from './bagian'

const teks: Record<Bahasa, Record<'judul' | 'rana' | 'hasil' | 'kirim', string>> = {
  id: {
    judul: 'Kertas masuk, PDF keluar',
    rana: 'Foto surat ini',
    hasil: 'Surat keterangan.pdf',
    kirim: 'Siap dikirim',
  },
  en: {
    judul: 'Paper in, PDF out',
    rana: 'Take a photo of this letter',
    hasil: 'Surat keterangan.pdf',
    kirim: 'Ready to send',
  },
}

export function Berkas({ snapshot, lang }: PropAdegan) {
  const app = cariApp(snapshot, 'catatberkas')
  if (!app) return null
  const t = teks[lang]
  return (
    <section className="adegan berkas" id="catatberkas" data-adegan="berkas">
      <div className="kertas" data-kertas>
        <Surat />
        <div className="tepi" data-tepi>
          {['kiri-atas', 'kanan-atas', 'kiri-bawah', 'kanan-bawah'].map((sudut) => (
            <span key={sudut} className={`sudut ${sudut}`} data-sudut={sudut} />
          ))}
        </div>
      </div>
      <div className="teks">
        <Merek nama="CatatBerkas">
          <span className="logo folder">
            <Ikon nama="folder" />
          </span>
        </Merek>
        <Judul app={app} lang={lang} nama="CatatBerkas" bawaan={t.judul} />
        <TombolApp app={app} lang={lang} ikon="googleplay" />
      </div>
      <button type="button" className="rana" data-rana aria-label={t.rana}>
        <Stasiun nama="berkas" />
      </button>
      <div className="pdf" data-pdf>
        <span className="ikon-pdf">
          <Ikon nama="file-text" />
        </span>
        <p>
          <b>{t.hasil}</b>
          <span className="kirim">
            <Ikon nama="whatsapp" />
            {t.kirim}
          </span>
        </p>
      </div>
    </section>
  )
}

/** An Indonesian letter in both languages: it is the paper, not the interface. */
function Surat() {
  return (
    <div className="surat" lang="id" data-surat>
      <p className="kop">CV Sagu Lestari</p>
      <p className="kecil lengkap">Jalan Kenari 12, Serui</p>
      <hr />
      <p className="perihal">SURAT KETERANGAN KERJA</p>
      <p className="kecil lengkap">Nomor 014/SK/XII/2026</p>
      <p className="alinea">
        Yang bertanda tangan di bawah ini menerangkan bahwa Rani Putri adalah karyawan tetap di
        bagian administrasi sejak 3 Februari 2023.
      </p>
      <p className="alinea">
        Selama bekerja, yang bersangkutan menjalankan tugasnya dengan baik.
        <span className="lengkap"> Surat ini dibuat untuk dipakai sebagaimana mestinya.</span>
      </p>
      <div className="tanda lengkap">
        <p className="kecil">Serui, 29 Desember 2026</p>
        <svg viewBox="0 0 120 46" aria-hidden="true">
          <path
            d="M4 34C14 8 26 4 26 20C26 38 10 44 14 30C20 12 44 10 40 26C38 38 54 34 58 22C62 12 70 14 68 26C66 38 84 34 116 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
        <p className="nama">Maria Wanggai</p>
      </div>
    </div>
  )
}
