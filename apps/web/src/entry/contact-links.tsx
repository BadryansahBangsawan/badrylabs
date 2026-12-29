import type { Contacts } from '@badrylabs/contract'
import { InstagramIcon, WhatsAppIcon } from './icons'

/** The two ways to reach the owner without the form. */
export const ContactLinks = ({ contacts }: { contacts: Contacts }) => (
  <div className="talk-links">
    <a className="side-button" href={`https://ig.me/m/${contacts.instagram}`}>
      <InstagramIcon />
      <span className="wide">DM @{contacts.instagram}</span>
      <span className="narrow">Instagram</span>
    </a>
    <a className="side-button" href={`https://wa.me/${contacts.whatsapp}`}>
      <WhatsAppIcon />
      WhatsApp
    </a>
  </div>
)
