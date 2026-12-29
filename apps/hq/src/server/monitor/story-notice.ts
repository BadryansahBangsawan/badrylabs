/**
 * The message about a new story, as a row of the alert outbox. It is born closed, so it never
 * counts as something that is wrong and gets no "over" message.
 */
export const STORY_KIND = 'new_story'

const HQ_URL = 'https://hq.badrylabs.com'

/**
 * For the batch that stores the story: writes nothing when another request stored it first.
 * The text holds the link only, never what the visitor wrote or how to reach them.
 */
export function storyNotice(env: Env, storyId: string, now: number) {
  return env.DB.prepare(
    `insert into alerts (id, key, kind, title, detail, opened_at, closed_at, closed_sent_at, push_closed_sent_at)
     select ?1, 'story:' || id, ?2, 'Cerita baru masuk', ?3 || id, ?4, ?4, ?4, ?4
     from stories where id = ?5`,
  ).bind(crypto.randomUUID(), STORY_KIND, `${HQ_URL}/situs?cerita=`, now, storyId)
}
