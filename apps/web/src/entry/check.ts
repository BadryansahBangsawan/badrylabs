/**
 * What a story must look like, in the browser and on the server. The rules are those of `PublicStory`
 * in the contract, written without Zod so the browser does not load it; a test keeps them equal.
 */
export interface StoryValues {
  text: string
  name: string
  contact: string
}
export type StoryField = keyof StoryValues

export type StoryError =
  | 'text_short'
  | 'text_long'
  | 'name_empty'
  | 'name_long'
  | 'contact_empty'
  | 'contact_number'
  | 'contact_email'
export type StoryErrors = Partial<Record<StoryField, StoryError>>

export const STORY_FIELDS = ['text', 'name', 'contact'] as const satisfies StoryField[]

const EMAIL =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/
const NUMBER = /^\+?[0-9][0-9 -]{7,18}$/

/** Trims, and takes the dots and brackets out of a number like `(0812) 3456.7890`. */
export function cleanStory({ text, name, contact }: StoryValues): StoryValues {
  const trimmed = contact.trim()
  const isNumber = /^[+(]?[0-9][0-9 ().-]*$/.test(trimmed)
  return {
    // Forms send line ends as CRLF; the browser counts them as one character.
    text: text.replace(/\r\n/g, '\n').trim(),
    name: name.trim(),
    contact: isNumber ? trimmed.replace(/[().]/g, '') : trimmed,
  }
}

/** Expects cleaned values. */
export function checkStory({ text, name, contact }: StoryValues): StoryErrors {
  const errors: StoryErrors = {}
  if (text.length < 10) errors.text = 'text_short'
  else if (text.length > 2000) errors.text = 'text_long'
  if (!name) errors.name = 'name_empty'
  else if (name.length > 80) errors.name = 'name_long'
  if (!contact) errors.contact = 'contact_empty'
  else if (/^[+0-9]/.test(contact) && !/[@a-z]/i.test(contact)) {
    if (!NUMBER.test(contact)) errors.contact = 'contact_number'
  } else if (!EMAIL.test(contact) || contact.length > 120) errors.contact = 'contact_email'
  return errors
}
