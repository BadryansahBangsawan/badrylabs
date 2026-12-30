import { z } from 'zod'
import { AppSlug, count, instant, named, page, pageSize } from './common'

/** An email address or a WhatsApp number. */
export const Contact = z.union([z.email().max(120), z.string().regex(/^\+?[0-9][0-9 -]{7,18}$/)])

export const Locale = named('Locale', z.enum(['id', 'en']))
export type Locale = z.infer<typeof Locale>

export const PublicStory = named(
  'PublicStory',
  z.object({
    text: z.string().trim().min(10).max(2000),
    name: z.string().trim().min(1).max(80),
    contact: Contact,
    locale: Locale,
    turnstileToken: z.string().min(1).max(2048),
    /** Honeypot: people never see it, so a filled one is a bot. */
    website: z.string().max(200).optional(),
  }),
)
export type PublicStory = z.infer<typeof PublicStory>

export const PublicStoryReceipt = named('PublicStoryReceipt', z.object({ id: z.string().min(1) }))
export type PublicStoryReceipt = z.infer<typeof PublicStoryReceipt>

const path = z.string().startsWith('/').max(200)

export const PublicVisit = named(
  'PublicVisit',
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('view'), path }),
    z.object({
      type: z.literal('click'),
      path,
      app: AppSlug,
      /** `repo`: the link to its code. Without it the main link of the app. */
      target: z.enum(['main', 'repo']).optional(),
    }),
  ]),
)
export type PublicVisit = z.infer<typeof PublicVisit>

export const StoryState = named('StoryState', z.enum(['new', 'read', 'answered', 'archived']))
export type StoryState = z.infer<typeof StoryState>

export const Story = named(
  'Story',
  z.object({
    id: z.string().min(1),
    text: z.string(),
    name: z.string(),
    contact: z.string(),
    state: StoryState,
    createdAt: instant,
  }),
)
export type Story = z.infer<typeof Story>

export const StoriesQuery = z.object({ state: StoryState.optional(), page, pageSize })
export type StoriesQuery = z.infer<typeof StoriesQuery>

export const StoriesPage = named(
  'StoriesPage',
  z.object({
    items: z.array(Story),
    page: z.int().min(1),
    pageSize: z.int().min(1),
    total: count,
    newCount: count,
  }),
)
export type StoriesPage = z.infer<typeof StoriesPage>

export const StoryPatch = named('StoryPatch', z.object({ state: StoryState }))
export type StoryPatch = z.infer<typeof StoryPatch>
