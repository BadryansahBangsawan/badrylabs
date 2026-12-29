/**
 * The data of a push message to the Android app. FCM carries it as a data-only message, so every
 * value is text and the app builds the notification itself.
 */
import { z } from 'zod'
import { AppSlug, named } from './common'
import { Alert } from './owner'

export const PushKind = named(
  'PushKind',
  z.enum([...Alert.shape.kind.options, 'security', 'new_story']),
)
export type PushKind = z.infer<typeof PushKind>

export const PushData = named(
  'PushData',
  z.strictObject({
    kind: PushKind,
    title: z.string().min(1),
    body: z.string(),
    app: AppSlug.optional(),
    /** Every message but one about a story has this; a second one about the same id replaces the first. */
    alertId: z.string().min(1).optional(),
    /** Only with `new_story`. */
    storyId: z.string().min(1).optional(),
    /** Only on the message that says it is over. */
    closed: z.literal('true').optional(),
  }),
)
export type PushData = z.infer<typeof PushData>
