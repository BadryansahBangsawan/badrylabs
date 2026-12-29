import type { Contacts } from '@badrylabs/contract'
import { localePath } from '../seo/pages'
import { Adegan, type Bahasa, Ikon, kelasTombol, Stasiun } from './bagian'
import { huruf } from './tutup-huruf'

const teks = {
  id: {
    judul: ['Ngobrolnya', 'langsung sama Badry'],
    privasi: 'Privasi',
    bahasa: 'Bahasa',
    suara: 'Nyalain suara',
  },
  en: {
    judul: ['You talk', 'straight to Badry'],
    privasi: 'Privacy',
    bahasa: 'Language',
    suara: 'Turn sound on',
  },
}

const jamSerui = () =>
  new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jayapura',
  }).format(new Date())

export function Tutup({ contacts, lang }: { contacts: Contacts; lang: Bahasa }) {
  const t = teks[lang]
  const instagram = `https://www.instagram.com/${contacts.instagram}/`
  return (
    <Adegan nama="tutup" id="kontak">
      <div className="kontak">
        <h2 className="judul">
          {t.judul[0]} <span>{t.judul[1]}</span>
        </h2>
        <p className="tombol-baris">
          <a className={kelasTombol(`DM @${contacts.instagram}`, 'ember')} href={instagram}>
            <Ikon nama="instagram" />
            <span>DM @{contacts.instagram}</span>
          </a>
          <a className="tombol tombol-gelap" href={`https://wa.me/${contacts.whatsapp}`}>
            <Ikon nama="whatsapp" />
            <span>WhatsApp</span>
          </a>
        </p>
      </div>
      <div className="wordmark" role="img" aria-label="badry.labs" data-wordmark>
        <Kata kata="badry" />
        <Stasiun nama="tutup" />
        <Kata kata="labs" />
      </div>
      <footer>
        <p className="tempat">
          <Ikon nama="map-pin" />
          <span>
            Serui<span className="laptop-saja">, Papua</span> · <time data-jam>{jamSerui()}</time>{' '}
            WIT
          </span>
        </p>
        <nav aria-label="badry.labs">
          <a className="laptop-saja" href={instagram}>
            Instagram
          </a>
          <a className="laptop-saja" href="https://github.com/BadryansahBangsawan">
            GitHub
          </a>
          <a href={localePath('/privasi', lang)}>{t.privasi}</a>
        </nav>
        <nav className="bahasa" aria-label={t.bahasa}>
          {(['id', 'en'] as Bahasa[]).map((satu) => (
            <a
              key={satu}
              href={localePath('/', satu)}
              hrefLang={satu}
              aria-current={satu === lang ? 'true' : undefined}
              data-bahasa={satu}
            >
              {satu.toUpperCase()}
              <span className="hanya-suara">{satu === 'id' ? 'Bahasa Indonesia' : 'English'}</span>
            </a>
          ))}
        </nav>
        <button
          type="button"
          className="suara"
          aria-label={t.suara}
          aria-pressed="false"
          data-suara
        >
          <Ikon nama="volume-x" />
        </button>
      </footer>
    </Adegan>
  )
}

const lebar = { badry: 724, labs: 504 }

function Kata({ kata }: { kata: keyof typeof huruf }) {
  return (
    <svg className={kata} viewBox={`0 -240 ${lebar[kata]} 300`} aria-hidden="true">
      {huruf[kata].map((satu) => (
        <path key={satu.huruf} d={satu.d} fill="currentColor" data-huruf={satu.huruf} />
      ))}
    </svg>
  )
}
