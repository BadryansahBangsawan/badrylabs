/** Where the form sends a story. */
import { env } from 'cloudflare:workers'
import type { ApiError, PublicStory, PublicStoryReceipt } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { sendStory } from '../server/hq'

export type SendStory = (story: PublicStory, key: string) => Promise<PublicStoryReceipt | ApiError>

/** The browser tests build with `--mode sample` and have no hq. No other build takes this way. */
export const storyFrom = (request: Request): SendStory =>
  import.meta.env.MODE === 'sample'
    ? async () => samples.createStory.normal
    : (story, key) => sendStory(env.HQ, request, story, key)
