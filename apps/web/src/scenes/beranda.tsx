import type { Locale } from '@badrylabs/contract'
import { talkPath } from '../entry/words'
import { ArrowUpRight, Hand } from '../shell/icons'

const text = {
  id: {
    title: ['Satu orang,', 'lima aplikasi'],
    lead: 'Website dan aplikasi buat usaha, dikerjain langsung engineer-nya.',
    button: 'Ngobrol',
    push: 'Dorong',
  },
  en: {
    title: ['One person,', 'five apps'],
    lead: 'Websites and apps for businesses, built by the engineer you talk to.',
    button: 'Say hello',
    push: 'Push',
  },
} as const

const LETTER_B =
  'M0 0L455.55 0C563.37 0 650.78 87.41 650.78 195.24C650.78 303.06 563.37 390.47 455.55 390.47L260.31 390.47L260.31 427.66L529.92 427.66C637.75 427.66 725.16 515.07 725.16 622.89C725.16 730.72 637.75 818.13 529.92 818.13L0 818.13L0 0ZM455.55 83.67C393.93 83.67 343.99 133.62 343.99 195.24C343.99 256.85 393.93 306.8 455.55 306.8C517.16 306.8 567.11 256.85 567.11 195.24C567.11 133.62 517.16 83.67 455.55 83.67ZM529.92 511.33C468.31 511.33 418.36 561.28 418.36 622.89C418.36 684.51 468.31 734.45 529.92 734.45C591.54 734.45 641.49 684.51 641.49 622.89C641.49 561.28 591.54 511.33 529.92 511.33Z'

/** Scenes 0 and 1: the opening is this same markup in another pose, see `beranda.css`. */
export function Beranda({ lang }: { lang: Locale }) {
  const t = text[lang]
  return (
    <section className="adegan beranda" data-adegan="beranda" data-bar="gelap" id="beranda">
      <div className="panggung">
        <div className="beranda-teks">
          <h1 aria-label={t.title.join(' ')}>
            {t.title.map((line) => (
              <span key={line} className="baris">
                {[...line].map((letter, index) =>
                  letter === ' ' ? (
                    ' '
                  ) : (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the letters never change order
                    <span key={index} data-huruf="">
                      {letter}
                    </span>
                  ),
                )}
              </span>
            ))}
          </h1>
          <p>{t.lead}</p>
          <a className="tombol tombol-ember beranda-tombol" href={talkPath[lang]}>
            {t.button}
            <ArrowUpRight />
          </a>
        </div>
        <div className="b-besar" data-b="">
          <svg viewBox="0 0 725.16 818.13" aria-hidden="true">
            <path d={LETTER_B} fill="currentColor" fillRule="evenodd" />
          </svg>
          <span className="b-lubang" data-lubang="" />
          <span className="b-soket">
            <span className="b-mata" data-mata="" />
          </span>
        </div>
        <span className="beranda-bola" data-stasiun="">
          <span className="bola-label">
            <Hand />
            <span className="bola-kata">{t.push}</span>
          </span>
        </span>
      </div>
    </section>
  )
}
