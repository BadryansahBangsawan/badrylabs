/** The two things these pages need from outside: the contact links and somewhere to send a story. */
import type { ApiError, Contacts, PublicStory, PublicStoryReceipt } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'

/** Sample data stays out of a real build, so nobody reads "sent" for a story that went nowhere. */
const useSamples = import.meta.env.DEV || import.meta.env.MODE === 'sample'

/** `null` hides the links. */
export function readContacts(): Contacts | null {
  return useSamples ? samples.publishSite.normal.contacts : null
}

export type SendStory = (story: PublicStory, key: string) => Promise<PublicStoryReceipt | ApiError>

export const sendStory: SendStory = async () =>
  useSamples
    ? samples.createStory.normal
    : { error: { code: 'app_unavailable', message: 'Cerita belum bisa dikirim.' } }
