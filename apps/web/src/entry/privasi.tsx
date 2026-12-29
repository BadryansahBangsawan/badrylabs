import type { Contacts, Locale } from '@badrylabs/contract'
import { localePath } from '../seo/pages'
import { SmallB } from '../shell/logos'
import { ContactLinks } from './contact-links'
import { privacyWords } from './privasi-words'
import { words } from './words'

const LANGUAGES = [
  { locale: 'id', short: 'ID', name: 'Bahasa Indonesia' },
  { locale: 'en', short: 'EN', name: 'English' },
] as const

export function Privasi({ locale, contacts }: { locale: Locale; contacts: Contacts }) {
  const t = privacyWords[locale]
  return (
    <div className="side privacy">
      <header className="bar">
        <a className="bar-merek" href={words[locale].home} aria-label={t.home}>
          <SmallB />
          <span>badry.labs</span>
        </a>
        <nav className="privacy-languages" aria-label={t.languages}>
          {LANGUAGES.map((language) => (
            <a
              key={language.locale}
              href={localePath('/privasi', language.locale)}
              hrefLang={language.locale}
              lang={language.locale}
              aria-label={`${language.short}, ${language.name}`}
              aria-current={language.locale === locale ? 'page' : undefined}
            >
              {language.short}
            </a>
          ))}
        </nav>
      </header>
      <main>
        <h1>{t.heading}</h1>
        <div className="privacy-text">
          <p className="privacy-intro">{t.intro}</p>
          {t.sections.map((section) => (
            <Section key={section.heading} {...section} />
          ))}
          <Section {...t.remove} />
          <ContactLinks contacts={contacts} />
          <p className="privacy-date">
            <time dateTime={t.changed.day}>{t.changed.text}</time>
          </p>
        </div>
      </main>
    </div>
  )
}

const Section = ({ heading, text }: { heading: string; text: string[] }) => (
  <section>
    <h2>{heading}</h2>
    {text.map((paragraph) => (
      <p key={paragraph}>{paragraph}</p>
    ))}
  </section>
)
